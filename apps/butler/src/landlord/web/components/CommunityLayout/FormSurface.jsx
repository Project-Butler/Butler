// 앱 글쓰기 · 글 수정 · 투표 만들기 화면(pages/CommunityPostWritePage · CommunityPollWritePage)의 폼 바탕.
// 회색 바탕(ground) 위라 흰 카드 안에(테두리 없음). 이 화면들은 앱에서만 그린다 — 웹은 목록 위 팝업이 폼을 감싼다.
export const FormSurface = ({ className = '', children }) => <div className={`rounded-panel bg-surface px-4 py-4 ${className}`}>{children}</div>;
