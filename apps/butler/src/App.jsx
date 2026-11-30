import { lazy, Suspense, useLayoutEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { GuestOnly } from './auth/GuestOnly';
import { isEndingSession, prepareSession, useIdleLogout, useSessionSync, useTabHeartbeat } from './auth/idleSession';
import { getInviteTokenFromPath } from './auth/invitePath';
import { LoginPage } from './auth/LoginPage';
import { OAuthSignupPage } from './auth/OAuthSignupPage';
import { RegisterPage } from './auth/RegisterPage';
import { RequireRole } from './auth/RequireRole';
import { RootRedirect } from './auth/RootRedirect';
import { StartupFallback } from './auth/StartupFallback';
import { LOGIN_PATH, useLogout } from './auth/useLogout';
import { useSessionStore } from './store/sessionStore';
import { getSurface } from './surface/getSurface';

// 역할별 화면은 들어갈 때만 내려받는다(코드 분할). RequireRole 을 통과하기 전에는 그려지지 않으니 내려받아지지도 않는다.
const AdminRoutes = lazy(() => import('./admin/AdminRoutes').then((module) => ({ default: module.AdminRoutes })));
const LandlordWebRoutes = lazy(() => import('./landlord/web/LandlordWebRoutes').then((module) => ({ default: module.LandlordWebRoutes })));
const LandlordAppRoutes = lazy(() => import('./landlord/app/LandlordAppRoutes').then((module) => ({ default: module.LandlordAppRoutes })));
// 공개 초대 화면(/invite/:token). 링크를 연 사람만 내려받는다.
const InviteRoutes = lazy(() => import('./invite/InviteRoutes').then((module) => ({ default: module.InviteRoutes })));
const TenantRoutes = lazy(() => import('./tenant/TenantRoutes').then((module) => ({ default: module.TenantRoutes })));

// 기다리는 동안의 화면 틀 모양. 관리자는 항상 웹, 임차인·초대는 항상 앱, 임대인은 surface. 로그인·가입 등은 셸이 없다.
const fallbackShape = (pathname, surface) => {
  if (/^\/(tenant|invite)(\/|$)/.test(pathname)) return 'app';
  if (/^\/admin(\/|$)/.test(pathname)) return 'web';
  if (/^\/landlord(\/|$)/.test(pathname)) return surface;
  return null;
};

// 로그인·가입 화면은 남긴 세션으로 먼저 그리지 않는다. 세션이 끊겨 /login 으로 온 새로고침이 지난 세션을 보고
// 다시 보호 화면으로 튕겨 나가는 왕복을 만들지 않게, 확인이 끝날 때까지 기다린다.
const isGuestPath = (pathname) => pathname === LOGIN_PATH || pathname.startsWith('/register');

// 초대 화면에서 온 로그인(from 이 /invite/:token)은 PC 에서도 앱 모양이다(초대 경로는 항상 앱 모양, 개발 계획 3-2).
const LoginRoute = ({ surface }) => {
  const location = useLocation();
  const loginSurface = getInviteTokenFromPath(location.state?.from) ? 'app' : surface;
  return (
    <GuestOnly>
      <LoginPage surface={loginSurface} />
    </GuestOnly>
  );
};

// 분기는 두 번이다. ① 역할로 admin·landlord·tenant 를 고르고(RequireRole + 주소 접두어) ② 임대인이면 surface 로 web·app 을 고른다.
// 관리자는 항상 웹, 임차인은 항상 앱 화면이다. 역할 폴더는 auth·store·surface 를 import하지 못하므로 필요한 값은 props 로 넘긴다.
export const App = () => {
  const isRestoring = useSessionStore((state) => state.isRestoring);
  const user = useSessionStore((state) => state.user);
  const verifiedLegalDongCodes = useSessionStore((state) => state.verifiedLegalDongCodes);
  const restoreSession = useSessionStore((state) => state.restoreSession);
  const clearSession = useSessionStore((state) => state.clearSession);
  const refreshMe = useSessionStore((state) => state.refreshMe);
  const resumeSession = useSessionStore((state) => state.resumeSession);
  const logout = useLogout();
  const { pathname } = useLocation();
  const openedPath = useRef(pathname); // 앱을 연 주소. 시작 판단은 한 번만 하므로 그 뒤의 이동은 보지 않는다.

  // 새로고침해도 로그인이 풀리지 않게, 처음 열 때 쿠키 세션(GET /auth/me)을 확인한다.
  // 그 전에 열린 탭이 없거나(창을 모두 닫았다 옴) 30분 넘게 조작이 없었다면 남은 세션부터 끊는다(idleSession.js).
  // 끊을 세션이 아니면 이 탭에서 마지막으로 확인한 세션으로 바로 그리고(#314), 확인은 뒤에서 한다. 그래서 세션 확인과
  // 역할 화면 내려받기·데이터 요청이 동시에 진행된다. 첫 화면을 그리기 전에 정하도록 layout effect 에서 한다.
  useLayoutEffect(() => {
    const prepared = prepareSession();
    if (!isEndingSession() && !isGuestPath(openedPath.current)) resumeSession();
    prepared.then(restoreSession);
  }, [restoreSession, resumeSession]);

  useTabHeartbeat();
  // 로그인 중 30분 무조작이면 로그아웃한다. 실패하면 다음 점검(30초 뒤)에 다시 시도한다.
  useIdleLogout(Boolean(user), () => logout().catch(() => {}));
  // 다른 탭의 로그아웃은 이 탭도 로그인 화면으로, 다른 탭의 로그인은 이 탭이 로그아웃 상태일 때 세션을 다시 읽는다.
  useSessionSync(user, { onRemoteLogout: clearSession, onRemoteLogin: restoreSession });

  // 로그인·가입 화면도 surface 로 모양(웹 · 앱 M01·M02·소셜 가입)을 고른다. 역할을 모르는 화면이라 기기 기준 그대로다.
  const surface = getSurface();
  const waiting = <StartupFallback shape={fallbackShape(pathname, surface)} />;
  if (isRestoring) return waiting;

  // 화면 도중 세션이 끊기면(401) clearSession 으로 로그아웃 상태가 되고, RequireRole 이 /login 으로 보낸다.
  const roleProps = { user, verifiedLegalDongCodes, onLogout: logout, onUnauthorized: clearSession, onRefreshMe: refreshMe };
  const LandlordRoutes = surface === 'app' ? LandlordAppRoutes : LandlordWebRoutes;

  return (
    <Routes>
      <Route path="/login" element={<LoginRoute surface={surface} />} />
      <Route path="/register" element={<GuestOnly><RegisterPage surface={surface} /></GuestOnly>} />
      <Route path="/register/oauth" element={<GuestOnly><OAuthSignupPage surface={surface} /></GuestOnly>} />
      <Route
        path="/invite/:token/*"
        element={
          <Suspense fallback={waiting}>
            <InviteRoutes />
          </Suspense>
        }
      />
      <Route
        path="/admin/*"
        element={
          <RequireRole role="ADMIN">
            <Suspense fallback={waiting}>
              <AdminRoutes {...roleProps} />
            </Suspense>
          </RequireRole>
        }
      />
      <Route
        path="/landlord/*"
        element={
          <RequireRole role="LANDLORD">
            <Suspense fallback={waiting}>
              <LandlordRoutes {...roleProps} />
            </Suspense>
          </RequireRole>
        }
      />
      <Route
        path="/tenant/*"
        element={
          <RequireRole role="TENANT">
            <Suspense fallback={waiting}>
              <TenantRoutes {...roleProps} />
            </Suspense>
          </RequireRole>
        }
      />
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
};
