import { useCallback } from 'react';
import { matchPath, useNavigate } from 'react-router-dom';
import { COMMUNITY_PATH } from '../routes';

// 하위 화면의 "뒤로": 앱 안에서 들어왔으면 브라우저 뒤로가기, 주소를 직접 열었으면(돌아갈 기록 없음) fallback 으로.
// 판단은 react-router 가 history state 에 두는 idx(push 때만 오르고 replace 에는 그대로)로 한다 —
// location.key 는 replace 이동(새 글 등록 → 상세)에도 바뀌어서, 주소로 연 글쓰기에서 등록한 뒤 뒤로가 앱 밖으로 나갔다.
// 앱 화면만 쓴다 — CommunityPage 의 앱 하위 화면(쓰기 화면의 취소 · 상세의 삭제 뒤)과 앱 뒤로 가기 바(app CommunityAppLayout).
// 웹은 상세가 목록 오른쪽 패널, 쓰기가 목록 위 팝업이라 하위 화면이 없다.
export const useCommunityGoBack = (fallback) => {
  const navigate = useNavigate();
  return useCallback(() => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
};

// 커뮤니티 하위 화면(탭 첫 화면이 아닌 곳)과 그 화면의 탭 · 뒤로 갈 곳(fallback). CommunityPage 의 하위 경로와 같은 표다.
// section: 그 화면이 속한 탭(앱 뒤로 가기 바 제목 = 그 탭 이름). 건물 선택은 어느 탭에도 속하지 않는다.
// 앞에서부터 맞춰 본다 — posts/new 가 posts/:postId 보다 앞(‘new’를 글 id 로 읽지 않게).
const SUB_SCREENS = [
  { pattern: 'posts/new', section: 'board', fallback: () => `${COMMUNITY_PATH}/board` },
  { pattern: 'posts/:postId/edit', section: 'board', fallback: ({ postId }) => `${COMMUNITY_PATH}/posts/${postId}` },
  { pattern: 'posts/:postId', section: 'board', fallback: () => `${COMMUNITY_PATH}/board` },
  { pattern: 'polls/new', section: 'polls', fallback: () => `${COMMUNITY_PATH}/polls` },
  { pattern: 'polls/:pollId', section: 'polls', fallback: () => `${COMMUNITY_PATH}/polls` },
  { pattern: 'buildings', section: null, fallback: () => COMMUNITY_PATH },
];

// 주소 → { section, fallback } (하위 화면이 아니면 null — 탭 첫 화면 · /community)
export const findCommunitySubScreen = (pathname) => {
  for (const screen of SUB_SCREENS) {
    const match = matchPath(`${COMMUNITY_PATH}/${screen.pattern}`, pathname);
    if (match) return { section: screen.section, fallback: screen.fallback(match.params) };
  }
  return null;
};

// 웹 목록 묶음: 목록 · 그 목록의 상세(오른쪽 패널) · 쓰기 화면이 한 화면처럼 이어지는 주소들.
//   board: /board · /posts/new · /posts/:postId · /posts/:postId/edit
//   polls: /polls · /polls/new · /polls/:pollId
// 커뮤니티 밖이거나 다른 탭이면 null.
const LIST_GROUP_BY_SEGMENT = { board: 'board', posts: 'board', polls: 'polls' };

export const getCommunityListGroup = (pathname) => {
  if (!pathname?.startsWith(`${COMMUNITY_PATH}/`)) return null;
  const segment = pathname.slice(COMMUNITY_PATH.length + 1).split('/')[0];
  return LIST_GROUP_BY_SEGMENT[segment] ?? null;
};

// 같은 목록 묶음 안에서 주소(경로)만 옮긴 것인지 — 목록 ↔ 상세 · 쓰기. 경로가 같으면(필터 쿼리만 바뀜) 옮긴 것이 아니다.
export const isCommunityListGroupMove = (fromPathname, toPathname) => {
  if (!fromPathname || fromPathname === toPathname) return false;
  const group = getCommunityListGroup(fromPathname);
  return group !== null && group === getCommunityListGroup(toPathname);
};
