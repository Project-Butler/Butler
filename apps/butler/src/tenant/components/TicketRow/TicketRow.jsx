import { TicketPictogram } from '@butler/ui';
import { ChevronRight, Paperclip } from 'lucide-react';
import { getRoomLabel } from '../../../shared/room';
import { getTicketCategoryLabel } from '../../../shared/ticketLabels';
import { TicketStatusText } from '../../../shared/TicketStatusText';
import { formatTicketDateTime } from '../../utils/tickets';

// 'YYYY-MM-DD HH:mm'(한국 시간) → { month: '2026년 11월', day: '11.24' }
export const toMonthDay = (isoString) => {
  const text = formatTicketDateTime(isoString) ?? '';
  return { month: `${text.slice(0, 4)}년 ${Number(text.slice(5, 7))}월`, day: text.slice(5, 10).replace('-', '.') };
};

// 요청 한 줄(design.md §7-3 앱 줄): 그림 · 제목 / ● 상태 · 방(없으면 분류) · 보낸 날 · 꺾쇠. 누르면 상세.
// 완료 요청은 처리 내용 한 줄을 아래에 붙인다. 수리 요청 목록과 홈이 같이 쓴다.
export const TicketRow = ({ ticket, onOpen }) => {
  const where = getRoomLabel(ticket.room) ?? getTicketCategoryLabel(ticket.category);
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-3 py-2 text-left">
        <TicketPictogram category={ticket.category} done={ticket.status === 'DONE'} />
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-medium text-ink">{ticket.title}</span>
          <span className="flex min-w-0 items-center gap-1 text-m-label text-ink-3">
            <TicketStatusText status={ticket.status} role="TENANT" size="sm" />
            <span className="truncate">
              · <span>{where}</span> · <span className="font-num tabular-nums">{toMonthDay(ticket.createdAt).day}</span> 보냄
            </span>
            {ticket.attachments?.length > 0 && (
              <span className="flex shrink-0 items-center gap-0.5" aria-label={`첨부 ${ticket.attachments.length}개`}>
                <Paperclip size={12} strokeWidth={1.8} aria-hidden="true" />
                <span className="font-num tabular-nums" aria-hidden="true">
                  {ticket.attachments.length}
                </span>
              </span>
            )}
          </span>
          {ticket.status === 'DONE' && ticket.resolutionNote && (
            <span className="mt-0.5 block truncate text-m-label text-ink-2">처리 내용 · {ticket.resolutionNote}</span>
          )}
        </span>
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
      </button>
    </li>
  );
};
