import { useOutletContext } from 'react-router-dom';

// 분쟁 화면은 앱·웹이 같은 컴포넌트를 쓰고, 모양만 갈린다(design.md §4·§5 카드).
// 앱(C안): 회색 바탕(ground) 위 흰 카드(AppCard), 모서리 20, 테두리 없음.
// 웹(B안): 흰 바탕(surface) 위 회색 카드(surface-2), 모서리 16, 테두리 없음. 목록은 카드 없이 줄 사이 line.
// isApp은 DisputePage가 Outlet context로 넘긴다. AI 상담처럼 Outlet 밖 화면은 context가 없어 웹으로 본다(그 화면은 isApp을 직접 넘긴다).
export const useIsDisputeApp = () => useOutletContext()?.isApp ?? false;
