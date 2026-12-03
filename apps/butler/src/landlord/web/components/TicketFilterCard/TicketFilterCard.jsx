import { useRef } from 'react';
import { getRadioTabIndex, handleRadioKeyDown } from '../../../../shared/radioGroupKeys';
import { TICKET_STATUS_SEGMENTS } from '../../utils/ticketView';
import { CheckChips, chipClass } from '../CheckChips/CheckChips';

// PC 수리 요청 거르기(docs/30 #388). 테두리 카드 대신 줄 세 개. 방 거르기는 두지 않는다(방은 입력할 때만).
// 1줄 호실 선택 · 오른쪽 끝 주요 버튼(action) / 2줄 분류(여러 개) / 3줄 상태(하나만, 개수 포함).
// - propertyField: 호실 고르기 칸. segment·counts: 고른 상태 key 와 상태별 개수({ todo, all, done, canceled }, 모르면 숨김).
// - categories: 고른 값 배열. 빈 배열 = 전체. action: 첫 줄 오른쪽 끝 버튼([요청 등록]).
export const TicketFilterCard = ({ propertyField, segment, counts = {}, onSegmentChange, categoryOptions, categories, onCategoriesChange, action }) => {
  const groupRef = useRef(null);
  const selectedIndex = TICKET_STATUS_SEGMENTS.findIndex((item) => item.key === segment);
  // 화살표로 상태를 옮긴다(라디오 그룹 키보드 방식).
  const handleKeyDown = (event, index) =>
    handleRadioKeyDown(event, index, [...(groupRef.current?.querySelectorAll('[role="radio"]') ?? [])], (target) => onSegmentChange(TICKET_STATUS_SEGMENTS[target].key));
  return (
    <section aria-label="요청 거르기" className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <div className="shrink-0">{propertyField}</div>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
      <CheckChips label="분류" options={categoryOptions} values={categories} onChange={onCategoriesChange} />
      <div className="flex items-center">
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
      </div>
    </section>
  );
};
