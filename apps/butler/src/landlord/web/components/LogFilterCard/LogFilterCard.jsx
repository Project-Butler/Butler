import { CheckChips } from '../CheckChips/CheckChips';

// 하우스 로그 거르기(docs/30 #388). 테두리 카드 대신 줄 두 개. [초기화] 버튼은 두지 않는다. 방 거르기는 두지 않는다(방은 입력할 때만).
// 1줄: 호실 선택(전체 호실 = 모든 집 기록) · 오른쪽 끝 주요 버튼(action) / 2줄: 유형 칩(여러 개). 검색은 기록 목록 머리에 있다(LogSearchField).
// - propertyField: 호실 고르기 칸. types: 고른 값 배열. 빈 배열 = 전체. action: 첫 줄 오른쪽 끝 버튼([기록 추가]).
export const LogFilterCard = ({ propertyField, typeOptions, types, onTypesChange, action }) => (
  <section aria-label="기록 찾기" className="space-y-2.5">
    <div className="flex items-center gap-2.5">
      {propertyField}
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </div>
    <CheckChips label="유형" options={typeOptions} values={types} onChange={onTypesChange} />
  </section>
);
