import { useCommunitySurface } from './CommunitySurface';

// 커뮤니티 카드 한 장(design.md §7-2). 테두리 · 그림자 없이 바탕과 면 색 차이로만 나눈다.
//   웹(W-콘텐츠): 흰 바탕(surface) 위 회색 카드(surface-2), 모서리 16
//   앱: 회색 바탕(ground) 위 흰 카드(surface), 모서리 20 — 앱도 웹 화면을 그대로 쓰는 곳(건물 선택 · 글쓰기 · 빈 상태)이 있어 형태를 보고 고른다
// 공용 Card(tone="panel" | "app")를 쓰지 않는 이유: 안쪽 여백이 고정(panel px-6 py-5)이라 줄이 카드 끝까지 닿는 칸(브리핑 · 표)에서
// p-0 으로 덮어쓸 수 없고(Tailwind 순서상 px/py 가 이긴다), as · aria-label 을 넘길 수 없다 — 공용 요청 목록(계획서 8절 d · f)
// as: 감싸는 요소('div' | 'section' | 'li' …) · 나머지 props(aria-label 등)는 그대로 넘긴다. 안쪽 여백은 쓰는 쪽 className 으로.
export const CommunityCard = ({ as: Element = 'div', className = '', children, ...props }) => {
  const { isApp } = useCommunitySurface();
  return (
    <Element className={`${isApp ? 'rounded-panel bg-surface' : 'rounded-card bg-surface-2'} ${className}`} {...props}>
      {children}
    </Element>
  );
};
