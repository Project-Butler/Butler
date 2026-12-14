import { Listbox, ListboxButton, ListboxLabel, ListboxOption, ListboxOptions } from '@headlessui/react';
import { Check, ChevronDown } from 'lucide-react';
import { forwardRef, useId } from 'react';
import { RequiredMark } from '../TextField/TextField';

// 드롭다운 (브라우저 기본 <select> 대신). 가입 화면의 이메일 도메인 목록과 같은 모양·동작이다.
// - 값 하나를 고른다: value / onChange(value). 이벤트가 아니라 값을 바로 받는다.
// - options: [{ value, label, disabled? }]. 줄 사이 구분선은 { divider: true }, 묶음 제목은 { heading: '예전 호실' }.
//   값이 ''인 항목('선택 안 함' · '전체')도 그냥 고를 수 있는 항목이다.
//   value 와 같은 항목이 없으면(고르기 전) placeholder 를 흐린 글씨로 보여 준다.
// - variant: 'field'(폼 칸, 높이 48) | 'filter'(거르기 줄, 높이 40). filter 는 icon(왼쪽 아이콘)을 받을 수 있다.
// - mobile: 앱(모바일) 화면용. 글자 단계를 앱에 맞추고 목록 줄을 손가락으로 누르기 편하게 키운다.
// - label 을 주면 TextField 처럼 칸 위에 라벨을 그리고, 라벨이 따로 있는 화면은 aria-label 로 이름을 준다. required 면 라벨 옆에 빨간 *.
// - error / hint 는 칸 아래 한 줄. className 은 바깥 묶음(폭 등)에 붙는다.
// 목록은 body 에 그려서(portal) 스크롤하는 팝업·시트 안에서도 잘리지 않는다. 목록이 열려 있을 때 Esc 는 목록만 닫고 바깥 팝업은 닫지 않는다(Headless UI 가 그 키 이벤트를 거기서 멈춘다).
const BUTTON_BASE = 'group flex w-full items-center gap-2 rounded-input border bg-surface text-left outline-none transition-colors';
const VARIANT_CLASS = {
  field: 'h-12 px-3.5',
  filter: 'h-10 px-3',
};

// Headless UI 의 ListboxButton 은 자기 aria-describedby(비어 있음)로 우리가 준 값을 덮어쓴다. 오류·안내 문구를 칸에 잇기 위해 마지막에 다시 넣는다.
const DescribedButton = forwardRef(({ describedBy, ...props }, ref) => <button ref={ref} {...props} aria-describedby={describedBy} />);
DescribedButton.displayName = 'DescribedButton';

const renderOption = (option, index, mobile) => {
  if (option.divider) return <div key={`divider-${index}`} role="presentation" className="mx-2 my-1 border-t border-line" />;
  if (option.heading) {
    return (
      <div key={`heading-${index}`} role="presentation" className="px-3 pb-1 pt-2 text-chip font-semibold text-ink-3">
        {option.heading}
      </div>
    );
  }
  return (
    <ListboxOption
      key={option.value}
      value={option.value}
      disabled={option.disabled}
      className={`flex cursor-pointer items-center justify-between gap-2 rounded-chip px-3 ${mobile ? 'min-h-11 py-2.5 text-body' : 'py-2 text-body'} text-ink data-[disabled]:cursor-not-allowed data-[disabled]:text-ink-3 data-[focus]:bg-accent-soft data-[selected]:font-semibold data-[selected]:text-accent-strong`}
    >
      {({ selected }) => (
        <>
          <span className="min-w-0 truncate" title={typeof option.label === 'string' ? option.label : undefined}>
            {option.label}
          </span>
          {selected && <Check size={16} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />}
        </>
      )}
    </ListboxOption>
  );
};

export const Select = ({
  label,
  required = false,
  hint,
  error,
  value,
  onChange,
  options,
  placeholder = '선택',
  disabled = false,
  mobile = false,
  variant = 'field',
  icon,
  id,
  className = '',
  ...buttonProps
}) => {
  const generatedId = useId();
  const buttonId = id ?? generatedId;
  const messageId = `${buttonId}-message`;
  const hasMessage = Boolean(error || hint);
  const selectedOption = options.find((option) => !option.divider && !option.heading && option.value === value);

  const textSize = variant === 'filter' ? 'text-body' : mobile ? 'text-body' : 'text-card';
  const borderClass = error ? 'border-crit' : 'border-dash hover:border-ink-3 focus-visible:border-accent data-[open]:border-accent';
  const stateClass = disabled ? 'cursor-not-allowed bg-surface-2 text-ink-3 hover:border-dash' : 'cursor-pointer text-ink';
  const labelSize = mobile ? 'text-m-label' : 'text-label';
  const messageSize = mobile ? 'text-m-sub' : 'text-chip';

  return (
    <Listbox value={value} onChange={onChange} disabled={disabled} modal={false}>
      <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
        {label && (
          <ListboxLabel className={`${labelSize} font-semibold text-ink`}>
            {label}
            {required && <RequiredMark />}
          </ListboxLabel>
        )}
        <ListboxButton
          id={buttonId}
          aria-invalid={error ? true : undefined}
          as={DescribedButton}
          describedBy={hasMessage ? messageId : undefined}
          className={`${BUTTON_BASE} ${VARIANT_CLASS[variant]} ${textSize} ${borderClass} ${stateClass}`}
          {...buttonProps}
        >
          {icon && <span className="shrink-0 text-ink-3">{icon}</span>}
          <span className={`min-w-0 flex-1 truncate ${selectedOption ? '' : 'text-ink-3'}`}>{selectedOption ? selectedOption.label : placeholder}</span>
          <ChevronDown size={16} strokeWidth={2.25} className="shrink-0 text-ink-3 transition-transform group-data-[open]:rotate-180" aria-hidden="true" />
        </ListboxButton>
        <ListboxOptions
          anchor={{ to: 'bottom start', gap: 6, padding: 12 }}
          className="z-[70] max-h-64 w-[var(--button-width)] overflow-y-auto overscroll-contain rounded-input border border-dash bg-surface p-1 shadow-lg outline-none"
        >
          {options.map((option, index) => renderOption(option, index, mobile))}
        </ListboxOptions>
        {error ? (
          <p id={messageId} className={`${messageSize} text-crit-ink`}>
            {error}
          </p>
        ) : (
          hint && (
            <p id={messageId} className={`${messageSize} text-ink-3`}>
              {hint}
            </p>
          )
        )}
      </div>
    </Listbox>
  );
};
