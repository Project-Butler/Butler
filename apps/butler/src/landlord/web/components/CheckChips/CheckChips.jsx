// 알약 칩 모양(design.md §7-8): 켜지면 초록 면 + 흰 글자, 꺼지면 회색 알약. 역할(radio·checkbox)은 부르는 쪽이 정한다.
export const chipClass = (selected) =>
  `inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-label font-medium transition-colors ${
    selected ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2 hover:text-ink'
  }`;

// 여러 개 고르는 칩 묶음(PC 거르기 줄: 유지보수 요청 분류·방, 하우스 로그 유형·방). 빈 배열 = 전체, [전체]를 누르면 비운다.
// showLabel: 줄 맨 앞에 이름 글자(방처럼 칩만으로 뜻이 안 보일 때).
export const CheckChips = ({ label, options, values, onChange, showLabel = false }) => {
  const toggle = (value) => onChange(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  return (
    <div role="group" aria-label={label} className="flex min-w-0 items-center gap-1.5">
      {showLabel && <span className="mr-1 shrink-0 text-label text-ink-3">{label}</span>}
      <button type="button" role="checkbox" aria-checked={values.length === 0} onClick={() => onChange([])} className={chipClass(values.length === 0)}>
        전체
      </button>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="checkbox"
          aria-checked={values.includes(option.value)}
          onClick={() => toggle(option.value)}
          className={chipClass(values.includes(option.value))}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
};
