import { useOutletContext } from 'react-router-dom';

// 분쟁 화면은 앱·웹이 같은 컴포넌트를 쓰고, 카드 면만 갈린다.
// 앱(C안, .claude/design.md §4·§5 카드): 회색 바탕(ground) 위 흰 카드, 모서리 20, 테두리 없음.
// 웹: 지금 웹 분쟁 화면 그대로(흰 카드 + 테두리, 모서리 16) — 이번 작업 범위는 앱만이다.
// isApp은 DisputePage가 Outlet context로 넘긴다. AI 상담처럼 Outlet 밖 화면은 context가 없어 웹으로 본다(그 화면은 isApp을 직접 넘긴다).
export const useIsDisputeApp = () => useOutletContext()?.isApp ?? false;

export const cardClass = (isApp) => (isApp ? 'rounded-panel bg-surface' : 'rounded-card border border-line bg-surface');

// 카드 안에 한 겹 더 놓는 면(근거 상자·근거 자료 줄·지역 칩).
export const insetClass = () => 'bg-surface-2';

// 카드(또는 카드 안 줄)를 누르는 곳의 hover 면. 휴대폰은 누른 뒤에도 hover가 남아 마우스 기기에서만(ReferenceCard 주석).
export const hoverClass = () => '[@media(hover:hover)]:hover:bg-surface-2';
