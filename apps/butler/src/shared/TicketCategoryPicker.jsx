import { useRef } from 'react';
import { TicketPictogram } from '@butler/ui';
import { getRadioTabIndex, handleRadioKeyDown } from './radioGroupKeys';
import { TICKET_CATEGORY_OPTIONS } from './ticketLabels';

// 수리 요청 분류 고르기(docs/24 시안: 그림이 있는 큰 선택 칸 3개). 하나만 고른다(라디오 그룹, 화살표로 옮김).
// 임대인 웹 등록 팝업 · 임대인 앱 등록 · 임차인 작성이 같이 쓴다. compact: 앱(칸 높이 52, 그림 28).
// options·renderPicto: 다른 선택지에 같은 모양을 쓸 때(하우스 로그 유형 수리·점검·메모). 없으면 수리 요청 분류.
export const TicketCategoryPicker = ({ value, onChange, label = '분류', disabled = false, compact = false, options = TICKET_CATEGORY_OPTIONS, renderPicto }) => {
  const groupRef = useRef(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const handleKeyDown = (event, index) =>
    handleRadioKeyDown(event, index, [...(groupRef.current?.querySelectorAll('[role="radio"]') ?? [])], (target) => onChange(options[target].value));
  return (
    <div ref={groupRef} role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={getRadioTabIndex(index, selectedIndex)}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`flex items-center gap-2.5 rounded-btn border px-3 text-left font-semibold text-ink transition-colors disabled:opacity-60 ${
              compact ? 'h-[52px] text-body' : 'h-14 text-card-sm'
            } ${selected ? 'border-accent bg-accent-soft ring-1 ring-inset ring-accent' : 'border-dash bg-surface hover:bg-surface-2'}`}
          >
            {renderPicto ? renderPicto(option.value, compact ? 28 : 32) : <TicketPictogram category={option.value} size={compact ? 28 : 32} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
};
