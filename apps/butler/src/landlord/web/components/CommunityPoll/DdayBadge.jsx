import { Badge } from '@butler/ui';
import { daysUntilKst, formatDday } from '../../utils/communityFormat';
import { DefaultBadge } from './DefaultBadge';

// 마감까지 D-day 칩(투표 상세 · 앱 목록). 3일 이내는 빨강, 그 밖은 노랑. 마감이면 "마감".
export const DdayBadge = ({ closesAt, isClosed }) => {
  if (isClosed) return <DefaultBadge>마감</DefaultBadge>;
  const days = Math.max(daysUntilKst(closesAt), 0);
  return (
    <Badge tone={days <= 3 ? 'danger' : 'warning'} className="whitespace-nowrap font-num tabular-nums">
      {formatDday(days)}
    </Badge>
  );
};

// 목록 안(웹 투표 카드)의 D-day — 칩 대신 글자(design.md §8). 3일 이내는 임박 글자(warn-ink 700, §7-4 "기한 임박"), 그 밖은 ink-2, 마감은 ink-3.
export const DdayText = ({ closesAt, isClosed }) => {
  if (isClosed) return <span className="flex-none whitespace-nowrap text-label font-semibold text-ink-3">마감</span>;
  const days = Math.max(daysUntilKst(closesAt), 0);
  return (
    <span className={`flex-none whitespace-nowrap font-num text-label tabular-nums ${days <= 3 ? 'font-bold text-warn-ink' : 'font-semibold text-ink-2'}`}>
      {formatDday(days)}
    </span>
  );
};
