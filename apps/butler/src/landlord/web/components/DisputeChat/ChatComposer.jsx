import { Send } from 'lucide-react';
import { Button } from '@butler/ui';

// 서버(apps/api disputes controller)의 질문 길이 제한과 같다.
const MAX_QUESTION_LENGTH = 2000;
// 앱은 이만큼 넘게 썼을 때만 글자 수를 보인다(앱 대화방 입력칸과 같은 방식).
const APP_COUNTER_FROM = 1800;

// compact: 앱(휴대폰) 모양 — 다른 앱 카드처럼 테두리 없는 흰 칸(모서리 20) 하나 안에 입력 한 줄 + 둥근 초록 보내기(44)를 같이 둔다.
// 칸 테두리는 앱 검색 화면 입력칸(SearchPage)과 같은 1.5px 초록을 늘 켜 둔다(누를 때 바뀌지 않음). 보내기는 칸 아래쪽에 붙인다(여러 줄이 되면 마지막 줄 옆 — 다른 메신저와 같은 자리, 한 줄일 땐 가운데와 같음).
// 길게 쓰면 칸이 4줄까지 커지고 그 뒤로는 칸 안에서 스크롤된다.
// 웹은 테두리 없는 회색 면(design.md §6-2) 위에 흰 입력칸(1px dash, 포커스 accent).
export const ChatComposer = ({ value, onChange, onSubmit, isPending, compact = false }) => {
  const canSubmit = value.trim().length > 0 && value.length <= MAX_QUESTION_LENGTH && !isPending;

  const handleKeyDown = (event) => {
    // 한글 입력 중(조합 중)에 누른 Enter는 글자 확정용이라 보내지 않는다.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (canSubmit) onSubmit();
  };

  const submit = (event) => {
    event.preventDefault();
    if (canSubmit) onSubmit();
  };

  if (compact) {
    return (
      <form onSubmit={submit} className="flex flex-col gap-1">
        <div className="flex items-end gap-2 rounded-panel border-[1.5px] border-accent bg-surface py-1.5 pl-4 pr-1.5">
          <label htmlFor="dispute-question" className="sr-only">
            상담 질문
          </label>
          <textarea
            id="dispute-question"
            rows={1}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="겪고 있는 상황을 적어 주세요"
            className="max-h-28 min-h-11 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-body text-ink outline-none placeholder:text-ink-3 [field-sizing:content]"
          />
          <button
            type="submit"
            aria-label={isPending ? '답변 작성 중' : '보내기'}
            disabled={!canSubmit}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-white transition-colors disabled:bg-surface-2 disabled:text-ink-3"
          >
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
        {value.length > APP_COUNTER_FROM && (
          <p aria-live="polite" className={`text-right font-num text-chip tabular-nums ${value.length > MAX_QUESTION_LENGTH ? 'text-crit-ink' : 'text-ink-3'}`}>
            {value.length.toLocaleString()} / {MAX_QUESTION_LENGTH.toLocaleString()}
          </p>
        )}
      </form>
    );
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-card bg-surface-2 p-4"
    >
      <label htmlFor="dispute-question" className="sr-only">
        상담 질문
      </label>
      <textarea
        id="dispute-question"
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="겪고 있는 상황을 적어 주세요. 예: 세입자가 월세를 두 달째 안 내고 있어요."
        className="w-full resize-none rounded-input border border-dash bg-surface px-3.5 py-3 text-body text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className={`font-num text-chip tabular-nums ${value.length > MAX_QUESTION_LENGTH ? 'text-crit-ink' : 'text-ink-3'}`}>
          {value.length.toLocaleString()} / {MAX_QUESTION_LENGTH.toLocaleString()}
        </p>
        <Button type="submit" disabled={!canSubmit} className="min-h-11 px-5">
          {isPending ? '답변 작성 중' : '보내기'}
        </Button>
      </div>
    </form>
  );
};
