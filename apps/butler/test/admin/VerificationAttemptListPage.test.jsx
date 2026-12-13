// 관리자 인증 시도 목록 거르기(docs/33 #409). 상태 칩·실패 사유는 고르면 바로, 소유 관계 ID는 [찾기]로 걸고 칸 안 [×]로 푼다.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getAdminOwnershipVerificationAttemptList: vi.fn(),
}));

import { getAdminOwnershipVerificationAttemptList } from '@butler/api-client';
import { VerificationAttemptListPage } from '../../src/admin/pages/VerificationAttemptListPage';

const OWNERSHIP_ID = '00000000-0000-4000-8000-000000000201';
const attempt = (overrides = {}) => ({
  id: 'a1',
  createdAt: '2026-12-05T01:41:00Z',
  displayName: '버틀러 단지 101동 1001호',
  requester: { id: 'u1', name: '김집주', email: 'a@butler.test' },
  status: 'FAILED',
  reasonCode: 'NOT_MATCHED',
  ledgerKind: null,
  ownerCount: 2,
  finishedAt: '2026-12-05T01:44:00Z',
  ...overrides,
});
const cursorOf = (items) => ({ data: items, meta: { nextCursor: null, hasNext: false } });

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
};

const renderPage = (url = '/attempts') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/attempts"
          element={
            <>
              <VerificationAttemptListPage onNavigate={vi.fn()} onUnauthorized={vi.fn()} />
              <LocationProbe />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

const lastCall = () => getAdminOwnershipVerificationAttemptList.mock.calls.at(-1)[0];

beforeEach(() => {
  vi.clearAllMocks();
  getAdminOwnershipVerificationAttemptList.mockResolvedValue(cursorOf([attempt()]));
});

describe('관리자 인증 시도 목록 거르기', () => {
  it('초기화·적용 버튼 없이 상태 칩을 누르면 바로 거른다', async () => {
    renderPage();
    await screen.findByText('소유자 불일치');
    expect(screen.queryByRole('button', { name: '초기화' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '적용' })).not.toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '상태' })).getByRole('button', { name: '실패' }));
    await waitFor(() => expect(lastCall()).toMatchObject({ status: 'FAILED' }));
    expect(screen.getByTestId('location')).toHaveTextContent('status=FAILED');

    await userEvent.click(within(screen.getByRole('group', { name: '상태' })).getByRole('button', { name: '전체' }));
    await waitFor(() => expect(lastCall().status).toBeUndefined());
  });

  it('실패 사유는 고르면 바로 걸리고, 전체로 풀린다', async () => {
    renderPage();
    await screen.findByText('소유자 불일치');
    const select = screen.getByLabelText('실패 사유');

    await userEvent.selectOptions(select, 'UNREADABLE');
    await waitFor(() => expect(lastCall()).toMatchObject({ reasonCode: 'UNREADABLE' }));

    await userEvent.selectOptions(select, '');
    await waitFor(() => expect(lastCall().reasonCode).toBeUndefined());
  });

  it('소유 관계 ID는 [찾기]로 걸고, 칸 안 [×]로 지우면 바로 풀린다', async () => {
    renderPage('/attempts?status=FAILED');
    await screen.findByText('소유자 불일치');
    expect(screen.queryByRole('button', { name: '소유 관계 ID 지우기' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText('소유 관계 ID (UUID)'), ` ${OWNERSHIP_ID} `);
    expect(lastCall().ownershipId).toBeUndefined();
    await userEvent.click(screen.getByRole('button', { name: '찾기' }));
    await waitFor(() => expect(lastCall()).toMatchObject({ status: 'FAILED', ownershipId: OWNERSHIP_ID }));

    await userEvent.click(screen.getByRole('button', { name: '소유 관계 ID 지우기' }));
    await waitFor(() => expect(lastCall().ownershipId).toBeUndefined());
    expect(lastCall().status).toBe('FAILED');
    expect(screen.getByPlaceholderText('소유 관계 ID (UUID)')).toHaveValue('');
  });

  // #471: 거르기 칸이 칩 아래 줄에 따로 있으면 칩 줄 오른쪽이 비어 보인다. 같은 줄에 두고 ml-auto로 오른쪽에 붙인다.
  it('실패 사유·소유 관계 ID·[찾기]는 상태 칩과 같은 줄 오른쪽에 붙어 있다', async () => {
    renderPage();
    await screen.findByText('소유자 불일치');
    const chipRow = screen.getByRole('group', { name: '상태' }).parentElement;
    const filters = screen.getByRole('group', { name: '검색 조건' });
    expect(filters.parentElement).toBe(chipRow);
    expect(filters).toHaveClass('ml-auto');
    expect(filters).toContainElement(screen.getByLabelText('실패 사유'));
    expect(filters).toContainElement(screen.getByPlaceholderText('소유 관계 ID (UUID)'));
    expect(filters).toContainElement(screen.getByRole('button', { name: '찾기' }));
  });

  it('URL의 소유 관계 ID로 들어오면 칸에 채워 보여 준다', async () => {
    renderPage(`/attempts?ownershipId=${OWNERSHIP_ID}`);
    await screen.findByText('소유자 불일치');
    expect(screen.getByPlaceholderText('소유 관계 ID (UUID)')).toHaveValue(OWNERSHIP_ID);
    expect(lastCall()).toMatchObject({ ownershipId: OWNERSHIP_ID });
  });
});
