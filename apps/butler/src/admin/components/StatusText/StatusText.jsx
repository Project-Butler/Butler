// 상태를 점 + 글자로(design.md §7-4, 흰 표 줄 안에서는 칩 대신). 관리자 목록(회원·소유 관계·작업)이 같이 쓴다.
// dot: 'ok' | 'warn' | 'accent' | 'crit' | 'slot'. 글자는 진한 색, crit만 빨강 글자, slot(끝난 상태)은 흐리게.
const DOT_CLASS = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  accent: 'bg-accent',
  crit: 'bg-crit',
  slot: 'bg-slot',
};

export const StatusText = ({ dot = 'slot', children }) => (
  <span
    className={`inline-flex items-center gap-2 whitespace-nowrap text-label font-semibold ${
      dot === 'crit' ? 'text-crit-ink' : dot === 'slot' ? 'text-ink-3' : 'text-ink'
    }`}
  >
    <i aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT_CLASS[dot] ?? DOT_CLASS.slot}`} />
    {children}
  </span>
);
