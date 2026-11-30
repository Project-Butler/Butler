import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Send } from 'lucide-react';
import { Button } from '@butler/ui';
import { NoticeBox } from '../NoticeBox';
import { buildAttachmentAccept } from '../upload/attachment';
import { ThreadAttachmentTray } from './ThreadAttachmentTray';
import { ATTACHMENT_UNAVAILABLE_TEXT, MAX_MESSAGE_LENGTH, MESSAGE_COUNTER_THRESHOLD } from './threadRules';

// 대화 입력칸(아래 고정 칸 안에 넣는다). composer 는 useThreadComposer() 반환값.
// 보내기 버튼은 type="submit" 이라 감싸는 form(MobileFormLayout onSubmit 등)이 composer.send 를 부른다.
// showAttach: [사진] 버튼과 첨부 줄을 켠다(첨부 보내기를 붙이는 화면만). 끄면 글 입력과 보내기만 — 지금 앱 대화 화면 그대로.
// showCounter: 100자 이하로 남았을 때 남은 글자 수를 보인다(끄면 지금 앱 대화 화면 그대로).
// enterToSend: Enter 로 보내고 Shift+Enter 로 줄을 바꾼다(PC 대화 팝업만). 끄면 Enter 는 줄바꿈 — 지금 앱 대화 화면 그대로.
export const ThreadComposer = ({ composer, showAttach = false, showCounter = false, enterToSend = false, inputId = 'thread-message' }) => {
  const fileRef = useRef(null);
  const inputRef = useRef(null);
  const [isFocused, setIsFocused] = useState(false);
  const { draft, setDraft, readOnly, isSending, canSend, remaining, uploads } = composer;
  const isFull = uploads.items.length >= uploads.maxCount;

  // 보내기가 끝나면 입력칸에 포커스를 돌려 이어 쓰게 한다.
  // 보내기 시작할 때 입력칸에 포커스가 있었을 때만 돌린다(그사이 다른 곳을 누른 사람을 끌고 오지 않게).
  const wasSending = useRef(isSending);
  const hadFocusOnSend = useRef(false);
  useEffect(() => {
    if (isSending && !wasSending.current) hadFocusOnSend.current = document.activeElement === inputRef.current;
    if (enterToSend && wasSending.current && !isSending && !readOnly && hadFocusOnSend.current) inputRef.current?.focus();
    wasSending.current = isSending;
  }, [enterToSend, isSending, readOnly]);

  const handleKeyDown = (event) => {
    if (!enterToSend || event.key !== 'Enter' || event.shiftKey) return;
    // 한글 입력 중(조합 중)에 누른 Enter는 글자 확정용이라 보내지 않는다.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    // 보낼 수 있는지는 form 의 submit(composer.submit)이 정한다.
    event.currentTarget.form?.requestSubmit();
  };

  const handleFiles = (event) => {
    uploads.addFiles(event.target.files);
    // 같은 파일을 다시 고를 수 있게 비운다.
    event.target.value = '';
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      {showAttach && uploads.storageUnavailable && <NoticeBox tone="warn">{ATTACHMENT_UNAVAILABLE_TEXT}</NoticeBox>}
      {showAttach && uploads.notice && <NoticeBox tone="warn">{uploads.notice}</NoticeBox>}
      {showAttach && <ThreadAttachmentTray uploads={uploads} disabled={isSending} />}
      <div className="flex gap-2.5">
        {showAttach && !uploads.storageUnavailable && (
          <>
            <button
              type="button"
              aria-label="사진·파일 첨부"
              onClick={() => fileRef.current?.click()}
              disabled={readOnly || isSending || isFull}
              className="flex h-12 w-12 shrink-0 items-center justify-center self-end rounded-btn border border-dash bg-surface text-ink-2 disabled:opacity-50"
            >
              <ImagePlus size={20} aria-hidden="true" />
            </button>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={buildAttachmentAccept(uploads.rules, uploads.kinds)}
              onChange={handleFiles}
              className="hidden"
              aria-label="첨부 파일 선택"
            />
          </>
        )}
        <label htmlFor={inputId} className="sr-only">
          메시지
        </label>
        <textarea
          ref={inputRef}
          id={inputId}
          rows={1}
          value={draft}
          maxLength={MAX_MESSAGE_LENGTH}
          // enterToSend 면 보내는 동안 disabled 대신 readOnly 로 막아 포커스를 지킨다.
          disabled={enterToSend ? readOnly : readOnly || isSending}
          readOnly={enterToSend && isSending}
          placeholder={readOnly ? '읽기 전용 대화예요' : '메시지 입력'}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          className="max-h-28 min-h-12 min-w-0 flex-1 resize-none rounded-input border border-dash bg-surface px-3.5 py-3 text-body text-ink outline-none focus:border-accent disabled:bg-surface-2"
        />
        <Button type="submit" size="h48" aria-label="보내기" disabled={!canSend} className="shrink-0">
          <Send size={18} aria-hidden="true" />
        </Button>
      </div>
      {enterToSend && isFocused && !readOnly && <p className="text-right text-chip text-ink-3">Enter 보내기 · Shift+Enter 줄바꿈</p>}
      {showCounter && remaining <= MESSAGE_COUNTER_THRESHOLD && (
        <p aria-live="polite" className="text-right font-num text-chip tabular-nums text-ink-3">
          남은 글자 {remaining}
        </p>
      )}
    </div>
  );
};
