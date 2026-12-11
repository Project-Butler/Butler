import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { MobileShell } from '@butler/ui';
import { ComingSoon } from '../shared/ComingSoon';
import { useNotificationUnreadCount } from '../shared/notifications/useNotificationUnreadCount';
import { useGetThreadUnreadCount } from '../shared/threads/useGetThreadUnreadCount';
import { useTenantTabs } from './hooks/useTenantTabs';
import { ContractListPage } from './pages/ContractListPage';
import { ContractPage } from './pages/ContractPage';
import { HomePage } from './pages/HomePage';
import { MyInfoPage } from './pages/MyInfoPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ThreadListPage } from './pages/ThreadListPage';
import { ThreadPage } from './pages/ThreadPage';
import { TicketDetailPage } from './pages/TicketDetailPage';
import { TicketFormPage } from './pages/TicketFormPage';
import { TicketListPage } from './pages/TicketListPage';
import { TicketSentPage } from './pages/TicketSentPage';
import { HOME_PATH, NOTIFICATIONS_PATH, SETTINGS_PATH, THREADS_PATH } from './routes';

// 탭이 있는 화면(홈 · 계약 · 수리 요청 · 내 정보). 위 막대: 알림(안 읽은 수) · 대화(안 읽은 대화 수, #305) · 내 계정.
const TabScreens = ({ user, onLogout, onUnauthorized }) => {
  const navigate = useNavigate();
  const tabs = useTenantTabs();
  const unreadCount = useNotificationUnreadCount({ onUnauthorized });
  const threadUnreadCount = useGetThreadUnreadCount({ onUnauthorized });

  return (
    <MobileShell
      shell="tenant"
      topBar={{
        notification: { count: unreadCount, onClick: () => navigate(NOTIFICATIONS_PATH) },
        message: { count: threadUnreadCount, onClick: () => navigate(THREADS_PATH) },
        avatar: { name: user.name, label: '내 계정', onClick: () => navigate(SETTINGS_PATH) },
      }}
      tabs={tabs}
    >
      <Routes>
        <Route path="/" element={<Navigate to={HOME_PATH} replace />} />
        <Route path="/home" element={<HomePage user={user} onUnauthorized={onUnauthorized} />} />
        <Route path="/contracts" element={<ContractListPage onUnauthorized={onUnauthorized} />} />
        <Route path="/tickets" element={<TicketListPage onUnauthorized={onUnauthorized} />} />
        <Route path="/tickets/:ticketId/sent" element={<TicketSentPage onUnauthorized={onUnauthorized} />} />
        <Route path="/settings" element={<MyInfoPage user={user} onLogout={onLogout} onUnauthorized={onUnauthorized} />} />
        <Route path="*" element={<ComingSoon title="준비 중인 화면" />} />
      </Routes>
    </MobileShell>
  );
};

// 대화 화면은 대화마다 새로 그린다(다른 대화로 옮기면 입력·목록 상태를 비운다).
const ThreadRoute = ({ user, onUnauthorized }) => {
  const { threadId } = useParams();
  return <ThreadPage key={threadId} threadId={threadId} user={user} onUnauthorized={onUnauthorized} />;
};

// 임차인 앱 화면: 항상 앱 셸(PC 에서는 가운데 모바일 폭). 하단 탭 홈 · 계약 · 수리 요청 · 내 정보.
// 입력 화면(요청하기·고치기)과 계약서는 뒤로 가기 바만, 요청 상세·알림은 뒤로 가기 바 + 하단 탭(접수 상태 상세는 아래 고정 버튼).
// 이 컴포넌트는 앱의 /tenant/* 아래에 놓인다. 로그인·세션은 앱 최상위가 하고, 여기는 user·onLogout·onUnauthorized 를 props 로 받는다.
export const TenantRoutes = ({ user, onLogout, onUnauthorized }) => (
  <Routes>
    <Route path="/contracts/:contractId" element={<ContractPage onUnauthorized={onUnauthorized} />} />
    <Route path="/notifications" element={<NotificationsPage onUnauthorized={onUnauthorized} />} />
    <Route path="/threads" element={<ThreadListPage user={user} onUnauthorized={onUnauthorized} />} />
    <Route path="/threads/:threadId" element={<ThreadRoute user={user} onUnauthorized={onUnauthorized} />} />
    <Route path="/tickets/new" element={<TicketFormPage onUnauthorized={onUnauthorized} />} />
    <Route path="/tickets/:ticketId/edit" element={<TicketFormPage onUnauthorized={onUnauthorized} />} />
    <Route path="/tickets/:ticketId" element={<TicketDetailPage onUnauthorized={onUnauthorized} />} />
    <Route path="*" element={<TabScreens user={user} onLogout={onLogout} onUnauthorized={onUnauthorized} />} />
  </Routes>
);
