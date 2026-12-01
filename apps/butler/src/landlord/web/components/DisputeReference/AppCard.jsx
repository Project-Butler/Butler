import { ChevronRight, ExternalLink } from 'lucide-react';

// 분쟁 앱(C안) 화면의 기본 틀(.claude/design.md §5 카드·목록 줄, docs/design/design.md §6-4). 앱 홈 수리·점검 카드와 같은 모양.
// 분쟁 앱 화면은 모든 덩어리를 이 카드 한 장 + 카드 안 줄(AppRow)로 만든다(바탕 위 회색 라벨·카드 안 카드 없음).
// 흰 카드 · 모서리 20 · 안쪽 16/12 · 머리 제목 18/700 + 오른쪽 보조(14 ink-3).
export const AppCard = ({ title, aside, ariaLabel, className = '', children }) => (
  <section aria-label={ariaLabel ?? (typeof title === 'string' ? title : undefined)} className={`rounded-panel bg-surface px-4 py-3 ${className}`}>
    {(title || aside) && (
      <div className="flex items-center justify-between gap-2 pb-1">
        {title && <h2 className="min-w-0 text-section font-bold text-ink">{title}</h2>}
        {aside}
      </div>
    )}
    {children}
  </section>
);

// 카드 머리 오른쪽 링크(홈의 '확인 필요 4 >'와 같은 모양).
export const CardAside = ({ onClick, children }) => (
  <button type="button" onClick={onClick} className="flex min-h-11 shrink-0 items-center text-body text-ink-3">
    {children}
    <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
  </button>
);

// 카드 안 한 줄(홈 수리·점검 줄과 같은 모양): [그림 40] 제목 15/500 / 보조 13 ink-3 한 줄 + 끝 >(slot).
// href면 새 탭 링크(끝 아이콘은 바깥 링크 표시), onClick이면 버튼. right를 주면 끝 아이콘 대신 그것을 둔다.
export const AppRow = ({ icon, title, sub, onClick, href, right, wrap = false }) => {
  const body = (
    <>
      {icon}
      <span className="min-w-0 flex-1">
        <span className={`block text-card-sm font-medium text-ink ${wrap ? 'break-keep' : 'truncate'}`}>{title}</span>
        {sub && <span className={`block text-m-label text-ink-3 ${wrap ? 'break-keep' : 'truncate'}`}>{sub}</span>}
      </span>
      {right ??
        (href ? (
          <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
        ) : (
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
        ))}
    </>
  );
  const rowClass = 'flex min-h-11 w-full items-center gap-3 py-1.5 text-left';
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={rowClass}>
        {body}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={rowClass}>
        {body}
      </button>
    );
  }
  return <div className={rowClass}>{body}</div>;
};
