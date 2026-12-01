import { getTicketStatusLabel } from './ticketLabels';

// 수리 요청 상태를 점 + 글자로(docs/0. 공통/design/design.md §7-4, 목록 줄 안에서는 칩 대신).
// 점 색: 확인 필요(접수) 주황 · 처리 중 초록 · 완료 ok · 취소 회색(docs/24 시안 R1). 글자는 진한 색, 취소만 흐리게.
const DOT = { OPEN: 'bg-warn', IN_PROGRESS: 'bg-accent', DONE: 'bg-ok', CANCELED: 'bg-slot' };

// role: 'LANDLORD' | 'TENANT' | 'ADMIN'(접수 라벨만 다르다). size: 'md'(13/600, 웹 줄 끝) | 'sm'(앱 보조 줄 안).
export const TicketStatusText = ({ status, role = 'LANDLORD', size = 'md', className = '' }) => (
  <span
    className={`inline-flex items-center whitespace-nowrap font-semibold ${size === 'sm' ? 'gap-1.5' : 'gap-2 text-label'} ${
      status === 'CANCELED' ? 'text-ink-3' : 'text-ink'
    } ${className}`}
  >
    <i aria-hidden="true" className={`shrink-0 rounded-full ${size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2'} ${DOT[status] ?? 'bg-slot'}`} />
    {getTicketStatusLabel(status, role)}
  </span>
);
