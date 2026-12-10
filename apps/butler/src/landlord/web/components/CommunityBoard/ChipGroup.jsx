// 하나만 고르는 알약 칩 줄 — 폼 안의 고르기(글쓰기 분류 · 투표 범위 · 신고 사유). 목록 위 거르기 칩은 공용 FilterChip 을 쓴다.
// 모양은 공용 FilterChip 과 같게(테두리 없는 알약 13/500, 고르면 초록 면 + 흰 글자, 꺼진 칩은 회색).
// 공용 FilterChip 은 누를 때마다 켜고 끄는 aria-pressed 라, 값이 하나 꼭 정해지는 폼 칸은 radio 로 둔다
// required: 고르지 않은 채로 시작하는 필수 칸 — 화면 읽기에 필수임을 알린다(눈에 보이는 * 는 라벨 쪽에서)
export const ChipGroup = ({ label, options, value, onChange, disabled = false, wrap = false, required = false }) => (
  <div role="radiogroup" aria-label={label} aria-required={required || undefined} className={`flex min-w-0 gap-1.5 ${wrap ? 'flex-wrap' : 'overflow-x-auto [scrollbar-width:none]'}`}>
    {options.map((option) => {
      const isActive = option.value === value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={isActive}
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={`flex min-h-9 flex-none items-center whitespace-nowrap rounded-full px-3.5 text-label font-medium transition-colors disabled:cursor-not-allowed ${
            isActive ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
