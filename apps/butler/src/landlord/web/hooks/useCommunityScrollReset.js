import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isCommunityListGroupMove } from '../utils/communityNavigation';

const scrollToTop = () => window.scrollTo?.(0, 0);

// 숨은 칸 안이면(웹 ReadyGate 가 다음 화면을 숨긴 채 미리 그리는 동안) 보일 때 올린다 —
// 그리는 즉시 올리면 아직 보이는 이전 화면이 먼저 맨 위로 튄다.
// 다 올렸으면 onDone. 반환값은 기다림을 그만두는 함수(없으면 undefined).
const scrollToTopWhenShown = (anchor, onDone) => {
  const hiddenSlot = anchor?.parentElement?.closest('[hidden]');
  if (!hiddenSlot) {
    scrollToTop();
    onDone();
    return undefined;
  }
  const observer = new MutationObserver(() => {
    if (hiddenSlot.hidden) return;
    observer.disconnect();
    scrollToTop();
    onDone();
  });
  observer.observe(hiddenSlot, { attributes: true, attributeFilter: ['hidden'] });
  return () => observer.disconnect();
};

// 커뮤니티 화면 이동 때 맨 위로.
//   올린다: 새 주소로 갈 때(탭 · 필터 쿼리 · 앱의 글쓰기 · 투표 만들기 · 상세), 커뮤니티를 새로 열 때(다른 메뉴에서 · 뒤로 가기로 돌아올 때 · 로그인 직후),
//     건물을 바꿀 때(건물은 주소가 아니라 저장값이라 buildingId 로 본다)
//   두는 곳: 커뮤니티 안에서 이미 본 주소로 돌아올 때(뒤로 · 앞으로) — 브라우저가 기억한 목록 위치를 그대로 둔다.
//     keepListGroup(웹)이면 같은 목록 묶음 안에서 경로만 옮길 때도(목록 ↔ 상세 패널 · 쓰기, utils/communityNavigation) — 웹은 목록과
//     상세가 한 화면이라 보던 목록 위치를 지킨다. 앱은 목록 → 상세가 화면 이동이라 올린다.
//     주소가 바뀌지 않는 것(면적대 칩 · 더 보기 · 목록에서 상세 고르기 · 대화상자)은 이 훅이 보지 않는다.
// 웹 ReadyGate 는 화면마다 이동 종류를 늘 POP 으로 넘겨 useNavigationType 을 쓸 수 없다 — 그래서 본 적 있는 location.key 로 가린다.
// "본 주소"는 실제로 올린 뒤에 적는다. 숨은 칸에서 기다리다 그만둔 이동(개발 모드 StrictMode 의 두 번 실행 포함)은 다음 실행이 다시 기다린다.
// anchorRef: 이 화면 안의 요소(숨은 칸인지 보는 데 쓴다) · keepListGroup: 같은 목록 묶음 안 이동은 올리지 않는다(웹)
export const useCommunityScrollReset = ({ anchorRef, buildingId, keepListGroup = false }) => {
  const location = useLocation();
  const seenKeys = useRef(new Set());
  const lastPathname = useRef(null);
  const lastBuildingId = useRef(buildingId);

  useEffect(() => {
    const seen = seenKeys.current;
    const previousPathname = lastPathname.current;
    lastPathname.current = location.pathname;
    if (seen.has(location.key)) return undefined;
    if (keepListGroup && isCommunityListGroupMove(previousPathname, location.pathname)) {
      seen.add(location.key);
      return undefined;
    }
    return scrollToTopWhenShown(anchorRef.current, () => seen.add(location.key));
  }, [location.key, location.pathname, anchorRef, keepListGroup]);

  useEffect(() => {
    const previous = lastBuildingId.current;
    lastBuildingId.current = buildingId;
    // 건물 목록을 처음 받아 정해질 때(없음 → 건물)는 바꾼 것이 아니다 — 여는 때의 올림은 위 효과가 한다
    if (!previous || !buildingId || previous === buildingId) return;
    scrollToTop();
  }, [buildingId]);
};
