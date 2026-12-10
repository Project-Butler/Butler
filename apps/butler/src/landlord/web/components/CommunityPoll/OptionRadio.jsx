// 선택지 한 줄: 원형 라디오 + 문구, 고르면 accent-soft 바탕 + accent 테두리. 높이 48 이상(긴 선택지는 줄을 바꾼다)
export const OptionRadio = ({ option, checked, disabled, onChange }) => (
  <label
    className={`flex min-h-12 items-center gap-3 rounded-btn border px-3.5 py-3 text-body font-medium text-ink ${
      checked ? 'border-accent bg-accent-soft' : 'border-dash bg-surface'
    } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      aria-hidden="true"
      className={`flex h-5 w-5 flex-none items-center justify-center rounded-full border-2 bg-surface ${
        checked ? 'border-accent' : 'border-dash'
      }`}
    >
      {checked && <i className="block h-2.5 w-2.5 rounded-full bg-accent" />}
    </span>
    <input
      type="radio"
      name="community-poll-option"
      value={option.id}
      checked={checked}
      disabled={disabled}
      onChange={() => onChange(option.id)}
      className="sr-only"
    />
    <span>{option.label}</span>
  </label>
);
