import { getTenantStatusBadge } from './contractFormat';

// 계약 상태를 점 + 글자로(design.md §7-4, 칩 대신). 점 색: 계약 중 초록 · 만료 임박 주황 · 그 밖(시작 전·만료·해지) 회색.
const DOT = { success: 'bg-accent', warning: 'bg-warn', default: 'bg-slot' };

export const ContractStatusText = ({ contract, className = '' }) => {
  const badge = getTenantStatusBadge(contract);
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-ink ${className}`}>
      <i aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[badge.tone] ?? 'bg-slot'}`} />
      {badge.label}
    </span>
  );
};
