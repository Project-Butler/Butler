import { useRef } from 'react';
import { getRadioTabIndex, handleRadioKeyDown } from './radioGroupKeys';

// 하나만 고르는 알약 칩 묶음(design.md §7-8 모양, 라디오 그룹). 폼 안 '방' 같은 선택에 쓴다.
// options: [{ value, label }] — 값 ''(빈 문자열)도 하나의 선택지(예: '방 없음'). onGround: 앱 회색 바탕 위면 꺼진 칩을 흰색으로.
// allowEmpty: 고른 칩을 다시 누르면 빠진다(onChange('')) — 고르지 않아도 되는 칸(임차인 요청의 방).
export const ChoiceChips = ({ label, options, value, onChange, disabled = false, onGround = false, allowEmpty = false }) => {
  const groupRef = useRef(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const handleKeyDown = (event, index) =>
    handleRadioKeyDown(event, index, [...(groupRef.current?.querySelectorAll('[role="radio"]') ?? [])], (target) => onChange(options[target].value));
  return (
    <div ref={groupRef} role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value || 'none'}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={getRadioTabIndex(index, selectedIndex)}
            disabled={disabled}
            onClick={() => onChange(selected && allowEmpty ? '' : option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-h-9 whitespace-nowrap rounded-full px-3 text-label font-medium transition-colors disabled:opacity-60 ${
              selected ? 'bg-accent text-white' : `${onGround ? 'bg-surface' : 'bg-surface-2'} text-ink-2 hover:text-ink`
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
};
