// 수리 요청 카드(#284). 임차인이 요청을 올리거나 요청 상태가 바뀌면 그 계약의 임대인·임차인 대화방(계약 대화방)에
// 카드 메시지(kind TICKET_EVENT, #282)를 남긴다. 대화방이 없으면 만든다.
// 티켓 서비스의 쓰기 트랜잭션 안에서 부른다 — 요청 저장이 롤백되면 카드도 남지 않는다.
import { randomUUID } from 'node:crypto';
import { getNow } from './dateUtils.js';

// 카드 본문(목록의 마지막 메시지 한 줄, 카드를 그리지 못하는 화면의 대체 글).
const CARD_TITLES = {
  OPEN: '수리 요청 접수',
  IN_PROGRESS: '수리 처리 중',
  DONE: '수리 완료',
  CANCELED: '수리 요청 취소',
};

export const buildTicketCardBody = (status, ticketTitle) => `${CARD_TITLES[status]}: ${ticketTitle}`;

// 계약 대화방 id. 없으면 참여자(임대인·임차인)와 함께 만든다.
// 같은 계약으로 동시에 만들면(POST /threads와 겹칠 때) ON CONFLICT로 한쪽만 들어가고, 다른 쪽은 만들어진 방을 읽는다.
// 트랜잭션 안이라 유니크 오류로 트랜잭션 전체가 깨지지 않게 예외 대신 ON CONFLICT를 쓴다.
const ensureContractThreadId = async (tx, { contractId, landlordId, tenantId }) => {
  const id = randomUUID();
  const inserted = await tx.$executeRaw`
    INSERT INTO threads (id, context_type, context_id, created_at)
    VALUES (${id}::uuid, 'CONTRACT', ${contractId}::uuid, now())
    ON CONFLICT (context_type, context_id) DO NOTHING`;
  if (inserted === 1) {
    await tx.threadParticipant.createMany({ data: [{ threadId: id, userId: landlordId }, { threadId: id, userId: tenantId }] });
    return id;
  }
  const thread = await tx.thread.findUnique({
    where: { contextType_contextId: { contextType: 'CONTRACT', contextId: contractId } },
    select: { id: true },
  });
  return thread.id;
};

// ticket: 저장된 티켓 행(id·title·status·contractId). actor: 그 행동을 한 사람(카드의 보낸 사람).
// 계약이 없는 요청(임대인이 직접 등록)이나 임차인이 연결되지 않은 계약은 상대가 없어 카드를 남기지 않는다.
// 보낸 사람의 읽은 위치는 옮기지 않는다 — 카드는 요청 화면에서 생기므로, 옮기면 아직 안 본 상대 메시지까지 읽음이 된다.
export const postTicketCard = async (tx, ticket, actor) => {
  if (!ticket.contractId) return null;
  const contract = await tx.contract.findUnique({
    where: { id: ticket.contractId },
    select: { tenantId: true, ownership: { select: { userId: true } } },
  });
  if (!contract?.tenantId) return null;

  const threadId = await ensureContractThreadId(tx, {
    contractId: ticket.contractId,
    landlordId: contract.ownership.userId,
    tenantId: contract.tenantId,
  });
  const now = getNow();
  const message = await tx.threadMessage.create({
    data: {
      threadId,
      senderId: actor.id,
      kind: 'TICKET_EVENT',
      ticketId: ticket.id,
      ticketStatus: ticket.status,
      body: buildTicketCardBody(ticket.status, ticket.title),
      createdAt: now,
    },
  });
  await tx.thread.update({ where: { id: threadId }, data: { lastMessageAt: now } });
  return message;
};
