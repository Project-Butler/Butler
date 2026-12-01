import { Card } from '../Card/Card';

const HINT_TONE_CLASS = {
  ok: 'text-ok-ink',
  warn: 'text-warn-ink',
  crit: 'text-crit-ink',
  neutral: 'text-ink-3',
};

// 요약 숫자 카드 (docs/design/design.md §7-2·§8-5): 웹 회색 카드 + 큰 숫자 28/700 초록.
export const StatCard = ({ label, value, unit, hint, hintTone = 'neutral' }) => {
  return (
    <Card tone="panel">
      <p className="text-label font-normal text-ink-3">{label}</p>
      <p className="mt-2 font-num text-kpi font-bold leading-none tabular-nums text-accent">
        {value}
        {unit && <span className="ml-1 text-body font-medium text-ink-2">{unit}</span>}
      </p>
      {hint && <p className={`mt-2 text-chip font-medium ${HINT_TONE_CLASS[hintTone]}`}>{hint}</p>}
    </Card>
  );
};
