// 켬·끔 스위치(role="switch"). 이름은 label 로 읽힌다. 누르면 onChange(!checked).
// 임대인 앱 스위치(landlord/app/components/Switch)와 같은 모양이다. 임차인 코드는 임대인 폴더를 가져다 쓸 수 없어 따로 둔다.
export const Switch = ({ checked, onChange, label, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-accent' : 'bg-dash'}`}
  >
    <span
      aria-hidden="true"
      className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-surface transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
    />
  </button>
);
