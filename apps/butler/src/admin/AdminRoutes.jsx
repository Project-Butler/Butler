import { useCallback } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { AdminLayout, NAV_ITEMS, SETTINGS_ITEM } from './layout/AdminLayout';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { AuditLogPage } from './pages/AuditLogPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { ComplexCreatePage } from './pages/ComplexCreatePage';
import { ContractDetailPage } from './pages/ContractDetailPage';
import { ContractLookupPage } from './pages/ContractLookupPage';
import { DocumentListPage } from './pages/DocumentListPage';
import { JobListPage } from './pages/JobListPage';
import { OwnershipListPage } from './pages/OwnershipListPage';
import { SettingsPage } from './pages/SettingsPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { TicketListPage } from './pages/TicketListPage';
import { UserDetailPage } from './pages/UserDetailPage';
import { UserListPage } from './pages/UserListPage';
import { VerificationAttemptListPage } from './pages/VerificationAttemptListPage';
import { ReadyGate, useShellHold } from '../shared/ReadyGate/ReadyGate';
import { buildLocation, HOME_PATH, resolvePageGroup, resolveViewKey, ROUTE_TABLE } from './routes';

// 화면 전환은 react-router로 하고, 경로 표는 routes.js에 있다. 이 컴포넌트는 앱의 /admin/* 아래에 놓인다.
// 메뉴를 옮길 때는 새 화면이 데이터까지 준비된 뒤에 한 번에 바꾼다(ReadyGate). 같은 화면 안의 필터·쪽 번호 변경은 기다리지 않는다.
// 로그인·세션·역할 확인은 앱 최상위(App, RequireRole)가 하고, 여기는 user·onLogout·onUnauthorized 를 props 로 받는다.
const LABEL_BY_KEY = Object.fromEntries([...NAV_ITEMS, SETTINGS_ITEM].map((item) => [item.key, item.label]));
// 운영 API가 붙은 화면. 여기 없는 key는 '준비 중' 화면을 보여 준다.
const PAGE_BY_KEY = {
  dashboard: AdminDashboard,
  users: UserListPage,
  userDetail: UserDetailPage,
  ownerships: OwnershipListPage,
  complexes: ComplexCreatePage,
  jobs: JobListPage,
  auditLogs: AuditLogPage,
  contracts: ContractLookupPage,
  contractDetail: ContractDetailPage,
  tickets: TicketListPage,
  ticketDetail: TicketDetailPage,
  documents: DocumentListPage,
  verificationAttempts: VerificationAttemptListPage,
  settings: SettingsPage,
};

export const AdminRoutes = ({ user, onLogout, onUnauthorized }) => {
  const location = useLocation();
  const routerNavigate = useNavigate();

  const navigate = useCallback(
    (key, params, search) => routerNavigate(buildLocation(key, params, search)),
    [routerNavigate],
  );

  const pageProps = { onNavigate: navigate, onUnauthorized };
  // 처음 열 때(새로고침 포함)는 사이드바까지 첫 화면과 함께, 데이터가 준비된 뒤 한 번에 나타난다(#314).
  const { holdProps, onFirstReveal } = useShellHold();

  return (
    <div {...holdProps}>
    <AdminLayout user={user} onLogout={onLogout} activeKey={resolveViewKey(location.pathname)} onNavigate={navigate}>
      <ReadyGate location={location} group={resolvePageGroup(location.pathname)} holdFirst onFirstReveal={onFirstReveal}>
        <Routes>
          {ROUTE_TABLE.map((route) => {
            const Page = PAGE_BY_KEY[route.key];
            const element = Page ? <Page {...pageProps} currentUser={user} /> : <ComingSoonPage title={LABEL_BY_KEY[route.key]} />;
            return <Route key={route.key} path={route.path} element={element} />;
          })}
          <Route path="*" element={<Navigate to={HOME_PATH} replace />} />
        </Routes>
      </ReadyGate>
    </AdminLayout>
    </div>
  );
};
