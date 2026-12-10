import { createContext, useContext } from 'react';

// 커뮤니티 화면 형태 — 'web'(PC 페이지, 기본값) · 'app'(임대인 앱). CommunityPage 가 isApp 으로 정해 아래로 내려보낸다.
// 앱은 PC 커뮤니티의 모바일 버전이다: 문구 · 동작은 같고 배치 · 모양만 다르다. 화면은 앱이 자기 것으로 바꿔 끼우고(CommunityPage pages),
// 같이 쓰는 조각(틀 CommunityFrame · 대화상자 틀 · 쓰기 폼 등)만 이 값을 보고 앱 모양을 그린다.
// Sheet: 앱에서 대화상자 대신 쓰는 아래 시트(앱 틀 CommunityAppLayout 이 넘긴다). web 파일이 app/ 를 import 하지 않게 컨텍스트로 받는다.
// useSheet: 그 시트의 닫기 제어 훅(앱 BottomSheet 의 useBottomSheet) — 대화상자가 [취소] · 저장 뒤에도 시트를 내려가며 닫게
// (CommunityDialogFrame useCommunityDialogSheet). 웹은 없음 — 바로 닫힌다.
// 기본값이 웹이라 Provider 밖(웹 화면 · 테스트)은 웹 모양이다.
const CommunitySurfaceContext = createContext({ surface: 'web', isApp: false, Sheet: null, useSheet: null });

export const CommunitySurfaceProvider = ({ isApp = false, Sheet = null, useSheet = null, children }) => (
  <CommunitySurfaceContext.Provider
    value={{ surface: isApp ? 'app' : 'web', isApp, Sheet: isApp ? Sheet : null, useSheet: isApp ? useSheet : null }}
  >
    {children}
  </CommunitySurfaceContext.Provider>
);

export const useCommunitySurface = () => useContext(CommunitySurfaceContext);
