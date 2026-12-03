import { DocumentThumbnail } from '../documentViewer/DocumentThumbnail';
import { formatMessageTime } from './threadView';
import { HIDDEN_MESSAGE_TEXT } from './threadRules';

// 상대 말풍선 면 색(docs/design/design.md §11): 앱은 회색 바탕(ground) 위 흰 카드, 웹은 흰 바탕 위 회색(surface-2). 테두리는 없다.
const THEIR_BUBBLE = { app: 'bg-surface text-ink', web: 'bg-surface-2 text-ink' };

// 말풍선 하나. 내 메시지는 오른쪽(초록 accent + 흰 글자), 상대 메시지는 왼쪽(tone 에 따라 흰색·회색). 운영자가 숨긴 메시지는 내용 대신 안내만.
// 2자 대화라 상대 이름은 상단 제목에만 두고 말풍선 위에는 붙이지 않는다.
// tone: 'app'(기본) | 'web'.
export const MessageBubble = ({ message, mine, onUnauthorized, tone = 'app' }) => (
  <li className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
    <div className={`flex max-w-[80%] items-end gap-1.5 ${mine ? 'flex-row-reverse' : ''}`}>
      <div className={`flex flex-col gap-2 rounded-card px-3.5 py-2.5 ${mine ? 'bg-accent text-white' : (THEIR_BUBBLE[tone] ?? THEIR_BUBBLE.app)}`}>
        {message.isHidden ? (
          <p className={`text-body italic ${mine ? 'text-white/80' : 'text-ink-3'}`}>{HIDDEN_MESSAGE_TEXT}</p>
        ) : (
          <>
            {message.body && <p className="whitespace-pre-wrap break-words text-body">{message.body}</p>}
            {message.attachments.length > 0 && (
              // 사진 칸: 1장이면 한 칸, 2장 이상이면 2칸 격자. 1장에 2칸을 잡으면 빈 칸이 말풍선을 넓혀 "2장 중 1장"처럼 보인다.
              <ul aria-label="첨부" className={`grid gap-1.5 ${message.attachments.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {message.attachments.map((document) => (
                  <li key={document.id} className="w-24">
                    <DocumentThumbnail document={document} onUnauthorized={onUnauthorized} />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <time dateTime={message.sentAt} className="shrink-0 font-num text-m-chip tabular-nums text-ink-3">
        {formatMessageTime(message.sentAt)}
      </time>
    </div>
  </li>
);
