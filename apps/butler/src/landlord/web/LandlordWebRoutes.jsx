import { useCallback, useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { LandlordLayout } from './layout/LandlordLayout';
import { LandlordDashboard } from './dashboard/LandlordDashboard';
import { BuildingListPage } from './pages/BuildingListPage';
import { ContractEditPage } from './pages/ContractEditPage';
import { ContractListPage } from './pages/ContractListPage';
import { ContractRegisterPage } from './pages/ContractRegisterPage';
import { DocumentBoxPage } from './pages/DocumentBoxPage';
import { ManagementLogListPage } from './pages/ManagementLogListPage';
import { TicketListPage } from './pages/TicketListPage';
import { useGetTicketList } from './hooks/useGetTicketList';
import { useGetPropertyList } from './hooks/useGetPropertyList';
import { useGetUnreadNotifications } from './hooks/useGetUnreadNotifications';
import { BadgeRefreshContext } from './hooks/useBadgeRefresh';
import { buildNotificationMenu } from './utils/notificationMenu';
import { filterActionableTickets, toActivePropertyIds } from './utils/ticketView';
import { CommunityPage } from './pages/CommunityPage';
import { PropertyListPage } from './pages/PropertyListPage';
import { PropertyDetailPage } from './pages/PropertyDetailPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupPage } from './pages/SetupPage';
import { DisputeChatPage } from './pages/DisputeChatPage';
import { DisputeHomePage } from './pages/DisputeHomePage';
import { DisputePage } from './pages/DisputePage';
import { DisputeReferenceDetailPage } from './pages/DisputeReferenceDetailPage';
import { DisputeSearchPage } from './pages/DisputeSearchPage';
import { DisputeTopicPage } from './pages/DisputeTopicPage';
import { NoticeBox } from './components/NoticeBox/NoticeBox';
import { RenewalDialog, toRenewalNotifications } from './components/RenewalDialog/RenewalDialog';
import { THREAD_DOCK_TRIGGER_ID, ThreadDock } from './components/ThreadDock/ThreadDock';
import { clearThreadDockStorage, ThreadDockProvider, useThreadDock } from './components/ThreadDock/ThreadDockContext';
import { useGetThreadUnreadCount } from '../../shared/threads/useGetThreadUnreadCount';
import { VerificationProgressDock } from './components/VerificationProgressDock/VerificationProgressDock';
import { useGetContract } from '../../shared/useGetContract';
import { useGetContractList } from './hooks/useGetContractList';
import { useHistoryDraft } from './hooks/useHistoryDraft';
import { useApplyDisplaySettings } from './hooks/useDisplaySettings';
import { useGetOwnershipRenewalNoticeList } from './hooks/useGetOwnershipRenewalNoticeList';
import { ReadyGate, useShellHold } from '../../shared/ReadyGate/ReadyGate';
import { buildLocation, HOME_PATH, resolvePageGroup, resolveViewKey } from './routes';
import { PageSkeleton } from '@butler/ui';

// 화면 전환은 react-router로 하고, 경로 표는 routes.js에 있다. 이 컴포넌트는 앱의 /landlord/* 아래에 놓인다(주소 접두어는 routes.js).
// 화면 컴포넌트는 그대로 onNavigate(key, params, { replace })로 이동한다. navigate가 key를 경로로 바꿔 준다.
// 로그인·세션·역할 확인은 앱 최상위(App, RequireRole)가 하고, 여기는 user 등을 props 로 받는다.

// 하위 화면은 사이드바에서 '내 부동산'을 선택된 메뉴로 보여 준다. 초기 세팅은 홈 아래.
const NAV_KEY_BY_VIEW = {
  properties: 'buildingList',
  propertyDetail: 'buildingList',
  propertyRegister: 'buildingList',
  propertyVerify: 'buildingList',
  contracts: 'leases',
  contractRegister: 'leases',
  contractEdit: 'leases',
  contractInvite: 'leases',
  contractDetail: 'leases',
  logs: 'log',
  logRegister: 'log',
  logEdit: 'log',
  logDetail: 'log',
  ticketRegister: 'tickets',
  ticketDetail: 'tickets',
  propertyLogRegister: 'buildingList',
  setup: 'home',
  disputeReference: 'disputes',
  disputeChat: 'disputes',
  disputeSearch: 'disputes',
  disputeTopic: 'disputes',
  communityBriefing: 'community',
  communityNews: 'community',
  communityMarket: 'community',
  communityBoard: 'community',
  communityPolls: 'community',
  communityPostRegister: 'community',
  communityPostEdit: 'community',
  communityPostDetail: 'community',
  communityPollRegister: 'community',
  communityPollDetail: 'community',
};
const SUB_TITLE_BY_VIEW = {
  properties: '예전 소유',
  propertyDetail: '호실 상세',
  propertyRegister: '부동산 등록',
  propertyVerify: '권리자 인증',
  contracts: '계약 목록',
  contractRegister: '계약 등록',
  contractEdit: '계약 수정',
  contractInvite: '임차인 초대',
  contractDetail: '계약 상세',
  logs: '기록 목록',
  logRegister: '기록 추가',
  logEdit: '기록 수정',
  logDetail: '기록 상세',
  tickets: '요청 목록',
  ticketRegister: '요청 등록',
  ticketDetail: '요청 상세',
  propertyLogRegister: '기록 추가',
  setup: '초기 세팅',
  disputeSearch: '자료 찾기',
  disputeTopic: '상황별 안내',
  disputeReference: '사례 상세',
  communityBriefing: '브리핑',
  communityNews: '뉴스',
  communityMarket: '시세',
  communityBoard: '게시판',
  communityPolls: '투표',
  communityPostRegister: '글쓰기',
  communityPostEdit: '글 수정',
  communityPostDetail: '글 상세',
  communityPollRegister: '투표 만들기',
  communityPollDetail: '투표 상세',
};

// 라우트 요소: 경로 파라미터를 화면 props로 옮긴다. id가 바뀌면 화면 상태를 새로 시작한다(key).
// 내 부동산(/buildings)과 부동산 등록(/properties/new)은 같은 화면이다(docs/25 D-03). 등록은 목록 위 폼 팝업.
// 닫으면 목록으로 바꾸고, 저장하면 그 호실 상세 위 권리자 인증 팝업으로 간다(기록 바꿈, 지금 등록 화면과 같음).
const BuildingListRoute = ({ isRegisterOpen = false, ...pageProps }) => {
  const { state } = useLocation();
  const { onNavigate } = pageProps;
  const openRegister = useCallback(() => onNavigate('propertyRegister'), [onNavigate]);
  const closeRegister = useCallback(() => onNavigate('buildingList', {}, { replace: true }), [onNavigate]);
  const handleRegistered = useCallback(
    (result) => onNavigate('propertyVerify', { propertyId: result.property.id, ...(result.notice && { notice: result.notice }) }, { replace: true }),
    [onNavigate],
  );
  return (
    <BuildingListPage
      params={{ notice: state?.notice }}
      isRegisterOpen={isRegisterOpen}
      onOpenRegister={openRegister}
      onCloseRegister={closeRegister}
      onRegistered={handleRegistered}
      {...pageProps}
    />
  );
};

// 호실 상세·권리자 인증(/properties/:id/verify)·기록 추가(/properties/:id/logs/new)는 같은 화면이다. 뒤 둘은 호실 상세 위 팝업.
// 같은 요소·key라 팝업을 열고 닫아도 호실 상세를 다시 불러오지 않는다.
// 호실 상세에서 연 팝업(state.fromDetail)은 뒤로 가서 닫고(뒤로가기와 같다), 바로 들어온 주소면 호실 상세로 바꾼다.
const PropertyDetailRoute = ({ isVerifyOpen = false, isLogModalOpen = false, ...pageProps }) => {
  const { propertyId } = useParams();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const { onNavigate } = pageProps;
  // 인증 팝업(state.fromDetail)·기록 추가 팝업(state.fromPage) 모두 호실 상세에서 열었으면 뒤로 가서 닫는다.
  const closeOverlay = useCallback(() => {
    if (state?.fromDetail || state?.fromPage) window.history.back();
    else onNavigate('propertyDetail', { propertyId }, { replace: true });
  }, [state, onNavigate, propertyId]);
  const focusContractId = searchParams.get('contract') ?? undefined;
  // 계약 등록 직후 초대 팝업(state.inviteContractId)은 한 번만: 팝업을 띄우면 같은 주소로 바꿔 state를 지운다.
  const inviteContractId = isVerifyOpen || isLogModalOpen ? undefined : state?.inviteContractId;
  const clearInviteState = useCallback(
    () => onNavigate('propertyDetail', { propertyId, contractId: focusContractId }, { replace: true }),
    [onNavigate, propertyId, focusContractId],
  );
  return (
    <PropertyDetailPage
      key={propertyId}
      propertyId={propertyId}
      focusContractId={focusContractId}
      inviteContractId={inviteContractId}
      onInviteHandled={clearInviteState}
      isVerifyOpen={isVerifyOpen}
      verifyNotice={isVerifyOpen ? state?.notice : undefined}
      onCloseVerify={closeOverlay}
      isLogModalOpen={isLogModalOpen}
      onCloseLogModal={closeOverlay}
      {...pageProps}
    />
  );
};

const PropertyListRoute = (pageProps) => {
  // 예전 소유 호실 등 관계별 호실 목록(내 부동산에서 들어온다)
  const [searchParams] = useSearchParams();
  return <PropertyListPage relation={searchParams.get('relation') ?? 'OWNER'} {...pageProps} />;
};

// 하우스 로그 목록·기록 상세(/logs/:logId)·기록 추가(/logs/new)·수정(/logs/:logId/edit)은 같은 화면이다.
// 상세는 오른쪽 패널, 추가·수정은 가운데 팝업. 화면에서 연 팝업(state.fromPage)은 뒤로 가서 닫고, 바로 들어온 주소면 목록 주소로 바꾼다.
const ManagementLogListRoute = ({ modalMode, ...pageProps }) => {
  const { logId } = useParams();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const { onNavigate } = pageProps;
  const propertyId = searchParams.get('propertyId') ?? undefined;
  const showAll = searchParams.get('all') === '1';
  const modal = modalMode === 'create' ? {} : modalMode === 'edit' ? { logId } : null;
  const openModal = useCallback(
    (next) =>
      next.logId
        ? onNavigate('logEdit', { logId: next.logId, propertyId, fromPage: true })
        : onNavigate('logRegister', { propertyId, fromPage: true }),
    [onNavigate, propertyId],
  );
  const closeModal = useCallback(() => {
    if (state?.fromPage) window.history.back();
    else if (modalMode === 'edit') onNavigate('logDetail', { logId }, { replace: true });
    else onNavigate('logs', { propertyId, all: showAll }, { replace: true });
  }, [state, modalMode, onNavigate, logId, propertyId, showAll]);
  return (
    <ManagementLogListPage
      propertyId={propertyId}
      showAll={showAll}
      selectedLogId={modalMode ? undefined : logId}
      modal={modal}
      onOpenModal={openModal}
      onCloseModal={closeModal}
      {...pageProps}
    />
  );
};

// 유지보수 요청 목록·요청 상세(/tickets/:ticketId)·요청 등록(/tickets/new)은 같은 화면이다(docs/10 D4).
// 상세는 오른쪽 패널, 등록은 가운데 팝업. 앱 목록이 넘기는 state.complete 면 완료 팝업을 바로 연다.
const TicketListRoute = ({ isRegisterOpen = false, ...pageProps }) => {
  const { ticketId } = useParams();
  const [searchParams] = useSearchParams();
  const { state, key: locationKey } = useLocation();
  const { onNavigate } = pageProps;
  const propertyId = searchParams.get('propertyId') ?? undefined;
  const openRegister = useCallback(() => onNavigate('ticketRegister', { propertyId }), [onNavigate, propertyId]);
  const closeRegister = useCallback(
    (created) =>
      created?.ticketId
        ? onNavigate('ticketDetail', { ticketId: created.ticketId }, { replace: true })
        : onNavigate('tickets', { propertyId }, { replace: true }),
    [onNavigate, propertyId],
  );
  return (
    <TicketListPage
      propertyId={propertyId}
      selectedTicketId={ticketId}
      navKey={locationKey}
      completeOnOpen={Boolean(state?.complete)}
      isRegisterOpen={isRegisterOpen}
      onOpenRegister={openRegister}
      onCloseRegister={closeRegister}
      {...pageProps}
    />
  );
};

// 계약 등록(/contracts/new)은 계약 목록 위 폼 팝업이다(docs/25 D-03). 닫으면 연 화면으로 돌아가고(뒤로가기와 같다),
// 주소로 바로 들어왔으면(이전 기록 없음) 계약 목록으로 바꾼다.
const ContractRegisterRoute = (pageProps) => {
  const [searchParams] = useSearchParams();
  const { key: locationKey } = useLocation();
  const { onNavigate } = pageProps;
  const propertyId = searchParams.get('propertyId') ?? undefined;
  const renewFrom = searchParams.get('renewFrom') ?? undefined;
  const close = useCallback(() => {
    if (locationKey !== 'default') window.history.back();
    else onNavigate('contracts', {}, { replace: true });
  }, [locationKey, onNavigate]);
  // 미리 채울 값(호실·이전 계약)이 바뀌면 팝업 상태를 새로 시작한다(key).
  return (
    <>
      <ContractListPage {...pageProps} />
      <ContractRegisterPage key={`${propertyId}-${renewFrom}`} params={{ propertyId, renewFrom }} onClose={close} {...pageProps} />
    </>
  );
};

// 계약 상세 페이지는 호실 상세의 계약 영역으로 합쳤다. 예전 주소(/contracts/:id, 알림·북마크)는 그 계약의 호실 상세로 보낸다.
const ContractDetailRoute = ({ onNavigate, onUnauthorized }) => {
  const { contractId } = useParams();
  const contractQuery = useGetContract(contractId, { onUnauthorized });
  const propertyId = contractQuery.data?.property.id;
  useEffect(() => {
    if (propertyId) onNavigate('propertyDetail', { propertyId, contractId }, { replace: true });
  }, [propertyId, contractId, onNavigate]);
  if (contractQuery.error) return <NoticeBox>{contractQuery.error.message}</NoticeBox>;
  return <PageSkeleton variant="detail" />;
};

// 임차인 초대 주소(/contracts/:id/invite, 앱 M15)는 웹에선 그 계약의 호실 상세로 보내 초대 팝업(A1)을 띄운다.
const ContractInviteRoute = ({ onNavigate, onUnauthorized }) => {
  const { contractId } = useParams();
  const contractQuery = useGetContract(contractId, { onUnauthorized });
  const propertyId = contractQuery.data?.property.id;
  useEffect(() => {
    if (propertyId) onNavigate('propertyDetail', { propertyId, inviteContractId: contractId }, { replace: true });
  }, [propertyId, contractId, onNavigate]);
  if (contractQuery.error) return <NoticeBox>{contractQuery.error.message}</NoticeBox>;
  return <PageSkeleton variant="detail" />;
};

// 서류함: 고른 호실은 주소(?propertyId)에 남는다. 없거나 내 호실이 아니면 화면이 첫 호실로 바꾼다.
const DocumentBoxRoute = ({ userId, ...pageProps }) => {
  const [searchParams] = useSearchParams();
  return <DocumentBoxPage propertyId={searchParams.get('propertyId') ?? undefined} userId={userId} {...pageProps} />;
};

// 계약 수정(/contracts/:id/edit)은 그 계약 호실 상세 위 폼 팝업이다(docs/25 D-03). 닫거나 저장하면 연 화면으로 돌아가고,
// 주소로 바로 들어왔으면 그 호실 상세로 바꾼다.
const ContractEditRoute = (pageProps) => {
  const { contractId } = useParams();
  const { key: locationKey } = useLocation();
  const { onNavigate, onUnauthorized } = pageProps;
  const propertyId = useGetContract(contractId, { onUnauthorized }).data?.property.id;
  const close = useCallback(() => {
    if (locationKey !== 'default') window.history.back();
    else if (propertyId) onNavigate('propertyDetail', { propertyId }, { replace: true });
    else onNavigate('contracts', {}, { replace: true });
  }, [locationKey, onNavigate, propertyId]);
  return (
    <>
      {propertyId ? <PropertyDetailPage key={propertyId} propertyId={propertyId} {...pageProps} /> : <PageSkeleton variant="detail" />}
      <ContractEditPage key={contractId} contractId={contractId} onClose={close} {...pageProps} />
    </>
  );
};

// AI 상담: 사례 상세·상황 안내에서 넘긴 질문(history state draft)을 입력창에 미리 채운다.
const DisputeChatRoute = () => <DisputeChatPage initialDraft={useHistoryDraft()} />;

// 사이드바 '계약' 배지 = 만료 임박(EXPIRING_SOON) 계약 수(D-17). 로그인한 뒤에만 그려서 조회한다.
// 계약 메뉴 배지 = 만료 임박 건수. 화면을 옮길 때마다 다시 세어 등록·해지 뒤에도 맞게 한다.
// 재인증 안내(종 아이콘 목록·만료 팝업)도 여기서 읽는다. 인증을 끝내거나 만료되면 다음 화면 이동 때 맞춰진다.
const LayoutWithBadgesInner = ({ onUnauthorized, verifiedLegalDongCodes, onRefreshAuthMe, children, ...layoutProps }) => {
  const { pathname } = useLocation();
  const expiringSoon = useGetContractList({ status: 'EXPIRING_SOON', size: 1, activeOwnership: 'true' }, { onUnauthorized });
  const renewal = useGetOwnershipRenewalNoticeList({ verifiedLegalDongCodes }, { onUnauthorized });
  // 사이드바 '유지보수 요청' 옆 숫자 = 처리할 수 있는 확인 필요(접수) 요청 수(D17). 소유가 끝난 호실에 남은 요청은 뺀다(오늘 할 일과 같은 기준).
  // 목록 API 최대 100건을 받아 센다. 종 = 안 읽은 서버 알림 + 갱신 거절 통지.
  const openTickets = useGetTicketList({ status: 'OPEN', size: 100 }, { onUnauthorized });
  const ownedProperties = useGetPropertyList({ relation: 'OWNER', size: 100 }, { onUnauthorized });
  const openTicketCount = filterActionableTickets(openTickets.data?.items, toActivePropertyIds(ownedProperties.data?.items)).length;
  const unread = useGetUnreadNotifications({ onUnauthorized });
  const routerNavigate = useNavigate();
  const { refetch } = expiringSoon;
  const { refetch: refetchRenewal } = renewal;
  const { refetch: refetchTickets } = openTickets;
  const { refetch: refetchUnread } = unread;
  const visitedPathRef = useRef(pathname);
  useEffect(() => {
    // 처음 그릴 때는 훅이 이미 불러오므로 경로가 바뀔 때만 다시 센다.
    if (visitedPathRef.current === pathname) return;
    visitedPathRef.current = pathname;
    refetch();
    refetchRenewal();
    refetchTickets();
    refetchUnread();
    onRefreshAuthMe();
  }, [pathname, refetch, refetchRenewal, refetchTickets, refetchUnread, onRefreshAuthMe]);

  // 주소가 그대로인 처리(처리 시작·완료·취소·등록) 뒤에 화면이 부른다.
  const refreshBadges = useCallback(() => {
    refetchTickets();
    refetchUnread();
  }, [refetchTickets, refetchUnread]);

  // 위 막대 말풍선 = 안 읽은 메시지가 있는 대화 수(30초마다). 누르면 오른쪽 아래 대화 팝업을 열고, 열려 있으면 닫는다.
  const dock = useThreadDock();
  const threadUnreadCount = useGetThreadUnreadCount({ onUnauthorized });
  const toggleDock = () => {
    if (dock.status === 'open') dock.close();
    else if (dock.status === 'collapsed') dock.expand();
    else dock.openList();
  };

  const { onNavigate, user } = layoutProps;
  return (
    <LandlordLayout
      messages={{ count: threadUnreadCount, onClick: toggleDock, expanded: dock.status === 'open', id: THREAD_DOCK_TRIGGER_ID }}
      navBadges={{ leases: expiringSoon.data?.meta.total ?? 0, tickets: openTicketCount }}
      notifications={buildNotificationMenu({
        unread: unread.items,
        renewal: toRenewalNotifications(renewal.notices, onNavigate),
        onRead: unread.markRead,
        onOpenPath: (path) => routerNavigate(path),
      })}
      {...layoutProps}
    >
      <BadgeRefreshContext.Provider value={refreshBadges}>{children}</BadgeRefreshContext.Provider>
      <RenewalDialog userId={user.id} notices={renewal.notices} onNavigate={onNavigate} />
      {/* 권리자 인증 진행 표시(오른쪽 아래). 보고 있는 호실 상세에서는 그 호실 것을 숨긴다. */}
      <VerificationProgressDock
        currentPropertyId={pathname.match(/^\/properties\/([^/]+)/)?.[1]}
        refreshKey={pathname}
        onNavigate={onNavigate}
        onUnauthorized={onUnauthorized}
        chatDock={dock.status === 'closed' ? 'none' : dock.status}
      />
      {/* 임대인·임차인 대화 팝업(오른쪽 아래, docs/19 P1~P4). 화면을 옮겨도 그대로다. */}
      <ThreadDock />
    </LandlordLayout>
  );
};

// 대화 팝업 상태는 레이아웃 안에서 화면을 옮겨도 유지되도록 여기서 감싼다.
const LayoutWithBadges = (props) => (
  <ThreadDockProvider userId={props.user.id} onUnauthorized={props.onUnauthorized} onNavigate={props.onNavigate}>
    <LayoutWithBadgesInner {...props} />
  </ThreadDockProvider>
);

export const LandlordWebRoutes = ({ user, verifiedLegalDongCodes, onLogout: onLogoutProp, onUnauthorized: onUnauthorizedProp, onRefreshMe }) => {
  // 로그인이 풀리거나 로그아웃하면 기억해 둔 대화 팝업을 먼저 지운다(같은 탭에서 다시 로그인했을 때 되살아나지 않게).
  const userId = user.id;
  const onUnauthorized = useCallback(() => {
    clearThreadDockStorage(userId);
    onUnauthorizedProp?.();
  }, [userId, onUnauthorizedProp]);
  const onLogout = useCallback(
    (...args) => {
      clearThreadDockStorage(userId);
      return onLogoutProp?.(...args);
    },
    [userId, onLogoutProp],
  );
  const location = useLocation();
  const routerNavigate = useNavigate();
  const locationRef = useRef(location);
  locationRef.current = location;
  // 화면 설정(테마·밀도·글자 크기)을 <html>에 적용한다. 임대인 웹을 떠나면 걷는다.
  useApplyDisplaySettings();

  const navigate = useCallback(
    (key, params = {}, { replace = false } = {}) => {
      const { pathname, search = '', state } = buildLocation(key, params);
      const current = locationRef.current;
      // 이미 보고 있는 화면(같은 경로·쿼리)이면 기록을 더 쌓지 않는다.
      if (!replace && pathname === current.pathname && search === current.search) return;
      routerNavigate({ pathname, search }, { replace, state });
    },
    [routerNavigate],
  );

  const viewKey = resolveViewKey(location.pathname);
  const pageProps = { onNavigate: navigate, onUnauthorized, verifiedLegalDongCodes, onVerified: onRefreshMe };
  // 처음 열 때(새로고침 포함)는 사이드바·알림 개수까지 첫 화면과 함께, 데이터가 준비된 뒤 한 번에 나타난다(#314).
  const { holdProps, onFirstReveal } = useShellHold();

  return (
    <div {...holdProps}>
    <LayoutWithBadges
      onUnauthorized={onUnauthorized}
      verifiedLegalDongCodes={verifiedLegalDongCodes}
      onRefreshAuthMe={onRefreshMe}
      user={user}
      onLogout={onLogout}
      activeKey={NAV_KEY_BY_VIEW[viewKey] ?? viewKey}
      subTitle={SUB_TITLE_BY_VIEW[viewKey]}
      onNavigate={navigate}
    >
      <ReadyGate location={location} group={resolvePageGroup(location.pathname)} holdFirst onFirstReveal={onFirstReveal}>
        <Routes>
          <Route path="/" element={<Navigate to={HOME_PATH} replace />} />
          <Route path="/home" element={<LandlordDashboard userName={user.name} {...pageProps} />} />
          <Route path="/buildings" element={<BuildingListRoute {...pageProps} />} />
          <Route path="/properties" element={<PropertyListRoute {...pageProps} />} />
          <Route path="/properties/new" element={<BuildingListRoute isRegisterOpen {...pageProps} />} />
          <Route path="/properties/:propertyId" element={<PropertyDetailRoute {...pageProps} />} />
          <Route path="/properties/:propertyId/verify" element={<PropertyDetailRoute isVerifyOpen {...pageProps} />} />
          <Route path="/contracts" element={<ContractListPage {...pageProps} />} />
          <Route path="/contracts/new" element={<ContractRegisterRoute {...pageProps} />} />
          <Route path="/contracts/:contractId" element={<ContractDetailRoute {...pageProps} />} />
          <Route path="/contracts/:contractId/edit" element={<ContractEditRoute {...pageProps} />} />
          <Route path="/contracts/:contractId/invite" element={<ContractInviteRoute {...pageProps} />} />
          <Route path="/logs" element={<ManagementLogListRoute {...pageProps} />} />
          <Route path="/logs/new" element={<ManagementLogListRoute modalMode="create" {...pageProps} />} />
          <Route path="/logs/:logId" element={<ManagementLogListRoute {...pageProps} />} />
          <Route path="/logs/:logId/edit" element={<ManagementLogListRoute modalMode="edit" {...pageProps} />} />
          <Route path="/tickets" element={<TicketListRoute {...pageProps} />} />
          <Route path="/tickets/new" element={<TicketListRoute isRegisterOpen {...pageProps} />} />
          <Route path="/tickets/:ticketId" element={<TicketListRoute {...pageProps} />} />
          <Route path="/properties/:propertyId/logs/new" element={<PropertyDetailRoute isLogModalOpen {...pageProps} />} />
          <Route path="/documents" element={<DocumentBoxRoute userId={user.id} {...pageProps} />} />
          <Route path="/setup" element={<SetupPage {...pageProps} />} />
          <Route path="/settings" element={<SettingsPage />} />
          {/* AI 상담. 사례 상세·상황 안내에서 넘긴 질문(history state draft)을 입력창에 미리 채운다. */}
          <Route path="/disputes/chat" element={<DisputeChatRoute />} />
          <Route path="/disputes" element={<DisputePage {...pageProps} />}>
            <Route index element={<DisputeHomePage />} />
            <Route path="search" element={<DisputeSearchPage />} />
            <Route path="topics/:topicKey" element={<DisputeTopicPage />} />
            <Route path="references/:referenceId" element={<DisputeReferenceDetailPage />} />
          </Route>
          <Route path="/community/*" element={<CommunityPage {...pageProps} />} />
          {/* 아직 화면이 없는 메뉴는 대시보드를 보여 준다(자리). */}
          <Route path="*" element={<LandlordDashboard userName={user.name} {...pageProps} />} />
        </Routes>
      </ReadyGate>
    </LayoutWithBadges>
    </div>
  );
};
