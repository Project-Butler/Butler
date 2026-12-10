import { useCommunitySurface } from './CommunitySurface';

// 앱 글쓰기 · 글 수정 · 투표 만들기 화면(pages/CommunityPostWritePage · CommunityPollWritePage)의 폼 바탕.
// 회색 바탕(ground) 위라 흰 카드 안에(테두리 없음). 웹은 이 화면 대신 목록 위 팝업을 쓴다 — 웹이면 바탕 없이 안쪽만.
export const FormSurface = ({ className = '', children }) => {
  const { isApp } = useCommunitySurface();
  return <div className={`${isApp ? 'rounded-panel bg-surface px-4 py-4' : ''} ${className}`}>{children}</div>;
};
