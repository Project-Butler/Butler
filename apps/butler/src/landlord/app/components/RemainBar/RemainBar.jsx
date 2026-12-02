// Created: 2026-12-02 17:08
// 계약 남은 기간 막대(앱 C안 내 자산 시안). 높이 4, 빈 곳 surface-2, 찬 곳 slot, 임박하면 warn.
// 막대 아래 한 줄: 왼쪽 left, 오른쪽 남은 날(임박하면 주황 굵게). 내 자산 호실 줄과 부동산 상세 요약이 같이 쓴다.
// remain: utils/assets toAssetCards 의 remain({ daysLeft, elapsed, isSoon }). elapsed 가 없으면(시작일 없음) 막대 없이 글만.
export const formatDaysLeft = (daysLeft) => {
  if (daysLeft > 0) return `${daysLeft}일 남음`;
  if (daysLeft === 0) return '오늘 종료';
  return `${-daysLeft}일 지남`;
};

export const RemainBar = ({ remain, left }) => (
  <div className="flex flex-col gap-1">
    {remain.elapsed != null && (
      <span aria-hidden="true" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-2">
        <span className={`block h-full rounded-full ${remain.isSoon ? 'bg-warn' : 'bg-slot'}`} style={{ width: `${remain.elapsed}%` }} />
      </span>
    )}
    <span className="flex items-baseline justify-between gap-2 font-num text-tab tabular-nums text-ink-3">
      <span className="min-w-0 truncate">{left}</span>
      <span className={`shrink-0 ${remain.isSoon ? 'font-bold text-warn-ink' : ''}`}>{formatDaysLeft(remain.daysLeft)}</span>
    </span>
  </div>
);
