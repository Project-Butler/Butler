// 관리자 화면이 데이터를 기다리는 동안 한 줄짜리 "불러오는 중입니다"(약 90px) 대신 실제 모양의 뼈대를 보여 주는지.
// 한 줄 → 20행 표로 바뀌면서 높이가 10배쯤 튀는 것이 메뉴를 옮길 때 "타닥"의 원인이었다.
// 실패 조건: 로딩 안내가 aria-busy 뼈대가 아닌 한 줄 문구(<p role="status">)임 · 표 화면이 머리글 없이 뼈대만 그림 ·
//   뼈대 행 수가 실제로 요청한 쪽 크기와 다름(데이터가 와서 높이가 바뀜) · 상세 화면에 상세 모양 뼈대가 없음.
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getAdminDashboard: vi.fn(),
  getAdminUserList: vi.fn(),
  getAdminUser: vi.fn(),
  getAdminOwnershipList: vi.fn(),
  getAdminOwnershipVerificationSetting: vi.fn(),
  getAdminOwnershipVerificationAttemptList: vi.fn(),
  getAdminJobList: vi.fn(),
  getAdminAuditLogList: vi.fn(),
  getAdminDocumentList: vi.fn(),
  getTicketList: vi.fn(),
  getTicket: vi.fn(),
  getContract: vi.fn(),
}));
// 화면 모듈이 import 할 때 쓰는 다른 api 함수는 원본 그대로 두고, 이 테스트가 다루는 함수만 대역으로 바꾼다.
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { AdminDashboard } from '../../src/admin/dashboard/AdminDashboard';
import { AuditLogPage } from '../../src/admin/pages/AuditLogPage';
import { ContractDetailPage } from '../../src/admin/pages/ContractDetailPage';
import { DocumentListPage } from '../../src/admin/pages/DocumentListPage';
import { JobListPage } from '../../src/admin/pages/JobListPage';
import { OwnershipListPage } from '../../src/admin/pages/OwnershipListPage';
import { SettingsPage } from '../../src/admin/pages/SettingsPage';
import { TicketDetailPage } from '../../src/admin/pages/TicketDetailPage';
import { TicketListPage } from '../../src/admin/pages/TicketListPage';
import { UserDetailPage } from '../../src/admin/pages/UserDetailPage';
import { UserListPage } from '../../src/admin/pages/UserListPage';
import { VerificationAttemptListPage } from '../../src/admin/pages/VerificationAttemptListPage';

const forever = () => new Promise(() => {});
const handlers = () => ({ onNavigate: vi.fn(), onUnauthorized: vi.fn(), currentUser: { id: 'admin-1', role: 'ADMIN' } });

const renderPage = (Page, { path = '/page', url = path } = {}) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path={path} element={<Page {...handlers()} />} />
      </Routes>
    </MemoryRouter>,
  );

// 화면 안의 로딩 안내가 모두 뼈대(aria-busy)인지. 한 줄 문구(<p role="status">)가 하나라도 남으면 실패한다.
const expectOnlySkeletonStatus = () => {
  const statuses = screen.getAllByRole('status');
  for (const status of statuses) expect(status).toHaveAttribute('aria-busy', 'true');
  return statuses;
};

beforeEach(() => {
  vi.resetAllMocks();
  for (const fn of Object.values(api)) if (typeof fn?.mockReturnValue === 'function') fn.mockReturnValue(forever());
});

const LIST_PAGES = [
  ['회원 목록', UserListPage, api.getAdminUserList, ['이름', '이메일', '역할', '상태', '가입일']],
  ['소유 관계 목록', OwnershipListPage, api.getAdminOwnershipList, ['호실', '소유자', '권리자 인증', '시작일', '종료', '관리']],
  ['인증 시도 목록', VerificationAttemptListPage, api.getAdminOwnershipVerificationAttemptList, ['요청 시각', '호실', '요청자', '사유', '대장', '읽은 소유자', '종료 시각']],
  ['작업 목록', JobListPage, api.getAdminJobList, ['작업', '시도', '실패 사유', '만든 시각', '관리']],
  ['감사 로그', AuditLogPage, api.getAdminAuditLogList, ['시각', '액션', '대상', '수행자', '요약']],
  ['유지보수 목록', TicketListPage, api.getTicketList, ['호실', '제목', '분류', '위치', '요청자', '접수']],
  ['문서 목록', DocumentListPage, api.getAdminDocumentList, ['등록일', '파일 이름', '종류', '크기', '첨부 위치', '호실', '등록자']],
];

describe.each(LIST_PAGES)('%s 로딩', (_name, Page, listMock, headers) => {
  it('응답 전에는 실제 표와 같은 머리글에 행만 뼈대로 채운 표를 보여 준다', () => {
    renderPage(Page);

    const [status] = expectOnlySkeletonStatus();
    for (const header of headers) expect(within(status).getByText(header)).toBeInTheDocument();
    expect(status.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
  });

  it('뼈대 행 수는 실제로 요청하는 쪽 크기와 같다(데이터가 와도 높이가 바뀌지 않는다)', () => {
    renderPage(Page);

    const [status] = expectOnlySkeletonStatus();
    const requestedSize = listMock.mock.calls[0][0].size;
    expect(requestedSize).toBeGreaterThan(0);
    expect(status.querySelectorAll('tbody tr')).toHaveLength(requestedSize);
  });
});

describe('상세·설정·대시보드 로딩', () => {
  it('회원 상세', () => {
    renderPage(UserDetailPage, { path: '/users/:userId', url: '/users/u1' });
    expectOnlySkeletonStatus();
  });

  it('유지보수 상세', () => {
    renderPage(TicketDetailPage, { path: '/tickets/:ticketId', url: '/tickets/t1' });
    expectOnlySkeletonStatus();
  });

  it('계약 상세', () => {
    renderPage(ContractDetailPage, { path: '/contracts/:contractId', url: '/contracts/c1' });
    expectOnlySkeletonStatus();
  });

  it('설정', () => {
    renderPage(SettingsPage);
    expectOnlySkeletonStatus();
  });

  it('대시보드: 처리 대기·최근 활동·최근 가입 영역이 모두 뼈대다', () => {
    renderPage(AdminDashboard);
    expect(expectOnlySkeletonStatus().length).toBeGreaterThanOrEqual(3);
  });
});

// 통계 카드는 데이터가 오면 힌트 한 줄("임대인 90 · 임차인 60")이 생겨 카드가 약 24px 커지고 아래 영역이 전부 밀린다.
// 실패 조건: 로딩 중 카드에 힌트 줄 자리가 없음(카드 안 <p> 가 2개: 이름·값).
describe('대시보드 통계 카드', () => {
  it.each(['전체 회원', '활성 소유 관계', '진행 중 계약', '처리 대기'])('%s 카드는 로딩 중에도 힌트 줄 자리를 잡아 둔다', (label) => {
    renderPage(AdminDashboard);

    const card = screen.getAllByText(label).find((element) => element.tagName === 'P').parentElement;
    expect(card.querySelectorAll('p')).toHaveLength(3); // 이름 · 값 · 힌트 자리
  });
});

// 양성 대조: 위 검사는 실제로 한 줄 문구를 잡아낸다(정말 걸러내는지).
describe('검사 자체 확인', () => {
  it('한 줄 문구(<p role="status">)는 expectOnlySkeletonStatus 에서 실패한다', () => {
    render(<p role="status">불러오는 중입니다</p>);
    expect(() => expectOnlySkeletonStatus()).toThrow();
  });
});
