// 목록 줄 안의 상태 · 표시 — 색 칩 대신 점 + 글자(design.md §7-4 "목록 줄 끝 점 8 + 글자 13/600", §8 "목록 줄마다 색 칩" 금지 — 12/1 결정 D3).
// 칩(Badge · ScopeChip · DdayBadge)은 상세 · 요약에만 남긴다. 웹 투표 카드 · 앱 목록 줄(투표 · 뉴스)이 같이 쓴다.
// tone: 'ok'(참여함) · 'warn'(확인 필요) · 'accent'(우리 단지) · 'muted'(미참여 · 마감 — 점 slot, 글자 ink-3)
const DOT_CLASS = { ok: 'bg-ok', warn: 'bg-warn', accent: 'bg-accent', muted: 'bg-slot' };

export const StatusDot = ({ tone = 'muted', className = '', children }) => (
  <span
    className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-label font-semibold ${tone === 'muted' ? 'text-ink-3' : 'text-ink'} ${className}`}
  >
    <i aria-hidden="true" className={`block h-2 w-2 flex-none rounded-full ${DOT_CLASS[tone] ?? DOT_CLASS.muted}`} />
    {children}
  </span>
);
