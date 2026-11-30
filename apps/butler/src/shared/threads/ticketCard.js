// 수리 요청 카드(#286) 표시 규칙 — 화면 밖에서 테스트할 수 있게 순수 값·함수로 둔다.
// 상태 값은 서버 TicketStatus(OPEN · IN_PROGRESS · DONE · CANCELED)와 같다.

// 카드 머리글. 서버가 카드 본문에 쓰는 문구(platform/ticketThreadCard.js)와 같다.
export const TICKET_CARD_HEADINGS = {
  OPEN: '수리 요청 접수',
  IN_PROGRESS: '수리 처리 중',
  DONE: '수리 완료',
  CANCELED: '수리 요청 취소',
};

// 진행 단계(취소는 단계가 아니라 '취소됨' 표시로 따로 보여 준다).
export const TICKET_CARD_STEPS = [
  { status: 'OPEN', label: '요청' },
  { status: 'IN_PROGRESS', label: '처리 중' },
  { status: 'DONE', label: '완료' },
];

// 지금 단계 위치(0부터). 단계가 아닌 상태(CANCELED)는 -1.
export const getTicketCardStepIndex = (status) => TICKET_CARD_STEPS.findIndex((step) => step.status === status);

// 서버가 보낸 카드 메시지인지. ticket이 없으면(숨긴 메시지 등) 카드로 그리지 않는다.
export const isTicketCardMessage = (message) => message?.kind === 'TICKET_EVENT' && Boolean(message.ticket);

// 수리 요청에서 [대화하기]로 열 대화방(#303). 임대인-임차인 대화방은 계약마다 하나라 그 계약 대화방을 연다(카드도 거기에 쌓인다, #284).
// 계약이 없는 요청(임대인이 직접 남긴 요청 등)은 지금처럼 그 요청의 대화방을 연다.
export const getTicketThreadContext = (ticket) =>
  ticket.contractId ? { contextType: 'CONTRACT', contextId: ticket.contractId } : { contextType: 'TICKET', contextId: ticket.id };
