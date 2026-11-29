import { generatePath, matchPath } from 'react-router-dom';

// 관리자 화면은 앱 안에서 /admin 아래에 놓인다(임대인 /landlord, 임차인 /tenant와 겹치지 않게).
// 아래 ROUTE_TABLE의 경로는 이 접두어 기준의 상대 경로이고, 접두어는 buildLocation·resolveViewKey가 붙이고 뗀다.
// <Routes>는 /admin/* 안에서 접두어 없는 경로로 맞춘다.
export const BASE_PATH = '/admin';

// 메인 대시보드. '/admin'으로 들어오면 여기로 보낸다. Navigate에는 접두어를 포함한 HOME_PATH를 쓴다.
const HOME = '/dashboard';
export const HOME_PATH = `${BASE_PATH}${HOME}`;

// 화면 key ↔ URL 경로. 화면 컴포넌트는 onNavigate(key, params)로 이동하고, 이 파일이 key를 경로로 바꾼다.
// 운영 API가 붙기 전인 메뉴(계약 등)도 경로는 미리 정해 두고, App이 '준비 중' 화면을 보여 준다.
// navKey: 메뉴에 없는 하위 화면(상세)에서 켜 둘 메뉴 key.
export const ROUTE_TABLE = [
  { key: 'dashboard', path: HOME },
  { key: 'users', path: '/users' },
  { key: 'userDetail', path: '/users/:userId', navKey: 'users' },
  { key: 'ownerships', path: '/ownerships' },
  { key: 'verificationAttempts', path: '/ownership-verification-attempts' },
  { key: 'complexes', path: '/complexes/new' },
  { key: 'jobs', path: '/jobs' },
  { key: 'auditLogs', path: '/audit-logs' },
  { key: 'contracts', path: '/contracts' },
  { key: 'contractDetail', path: '/contracts/:contractId', navKey: 'contracts' },
  { key: 'tickets', path: '/tickets' },
  { key: 'ticketDetail', path: '/tickets/:ticketId', navKey: 'tickets' },
  { key: 'documents', path: '/documents' },
  { key: 'settings', path: '/settings' },
];

// 접두어(/admin)를 뗀다. /admin 밖의 경로('/users', '/admin-x/users')는 null이라 우연히 맞지 않는다.
const stripBase = (pathname) => {
  if (pathname === BASE_PATH) return '/';
  return pathname.startsWith(`${BASE_PATH}/`) ? pathname.slice(BASE_PATH.length) : null;
};

// 현재 경로(접두어 포함)에서 켤 메뉴 key. 표에 없는 경로는 null(AdminRoutes가 대시보드로 보낸다).
export const resolveViewKey = (pathname) => {
  const relative = stripBase(pathname);
  if (relative === null) return null;
  const route = ROUTE_TABLE.find((item) => matchPath({ path: item.path, end: true }, relative));
  return route ? (route.navKey ?? route.key) : null;
};

// 같은 화면 안에서 주소만 바뀌는 이동(필터·쪽 번호는 쿼리라 경로에 들어 있지 않다)은 같은 묶음이다. 묶음이 같으면 화면을 다시 만들지 않고 그대로 갱신하고,
// 묶음이 바뀌어야(다른 메뉴, 목록 → 상세, 다른 대상의 상세) 새 화면의 데이터가 준비되는 동안 지금 화면을 둔다(ReadyGate).
// 메뉴 key(navKey)는 목록과 상세가 같아서 쓰지 않고 화면 key 에 대상(경로 파라미터)을 붙인다. 표에 없는 주소는 그 경로 자체가 묶음이다.
export const resolvePageGroup = (pathname) => {
  const relative = stripBase(pathname);
  if (relative === null) return pathname;
  for (const route of ROUTE_TABLE) {
    const match = matchPath({ path: route.path, end: true }, relative);
    if (match) {
      const target = Object.values(match.params).join('/');
      return target ? `${route.key}:${target}` : route.key;
    }
  }
  return relative;
};

// params: 경로 파라미터(예: { userId }). search: 쿼리 문자열(예: '?page=2'). 돌려주는 pathname은 접두어를 포함한다.
export const buildLocation = (key, params, search) => {
  const route = ROUTE_TABLE.find((item) => item.key === key);
  return { pathname: route ? `${BASE_PATH}${generatePath(route.path, params)}` : HOME_PATH, search };
};
