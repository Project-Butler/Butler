import { SegmentedControl } from '@butler/ui';

// 투표 목록의 "진행중 / 마감" — 공용 SegmentedControl(웹, 12/1 결정 D4). 칸 목록은 앱 투표 목록(app CommunityAppPollsPage)도 같은 것을 쓴다
export const POLL_STATUSES = [
  { value: 'OPEN', label: '진행중' },
  { value: 'CLOSED', label: '마감' },
];

// className: 폭(PC 도구 줄에서 준다)
export const StatusSegment = ({ value, onChange, className = '' }) => (
  <SegmentedControl ariaLabel="투표 상태" options={POLL_STATUSES} value={value} onChange={onChange} className={className} />
);
