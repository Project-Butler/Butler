// 관리자 메뉴를 옮길 때 새 화면이 데이터까지 준비된 뒤 한 번에 바뀌는지(임대인 웹의 ReadyGate 와 같은 방식).
// 실패 조건: 응답을 기다리는 동안 새 화면(로딩 표시 포함)이 먼저 보임 · 준비 중 옛 화면이 사라짐 ·
//   목록의 필터 변경까지 기다림(같은 화면 안의 이동은 바로 바뀌어야 한다) · 오래 걸려도 영영 안 바뀜 ·
//   목록 → 상세 이동이 기다리지 않음.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getAdminUserList: vi.fn(),
  getAdminUser: vi.fn(),
  getAdminOwnershipList: vi.fn(),
}));
// 화면 모듈이 import 할 때 쓰는 다른 api 함수는 원본 그대로 두고, 이 테스트가 다루는 함수만 대역으로 바꾼다.
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

import { AdminRoutes } from '../../src/admin/AdminRoutes';

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
const usersPage = (names, meta = {}) => ({
  data: names.map((name, index) => ({ id: `u-${name}`, name, email: `${index}@butler.test`, role: 'LANDLORD', status: 'ACTIVE', createdAt: '2026-11-01T00:00:00Z' })),
  meta: { page: 1, size: 20, total: names.length, hasNext: false, ...meta },
});
const ownershipsPage = (names) => ({
  data: names.map((name) => ({
    id: `o-${name}`,
    property: { id: `p-${name}`, displayName: name },
    owner: { id: 'u2', name: '박소유', email: 'owner@butler.test' }, // 회원 목록의 '김집주'와 겹치지 않게
    verificationStatus: 'VERIFIED',
    startedAt: '2026-01-01',
    endedAt: null,
    isActive: true,
  })),
  meta: { page: 1, size: 20, total: names.length, hasNext: false },
});

const renderAdmin = (url = '/admin/users') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/admin/*" element={<AdminRoutes user={{ name: '운영자', role: 'ADMIN' }} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
      </Routes>
    </MemoryRouter>,
  );
const wait = (ms) => act(() => new Promise((resolve) => setTimeout(resolve, ms)));
// 처음 열 때도 데이터가 준비된 뒤에 한 번에 나타나므로(#314), 찾는 것만으로는 부족하고 보일 때까지 기다린다.
const findVisibleText = (text) => waitFor(() => expect(screen.getByText(text)).toBeVisible());

beforeEach(() => {
  vi.resetAllMocks();
});

describe('관리자 처음 열기 (#314)', () => {
  it('사이드바도 표도 데이터가 준비될 때까지 보이지 않고, 준비되면 함께 한 번에 나타난다', async () => {
    const users = deferred();
    api.getAdminUserList.mockReturnValue(users.promise);
    renderAdmin('/admin/users');
    await wait(300);

    expect(screen.queryByRole('button', { name: '소유 관계' }), '사이드바가 먼저 나타났다').not.toBeInTheDocument();
    expect(api.getAdminUserList).toHaveBeenCalled(); // 숨은 채로 데이터를 받고 있다

    await act(async () => users.resolve(usersPage(['김집주'])));
    await findVisibleText('김집주');
    expect(screen.getByRole('button', { name: '소유 관계' })).toBeVisible();
  });
});

describe('관리자 메뉴 전환', () => {
  it('새 화면의 데이터가 준비될 때까지 옛 화면을 그대로 두고, 준비되면 로딩 표시 없이 한 번에 바꾼다', async () => {
    const ownerships = deferred();
    api.getAdminUserList.mockResolvedValue(usersPage(['김집주']));
    api.getAdminOwnershipList.mockReturnValue(ownerships.promise);
    renderAdmin('/admin/users');
    await findVisibleText('김집주');

    await userEvent.click(screen.getByRole('button', { name: '소유 관계' }));
    await wait(300); // ReadyGate 가 "준비됨"으로 보는 시간(80ms)보다 충분히 길게

    expect(screen.getByText('김집주')).toBeVisible(); // 옛 화면이 그대로 있다
    expect(screen.queryByRole('status')).not.toBeInTheDocument(); // 새 화면의 로딩 표시는 숨겨져 있다(보이지 않는다)
    expect(api.getAdminOwnershipList).toHaveBeenCalled(); // 숨은 채로 데이터를 받고 있다

    await act(async () => ownerships.resolve(ownershipsPage(['101동 1001호'])));

    // 응답이 와도 ReadyGate 가 잠깐(80ms) 더 기다린 뒤 한 번에 바꾼다. findByText 는 숨은 요소도 찾으므로 "보일 때까지" 기다린다.
    await waitFor(() => expect(screen.getByText('101동 1001호')).toBeVisible());
    await waitFor(() => expect(screen.queryByText('김집주')).not.toBeInTheDocument());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('목록에서 회원을 누르면 상세도 데이터가 준비된 뒤에 바뀐다', async () => {
    const detail = deferred();
    api.getAdminUserList.mockResolvedValue(usersPage(['김집주']));
    api.getAdminUser.mockReturnValue(detail.promise);
    renderAdmin('/admin/users');

    await findVisibleText('김집주');
    await userEvent.click(screen.getByText('김집주'));
    await wait(300);

    expect(screen.getByText('김집주')).toBeVisible();
    expect(screen.queryByRole('heading', { name: '김집주' })).not.toBeInTheDocument(); // 상세 제목은 아직 안 보인다
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    await act(async () =>
      detail.resolve({ id: 'u-김집주', name: '김집주', email: 'a@butler.test', role: 'LANDLORD', status: 'ACTIVE', createdAt: '2026-11-01T00:00:00Z', ownerships: [] }),
    );

    expect(await screen.findByRole('heading', { name: '김집주' })).toBeVisible();
  });

  it('같은 화면 안의 필터 변경은 기다리지 않고 바로 반영하되, 새 결과가 올 때까지 이전 표를 둔다', async () => {
    const suspended = deferred();
    api.getAdminUserList.mockResolvedValueOnce(usersPage(['김집주'])).mockReturnValueOnce(suspended.promise);
    renderAdmin('/admin/users');
    await findVisibleText('김집주');

    await userEvent.click(within(screen.getByRole('group', { name: '상태' })).getByRole('button', { name: '정지' }));

    // 필터 버튼은 곧바로 눌린 상태가 된다(화면이 준비될 때까지 기다리지 않았다)
    expect(within(screen.getByRole('group', { name: '상태' })).getByRole('button', { name: '정지' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.getAdminUserList).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'SUSPENDED' }));
    expect(screen.getByText('김집주')).toBeVisible(); // 이전 표를 둔다
    expect(screen.queryByRole('status')).not.toBeInTheDocument(); // 한 줄 문구·뼈대로 돌아가지 않는다

    await act(async () => suspended.resolve(usersPage(['박정지'])));

    expect(await screen.findByText('박정지')).toBeVisible();
    expect(screen.queryByText('김집주')).not.toBeInTheDocument();
  });

  it('1초가 지나도 준비되지 않으면 기다리다 그대로 바꾼다(그때는 화면의 뼈대가 보인다)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api.getAdminUserList.mockResolvedValue(usersPage(['김집주']));
      api.getAdminOwnershipList.mockReturnValue(new Promise(() => {}));
      renderAdmin('/admin/users');
      await findVisibleText('김집주');

      await userEvent.click(screen.getByRole('button', { name: '소유 관계' }));
      await act(async () => vi.advanceTimersByTime(900));
      expect(screen.getByText('김집주')).toBeVisible(); // 1초 전에는 옛 화면
      expect(screen.queryByRole('status')).not.toBeInTheDocument();

      await act(async () => vi.advanceTimersByTime(200)); // 합쳐서 1.1초

      const status = await screen.findByRole('status');
      expect(status).toHaveAttribute('aria-busy', 'true');
      expect(screen.queryByText('김집주')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
