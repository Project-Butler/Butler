// 카드 (docs/design/design.md §7-2). 테두리·그림자 없이 바탕과 면 색 차이로 나눈다.
// - app: 앱 회색 바탕(ground) 위 흰 카드, 모서리 20
// - panel: 웹 흰 바탕(surface) 위 회색 카드, 모서리 16
// - outline: 개편 전 모양(흰 카드 + 테두리). 화면을 새 디자인으로 옮기면서 app·panel 로 바꾸고, 다 옮기면 지운다.
const TONE_CLASS = {
  outline: 'rounded-card border border-line bg-surface p-4',
  app: 'rounded-panel bg-surface px-4 py-3',
  panel: 'rounded-card bg-surface-2 px-6 py-5',
};

export const Card = ({ children, tone = 'outline', className = '' }) => {
  return <div className={`${TONE_CLASS[tone] ?? TONE_CLASS.outline} ${className}`}>{children}</div>;
};
