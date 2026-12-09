import { Search, X } from 'lucide-react';

export const MAX_QUERY_LENGTH = 50;

// 하우스 로그 기록 검색(docs/30 #388 B안): 테두리 없는 밑줄 검색. 자리는 [기록 추가] 아래 유형 칩 줄 오른쪽 끝(#426).
// - query: 검색창 글자(그대로). 보낼 값(앞뒤 공백 빼기·늦춰 보내기)은 쓰는 쪽이 정한다.
export const LogSearchField = ({ query, onQueryChange }) => (
  <label className="flex h-9 w-60 min-w-0 items-center gap-1.5 border-b border-dash px-0.5 focus-within:border-accent">
    <Search size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
    <input
      type="search"
      aria-label="검색"
      value={query}
      maxLength={MAX_QUERY_LENGTH}
      onChange={(event) => onQueryChange(event.target.value)}
      placeholder="기록 검색 (제목·내용)"
      className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
    />
    {query && (
      <button
        type="button"
        aria-label="검색어 지우기"
        onClick={() => onQueryChange('')}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
      >
        <X size={14} />
      </button>
    )}
  </label>
);
