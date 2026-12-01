import { Button } from '@butler/ui';
import { formatMessageTime } from './threadView';
import { TICKET_CARD_HEADINGS, TICKET_CARD_STEPS, getTicketCardStepIndex } from './ticketCard';

// 카드 면(design.md §7-2): 앱은 회색 바탕 위 흰 카드(모서리 20), 웹은 흰 바탕 위 회색 카드(모서리 16). 테두리·그림자 없음.
const CARD_TONE = { app: 'rounded-panel bg-surface', web: 'rounded-card bg-surface-2' };

// 수리 요청 카드(#286). 수리 요청이 생기거나 상태가 바뀔 때 서버가 대화방에 남긴 메시지(kind TICKET_EVENT, #282·#284).
// 사람이 쓴 말풍선이 아니라 대화 흐름에 끼는 안내라 가운데에 둔다. 단계는 카드를 남긴 때의 상태다(지금 상태가 아니다).
// onOpenTicket(ticketId): 화면마다 요청 상세 주소가 달라 밖에서 받는다. 주지 않으면 [요청 상세 보기]를 두지 않는다.
// 취소는 색 칩 대신 점 + 글자(§7-4). tone: 'app'(기본) | 'web'.
export const TicketEventCard = ({ message, onOpenTicket, tone = 'app' }) => {
  const { ticket } = message;
  const canceled = ticket.status === 'CANCELED';
  const current = getTicketCardStepIndex(ticket.status);
  const heading = TICKET_CARD_HEADINGS[ticket.status] ?? '수리 요청';

  return (
    <li className="flex flex-col items-center gap-1">
      <section aria-label={`${heading}: ${ticket.title ?? ''}`} className={`flex w-full max-w-[320px] flex-col gap-3 px-4 py-3.5 ${CARD_TONE[tone] ?? CARD_TONE.app}`}>
        <header className="flex items-center justify-between gap-2">
          <p className="text-m-label font-semibold text-ink-2">{heading}</p>
          {canceled && (
            <span className="flex shrink-0 items-center gap-1.5 text-m-label font-semibold text-ink-3">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-slot" />
              취소됨
            </span>
          )}
        </header>
        {ticket.title && <p className="break-words text-card-sm font-semibold text-ink">{ticket.title}</p>}
        {!canceled && (
          <ol aria-label="진행 단계" className="flex items-center">
            {TICKET_CARD_STEPS.map((step, index) => {
              const reached = index <= current;
              return (
                <li key={step.status} aria-current={index === current ? 'step' : undefined} className="flex flex-1 items-center last:flex-none">
                  <span className="flex flex-col items-center gap-1">
                    <span aria-hidden="true" className={`h-3 w-3 rounded-full ${reached ? 'bg-accent' : 'border border-dash bg-surface'}`} />
                    <span className={`whitespace-nowrap text-m-chip ${reached ? 'font-semibold text-ink' : 'text-ink-3'}`}>{step.label}</span>
                  </span>
                  {index < TICKET_CARD_STEPS.length - 1 && (
                    <span aria-hidden="true" className={`mx-1 mb-5 h-0.5 flex-1 rounded-full ${index < current ? 'bg-accent' : 'bg-dash'}`} />
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {onOpenTicket && (
          <Button variant="secondary" size="h44" className="w-full" onClick={() => onOpenTicket(ticket.id)}>
            요청 상세 보기
          </Button>
        )}
      </section>
      <time dateTime={message.sentAt} className="font-num text-m-chip tabular-nums text-ink-3">
        {formatMessageTime(message.sentAt)}
      </time>
    </li>
  );
};
