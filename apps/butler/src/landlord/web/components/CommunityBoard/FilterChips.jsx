import { FilterChip } from '@butler/ui';

// 목록 위 거르기 칩 줄(게시판 분류 · 투표 범위) — 공용 FilterChip(design.md §7-8: 테두리 없는 회색 알약, 고르면 초록 면 + 흰 글자).
// 하나는 늘 골라져 있다(고른 칩을 다시 눌러도 그대로 — 지금 값으로 onChange). 넘치면 줄을 바꾸지 않고 가로 스크롤.
// options: [{ value, label }]
export const FilterChips = ({ label, options, value, onChange }) => (
  <div role="group" aria-label={label} className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
    {options.map((option) => (
      <FilterChip key={option.value} selected={option.value === value} onClick={() => onChange(option.value)}>
        {option.label}
      </FilterChip>
    ))}
  </div>
);
