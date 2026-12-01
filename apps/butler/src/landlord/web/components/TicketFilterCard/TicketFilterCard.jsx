import { useRef } from 'react';
import { getRadioTabIndex, handleRadioKeyDown } from '../../../../shared/radioGroupKeys';
import { TICKET_STATUS_SEGMENTS } from '../../utils/ticketView';
import { CheckChips, chipClass } from '../CheckChips/CheckChips';

// PC 수리 요청 거르기(docs/24 시안 W-목록). 테두리 카드 대신 칩 줄 두 개:
// 1줄 상태(하나만, 개수 포함) · 분류(여러 개) · 오른쪽 호실 선택 / 2줄 방(여러 개, 넘치면 가로로 민다).
// - propertyField: 호실 고르기 칸. segment·counts: 고른 상태 key 와 상태별 개수({ todo, all, done, canceled }, 모르면 숨김).
// - categories·rooms: 고른 값 배열. 빈 배열 = 전체.
export const TicketFilterCard = ({ propertyField, segment, counts = {}, onSegmentChange, categoryOptions, categories, onCategoriesChange, roomOptions, rooms, onRoomsChange }) => {
  const groupRef = useRef(null);
  const selectedIndex = TICKET_STATUS_SEGMENTS.findIndex((item) => item.key === segment);
  // 화살표로 상태를 옮긴다(라디오 그룹 키보드 방식).
  const handleKeyDown = (event, index) =>
    handleRadioKeyDown(event, index, [...(groupRef.current?.querySelectorAll('[role="radio"]') ?? [])], (target) => onSegmentChange(TICKET_STATUS_SEGMENTS[target].key));
  return (
    <section aria-label="요청 거르기" className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <div ref={groupRef} role="radiogroup" aria-label="상태" className="flex items-center gap-1.5">
          {TICKET_STATUS_SEGMENTS.map((item, index) => (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={segment === item.key}
              tabIndex={getRadioTabIndex(index, selectedIndex)}
              onClick={() => onSegmentChange(item.key)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={chipClass(segment === item.key)}
            >
              {item.label}
              {counts[item.key] != null && <b className="font-num font-bold tabular-nums">{counts[item.key]}</b>}
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
        <CheckChips label="분류" options={categoryOptions} values={categories} onChange={onCategoriesChange} />
        <div className="ml-auto shrink-0">{propertyField}</div>
      </div>
      <div className="overflow-x-auto">
        <CheckChips label="방" options={roomOptions} values={rooms} onChange={onRoomsChange} showLabel />
      </div>
    </section>
  );
};
