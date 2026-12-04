import { formatManwon } from '../../utils/contract';

// 내 부동산 오른쪽 요약 회색 카드(docs/25 시안, design.md §11: 홈에서 뺀 총 보증금·권리자 인증 요약을 여기로).
// 지금 목록 응답(호실 · 진행 중 계약 · 활성 소유 관계)으로 셀 수 있는 값만 쓴다.
// - total: 현재 소유 호실 수 · leased: 진행 중 계약이 있는 호실 수 · depositSum: 진행 중 계약 보증금 합 · verified: 인증 완료 호실 수
// 칸 막대는 10칸까지 그린다(호실이 많으면 비율로).
const MAX_CELLS = 10;

export const UnitSummaryCard = ({ total, leased, depositSum, verified }) => {
  const vacant = Math.max(0, total - leased);
  const cells = Math.min(MAX_CELLS, total);
  const filled = total === 0 ? 0 : Math.round((leased / total) * cells);
  return (
    <section aria-label="내 부동산 요약" className="rounded-card bg-surface-2 px-6 py-5">
      <h2 className="text-section font-bold text-ink">내 부동산 요약</h2>
      <div className="mt-1.5 flex items-center gap-2">
        <p className="font-num text-kpi font-bold tabular-nums text-accent">
          {leased}
          <span className="ml-1 text-body font-medium text-ink-2">/ {total}호실 계약 중</span>
        </p>
        {vacant > 0 && <span className="ml-auto rounded-full bg-warn-soft px-2.5 py-1 font-num text-chip font-semibold tabular-nums text-warn-ink">공실 {vacant}</span>}
      </div>
      {cells > 0 && (
        <div aria-hidden="true" className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${cells}, minmax(0, 1fr))` }}>
          {Array.from({ length: cells }, (_, index) => (
            <span key={index} className={`h-2.5 rounded ${index < filled ? 'bg-accent' : 'border border-dash bg-surface'}`} />
          ))}
        </div>
      )}
      <dl className="mt-4 grid gap-2.5 text-body">
        <div className="flex justify-between">
          <dt className="text-ink-2">총 보증금</dt>
          <dd className="font-num font-semibold tabular-nums text-ink">{depositSum > 0 ? formatManwon(depositSum) : '-'}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-2">권리자 인증</dt>
          <dd className="font-num font-semibold tabular-nums text-ink">
            {verified} / {total}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-2">인증이 필요한 호실</dt>
          <dd className={`font-num font-semibold tabular-nums ${total - verified > 0 ? 'text-warn-ink' : 'text-ink'}`}>{total - verified}</dd>
        </div>
      </dl>
    </section>
  );
};
