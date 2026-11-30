import { Badge, Button } from '@butler/ui';
import { formatMessageTime } from './threadView';
import { TICKET_CARD_HEADINGS, TICKET_CARD_STEPS, getTicketCardStepIndex } from './ticketCard';

// 수리 요청 카드(#286). 수리 요청이 생기거나 상태가 바뀔 때 서버가 대화방에 남긴 메시지(kind TICKET_EVENT, #282·#284).
// 사람이 쓴 말풍선이 아니라 대화 흐름에 끼는 안내라 가운데에 둔다. 단계는 카드를 남긴 때의 상태다(지금 상태가 아니다).
// onOpenTicket(ticketId): 화면마다 요청 상세 주소가 달라 밖에서 받는다. 주지 않으면 [요청 상세 보기]를 두지 않는다.
export const TicketEventCard = ({ message, onOpenTicket }) => {
  const { ticket } = message;
  const canceled = ticket.status === 'CANCELED';
  const current = getTicketCardStepIndex(ticket.status);
  const heading = TICKET_CARD_HEADINGS[ticket.status] ?? '수리 요청';

  return (
    <li className="flex flex-col items-center gap-1">
      <section aria-label={`${heading}: ${ticket.title ?? ''}`} className="w-full max-w-[320px] overflow-hidden rounded-card border border-line bg-surface">
        <header className="flex items-center justify-between gap-2 border-b border-line bg-surface-2 px-4 py-2.5">
          <p className="text-body font-semibold text-ink">{heading}</p>
          {canceled && (
            <Badge tone="danger" mobile>
              취소됨
            </Badge>
          )}
        </header>
        <div className="flex flex-col gap-3 px-4 py-3">
          {ticket.title && <p className="break-words text-body text-ink">{ticket.title}</p>}
          {!canceled && (
            <ol aria-label="진행 단계" className="flex items-center">
              {TICKET_CARD_STEPS.map((step, index) => {
                const reached = index <= current;
                return (
                  <li key={step.status} aria-current={index === current ? 'step' : undefined} className="flex flex-1 items-center last:flex-none">
                    <span className="flex flex-col items-center gap-1">
                      <span
                        aria-hidden="true"
                        className={`h-3 w-3 rounded-full ${reached ? 'bg-accent' : 'border border-dash bg-surface-2'}`}
                      />
                      <span className={`whitespace-nowrap text-chip ${reached ? 'font-semibold text-ink' : 'text-ink-3'}`}>{step.label}</span>
                    </span>
                    {index < TICKET_CARD_STEPS.length - 1 && (
                      <span aria-hidden="true" className={`mx-1 mb-5 h-px flex-1 ${index < current ? 'bg-accent' : 'bg-line'}`} />
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {onOpenTicket && (
            <Button variant="secondary" size="sm" className="w-full" onClick={() => onOpenTicket(ticket.id)}>
              요청 상세 보기
            </Button>
          )}
        </div>
      </section>
      <time dateTime={message.sentAt} className="font-num text-chip tabular-nums text-ink-3">
        {formatMessageTime(message.sentAt)}
      </time>
    </li>
  );
};
