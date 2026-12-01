// 투표 범위 — 상세 머리에서는 칩(ScopeChip), 목록 안에서는 글자만(scopeLabel — 목록 줄에 색 칩을 두지 않는다, design.md §8).

export const scopeLabel = (scope, dongName) => (scope === 'COMPLEX' ? '우리 단지' : dongName);

// 범위 칩: "우리 단지"(accent) / 법정동 이름(회색). 사각(rounded-chip). sm 은 위아래 여백만(앱 목록 줄), 아니면 높이 24
export const ScopeChip = ({ scope, dongName, size = 'sm' }) => (
  <span
    className={`inline-flex flex-none items-center whitespace-nowrap rounded-chip px-2 text-chip font-semibold ${size === 'sm' ? 'py-0.5' : 'h-6'} ${
      scope === 'COMPLEX' ? 'bg-accent-soft text-accent-strong' : 'bg-surface-2 text-ink-3'
    }`}
  >
    {scopeLabel(scope, dongName)}
  </span>
);
