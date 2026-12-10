import { FilterChips } from '../CommunityBoard/FilterChips';

// 투표 목록의 "진행중 / 마감". 칸 목록은 앱 투표 목록(app CommunityAppPollsPage)도 같은 것을 쓴다
export const POLL_STATUSES = [
  { value: 'OPEN', label: '진행중' },
  { value: 'CLOSED', label: '마감' },
];

// 웹은 범위 칩과 같은 공용 FilterChip 칩(12/10 #433 — 테두리 상자 세그먼트를 쓰지 않는다, 12/1 D4 를 바꿈).
// 선택이 초록 면 하나로 같아져 옆 범위 칩과 고른 모양이 섞이지 않는다.
export const StatusSegment = ({ value, onChange }) => <FilterChips label="투표 상태" options={POLL_STATUSES} value={value} onChange={onChange} />;
