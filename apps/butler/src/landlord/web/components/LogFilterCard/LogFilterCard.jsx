import { Search, X } from 'lucide-react';
import { CheckChips } from '../CheckChips/CheckChips';

export const MAX_QUERY_LENGTH = 50;

// 하우스 로그 거르기(docs/24 시안 W-목록, U-05). 테두리 카드 대신 줄 두 개. [초기화] 버튼은 두지 않는다.
// 1줄: 호실 선택(전체 호실 = 모든 집 기록) · 검색 · 유형 칩(여러 개) / 2줄: 방 칩(여러 개, 넘치면 가로로 민다).
// - query: 검색창 글자(그대로). 보낼 값(앞뒤 공백 빼기·늦춰 보내기)은 쓰는 쪽이 정한다.
// - propertyField: 호실 고르기 칸. types·rooms: 고른 값 배열. 빈 배열 = 전체.
export const LogFilterCard = ({ query, onQueryChange, propertyField, typeOptions, types, onTypesChange, roomOptions, rooms, onRoomsChange }) => (
  <section aria-label="기록 찾기" className="space-y-2.5">
    <div className="flex items-center gap-2.5">
      {propertyField}
      <label className="flex h-10 w-72 min-w-0 items-center gap-2 rounded-input border border-dash bg-surface px-3 focus-within:border-accent">
        <Search size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
        <input
          type="search"
          aria-label="검색"
          value={query}
          maxLength={MAX_QUERY_LENGTH}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="제목·내용 검색 (예: 보일러, 누수)"
          className="min-w-0 flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button
            type="button"
            aria-label="검색어 지우기"
            onClick={() => onQueryChange('')}
            className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-3 hover:bg-surface-2 hover:text-ink"
          >
            <X size={16} />
          </button>
        )}
      </label>
      <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
      <CheckChips label="유형" options={typeOptions} values={types} onChange={onTypesChange} />
    </div>
    <div className="overflow-x-auto">
      <CheckChips label="방" options={roomOptions} values={rooms} onChange={onRoomsChange} showLabel />
    </div>
  </section>
);
