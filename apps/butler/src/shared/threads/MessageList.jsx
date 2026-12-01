import { MessageBubble } from './MessageBubble';
import { isTicketCardMessage } from './ticketCard';
import { TicketEventCard } from './TicketEventCard';
import { groupMessagesByDay, isMyMessage } from './threadView';
import { EMPTY_THREAD_TEXT } from './threadRules';

// 날짜 줄로 묶은 메시지 목록. messages 는 오래된 것 → 최신 순. 메시지가 없으면 빈 대화 안내(emptyText, 읽기 전용 대화는 다른 문구).
// 수리 요청 카드(kind TICKET_EVENT)는 말풍선 대신 카드로 그린다. onOpenTicket 을 주면 카드에 [요청 상세 보기]가 생긴다(#286).
// tone: 'app'(기본, 회색 바탕 위 흰 면) | 'web'(흰 바탕 위 회색 면). 말풍선·카드 면 색만 바뀐다(design.md §11).
export const MessageList = ({ messages, myUserId, onUnauthorized, emptyText = EMPTY_THREAD_TEXT, onOpenTicket, tone = 'app' }) => {
  if (messages.length === 0) return <p className="py-10 text-center text-body text-ink-3">{emptyText}</p>;
  return groupMessagesByDay(messages).map((group) => (
    <section key={group.key} aria-label={group.label} className="flex flex-col gap-3">
      <p className="text-center font-num text-m-chip tabular-nums text-ink-3">{group.label}</p>
      <ul className="flex flex-col gap-3">
        {group.items.map((message) =>
          isTicketCardMessage(message) ? (
            <TicketEventCard key={message.id} message={message} onOpenTicket={onOpenTicket} tone={tone} />
          ) : (
            <MessageBubble key={message.id} message={message} mine={isMyMessage(message, myUserId)} onUnauthorized={onUnauthorized} tone={tone} />
          ),
        )}
      </ul>
    </section>
  ));
};
