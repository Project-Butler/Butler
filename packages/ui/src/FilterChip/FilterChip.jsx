// 필터 칩 (docs/design/design.md §7-8). 누르면 켜지고 다시 누르면 꺼진다.
// 켜진 칩은 초록 면 + 흰 글자, 꺼진 칩은 테두리 없는 회색 알약. onGround: 앱 회색 바탕(ground) 위에 놓일 때 꺼진 칩을 흰색으로.
export const FilterChip = ({ children, selected = false, onGround = false, onClick }) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onClick}
    className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-3.5 text-label font-medium transition-colors lg:min-h-9 ${
      selected ? 'bg-accent text-white' : `${onGround ? 'bg-surface' : 'bg-surface-2'} text-ink-2 hover:text-ink`
    }`}
  >
    {children}
  </button>
);
