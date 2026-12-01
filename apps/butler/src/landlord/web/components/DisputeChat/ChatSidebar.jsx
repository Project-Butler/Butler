import { Plus, Trash2 } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { formatShortDateTime } from '../../utils/formatDateTime';

// 앱은 C안 흰 카드(테두리 없음, 모서리 20 — PR #327) + 연한 초록 선택. 웹은 디자인 개편 B안(design.md §7-9 사이드바와 같은 문법):
// 카드 없이 흰 바탕 + 오른쪽 1px line, 선택은 회색 면(surface-2) + 진한 글자(초록 쓰지 않음).
const STYLE = {
  app: {
    box: 'flex h-full flex-col rounded-panel bg-surface',
    head: 'border-b border-line p-3',
    body: 'flex-1 overflow-y-auto p-2',
    pending: 'min-h-11 rounded-input bg-accent-soft px-3 py-2',
    pendingTitle: 'truncate text-body font-semibold text-accent-strong',
    item: (isActive) => (isActive ? 'bg-accent-soft' : '[@media(hover:hover)]:hover:bg-surface-2'),
    itemTitle: (isActive) => (isActive ? 'font-semibold text-accent-strong' : 'font-medium text-ink'),
  },
  web: {
    box: 'flex h-full flex-col border-line lg:border-r lg:pr-4',
    head: 'pb-3',
    body: 'flex-1 overflow-y-auto',
    pending: 'min-h-11 rounded-btn bg-surface-2 px-3 py-2',
    pendingTitle: 'truncate text-body font-semibold text-ink',
    item: (isActive) => (isActive ? 'bg-surface-2' : '[@media(hover:hover)]:hover:bg-surface-2'),
    itemTitle: (isActive) => (isActive ? 'font-semibold text-ink' : 'font-medium text-ink-2'),
  },
};

// pendingTitle: 새 대화의 첫 질문을 보내고 답변을 기다리는 중이면 그 질문(아직 서버에 없는 대화)
export const ChatSidebar = ({ chats, isLoading, selectedChatId, pendingTitle, onSelect, onNewChat, onDelete, isApp = false }) => {
  const style = isApp ? STYLE.app : STYLE.web;
  return (
    <div className={style.box}>
      <div className={style.head}>
        <Button variant="secondary" onClick={onNewChat} className="flex min-h-11 w-full items-center justify-center gap-1.5">
          <Plus size={16} />새 상담
        </Button>
      </div>

      <div className={style.body}>
        {isLoading && <PageSkeleton variant="text" rows={4} label="상담 목록을 불러오는 중…" className="px-2 py-3" />}
        {!isLoading && chats.length === 0 && !pendingTitle && <p className="px-2 py-3 text-sub text-ink-3">아직 상담 기록이 없어요.</p>}

        <ul className="space-y-0.5">
          {pendingTitle && (
            <li aria-current="true" className={style.pending}>
              <p className={style.pendingTitle}>{pendingTitle}</p>
              <p className="text-chip text-ink-3">답변 기다리는 중…</p>
            </li>
          )}
          {chats.map((chat) => {
            const isActive = chat.id === selectedChatId;
            return (
              <li key={chat.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onSelect(chat.id)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`min-h-11 min-w-0 flex-1 px-3 py-2 text-left transition-colors ${isApp ? 'rounded-input' : 'rounded-btn'} ${style.item(isActive)}`}
                >
                  <p className={`truncate text-body ${style.itemTitle(isActive)}`}>{chat.title}</p>
                  <p className="font-num text-chip tabular-nums text-ink-3">{formatShortDateTime(chat.updatedAt)}</p>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(chat)}
                  aria-label={`${chat.title} 상담 삭제`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-input text-ink-3 transition-colors [@media(hover:hover)]:hover:bg-surface-2 hover:text-crit-ink"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
