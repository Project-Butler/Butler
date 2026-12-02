// 티켓(수리·점검 요청, 계약 5장). 임차인이 요청하고 임대인이 처리한다.
// 쓰기는 티켓이 붙은 소유 관계 행을 잠근 트랜잭션 안에서 한다(platform/ownershipLock.js) — 소유 종료·하우스 로그와 줄을 선다.
import { AppError } from '../../platform/AppError.js';
import { audit } from '../../platform/audit.js';
import { computeContractStatus } from '../../platform/contractStatus.js';
import { getNow, getTodayKST } from '../../platform/dateUtils.js';
import { attachDocumentsInTx, TICKET_RESOURCE, withAttachments } from '../../platform/documentAttachments.js';
import { notify } from '../../platform/notify.js';
import { lockOwnershipRow } from '../../platform/ownershipLock.js';
import { computeOwnershipVerificationStatus } from '../../platform/ownershipStatus.js';
import { prisma } from '../../platform/prismaClient.js';
import { toRoomWhere } from '../../platform/roomRules.js';
import { postTicketCard } from '../../platform/ticketThreadCard.js';
import { appendPropertyHistory, toDbDate } from '../../platform/propertyHistory.js';
import { toPropertySummary } from '../../platform/propertySerializer.js';
import {
  buildTicketNotification,
  buildTicketSummaryTitle,
  checkTicketTransition,
  findForbiddenTicketFields,
  isTicketEnded,
  resolveTicketActor,
  resolveTicketNotificationRecipient,
  TICKET_REQUESTABLE_CONTRACT_STATUSES,
  TICKET_STATUS_LABELS as STATUS_LABELS,
} from '../../platform/ticketRules.js';
import { TICKET_INCLUDE, toTicketResponse } from '../../platform/ticketSerializer.js';

const throwPropertyNotFound = () => {
  throw new AppError('PROPERTY_NOT_FOUND', 404, '호실을 찾을 수 없습니다.');
};

export const throwTicketNotFound = () => {
  throw new AppError('TICKET_NOT_FOUND', 404, '요청을 찾을 수 없습니다.');
};

const throwTicketReadOnly = (message) => {
  throw new AppError('TICKET_READ_ONLY', 422, message);
};

const throwInvalidTransition = (message) => {
  throw new AppError('TICKET_INVALID_TRANSITION', 422, message);
};

// 받는 사람이 있으면 같은 트랜잭션에서 알림을 쓴다(본 작업이 롤백되면 알림도 없다). ticket은 TICKET_INCLUDE로 읽은 행.
const notifyTicketEvent = async (tx, ticket, user, event) => {
  const userId = resolveTicketNotificationRecipient(ticket, user, event);
  if (!userId) return;
  await notify(tx, { userId, ...buildTicketNotification(event, ticket, toPropertySummary(ticket.property).displayName) });
};

const respondOne = async (client, ticket, user) => {
  const [withDocuments] = await withAttachments(client, TICKET_RESOURCE, [ticket]);
  return toTicketResponse(withDocuments, user);
};

// 볼 수 있는 범위: 이 티켓을 처리하는 소유자(소유가 끝난 뒤에도 본인 것), 요청자, 운영자.
// 다음 소유자에게는 넘어가지 않는다(완료 요약만 하우스 로그로 넘어간다).
// 목록에서 지운 내 소유 관계(removedAt, 하우스 로그 H-41)의 요청은 빼고, 임차인 요청자에게는 그대로 보인다.
export const toVisibleTicketWhere = (user) =>
  user.role === 'ADMIN'
    ? {}
    : {
        OR: [
          { ownership: { userId: user.id, removedAt: null } },
          { requesterId: user.id, NOT: { ownership: { userId: user.id, removedAt: { not: null } } } },
        ],
      };

const isVerifiedNow = (ownership, now) => computeOwnershipVerificationStatus(ownership, now) === 'VERIFIED';

// 진행 중 계약이 있으면 그 계약, 없으면 가장 먼저 시작하는 예정 계약.
const pickInProgressFirst = (contracts, todayKST) =>
  contracts.find((item) => computeContractStatus(item, todayKST) !== 'UPCOMING') ?? contracts[0];

// 계약의 소유 관계를 잠가 { ownership, contractId }로 돌려준다.
// 잠금을 기다리는 사이 소유가 끝났거나 계약이 해지됐을 수 있다.
const lockContractTarget = async (tx, contract) => {
  const ownership = await lockOwnershipRow(tx, contract.ownershipId);
  const stillOpen = await tx.contract.findFirst({ where: { id: contract.id, terminatedOn: null }, select: { id: true } });
  if (!ownership || ownership.endedAt || !stillOpen) throwPropertyNotFound();
  return { ownership, contractId: contract.id };
};

// #301 그 호실의 인증된 소유자(공동 소유·소유권 이전으로 여러 명일 수 있다). 시작 전·진행 중 계약을 등록한 사람이 먼저,
// 없으면 먼저 인증한 사람. 없으면 null.
const findVerifiedPropertyOwner = async (tx, propertyId, now, todayKST) => {
  const owners = await tx.ownership.findMany({
    where: { propertyId, endedAt: null, verificationStatus: 'VERIFIED' },
    select: { id: true, verifiedAt: true, verificationStatus: true, verificationExpiresAt: true },
    orderBy: [{ verifiedAt: 'asc' }, { id: 'asc' }],
  });
  const verified = owners.filter((owner) => isVerifiedNow(owner, now));
  if (verified.length === 0) return null;
  const withContract = await tx.contract.findFirst({
    where: {
      ownershipId: { in: verified.map((owner) => owner.id) },
      terminatedOn: null,
      endDate: { gte: new Date(`${todayKST}T00:00:00Z`) },
    },
    select: { ownershipId: true },
  });
  return withContract?.ownershipId ?? verified[0].id;
};

// 임대인: 이 호실의 내 활성 소유 관계. 임차인: 이 호실의 시작 전·진행 중 계약(소유 관계가 활성인 것).
// 찾은 소유 관계를 잠가서 { ownership, contractId }로 돌려준다. 없으면 404로 호실을 숨긴다.
// 임차인 요청을 받을 사람(#301, 호실당 인증자가 여러 명이 되면서):
//   1) 연결된 계약 중 임대인이 지금 인증된 계약이 있으면 그 임대인(계약 연결)
//   2) 없으면 그 호실의 인증된 소유자(계약 연결 없음 — 그 소유자는 이 임차인의 계약을 볼 수 없다)
//   3) 인증된 소유자가 아무도 없으면 계약의 임대인(지금과 같다)
// 소유 관계가 끝난 계약으로는 요청할 수 없다(#295, 임차인 화면도 요청할 수 있는 집에서 뺀다).
const lockRequestTarget = async (tx, user, propertyId) => {
  if (user.role === 'LANDLORD') {
    const active = await tx.ownership.findFirst({ where: { userId: user.id, propertyId, endedAt: null }, select: { id: true } });
    if (!active) throwPropertyNotFound();
    const ownership = await lockOwnershipRow(tx, active.id);
    if (!ownership || ownership.endedAt) throwPropertyNotFound();
    return { ownership, contractId: null };
  }

  const todayKST = getTodayKST();
  const now = getNow();
  const contracts = await tx.contract.findMany({
    where: { tenantId: user.id, terminatedOn: null, ownership: { propertyId, endedAt: null } },
    select: {
      id: true,
      ownershipId: true,
      startDate: true,
      endDate: true,
      terminatedOn: true,
      ownership: { select: { verificationStatus: true, verificationExpiresAt: true } },
    },
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });
  const requestable = contracts.filter((contract) =>
    TICKET_REQUESTABLE_CONTRACT_STATUSES.includes(computeContractStatus(contract, todayKST)),
  );
  if (requestable.length === 0) throwPropertyNotFound();

  const withVerifiedLandlord = requestable.filter((contract) => isVerifiedNow(contract.ownership, now));
  if (withVerifiedLandlord.length > 0) return lockContractTarget(tx, pickInProgressFirst(withVerifiedLandlord, todayKST));

  const ownerId = await findVerifiedPropertyOwner(tx, propertyId, now, todayKST);
  if (ownerId) {
    const ownership = await lockOwnershipRow(tx, ownerId);
    if (!ownership || ownership.endedAt) throwPropertyNotFound();
    return { ownership, contractId: null };
  }

  return lockContractTarget(tx, pickInProgressFirst(requestable, todayKST));
};

// POST /tickets — 사진은 먼저 미연결 문서로 올리고(POST /documents) 그 id를 attachmentDocumentIds로 넘긴다.
// occurredOn(생긴 날)은 임대인이 직접 등록할 때만 받는다.
export const createTicket = async (user, { propertyId, attachmentDocumentIds = [], occurredOn = null, ...input }) => {
  if (occurredOn && user.role !== 'LANDLORD') {
    throw new AppError('VALIDATION_ERROR', 400, '생긴 날은 임대인만 적을 수 있습니다.', [
      { field: 'occurredOn', reason: 'OCCURRED_ON_LANDLORD_ONLY: 임대인만 보낼 수 있습니다.' },
    ]);
  }
  const created = await prisma.$transaction(async (tx) => {
    const { ownership, contractId } = await lockRequestTarget(tx, user, propertyId);
    const ticket = await tx.ticket.create({
      data: { ...input, occurredOn: occurredOn ? toDbDate(occurredOn) : null, propertyId, ownershipId: ownership.id, contractId, requesterId: user.id },
      include: TICKET_INCLUDE,
    });
    await attachDocumentsInTx(tx, user, {
      resourceType: TICKET_RESOURCE,
      resourceId: ticket.id,
      documentIds: attachmentDocumentIds,
      now: getNow(),
    });
    // 임차인이 만들면 그 소유 관계 사용자(임대인)에게. 임대인이 직접 등록하면 받는 사람이 없다.
    await notifyTicketEvent(tx, ticket, user, 'CREATED');
    // 계약 대화방에 '수리 요청 접수' 카드(#284). 임대인이 직접 등록한 요청은 계약이 없어 남기지 않는다.
    await postTicketCard(tx, ticket, user);
    return ticket;
  });
  return respondOne(prisma, created, user);
};

const buildFilters = ({ propertyId, statuses, categories, rooms }) => ({
  AND: [
    {
      ...(propertyId ? { propertyId } : {}),
      ...(statuses.length > 0 ? { status: { in: statuses } } : {}),
      ...(categories.length > 0 ? { category: { in: categories } } : {}),
    },
    toRoomWhere(rooms),
  ],
});

// GET /tickets — 볼 수 있는 것만. 최근 요청 순(sortDirection).
export const findTickets = async (user, { page, size, sortDirection, ...filters }) => {
  const where = { AND: [toVisibleTicketWhere(user), buildFilters(filters)] };
  const [total, rows] = await Promise.all([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      include: TICKET_INCLUDE,
      orderBy: [{ createdAt: sortDirection }, { id: 'asc' }],
      skip: (page - 1) * size,
      take: size,
    }),
  ]);
  const tickets = await withAttachments(prisma, TICKET_RESOURCE, rows);
  return {
    items: tickets.map((ticket) => toTicketResponse(ticket, user)),
    meta: { page, size, total, hasNext: page * size < total },
  };
};

// GET /tickets/:ticketId — 볼 수 없으면 null(컨트롤러가 404).
export const findTicketForUser = async (user, ticketId) => {
  const ticket = await prisma.ticket.findFirst({
    where: { AND: [{ id: ticketId }, toVisibleTicketWhere(user)] },
    include: TICKET_INCLUDE,
  });
  return ticket ? respondOne(prisma, ticket, user) : null;
};

// 티켓을 볼 수 있는지(문서 조회 권한). 목록·상세와 같은 범위다.
export const canViewTicket = async (user, ticketId) => {
  const ticket = await prisma.ticket.findFirst({
    where: { AND: [{ id: ticketId }, toVisibleTicketWhere(user)] },
    select: { id: true },
  });
  return Boolean(ticket);
};

// 쓰기 공통: 티켓을 찾고 그 소유 관계를 잠근 뒤 다시 읽는다. 처리 소유자도 요청자도 아니면 404로 숨긴다.
const lockTicket = async (tx, user, ticketId) => {
  const found = await tx.ticket.findUnique({ where: { id: ticketId }, select: { ownershipId: true } });
  if (!found) throwTicketNotFound();
  await lockOwnershipRow(tx, found.ownershipId);
  const ticket = await tx.ticket.findUnique({ where: { id: ticketId }, include: TICKET_INCLUDE });
  const actor = resolveTicketActor(ticket, user);
  if (!actor.isOwner && !actor.isRequester) throwTicketNotFound();
  return { ticket, actor };
};

// 문서를 붙이거나 지울 수 있는 티켓을 잠가서 돌려준다(documents/resourcePolicies.js).
// 활성 소유자는 끝나기 전까지, 요청자는 접수(OPEN) 상태일 때만 사진을 더하고 뺄 수 있다.
export const lockWritableTicket = async (tx, user, ticketId) => {
  const { ticket, actor } = await lockTicket(tx, user, ticketId);
  if (isTicketEnded(ticket.status)) throwTicketReadOnly('완료되거나 취소된 요청은 바꿀 수 없습니다.');
  if (!actor.isActiveOwner && !(actor.isRequester && ticket.status === 'OPEN')) {
    throwTicketReadOnly('처리가 시작된 요청은 사진을 바꿀 수 없습니다.');
  }
  return ticket;
};

// DONE이 되면 하우스 로그에 요약을 남긴다. 소유 관계가 인증 상태면 호실 이력(다음 소유자에게 넘어감), 아니면 나만 보기.
// 다음 소유자에게 넘어갈 수 있으므로 임차인이 쓴 제목·설명·이름은 넣지 않는다. 제목은 방·유형으로 만든 중립 문구, 처리 내용·수리 비용만 남긴다.
// completedOn·logTitle·completionDocumentIds는 완료 팝업에서 임대인이 고른 값(없으면 오늘·자동 제목·첨부 없음).
const appendTicketSummary = (tx, ticket, { completedOn, logTitle, completionDocumentIds, user }) =>
  appendPropertyHistory({
    propertyId: ticket.propertyId,
    ownershipId: ticket.ownershipId,
    type: 'TICKET_SUMMARY',
    title: logTitle ?? buildTicketSummaryTitle(ticket),
    content: ticket.resolutionNote ?? null,
    occurredOn: completedOn ?? getTodayKST(),
    cost: ticket.cost ?? null,
    room: ticket.room ?? null,
    source: { feature: 'platform', resourceType: TICKET_RESOURCE, resourceId: ticket.id },
    attachmentDocumentIds: completionDocumentIds ?? [],
    uploader: user,
    client: tx,
  });

// PATCH /tickets/:ticketId — data는 컨트롤러가 검증한 값(보낸 칸만).
// 요청자: title·description(OPEN일 때만), status → CANCELED. 활성 소유자: status·resolutionNote·cost.
// room: 요청자는 OPEN일 때, 활성 소유자는 끝나기 전까지.
export const updateTicket = async (user, ticketId, { status, completedOn, logTitle, completionDocumentIds, ...fields }, req) => {
  const updated = await prisma.$transaction(async (tx) => {
    const { ticket, actor } = await lockTicket(tx, user, ticketId);
    if (isTicketEnded(ticket.status)) throwTicketReadOnly('완료되거나 취소된 요청은 바꿀 수 없습니다.');

    const forbidden = findForbiddenTicketFields(ticket, actor, Object.keys(fields));
    if (forbidden.length > 0) {
      throw new AppError('TICKET_READ_ONLY', 422, '지금 바꿀 수 없는 항목이 있습니다.', forbidden.map((field) => ({ field, reason: '바꿀 수 없습니다.' })));
    }

    const statusChanged = status !== undefined && status !== ticket.status;
    if (statusChanged) {
      const result = checkTicketTransition(ticket.status, status, actor);
      if (result === 'INVALID_TRANSITION') {
        throwInvalidTransition(`${STATUS_LABELS[ticket.status]} 상태에서 ${STATUS_LABELS[status]}(으)로 바꿀 수 없습니다.`);
      }
      if (result === 'FORBIDDEN') throwInvalidTransition('요청한 분은 취소만 할 수 있습니다.');
    }

    const now = getNow();
    let row = await tx.ticket.update({
      where: { id: ticket.id },
      data: { ...fields, ...(statusChanged ? { status } : {}), ...(statusChanged && isTicketEnded(status) ? { closedAt: now } : {}) },
      include: TICKET_INCLUDE,
    });

    if (statusChanged && status === 'DONE') {
      const log = await appendTicketSummary(tx, row, { completedOn, logTitle, completionDocumentIds, user });
      row = await tx.ticket.update({ where: { id: row.id }, data: { logId: log.id }, include: TICKET_INCLUDE });
    }
    if (statusChanged) {
      await audit.record({
        actor: user,
        action: 'TICKET_STATUS_CHANGED',
        resourceType: 'TICKET',
        resourceId: row.id,
        summary: `요청 상태 변경: ${STATUS_LABELS[ticket.status]} → ${STATUS_LABELS[status]}`,
        before: { status: ticket.status },
        after: { status },
        req,
        client: tx,
      });
      // 소유자가 바꾸면 요청자에게, 요청자가 취소하면 소유 관계 사용자에게.
      await notifyTicketEvent(tx, row, user, 'STATUS_CHANGED');
      // 계약 대화방에 바뀐 상태 카드(처리 중·완료·취소, #284).
      await postTicketCard(tx, row, user);
    }
    return row;
  });
  return respondOne(prisma, updated, user);
};
