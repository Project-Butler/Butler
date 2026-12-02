// 하우스 로그 저장 경로와 시스템 기록용 공유 함수(계약 9장 appendPropertyHistory).
import { MAX_LOG_ATTACHMENTS } from '../domains/documents/fileRules.js';
import { AppError } from './AppError.js';
import { getNow } from './dateUtils.js';
import { attachDocumentsInTx, MANAGEMENT_LOG_RESOURCE } from './documentAttachments.js';
import { isOwnershipVerified } from './managementLogRules.js';
import { prisma } from './prismaClient.js';

export const toDbDate = (dateString) => new Date(`${dateString}T00:00:00Z`);

// 직접 작성(POST)과 시스템 기록이 같이 쓰는 삽입. client: prisma 또는 트랜잭션의 tx.
export const insertPropertyLog = (
  client,
  { propertyId, ownershipId, authorId = null, scope, keepPrivate = false, type, title, content = null, occurredOn, cost = null, room = null, source = {}, include },
) =>
  client.propertyLog.create({
    data: {
      propertyId,
      ownershipId,
      authorId,
      scope,
      keepPrivate,
      type,
      title,
      content,
      occurredOn: toDbDate(occurredOn),
      cost,
      room,
      sourceFeature: source.feature ?? 'platform',
      sourceResourceType: source.resourceType ?? null,
      sourceResourceId: source.resourceId ?? null,
    },
    include,
  });

// 시스템 기록(티켓 완료 요약, 수선비 계산기 등). 작성자 없음. 소유 관계가 인증 상태면 호실 이력, 아니면 나만 보기.
// 호출자 책임: title·content에 임차인 이름·연락처와 계약 금액을 넣지 않는다(다음 소유자에게 넘어갈 수 있다). 수리 비용은 넣는다.
// source: { feature, resourceType, resourceId }. 본 작업과 같은 트랜잭션에 넣을 때 client로 tx를 넘긴다.
// room: 방(위치) 태그, 선택(platform/roomRules.js).
// attachmentDocumentIds: 이 기록에 붙일 미연결 문서 id. uploader(그 문서를 올린 사용자)와 함께 넘기고, 같은 client(tx)로 붙인다.
// 개수 한도(MAX_LOG_ATTACHMENTS)는 여기서 한 번만 판정한다(422 ATTACHMENT_LIMIT_EXCEEDED). 올린 사람·형식·크기는 attachDocumentsInTx가 본다.
export const appendPropertyHistory = async ({
  propertyId,
  ownershipId,
  type,
  title,
  content,
  occurredOn,
  cost,
  room = null,
  source,
  attachmentDocumentIds = [],
  uploader = null,
  client = prisma,
}) => {
  if (!source?.feature) throw new TypeError('appendPropertyHistory: source.feature가 필요합니다.');
  if (attachmentDocumentIds.length > MAX_LOG_ATTACHMENTS) {
    throw new AppError('ATTACHMENT_LIMIT_EXCEEDED', 422, `하우스 로그에는 파일을 ${MAX_LOG_ATTACHMENTS}개까지 붙일 수 있습니다.`, [
      { field: 'completionDocumentIds', reason: `${MAX_LOG_ATTACHMENTS}개까지 붙일 수 있습니다.` },
    ]);
  }
  if (attachmentDocumentIds.length > 0 && !uploader) throw new TypeError('appendPropertyHistory: 첨부에는 uploader가 필요합니다.');

  const ownership = await client.ownership.findUnique({ where: { id: ownershipId } });
  const log = await insertPropertyLog(client, {
    propertyId,
    ownershipId,
    scope: isOwnershipVerified(ownership) ? 'PROPERTY_HISTORY' : 'PRIVATE',
    type,
    title,
    content,
    occurredOn,
    cost,
    room,
    source,
  });
  await attachDocumentsInTx(client, uploader, {
    resourceType: MANAGEMENT_LOG_RESOURCE,
    resourceId: log.id,
    documentIds: attachmentDocumentIds,
    now: getNow(),
  });
  return log;
};
