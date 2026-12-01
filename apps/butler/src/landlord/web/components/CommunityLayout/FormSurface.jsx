import { useCommunitySurface } from './CommunitySurface';

// 글쓰기 · 글 수정 · 투표 만들기 폼의 바탕.
//   웹(W-폼, design.md §6-2): 카드 없이 흰 바탕, 섹션 제목 + 입력. 폭은 문서의 640 토큰이 없어 가장 가까운 기본 폭 max-w-2xl(672) —
//     공용 요청 목록(계획서 8절 e)
//   앱: 앱도 이 폼을 그대로 쓴다(CommunityAppLayout — 바꿔 끼우지 않은 화면). 회색 바탕(ground) 위라 흰 카드 안에(A-폼, 테두리 없음)
export const FormSurface = ({ className = '', children }) => {
  const { isApp } = useCommunitySurface();
  return <div className={`${isApp ? 'rounded-panel bg-surface px-4 py-4' : 'max-w-2xl'} ${className}`}>{children}</div>;
};
