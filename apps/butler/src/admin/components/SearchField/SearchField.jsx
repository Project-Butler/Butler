import { Search, X } from 'lucide-react';

// 거르기 줄의 입력칸(docs/33 #409 규칙). 돋보기 + 입력 + 값이 있을 때만 칸 안 [×].
// [×]는 onClear를 부른다 — 화면은 입력값을 비우고 걸린 거르기도 바로 푼다. 거는 것은 감싼 form의 [찾기]·Enter가 한다.
// label은 화면에 보이지 않는 이름(sr-only)이고, [×]의 이름은 "<label> 지우기"다. mono면 입력 글자를 숫자 글꼴로(ID·UUID).
// invalid면 테두리를 빨강으로(입력 형식 오류). 오류 글은 화면이 칸 아래에 따로 보여 준다.
const FIELD_BASE = 'flex h-10 items-center rounded-input border bg-surface text-body text-ink focus-within:border-accent';
export const FIELD_CLASS = `${FIELD_BASE} border-dash`;

export const SearchField = ({ label, placeholder, value, onChange, onClear, className = 'w-80', mono = false, maxLength, invalid = false }) => (
  <label className={`${FIELD_BASE} ${invalid ? 'border-crit' : 'border-dash'} ${className} gap-2 pl-3 pr-1`}>
    <Search size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
    <span className="sr-only">{label}</span>
    <input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      maxLength={maxLength}
      aria-invalid={invalid || undefined}
      className={`h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink-3 ${mono ? 'font-num placeholder:font-sans' : ''}`}
    />
    {value && (
      <button
        type="button"
        aria-label={`${label} 지우기`}
        onClick={onClear}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
      >
        <X size={14} aria-hidden="true" />
      </button>
    )}
  </label>
);
