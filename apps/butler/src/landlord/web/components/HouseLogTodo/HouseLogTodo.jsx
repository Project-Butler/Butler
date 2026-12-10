import { TicketPictogram } from '@butler/ui';
import { ArrowUpRight } from 'lucide-react';
import { getTicketCategoryLabel, getTicketStatusLabel } from '../../../../shared/ticketLabels';
import { formatDday } from '../../utils/contract';
import { slashDate } from '../../../../shared/displayDate';

// 줄 색(tone): crit 권장 마감 임박 · warn 주의 · ok 끝남 · seal 입주 · mute 보통 · later 아직 먼 일(흐리게 + "나중에").
// 회색 카드 안이라 줄 바탕색 대신 제목·D-n 글자색으로만 나눈다(docs/24 시안). 주황은 글자에 warn-ink(§3-1).
const TONE = {
  crit: { title: 'text-crit-ink', dday: 'text-crit-ink' },
  warn: { title: 'text-warn-ink', dday: 'text-warn-ink' },
  ok: { title: 'text-ok-ink', dday: 'text-ink-2' },
  seal: { title: 'text-ink', dday: 'text-ink-2' },
  mute: { title: 'text-ink', dday: 'text-ink-2' },
  later: { title: 'text-ink-3', dday: 'text-ink-3' },
};

// 앞으로 할 일(U-16) — 웹 하우스 로그 오른쪽 회색 카드(docs/24 시안 W-목록). items: utils buildTodoItems 결과. 없으면 그리지 않는다.
// 버튼은 계약 쪽으로 가는 링크뿐(H-23·H-38): onAction(action) — action.kind NOTICE·CONTRACT·RENEW.
// 퇴거 점검·입주 인수인계는 누를 곳 없는 알림 문구(H-42).
// tickets: 진행 중 수리 요청(OPEN·IN_PROGRESS)이 있으면 맨 위에 줄로 보이고, 누르면 onOpenTicket(ticket)(요청 상세로).
const formatReceivedOn = (createdAt) => (createdAt ? slashDate(new Date(createdAt).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5)) : null);

export const HouseLogTodo = ({ items = [], tickets = [], onAction, onOpenTicket }) => {
  if (items.length === 0 && tickets.length === 0) return null;
  return (
    <section className="rounded-card bg-surface-2 px-6 py-5" aria-label="앞으로 할 일">
      <div className="flex items-baseline gap-2 pb-1">
        <h2 className="text-section font-bold text-ink">앞으로 할 일</h2>
        <p className="text-body text-ink-3">{tickets.length > 0 ? '계약 날짜 · 진행 중 수리 요청' : '계약 날짜로 자동 계산'}</p>
      </div>
      <ul>
        {tickets.map((ticket) => (
          <li key={`ticket-${ticket.id}`} className="border-t border-line py-3 first:border-t-0">
            <button type="button" onClick={() => onOpenTicket?.(ticket)} className="flex w-full items-start gap-3 text-left">
              <TicketPictogram category={ticket.category} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-card-sm font-semibold text-ink">{ticket.title}</span>
                <span className="mt-0.5 block text-label text-ink-3">
                  수리 요청{getTicketCategoryLabel(ticket.category) ? ` · ${getTicketCategoryLabel(ticket.category)}` : ''}
                  {formatReceivedOn(ticket.createdAt) ? ` · ${formatReceivedOn(ticket.createdAt)} 접수` : ''}
                </span>
              </span>
              <span className="shrink-0 pt-0.5 text-label font-bold text-ink-2">{getTicketStatusLabel(ticket.status, 'LANDLORD')}</span>
            </button>
          </li>
        ))}
        {items.map((item) => {
          const tone = TONE[item.tone] ?? TONE.mute;
          return (
            <li key={item.id} className="border-t border-line py-3 first:border-t-0">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className={`text-card-sm font-semibold ${tone.title}`}>{item.title}</p>
                  <p className="mt-0.5 text-label text-ink-3">{item.description}</p>
                </div>
                {item.tone === 'later' ? (
                  <span className="shrink-0 pt-0.5 text-label font-semibold text-ink-3">나중에</span>
                ) : (
                  item.dday != null && <span className={`shrink-0 pt-0.5 font-num text-label font-bold tabular-nums ${tone.dday}`}>{formatDday(item.dday)}</span>
                )}
              </div>
              {item.action && (
                <button
                  type="button"
                  onClick={() => onAction(item.action)}
                  className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-btn border border-dash bg-surface px-3.5 text-body font-semibold text-ink hover:bg-surface-2"
                >
                  {item.action.label}
                  <ArrowUpRight size={16} className="text-ink-3" aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
};
