// 임대인 앱 수리·점검(M09) 표시 계산. 화면 밖에서 테스트할 수 있게 순수 함수로 둔다.
import { getRoomLabel } from '../../../shared/room';
import { getTicketCategoryLabel, getTicketStatusLabel } from '../../../shared/ticketLabels';
import { getTicketCompletedOn } from '../../../shared/ticketDates';
import { formatDateKST, formatNumber } from './format';
import { slashDate } from '../../../shared/displayDate';

// 상태 칩 색. 글자는 shared/ticketLabels(임대인 문구).
const STATUS_TONES = { OPEN: 'warning', IN_PROGRESS: 'pending', DONE: 'success', CANCELED: 'default' };

export const getTicketStatusBadge = (status) => ({ label: getTicketStatusLabel(status, 'LANDLORD'), tone: STATUS_TONES[status] ?? 'default' });

// 'YYYY-MM-DD HH:mm'(한국 시간). 값이 없으면 null.
export const formatTicketDateTime = (isoString) =>
  isoString ? new Date(isoString).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 16) : null;

// 요청자 한 줄: 임차인이 올렸으면 '임차인 홍길동 요청', 임대인 본인이 올렸으면 '내가 등록'.
export const getRequesterLabel = (ticket) =>
  ticket.requester?.role === 'TENANT' ? `임차인 ${ticket.requester.name} 요청` : '내가 등록';

// 대화는 임차인이 올린 요청에만 열린다(임대인이 직접 만든 요청은 422 THREAD_CONTEXT_NOT_SUPPORTED).
export const canOpenTicketThread = (ticket) => ticket.requester?.role === 'TENANT';

// 카드·상세의 주 동작. OPEN → 처리 시작(바로 PATCH), IN_PROGRESS → 완료 처리(내용·비용 입력), 끝났으면 없음.
export const getPrimaryTicketAction = (ticket) => {
  if (ticket.isReadOnly) return null;
  if (ticket.status === 'OPEN') return 'START';
  if (ticket.status === 'IN_PROGRESS') return 'COMPLETE';
  return null;
};

export const canCancelTicket = (ticket) => !ticket.isReadOnly && (ticket.status === 'OPEN' || ticket.status === 'IN_PROGRESS');

// 상세 정보 행. 값이 없는 행(완료일·처리 내용·비용)은 뺀다. cost 는 소유자에게만 온다.
export const toTicketRows = (ticket) =>
  [
    { label: '유형', value: getTicketCategoryLabel(ticket.category) },
    { label: '요청', value: getRequesterLabel(ticket) },
    { label: '접수일', value: slashDate(formatTicketDateTime(ticket.createdAt)), numeric: true },
    { label: '완료일', value: slashDate(getTicketCompletedOn(ticket)), numeric: true },
    { label: '취소일', value: ticket.status === 'CANCELED' ? slashDate(formatDateKST(ticket.closedAt)) : null, numeric: true },
    { label: '비용', value: ticket.cost != null ? `${formatNumber(ticket.cost)}원` : null, numeric: true },
  ].filter((row) => row.value);

// 완료 처리 입력 → PATCH 바디. 비용은 숫자만 남기고, 비우면 보내지 않는다. 처리 내용도 비우면 보내지 않는다.
// completedOn: 완료일(YYYY-MM-DD). logTitle: 하우스 로그 제목 — 비었거나 기본 제목과 같으면(고치지 않았으면) 보내지 않는다(서버가 기본 제목을 만든다).
// ticket: 기본 제목을 만들 요청({ room, category }). completionDocumentIds: 완료 증빙 문서 id(비었으면 보내지 않는다).
export const toCompleteBody = ({ resolutionNote, cost, completedOn, logTitle, ticket, completionDocumentIds }) => {
  const body = { status: 'DONE' };
  const note = resolutionNote.trim();
  if (note) body.resolutionNote = note;
  const digits = String(cost ?? '').replace(/[^0-9]/g, '');
  if (digits) body.cost = Number(digits);
  if (completedOn) body.completedOn = completedOn;
  const title = (logTitle ?? '').trim();
  if (title && (!ticket || title !== buildDefaultLogTitle(ticket))) body.logTitle = title;
  if (completionDocumentIds?.length) body.completionDocumentIds = completionDocumentIds;
  return body;
};

// ── PC 수리 요청 화면(docs/10 v2.2 D4·D17) ──

// 상태 세그먼트. status 는 GET /tickets 의 status 필터(없으면 전체). 처리할 요청 = 접수 + 처리 중.
export const TICKET_STATUS_SEGMENTS = [
  { key: 'todo', label: '처리할 요청', status: 'OPEN,IN_PROGRESS' },
  { key: 'all', label: '전체', status: undefined },
  { key: 'done', label: '완료', status: 'DONE' },
  { key: 'canceled', label: '취소', status: 'CANCELED' },
];
export const findTicketSegment = (key) => TICKET_STATUS_SEGMENTS.find((segment) => segment.key === key) ?? TICKET_STATUS_SEGMENTS[0];

// 지금 소유 중인 호실 id 묶음(GET /properties?relation=OWNER 결과). 모르면(불러오는 중) 빈 묶음.
export const toActivePropertyIds = (properties) => new Set((properties ?? []).map((property) => property.id));

// 이 임대인이 지금 처리(처리 시작·완료)할 수 있는 요청인지. 읽기 전용이 아니고 지금 소유 중인 호실이어야 한다.
// 서버는 임대인이 직접 등록한 요청을 소유가 끝난 뒤에도 '요청자'라서 읽기 전용으로 두지 않는다(취소만 할 수 있다).
// 그래서 isReadOnly 만으로는 모자라 지금 소유 중인 호실인지 같이 본다(소유 목록을 모르면 처리할 수 없다고 본다).
export const canProcessTicket = (ticket, activePropertyIds) => !ticket.isReadOnly && Boolean(activePropertyIds?.has(ticket.propertyId));

// 처리할 수 있는 요청만 고른다. 소유가 끝난 호실에 남은 요청은 처리할 사람이 없으므로
// 사이드바 개수·오늘 할 일에서 뺀다(서버 목록은 예전 소유 관계의 요청도 돌려준다).
export const filterActionableTickets = (tickets = [], activePropertyIds) =>
  (tickets ?? []).filter((ticket) => canProcessTicket(ticket, activePropertyIds));

// 고른 값을 보기 순서대로 쉼표로 잇는다. 아무것도 안 골랐으면 undefined(조건 없음).
export const toFilterParam = (options, values) =>
  options
    .filter((option) => values.includes(option.value))
    .map((option) => option.value)
    .join(',') || undefined;

// 완료하면 하우스 로그에 남는 제목(서버 platform/ticketRules.js buildTicketSummaryTitle 과 같은 규칙):
// '[방 ]유형 완료'. 방이 없거나 OTHER 면 방을 빼고, 유형 OTHER 는 '요청 처리 완료'.
export const buildTicketSummaryTitle = ({ room, category }) => {
  const roomLabel = room && room !== 'OTHER' ? getRoomLabel(room) : null;
  const action = category === 'OTHER' || !getTicketCategoryLabel(category) ? '요청 처리 완료' : `${getTicketCategoryLabel(category)} 완료`;
  return roomLabel ? `${roomLabel} ${action}` : action;
};

// 완료 모달 제목 칸의 기본값. 서버 buildTicketSummaryTitle 과 글자까지 같다.
export const buildDefaultLogTitle = (ticket) => buildTicketSummaryTitle(ticket);
