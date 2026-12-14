// 관리자 나머지 화면 정리(docs/34 #412). 회원·감사 로그 거르기, 작업 즉시 갱신 버튼 자리, 계약 최근 기록. 단지 등록은 ComplexCreatePage.test.jsx(#471).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getAdminUserList: vi.fn(),
  getAdminAuditLogList: vi.fn(),
  getAdminJobList: vi.fn(),
}));
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { pickOption } from '../support/select';
import { AuditLogPage } from '../../src/admin/pages/AuditLogPage';
import { ContractLookupPage } from '../../src/admin/pages/ContractLookupPage';
import { JobListPage } from '../../src/admin/pages/JobListPage';
import { UserListPage } from '../../src/admin/pages/UserListPage';

const NOW = '2026-12-08T01:00:00Z';
const CONTRACT_ID = '00000000-0000-4000-8000-000000000301';
const RESOURCE_ID = '00000000-0000-4000-8000-000000000302';
const pageOf = (items) => ({ data: items, meta: { page: 1, size: 20, total: items.length, hasNext: false } });
const cursorOf = (items) => ({ data: items, meta: { nextCursor: null, hasNext: false } });
const auditLog = (overrides = {}) => ({
  id: 'l1',
  createdAt: NOW,
  action: 'CONTRACT_CREATED',
  resourceType: 'CONTRACT',
  resourceId: CONTRACT_ID,
  actorType: 'USER',
  actorId: '00000000-0000-4000-8000-000000000001',
  summary: null,
  ...overrides,
});

const LocationProbe = () => <output data-testid="location">{useLocation().search}</output>;

const renderAt = (Page, url, onNavigate = vi.fn()) => {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <Page onNavigate={onNavigate} onUnauthorized={vi.fn()} />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
  return onNavigate;
};

const lastCall = (fn) => fn.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.resetAllMocks();
  api.getAdminUserList.mockResolvedValue(
    pageOf([{ id: 'u1', name: '김집주', email: 'a@butler.test', role: 'LANDLORD', status: 'SUSPENDED', createdAt: NOW }]),
  );
  api.getAdminAuditLogList.mockResolvedValue(cursorOf([auditLog()]));
  api.getAdminJobList.mockResolvedValue(cursorOf([{ id: 'j1', type: 'JUSO_SYNC', status: 'FAILED', attempts: 1, error: null, createdAt: NOW }]));
});

describe('회원 목록', () => {
  it('역할 칩 줄에 전체가 있고, 고르면 바로 걸린다. 상태는 점 + 글자로 보인다', async () => {
    renderAt(UserListPage, '/users?role=TENANT');
    await screen.findByText('김집주');
    expect(within(screen.getByRole('table')).getByText('정지')).toBeInTheDocument();
    expect(lastCall(api.getAdminUserList)).toMatchObject({ role: 'TENANT' });

    await userEvent.click(within(screen.getByRole('group', { name: '역할' })).getByRole('button', { name: '전체' }));
    await waitFor(() => expect(lastCall(api.getAdminUserList).role).toBeUndefined());

    await userEvent.click(within(screen.getByRole('group', { name: '상태' })).getByRole('button', { name: '정지' }));
    await waitFor(() => expect(lastCall(api.getAdminUserList)).toMatchObject({ status: 'SUSPENDED' }));
  });

  it('검색어는 [찾기]로 걸고, 칸 안 [×]로 지우면 바로 풀린다', async () => {
    renderAt(UserListPage, '/users');
    await screen.findByText('김집주');
    await userEvent.type(screen.getByPlaceholderText('이메일 또는 이름'), '김집');
    await userEvent.click(screen.getByRole('button', { name: '찾기' }));
    await waitFor(() => expect(lastCall(api.getAdminUserList)).toMatchObject({ query: '김집' }));

    await userEvent.click(screen.getByRole('button', { name: '이메일 또는 이름 지우기' }));
    await waitFor(() => expect(lastCall(api.getAdminUserList).query).toBeUndefined());
    expect(screen.getByPlaceholderText('이메일 또는 이름')).toHaveValue('');
  });
});

describe('감사 로그', () => {
  it('초기화·적용 없이 대상 종류 칩과 액션은 고르면 바로 걸린다', async () => {
    renderAt(AuditLogPage, '/audit-logs');
    await screen.findByText('계약 등록');
    expect(screen.queryByRole('button', { name: '초기화' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '대상 종류' })).getByRole('button', { name: '계약' }));
    await waitFor(() => expect(lastCall(api.getAdminAuditLogList)).toMatchObject({ resourceType: 'CONTRACT' }));

    await pickOption('액션', '계약 수정');
    await waitFor(() => expect(lastCall(api.getAdminAuditLogList)).toMatchObject({ resourceType: 'CONTRACT', action: 'CONTRACT_UPDATED' }));
  });

  it('대상 ID는 [찾기]로 걸고 [×]로 풀며, URL로 들어오면 칸에 채운다', async () => {
    renderAt(AuditLogPage, `/audit-logs?resourceType=CONTRACT&resourceId=${RESOURCE_ID}`);
    await screen.findByText('계약 등록');
    expect(screen.getByPlaceholderText('대상 ID (UUID)')).toHaveValue(RESOURCE_ID);

    await userEvent.click(screen.getByRole('button', { name: '대상 ID 지우기' }));
    await waitFor(() => expect(lastCall(api.getAdminAuditLogList).resourceId).toBeUndefined());
    expect(lastCall(api.getAdminAuditLogList)).toMatchObject({ resourceType: 'CONTRACT' });

    await userEvent.type(screen.getByPlaceholderText('수행자 ID (UUID)'), RESOURCE_ID);
    expect(lastCall(api.getAdminAuditLogList).actorId).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: '찾기' }));
    await waitFor(() => expect(lastCall(api.getAdminAuditLogList)).toMatchObject({ actorId: RESOURCE_ID }));
  });

  // #471: ID 칸이 셋째 줄에 따로 있으면 액션·기간 줄 오른쪽이 비어 보인다. 같은 줄에 두고 ml-auto로 오른쪽에 붙인다.
  // 칩이 아홉 개라 칩 줄은 따로 둔다.
  it('대상 ID·수행자 ID·[찾기]는 액션·기간과 같은 줄 오른쪽에 붙고, 칩 줄과는 따로다', async () => {
    renderAt(AuditLogPage, '/audit-logs');
    await screen.findByText('계약 등록');
    const idSearch = screen.getByRole('search');
    expect(idSearch).toHaveClass('ml-auto');
    expect(idSearch).toContainElement(screen.getByPlaceholderText('대상 ID (UUID)'));
    expect(idSearch).toContainElement(screen.getByPlaceholderText('수행자 ID (UUID)'));
    expect(idSearch).toContainElement(screen.getByRole('button', { name: '찾기' }));
    const filterRow = idSearch.parentElement;
    expect(filterRow).toContainElement(screen.getByLabelText('액션'));
    expect(filterRow).toContainElement(screen.getByLabelText('시작일'));
    expect(filterRow).toContainElement(screen.getByLabelText('종료일'));
    expect(filterRow).not.toContainElement(screen.getByRole('group', { name: '대상 종류' }));
  });
});

describe('작업', () => {
  it('즉시 갱신 버튼 둘이 상태 칩 줄에 있고, 기본은 실패 작업이다', async () => {
    renderAt(JobListPage, '/jobs');
    await screen.findByText('j1');
    expect(lastCall(api.getAdminJobList)).toMatchObject({ status: 'FAILED' });
    const statusGroup = screen.getByRole('group', { name: '작업 상태' });
    const filterRow = statusGroup.parentElement;
    expect(within(filterRow).getByRole('button', { name: 'juso 즉시 갱신' })).toBeInTheDocument();
    expect(within(filterRow).getByRole('button', { name: 'K-apt 즉시 갱신' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '참고 데이터 즉시 갱신' })).not.toBeInTheDocument();

    await userEvent.click(within(statusGroup).getByRole('button', { name: '전체' }));
    await waitFor(() => expect(lastCall(api.getAdminJobList).status).toBeUndefined());
  });
});

describe('계약', () => {
  it('최근 계약 기록을 감사 로그(대상 종류 계약)로 5건 불러오고, [열기]로 상세에 간다', async () => {
    const onNavigate = renderAt(ContractLookupPage, '/contracts');
    await screen.findByText(CONTRACT_ID);
    expect(lastCall(api.getAdminAuditLogList)).toMatchObject({ resourceType: 'CONTRACT', size: 5 });

    await userEvent.click(screen.getByRole('button', { name: '열기' }));
    expect(onNavigate).toHaveBeenCalledWith('contractDetail', { contractId: CONTRACT_ID });

    await userEvent.click(screen.getByRole('button', { name: '감사 로그에서 모두 보기 →' }));
    expect(onNavigate).toHaveBeenCalledWith('auditLogs', undefined, '?resourceType=CONTRACT');
  });

  it('계약 ID는 형식을 확인한 뒤 [찾기]로 상세에 간다', async () => {
    const onNavigate = renderAt(ContractLookupPage, '/contracts');
    const input = screen.getByPlaceholderText('계약 ID (UUID)');
    await userEvent.type(input, 'abc');
    await userEvent.click(screen.getByRole('button', { name: '찾기' }));
    expect(screen.getByRole('alert')).toHaveTextContent('계약 ID(UUID) 형식이 아닙니다.');
    expect(onNavigate).not.toHaveBeenCalledWith('contractDetail', expect.anything());

    await userEvent.click(screen.getByRole('button', { name: '계약 ID 지우기' }));
    await userEvent.type(input, CONTRACT_ID);
    await userEvent.click(screen.getByRole('button', { name: '찾기' }));
    expect(onNavigate).toHaveBeenCalledWith('contractDetail', { contractId: CONTRACT_ID });
  });
});
