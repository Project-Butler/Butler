import { formatThreadListTime, getLastMessagePreview, getThreadCounterpartName } from './threadView';

// 대화 목록 한 줄(2-2): 상대 이름 · 대화 제목, 마지막 메시지 한 줄, 시각, 안 읽은 수, 읽기 전용이면 "지난 대화" 칩.
// 역할 폴더를 모르게 myUserId·onOpen 만 받는다.
export const ThreadListItem = ({ thread, myUserId, onOpen, now }) => {
  const name = getThreadCounterpartName(thread, myUserId);
  const heading = [name, thread.title].filter(Boolean).join(' · ') || '대화';
  const time = formatThreadListTime(thread.lastMessage?.sentAt ?? thread.createdAt, now);
  const unread = thread.unreadCount > 0 ? thread.unreadCount : 0;
  const readOnly = thread.isReadOnly;

  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(thread)}
        className={`flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-surface-2 ${readOnly ? 'opacity-80' : ''}`}
      >
        {/* 아바타 원: 회색 면 + 이름 첫 글자(design.md §5-2). 초록 연한 면은 쓰지 않는다(§12). */}
        <span
          aria-hidden="true"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-m-label font-semibold ${
            readOnly ? 'text-ink-3' : 'text-ink-2'
          }`}
        >
          {name?.trim()?.[0] ?? '○'}
        </span>
        {/* 글자 단계(§4-1): 제목 15/500(안 읽은 대화는 600), 보조 13 ink-3, 시각 12 */}
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className={`truncate text-card-sm ${readOnly ? 'font-medium text-ink-2' : unread > 0 ? 'font-semibold text-ink' : 'font-medium text-ink'}`}>
              {heading}
            </span>
            <span className="shrink-0 whitespace-nowrap font-num text-m-chip tabular-nums text-ink-3">{time}</span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            {readOnly && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-m-chip font-medium text-ink-3">지난 대화</span>}
            <span className={`min-w-0 flex-1 truncate text-m-label ${unread > 0 ? 'text-ink-2' : 'text-ink-3'}`}>
              {getLastMessagePreview(thread, myUserId)}
            </span>
            {unread > 0 && <span className="sr-only">{`안 읽은 메시지 ${unread}개`}</span>}
            {unread > 0 && (
              <span
                aria-hidden="true"
                className="min-w-[18px] shrink-0 rounded-full bg-crit px-1 text-center font-num text-[11px] font-semibold leading-[18px] text-white tabular-nums"
              >
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
};
