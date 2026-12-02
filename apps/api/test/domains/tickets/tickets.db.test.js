// 티켓 서비스(실제 로컬 Postgres). RUN_DB_TESTS=1일 때만 돈다(test/helpers/dbTest.js).
import { createDbFixture, dbTestSkip } from '../../helpers/dbTest.js';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, describe, test } from 'node:test';
import { formatDateKST, getTodayKST } from '../../../src/platform/dateUtils.js';
import { prisma } from '../../../src/platform/prismaClient.js';
import {
  canViewTicket,
  createTicket,
  findTicketForUser,
  findTickets,
  lockWritableTicket,
  updateTicket,
} from '../../../src/domains/tickets/service.js';

const TODAY = getTodayKST();
const shift = (days) => {
  const date = new Date(`${TODAY}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date;
};
const FUTURE_EXPIRY = new Date(Date.now() + 86400000 * 365);
const LIST_DEFAULTS = { propertyId: null, statuses: [], categories: [], sortDirection: 'desc', page: 1, size: 20 };
const input = (propertyId, overrides = {}) => ({
  propertyId,
  category: 'REPAIR',
  title: '보일러 누수',
  description: '보일러 아래로 물이 떨어져요',
  ...overrides,
});

const rejectsWith = async (promise, code) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.code, code);
    return true;
  });
};

describe('티켓 서비스', { skip: dbTestSkip }, () => {
  const fixture = createDbFixture();
  const testUserIds = [];
  const createUser = async (role) => {
    const user = await fixture.createUser(role);
    testUserIds.push(user.id);
    return user;
  };
  after(async () => {
    await prisma.auditLog.deleteMany({ where: { resourceType: 'TICKET', actorId: { in: testUserIds } } });
    const uploads = await prisma.upload.findMany({ where: { userId: { in: testUserIds } }, select: { id: true } });
    await prisma.document.deleteMany({ where: { uploadId: { in: uploads.map((upload) => upload.id) } } });
    await prisma.upload.deleteMany({ where: { userId: { in: testUserIds } } });
    await fixture.cleanup();
  });

  let unitSeq = 0;
  const createProperty = async () => {
    const complex = await fixture.createComplex();
    unitSeq += 1;
    return prisma.property.create({ data: { complexId: complex.id, buildingNo: '101', unitNo: `${3000 + unitSeq}` } });
  };
  const own = (user, property, data = {}) => prisma.ownership.create({ data: { propertyId: property.id, userId: user.id, ...data } });
  const lease = (ownership, tenant, { start = -30, end = 300, terminatedOn = null } = {}) =>
    prisma.contract.create({
      data: {
        ownershipId: ownership.id,
        tenantId: tenant.id,
        tenantName: '김임차',
        tenantPhone: '01000000000',
        leaseType: 'MONTHLY',
        deposit: 10000000n,
        monthlyRent: 500000n,
        startDate: shift(start),
        endDate: shift(end),
        terminatedOn,
      },
    });

  // 임대인·임차인·진행 중 계약이 있는 호실
  const setup = async ({ verified = false } = {}) => {
    const landlord = await createUser('LANDLORD');
    const tenant = await createUser('TENANT');
    const property = await createProperty();
    const ownership = await own(landlord, property, verified ? { verificationStatus: 'VERIFIED', verificationExpiresAt: FUTURE_EXPIRY } : {});
    const contract = await lease(ownership, tenant);
    return { landlord, tenant, property, ownership, contract };
  };

  test('임차인 요청 → 계약·소유 관계에 연결, 응답 모양', async () => {
    const { landlord, tenant, property, ownership, contract } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    assert.equal(ticket.status, 'OPEN');
    assert.equal(ticket.contractId, contract.id);
    assert.equal(ticket.property.id, property.id);
    assert.equal(ticket.requester.id, tenant.id);
    assert.equal(ticket.cost, null);
    assert.equal(ticket.historyLogId, null);
    assert.deepEqual(ticket.attachments, []);
    assert.equal(ticket.isReadOnly, false);
    const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
    assert.equal(row.ownershipId, ownership.id);
    assert.equal((await findTicketForUser(landlord, ticket.id)).id, ticket.id);
  });

  test('임대인 요청 → 본인 활성 소유 관계, contractId null', async () => {
    const { landlord, property } = await setup();
    const ticket = await createTicket(landlord, input(property.id, { category: 'INSPECTION' }));
    assert.equal(ticket.contractId, null);
    assert.equal(ticket.requester.id, landlord.id);
  });

  test('계약이 없거나 끝난 임차인, 남의 호실 임대인은 404 PROPERTY_NOT_FOUND', async () => {
    const { property, ownership } = await setup();
    const stranger = await createUser('TENANT');
    await rejectsWith(createTicket(stranger, input(property.id)), 'PROPERTY_NOT_FOUND');
    const expired = await createUser('TENANT');
    await lease(ownership, expired, { start: -400, end: -40 });
    await rejectsWith(createTicket(expired, input(property.id)), 'PROPERTY_NOT_FOUND');
    const terminated = await createUser('TENANT');
    await lease(ownership, terminated, { terminatedOn: shift(-1) });
    await rejectsWith(createTicket(terminated, input(property.id)), 'PROPERTY_NOT_FOUND');
    const otherLandlord = await createUser('LANDLORD');
    await rejectsWith(createTicket(otherLandlord, input(property.id)), 'PROPERTY_NOT_FOUND');
  });

  test('시작 전 계약의 임차인도 요청할 수 있다', async () => {
    const { property, ownership } = await setup();
    const upcoming = await createUser('TENANT');
    const contract = await lease(ownership, upcoming, { start: 400, end: 700 });
    const ticket = await createTicket(upcoming, input(property.id));
    assert.equal(ticket.contractId, contract.id);
  });

  test('보는 범위: 처리 소유자·요청자·운영자만, 다른 사람은 404', async () => {
    const { landlord, tenant, property } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    const stranger = await createUser('LANDLORD');
    const admin = await createUser('ADMIN');
    assert.equal(await findTicketForUser(stranger, ticket.id), null);
    assert.equal(await canViewTicket(stranger, ticket.id), false);
    assert.equal((await findTicketForUser(admin, ticket.id)).id, ticket.id);
    assert.equal(await canViewTicket(landlord, ticket.id), true);
    assert.equal((await findTickets(stranger, LIST_DEFAULTS)).meta.total, 0);
    await rejectsWith(updateTicket(stranger, ticket.id, { status: 'CANCELED' }), 'TICKET_NOT_FOUND');
  });

  test('목록 필터: 상태 여러 개, 호실', async () => {
    const { landlord, tenant, property } = await setup();
    const first = await createTicket(tenant, input(property.id));
    const second = await createTicket(tenant, input(property.id, { title: '욕실 실리콘' }));
    await updateTicket(landlord, second.id, { status: 'IN_PROGRESS' });
    const open = await findTickets(landlord, { ...LIST_DEFAULTS, propertyId: property.id, statuses: ['OPEN'] });
    assert.deepEqual(open.items.map((item) => item.id), [first.id]);
    const active = await findTickets(tenant, { ...LIST_DEFAULTS, propertyId: property.id, statuses: ['OPEN', 'IN_PROGRESS'] });
    assert.equal(active.meta.total, 2);
    assert.equal(active.items[0].id, second.id);
  });

  test('처리 시작 → 완료: 비용은 임대인에게만, 요약 하우스 로그 생성, 감사 로그', async () => {
    const { landlord, tenant, property, ownership } = await setup({ verified: true });
    const ticket = await createTicket(tenant, input(property.id));
    const started = await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    assert.equal(started.status, 'IN_PROGRESS');
    const done = await updateTicket(landlord, ticket.id, { status: 'DONE', resolutionNote: '배관 교체', cost: 120000n });
    assert.equal(done.status, 'DONE');
    assert.equal(done.cost, 120000);
    assert.equal(done.isReadOnly, true);
    assert.ok(done.closedAt);
    assert.ok(done.historyLogId);

    const log = await prisma.propertyLog.findUnique({ where: { id: done.historyLogId } });
    assert.equal(log.type, 'TICKET_SUMMARY');
    assert.equal(log.scope, 'PROPERTY_HISTORY');
    assert.equal(log.ownershipId, ownership.id);
    assert.equal(log.authorId, null);
    // 제목은 임차인이 쓴 요청 제목('보일러 누수')이 아니라 방·유형으로 만든 중립 문구
    assert.equal(log.title, '수리 완료');
    assert.equal(log.content, '배관 교체');
    assert.equal(log.cost, 120000n);
    assert.equal(log.sourceResourceType, 'TICKET');
    // 임차인이 쓴 설명은 넘어가지 않는다
    assert.equal(log.content.includes('물이 떨어져요'), false);

    assert.equal((await findTicketForUser(tenant, ticket.id)).cost, null);
    const audits = await prisma.auditLog.count({ where: { resourceType: 'TICKET', resourceId: ticket.id, action: 'TICKET_STATUS_CHANGED' } });
    assert.equal(audits, 2);
  });

  test('알림: 임차인 요청 → 임대인, 소유자 상태 변경 → 임차인, 임차인 취소 → 임대인', async () => {
    const { landlord, tenant, property } = await setup();
    const ticket = await createTicket(tenant, input(property.id, { room: 'KITCHEN' }));
    const toLandlord = await prisma.notification.findMany({ where: { userId: landlord.id, resourceId: ticket.id } });
    assert.equal(toLandlord.length, 1);
    assert.equal(toLandlord[0].type, 'TICKET_CREATED');
    assert.equal(toLandlord[0].link, `/tickets/${ticket.id}`);
    assert.equal(toLandlord[0].resourceType, 'TICKET');
    assert.ok(toLandlord[0].body.includes('주방'));
    assert.ok(toLandlord[0].body.includes('보일러 누수'));
    // 요청자 이름·연락처·계약 금액은 넣지 않는다
    for (const secret of ['김임차', '01000000000', '500000']) assert.equal(toLandlord[0].body.includes(secret), false, secret);
    // 요청한 임차인 본인에게는 없음
    assert.equal(await prisma.notification.count({ where: { userId: tenant.id, resourceId: ticket.id } }), 0);

    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    await updateTicket(landlord, ticket.id, { status: 'DONE', resolutionNote: '배관 교체', cost: 90000n });
    const toTenant = await prisma.notification.findMany({ where: { userId: tenant.id, resourceId: ticket.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(toTenant.map((row) => row.title), ['수리 요청 처리가 시작됐어요', '수리 요청이 완료됐어요']);
    assert.ok(toTenant.every((row) => row.type === 'TICKET_STATUS_CHANGED' && !row.body.includes('90000')));
    // 임대인 본인이 바꾼 상태 변경은 임대인에게 가지 않는다(생성 알림 1건 그대로)
    assert.equal(await prisma.notification.count({ where: { userId: landlord.id, resourceId: ticket.id } }), 1);

    const second = await createTicket(tenant, input(property.id));
    await updateTicket(tenant, second.id, { status: 'CANCELED' });
    const canceled = await prisma.notification.findMany({ where: { userId: landlord.id, resourceId: second.id }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(canceled.map((row) => row.type), ['TICKET_CREATED', 'TICKET_STATUS_CHANGED']);
    assert.equal(canceled[1].title, '수리 요청이 취소됐어요');
  });

  test('알림 없음: 임대인 직접 등록·제목/방만 수정, 받는 사람이 끈 type, 첨부 실패로 롤백', async () => {
    const { landlord, tenant, property } = await setup();
    // 임대인이 직접 등록하면 연결된 임차인에게도 보내지 않는다
    const own = await createTicket(landlord, input(property.id));
    await updateTicket(landlord, own.id, { status: 'DONE' });
    assert.equal(await prisma.notification.count({ where: { resourceId: own.id } }), 0);

    // 제목·방만 바꾸면 없음
    const ticket = await createTicket(tenant, input(property.id));
    await updateTicket(tenant, ticket.id, { title: '보일러 누수(수정)', room: 'BOILER_ROOM' });
    await updateTicket(landlord, ticket.id, { room: 'UTILITY' });
    assert.equal(await prisma.notification.count({ where: { resourceId: ticket.id, type: 'TICKET_STATUS_CHANGED' } }), 0);

    // 받는 사람이 그 type을 끄면 만들지 않는다(계약 7장 mutedTypes)
    await prisma.notificationPreference.create({ data: { userId: landlord.id, mutedTypes: ['TICKET_CREATED'] } });
    const muted = await createTicket(tenant, input(property.id));
    assert.equal(await prisma.notification.count({ where: { resourceId: muted.id } }), 0);

    // 첨부가 없는 문서라 요청이 롤백되면 알림도 없다
    const before = await prisma.notification.count({ where: { userId: landlord.id } });
    await rejectsWith(
      createTicket(tenant, input(property.id, { attachmentDocumentIds: ['00000000-0000-4000-8000-000000000000'] })),
      'DOCUMENT_NOT_FOUND',
    );
    assert.equal(await prisma.notification.count({ where: { userId: landlord.id } }), before);
  });

  test('완료 요약 제목: 방·유형 중립 문구(요청 제목 아님)', async () => {
    const { landlord, tenant, property } = await setup();
    const kitchen = await createTicket(tenant, input(property.id, { room: 'KITCHEN', title: '임차인이 쓴 제목' }));
    const doneKitchen = await updateTicket(landlord, kitchen.id, { status: 'DONE' });
    assert.equal((await prisma.propertyLog.findUnique({ where: { id: doneKitchen.historyLogId } })).title, '주방 수리 완료');
    const other = await createTicket(tenant, input(property.id, { category: 'OTHER', room: 'BATHROOM' }));
    // 완료와 함께 방을 바꾸면 바뀐 방으로
    const doneOther = await updateTicket(landlord, other.id, { status: 'DONE', room: 'LIVING' });
    assert.equal((await prisma.propertyLog.findUnique({ where: { id: doneOther.historyLogId } })).title, '거실 요청 처리 완료');
  });

  test('인증 안 된 소유 관계의 완료 요약은 나만 보기', async () => {
    const { landlord, tenant, property } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    const done = await updateTicket(landlord, ticket.id, { status: 'DONE' });
    const log = await prisma.propertyLog.findUnique({ where: { id: done.historyLogId } });
    assert.equal(log.scope, 'PRIVATE');
  });

  test('요청자: OPEN일 때 제목 수정·취소 가능, 처리 상태·비용은 못 바꾼다', async () => {
    const { landlord, tenant, property } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    const edited = await updateTicket(tenant, ticket.id, { title: '보일러 누수 (사진 추가)' });
    assert.equal(edited.title, '보일러 누수 (사진 추가)');
    await rejectsWith(updateTicket(tenant, ticket.id, { status: 'IN_PROGRESS' }), 'TICKET_INVALID_TRANSITION');
    await rejectsWith(updateTicket(tenant, ticket.id, { cost: 1000n }), 'TICKET_READ_ONLY');
    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    await rejectsWith(updateTicket(tenant, ticket.id, { description: '바꿈' }), 'TICKET_READ_ONLY');
    const canceled = await updateTicket(tenant, ticket.id, { status: 'CANCELED' });
    assert.equal(canceled.status, 'CANCELED');
    assert.equal(canceled.historyLogId, null);
  });

  test('끝 상태·잘못된 전이·소유가 끝난 소유자', async () => {
    const { landlord, tenant, property, ownership } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    await rejectsWith(updateTicket(landlord, ticket.id, { title: '임대인이 고침' }), 'TICKET_READ_ONLY');
    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    await rejectsWith(updateTicket(landlord, ticket.id, { status: 'OPEN' }), 'TICKET_INVALID_TRANSITION');

    const second = await createTicket(tenant, input(property.id));
    await prisma.ownership.update({ where: { id: ownership.id }, data: { endedAt: new Date(), endReason: 'SELF_ENDED' } });
    await rejectsWith(updateTicket(landlord, second.id, { status: 'DONE' }), 'TICKET_INVALID_TRANSITION');
    await rejectsWith(updateTicket(landlord, second.id, { cost: 1n }), 'TICKET_READ_ONLY');
    // 소유가 끝나도 본인 티켓은 읽기 전용으로 본다
    assert.equal((await findTicketForUser(landlord, second.id)).isReadOnly, true);

    await updateTicket(tenant, second.id, { status: 'CANCELED' });
    await rejectsWith(updateTicket(tenant, second.id, { status: 'CANCELED' }), 'TICKET_READ_ONLY');
  });

  test('첨부 잠금: 요청자는 OPEN일 때만, 끝난 티켓은 아무도', async () => {
    const { landlord, tenant, property } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    await prisma.$transaction((tx) => lockWritableTicket(tx, tenant, ticket.id));
    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    await rejectsWith(prisma.$transaction((tx) => lockWritableTicket(tx, tenant, ticket.id)), 'TICKET_READ_ONLY');
    await prisma.$transaction((tx) => lockWritableTicket(tx, landlord, ticket.id));
    await updateTicket(landlord, ticket.id, { status: 'DONE' });
    await rejectsWith(prisma.$transaction((tx) => lockWritableTicket(tx, landlord, ticket.id)), 'TICKET_READ_ONLY');
  });

  // #284 수리 요청 카드: 계약 대화방에 남는 카드 메시지(kind TICKET_EVENT)
  const contractThreadOf = (contract) =>
    prisma.thread.findUnique({
      where: { contextType_contextId: { contextType: 'CONTRACT', contextId: contract.id } },
      include: { participants: true },
    });
  const cardsOf = (threadId) =>
    prisma.threadMessage.findMany({ where: { threadId, kind: 'TICKET_EVENT' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });

  test('카드: 임차인 요청 → 계약 대화방(없으면 생성)에 접수 카드, 상태가 바뀔 때마다 카드', async () => {
    const { landlord, tenant, property, contract } = await setup();
    assert.equal(await contractThreadOf(contract), null);

    const ticket = await createTicket(tenant, input(property.id));
    const thread = await contractThreadOf(contract);
    assert.deepEqual(thread.participants.map((participant) => participant.userId).sort(), [landlord.id, tenant.id].sort());
    assert.notEqual(thread.lastMessageAt, null);

    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    await updateTicket(landlord, ticket.id, { status: 'DONE', resolutionNote: '배관 교체' });

    const cards = await cardsOf(thread.id);
    assert.deepEqual(
      cards.map((card) => [card.ticketStatus, card.senderId, card.ticketId, card.body]),
      [
        ['OPEN', tenant.id, ticket.id, '수리 요청 접수: 보일러 누수'],
        ['IN_PROGRESS', landlord.id, ticket.id, '수리 처리 중: 보일러 누수'],
        ['DONE', landlord.id, ticket.id, '수리 완료: 보일러 누수'],
      ],
    );
    // 마지막 메시지 시각이 마지막 카드 시각으로 옮겨진다(대화 목록 정렬)
    assert.equal((await contractThreadOf(contract)).lastMessageAt.getTime(), cards.at(-1).createdAt.getTime());
  });

  test('카드: 이미 있는 계약 대화방을 쓰고, 요청이 여러 개여도 방은 하나, 임차인 취소도 카드', async () => {
    const { landlord, tenant, property, contract } = await setup();
    const existing = await prisma.thread.create({
      data: { contextType: 'CONTRACT', contextId: contract.id, participants: { create: [{ userId: landlord.id }, { userId: tenant.id }] } },
    });

    const boiler = await createTicket(tenant, input(property.id));
    const bath = await createTicket(tenant, input(property.id, { title: '욕실 누수' }));
    await updateTicket(tenant, bath.id, { status: 'CANCELED' });

    assert.equal(await prisma.thread.count({ where: { contextType: 'CONTRACT', contextId: contract.id } }), 1);
    const cards = await cardsOf(existing.id);
    assert.deepEqual(
      cards.map((card) => [card.ticketId, card.ticketStatus, card.senderId]),
      [
        [boiler.id, 'OPEN', tenant.id],
        [bath.id, 'OPEN', tenant.id],
        [bath.id, 'CANCELED', tenant.id],
      ],
    );
  });

  test('카드 없음: 임대인 직접 등록(계약 없음), 상태가 아닌 칸만 수정', async () => {
    const { landlord, tenant, property, contract } = await setup();
    const own = await createTicket(landlord, input(property.id, { category: 'INSPECTION' }));
    await updateTicket(landlord, own.id, { status: 'IN_PROGRESS' });
    assert.equal(await prisma.threadMessage.count({ where: { ticketId: own.id } }), 0);
    assert.equal(await contractThreadOf(contract), null);

    const ticket = await createTicket(tenant, input(property.id));
    await updateTicket(tenant, ticket.id, { title: '보일러 누수(수정)' });
    await updateTicket(landlord, ticket.id, { room: 'UTILITY' });
    assert.equal(await prisma.threadMessage.count({ where: { ticketId: ticket.id } }), 1);
  });

  test('카드는 보낸 사람의 읽은 위치를 옮기지 않는다(안 본 상대 메시지가 읽음이 되지 않게)', async () => {
    const { landlord, tenant, property, contract } = await setup();
    const ticket = await createTicket(tenant, input(property.id));
    const thread = await contractThreadOf(contract);
    // 임차인이 글을 보낸 뒤, 임대인이 대화방을 열지 않고 요청 화면에서 처리를 시작한다.
    await prisma.threadMessage.create({ data: { threadId: thread.id, senderId: tenant.id, body: '언제 오시나요?' } });
    await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
    const participant = await prisma.threadParticipant.findUnique({ where: { threadId_userId: { threadId: thread.id, userId: landlord.id } } });
    assert.equal(participant.lastReadMessageId, null);
  });

  test('카드도 요청 저장과 함께 롤백된다(첨부 실패)', async () => {
    const { tenant, property, contract } = await setup();
    await assert.rejects(createTicket(tenant, input(property.id, { attachmentDocumentIds: ['00000000-0000-4000-8000-000000000000'] })));
    assert.equal(await contractThreadOf(contract), null);
  });

  // #301 호실당 인증자가 여러 명(공동 소유·소유권 이전)일 때 임차인 요청을 받을 사람
  describe('요청을 받을 사람(#301)', () => {
    const VERIFIED = () => ({ verificationStatus: 'VERIFIED', verifiedAt: new Date(), verificationExpiresAt: FUTURE_EXPIRY });
    const UNVERIFIED = { verificationStatus: 'UNVERIFIED', unverifiedAt: new Date(), unverifiedReason: 'NOT_IN_LEDGER' };

    test('연결된 계약 중 임대인이 인증된 계약이 있으면 그 임대인에게 계약과 함께 간다', async () => {
      const tenant = await createUser('TENANT');
      const property = await createProperty();
      const seller = await own(await createUser('LANDLORD'), property, UNVERIFIED);
      await lease(seller, tenant, { start: -300 });
      const buyer = await own(await createUser('LANDLORD'), property, VERIFIED());
      const buyerContract = await lease(buyer, tenant, { start: -1 });

      const ticket = await createTicket(tenant, input(property.id));
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.ownershipId, buyer.id);
      assert.equal(row.contractId, buyerContract.id);
    });

    test('그런 계약이 없으면 그 호실의 인증된 소유자에게 계약 없이 간다(진행 중 계약을 등록한 사람 먼저)', async () => {
      const tenant = await createUser('TENANT');
      const property = await createProperty();
      const seller = await own(await createUser('LANDLORD'), property, UNVERIFIED);
      await lease(seller, tenant);
      const firstVerified = await own(await createUser('LANDLORD'), property, { ...VERIFIED(), verifiedAt: new Date(Date.now() - 86400000) });
      const withContract = await own(await createUser('LANDLORD'), property, VERIFIED());
      await lease(withContract, await createUser('TENANT'));

      const ticket = await createTicket(tenant, input(property.id));
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.ownershipId, withContract.id);
      assert.equal(row.contractId, null);
      assert.notEqual(row.ownershipId, firstVerified.id);
    });

    test('계약을 등록한 인증된 소유자가 없으면 먼저 인증한 사람에게 간다', async () => {
      const tenant = await createUser('TENANT');
      const property = await createProperty();
      const seller = await own(await createUser('LANDLORD'), property, UNVERIFIED);
      await lease(seller, tenant);
      const later = await own(await createUser('LANDLORD'), property, VERIFIED());
      const earlier = await own(await createUser('LANDLORD'), property, { ...VERIFIED(), verifiedAt: new Date(Date.now() - 86400000) });

      const ticket = await createTicket(tenant, input(property.id));
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.ownershipId, earlier.id);
      assert.notEqual(row.ownershipId, later.id);
    });

    test('인증된 소유자가 아무도 없으면 계약의 임대인에게, 소유 관계가 끝난 계약으로는 요청할 수 없다', async () => {
      const tenant = await createUser('TENANT');
      const property = await createProperty();
      const landlord = await own(await createUser('LANDLORD'), property, UNVERIFIED);
      const contract = await lease(landlord, tenant);
      const ticket = await createTicket(tenant, input(property.id));
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.ownershipId, landlord.id);
      assert.equal(row.contractId, contract.id);

      const endedProperty = await createProperty();
      const ended = await own(await createUser('LANDLORD'), endedProperty, { ...UNVERIFIED, endedAt: new Date(), endReason: 'UNVERIFIED_EXPIRED' });
      await lease(ended, tenant);
      await own(await createUser('LANDLORD'), endedProperty, VERIFIED());
      await rejectsWith(createTicket(tenant, input(endedProperty.id)), 'PROPERTY_NOT_FOUND');
    });
  });

  describe('완료 기록(#352)', () => {
    const insertUnattachedDocument = async (user, { type = 'PHOTO', mimeType = 'image/jpeg', fileName = '사진.jpg' } = {}) => {
      const upload = await prisma.upload.create({
        data: {
          userId: user.id,
          fileName,
          mimeType,
          sizeBytes: 10n,
          type,
          storagePath: `uploads/${randomUUID()}`,
          expiresAt: new Date(Date.now() + 86400000),
          completedAt: new Date(),
        },
      });
      return prisma.document.create({
        data: { uploadId: upload.id, uploaderId: user.id, type, storagePath: upload.storagePath, fileName, mimeType, sizeBytes: 10n },
      });
    };
    const toDate = (days) => shift(days).toISOString().slice(0, 10);
    const inProgress = async (landlord, tenant, property) => {
      const ticket = await createTicket(tenant, input(property.id));
      await updateTicket(landlord, ticket.id, { status: 'IN_PROGRESS' });
      return ticket;
    };

    test('임대인 POST occurredOn 저장, 임차인이 보내면 400 + 저장 안 됨', async () => {
      const { landlord, tenant, property } = await setup();
      const created = await createTicket(landlord, input(property.id, { occurredOn: toDate(-3) }));
      assert.equal(created.occurredOn, toDate(-3));
      assert.equal((await createTicket(landlord, input(property.id))).occurredOn, null);
      const before = await prisma.ticket.count({ where: { propertyId: property.id } });
      await rejectsWith(createTicket(tenant, input(property.id, { occurredOn: toDate(-3) })), 'VALIDATION_ERROR');
      assert.equal(await prisma.ticket.count({ where: { propertyId: property.id } }), before);
    });

    test('완료일: 과거·미래는 로그 occurredOn = completedOn, 생략하면 오늘', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      for (const days of [-40, 20]) {
        const ticket = await inProgress(landlord, tenant, property);
        const done = await updateTicket(landlord, ticket.id, { status: 'DONE', completedOn: toDate(days) });
        assert.equal(done.completedOn, toDate(days));
        const log = await prisma.propertyLog.findUnique({ where: { id: done.historyLogId } });
        assert.equal(log.occurredOn.toISOString().slice(0, 10), toDate(days));
      }
      const ticket = await inProgress(landlord, tenant, property);
      const done = await updateTicket(landlord, ticket.id, { status: 'DONE' });
      assert.equal(done.completedOn, TODAY);
      const log = await prisma.propertyLog.findUnique({ where: { id: done.historyLogId } });
      assert.equal(log.occurredOn.toISOString().slice(0, 10), TODAY);
    });

    test('제목: 생략하면 자동 제목, 보내면 그 제목', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      const first = await inProgress(landlord, tenant, property);
      const auto = await updateTicket(landlord, first.id, { status: 'DONE' });
      assert.equal((await prisma.propertyLog.findUnique({ where: { id: auto.historyLogId } })).title, '수리 완료');
      const second = await inProgress(landlord, tenant, property);
      const edited = await updateTicket(landlord, second.id, { status: 'DONE', logTitle: '보일러 배관 교체' });
      assert.equal((await prisma.propertyLog.findUnique({ where: { id: edited.historyLogId } })).title, '보일러 배관 교체');
    });

    test('첨부는 하우스 로그(MANAGEMENT_LOG)에 붙고 티켓 attachments에는 없다, 영수증 type 유지', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      const ticket = await inProgress(landlord, tenant, property);
      const photo = await insertUnattachedDocument(landlord);
      const receipt = await insertUnattachedDocument(landlord, { type: 'RECEIPT', mimeType: 'application/pdf', fileName: '영수증.pdf' });
      const done = await updateTicket(landlord, ticket.id, { status: 'DONE', completionDocumentIds: [photo.id, receipt.id] });
      assert.deepEqual(done.attachments, []);
      const attached = await prisma.document.findMany({ where: { resourceType: 'MANAGEMENT_LOG', resourceId: done.historyLogId } });
      assert.deepEqual(attached.map((document) => document.id).sort(), [photo.id, receipt.id].sort());
      assert.equal(attached.find((document) => document.id === receipt.id).type, 'RECEIPT');
    });

    test('남의 문서 = 404이고 티켓 상태·로그는 그대로(롤백)', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      const ticket = await inProgress(landlord, tenant, property);
      const stranger = await createUser('LANDLORD');
      const foreign = await insertUnattachedDocument(stranger);
      await rejectsWith(updateTicket(landlord, ticket.id, { status: 'DONE', completionDocumentIds: [foreign.id] }), 'DOCUMENT_NOT_FOUND');
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.status, 'IN_PROGRESS');
      assert.equal(row.logId, null);
      assert.equal(await prisma.propertyLog.count({ where: { sourceResourceId: ticket.id } }), 0);
    });

    test('첨부 11개 = 422 ATTACHMENT_LIMIT_EXCEEDED, 상태 롤백, 10개는 통과', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      const ticket = await inProgress(landlord, tenant, property);
      const documents = [];
      for (let index = 0; index < 11; index += 1) documents.push(await insertUnattachedDocument(landlord));
      const ids = documents.map((document) => document.id);
      await rejectsWith(updateTicket(landlord, ticket.id, { status: 'DONE', completionDocumentIds: ids }), 'ATTACHMENT_LIMIT_EXCEEDED');
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      assert.equal(row.status, 'IN_PROGRESS');
      assert.equal(row.closedAt, null);
      assert.equal(await prisma.document.count({ where: { id: { in: ids }, resourceType: null } }), 11);
      const done = await updateTicket(landlord, ticket.id, { status: 'DONE', completionDocumentIds: ids.slice(0, 10) });
      assert.equal(done.status, 'DONE');
      assert.equal(await prisma.document.count({ where: { resourceType: 'MANAGEMENT_LOG', resourceId: done.historyLogId } }), 10);
    });

    test('completedOn: 로그 날짜 수정은 따라가고, 로그가 지워지면 closedAt KST 날짜', async () => {
      const { landlord, tenant, property } = await setup({ verified: true });
      const ticket = await inProgress(landlord, tenant, property);
      const done = await updateTicket(landlord, ticket.id, { status: 'DONE', completedOn: toDate(-5) });
      await prisma.propertyLog.update({ where: { id: done.historyLogId }, data: { occurredOn: shift(-9) } });
      assert.equal((await findTicketForUser(landlord, ticket.id)).completedOn, toDate(-9));

      await prisma.ticket.update({ where: { id: ticket.id }, data: { logId: null } });
      await prisma.propertyLog.delete({ where: { id: done.historyLogId } });
      const row = await prisma.ticket.findUnique({ where: { id: ticket.id } });
      const after = await findTicketForUser(landlord, ticket.id);
      assert.equal(after.historyLogId, null);
      assert.equal(after.completedOn, formatDateKST(row.closedAt));
    });

    test('완료가 아닌 티켓은 completedOn이 null(취소 포함)', async () => {
      const { tenant, property } = await setup();
      const ticket = await createTicket(tenant, input(property.id));
      assert.equal(ticket.completedOn, null);
      const canceled = await updateTicket(tenant, ticket.id, { status: 'CANCELED' });
      assert.equal(canceled.completedOn, null);
    });
  });
});
