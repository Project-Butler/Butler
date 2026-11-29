// 관리자 데이터 훅(react-query). 메뉴를 옮겨 다닐 때 표가 타닥거리지 않는 근거:
//   한 번 본 화면은 다시 열 때 캐시된 데이터로 바로 그려지고(로딩 없음), 필터를 바꾸면 새 결과가 올 때까지 이전 결과를 둔다.
// 실패 조건: 다시 열 때 data 가 null · isLoading 이 true(= 스켈레톤이 다시 뜸) · 필터를 바꾸면 목록이 비어 버림 ·
//   "더 보기"가 앞 쪽을 잃음 · updateItem 이 캐시에 안 남음 · 401 에 오류 문구가 뜸 · 오류 뒤 refetch 가 복구하지 못함.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getAdminDashboard: vi.fn(),
  getAdminUserList: vi.fn(),
  getAdminUser: vi.fn(),
  getAdminOwnershipList: vi.fn(),
  getAdminOwnershipVerificationSetting: vi.fn(),
  getAdminJobList: vi.fn(),
  getAdminAuditLogList: vi.fn(),
  getAdminOwnershipVerificationAttemptList: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

import { useGetAdminAuditLogList } from '../../src/admin/hooks/useGetAdminAuditLogList';
import { useGetAdminDashboard } from '../../src/admin/hooks/useGetAdminDashboard';
import { useGetAdminJobList } from '../../src/admin/hooks/useGetAdminJobList';
import { useGetAdminOwnershipList } from '../../src/admin/hooks/useGetAdminOwnershipList';
import { useGetAdminOwnershipVerificationAttemptList } from '../../src/admin/hooks/useGetAdminOwnershipVerificationAttemptList';
import { useGetAdminOwnershipVerificationSetting } from '../../src/admin/hooks/useGetAdminOwnershipVerificationSetting';
import { useGetAdminUser } from '../../src/admin/hooks/useGetAdminUser';
import { useGetAdminUserList } from '../../src/admin/hooks/useGetAdminUserList';

const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const makeWrapper = (client) => {
  const Wrapper = ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return Wrapper;
};
const failure = (status, message) => Object.assign(new Error('x'), { response: { status, data: { error: { code: 'E', message } } } });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};
beforeEach(() => {
  vi.resetAllMocks();
});

// 쪽 번호·단건 훅: 다시 열면 캐시로 바로 그려진다.
const PLAIN_CASES = [
  {
    name: '대시보드',
    use: () => useGetAdminDashboard(),
    mock: api.getAdminDashboard,
    response: { users: { total: 5 } },
    expected: { users: { total: 5 } },
  },
  {
    name: '회원 목록',
    use: () => useGetAdminUserList({ page: 1, size: 20 }),
    mock: api.getAdminUserList,
    response: { data: [{ id: 'u1' }], meta: { page: 1, size: 20, total: 1, hasNext: false } },
    expected: { items: [{ id: 'u1' }], meta: { page: 1, size: 20, total: 1, hasNext: false } },
  },
  {
    name: '회원 상세',
    use: () => useGetAdminUser('u1'),
    mock: api.getAdminUser,
    response: { id: 'u1', name: '김집주', status: 'ACTIVE' },
    expected: { id: 'u1', name: '김집주', status: 'ACTIVE' },
  },
  {
    name: '소유 관계 목록',
    use: () => useGetAdminOwnershipList({ page: 1, size: 20 }),
    mock: api.getAdminOwnershipList,
    response: { data: [{ id: 'o1' }], meta: { page: 1, size: 20, total: 1, hasNext: false } },
    expected: { items: [{ id: 'o1' }], meta: { page: 1, size: 20, total: 1, hasNext: false } },
  },
  {
    name: '권리자 인증 설정',
    use: () => useGetAdminOwnershipVerificationSetting(),
    mock: api.getAdminOwnershipVerificationSetting,
    response: { validityYears: 3, updatedAt: '2026-11-01T00:00:00Z' },
    expected: { validityYears: 3, updatedAt: '2026-11-01T00:00:00Z' },
  },
];

describe.each(PLAIN_CASES)('$name 훅', ({ use, mock, response, expected }) => {
  it('첫 방문은 로딩 → 데이터, 다시 열면 로딩 없이 캐시 데이터가 바로 나오고 뒤에서 새로 받는다', async () => {
    mock.mockResolvedValue(response);
    const client = newClient();

    const first = renderHook(use, { wrapper: makeWrapper(client) });
    expect(first.result.current).toMatchObject({ data: null, isLoading: true });
    await waitFor(() => expect(first.result.current.data).toEqual(expected));
    expect(first.result.current.isLoading).toBe(false);
    first.unmount();

    const second = renderHook(use, { wrapper: makeWrapper(client) });
    expect(second.result.current).toMatchObject({ data: expected, isLoading: false });
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(2));
  });

  it('오류는 서버 문구로 바꾸고, refetch 로 복구한다', async () => {
    mock.mockRejectedValueOnce(failure(500, '서버가 아파요')).mockResolvedValue(response);
    const { result } = renderHook(use, { wrapper: makeWrapper(newClient()) });

    await waitFor(() => expect(result.current.error).toMatchObject({ status: 500, message: '서버가 아파요' }));
    expect(result.current).toMatchObject({ data: null, isLoading: false });

    act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.data).toEqual(expected));
    expect(result.current.error).toBeNull();
  });
});

describe('401 은 오류 문구 대신 onUnauthorized (훅마다 시그니처가 달라 따로 확인)', () => {
  const UNAUTH = [
    ['대시보드', (cb) => useGetAdminDashboard({ onUnauthorized: cb }), api.getAdminDashboard],
    ['회원 목록', (cb) => useGetAdminUserList({ page: 1 }, { onUnauthorized: cb }), api.getAdminUserList],
    ['회원 상세', (cb) => useGetAdminUser('u1', { onUnauthorized: cb }), api.getAdminUser],
    ['소유 관계 목록', (cb) => useGetAdminOwnershipList({ page: 1 }, { onUnauthorized: cb }), api.getAdminOwnershipList],
    ['권리자 인증 설정', (cb) => useGetAdminOwnershipVerificationSetting({ onUnauthorized: cb }), api.getAdminOwnershipVerificationSetting],
    ['작업 목록', (cb) => useGetAdminJobList({}, { onUnauthorized: cb }), api.getAdminJobList],
    ['감사 로그', (cb) => useGetAdminAuditLogList({}, { onUnauthorized: cb }), api.getAdminAuditLogList],
    ['인증 시도', (cb) => useGetAdminOwnershipVerificationAttemptList({}, { onUnauthorized: cb }), api.getAdminOwnershipVerificationAttemptList],
  ];

  it.each(UNAUTH)('%s', async (_name, use, mock) => {
    mock.mockRejectedValue(failure(401, '로그인이 필요해요'));
    const onUnauthorized = vi.fn();
    const { result } = renderHook(() => use(onUnauthorized), { wrapper: makeWrapper(newClient()) });

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
    expect(result.current.error).toBeNull();
  });
});

describe('쪽 번호 목록(회원·소유 관계)', () => {
  it.each([
    ['회원 목록', (params) => useGetAdminUserList(params), api.getAdminUserList],
    ['소유 관계 목록', (params) => useGetAdminOwnershipList(params), api.getAdminOwnershipList],
  ])('%s: 쪽·필터를 바꾸면 새 결과가 올 때까지 이전 결과를 두고(isPlaceholderData), 도착하면 바꿔 끼운다', async (_name, use, mock) => {
    const next = deferred();
    mock.mockResolvedValueOnce({ data: [{ id: 'a' }], meta: { page: 1, size: 20, total: 40, hasNext: true } }).mockReturnValueOnce(next.promise);
    const { result, rerender } = renderHook(({ params }) => use(params), { wrapper: makeWrapper(newClient()), initialProps: { params: { page: 1, size: 20 } } });
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'a' }]));
    expect(result.current.isPlaceholderData).toBe(false);

    rerender({ params: { page: 2, size: 20 } });

    expect(result.current.data?.items).toEqual([{ id: 'a' }]); // 이전 쪽을 그대로 둔다
    expect(result.current.isLoading).toBe(false); // 스켈레톤으로 돌아가지 않는다
    expect(result.current.isPlaceholderData).toBe(true);

    await act(async () => next.resolve({ data: [{ id: 'b' }], meta: { page: 2, size: 20, total: 40, hasNext: false } }));
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'b' }]));
    expect(result.current.isPlaceholderData).toBe(false);
  });

  it('쪽 번호 목록은 서로 다른 조건의 캐시를 섞지 않는다', async () => {
    api.getAdminUserList.mockImplementation(async ({ page }) => ({ data: [{ id: `p${page}` }], meta: { page, size: 20, total: 40, hasNext: page < 2 } }));
    const client = newClient();
    const one = renderHook(() => useGetAdminUserList({ page: 1 }), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(one.result.current.data?.items).toEqual([{ id: 'p1' }]));
    const two = renderHook(() => useGetAdminUserList({ page: 2 }), { wrapper: makeWrapper(client) });
    expect(two.result.current.data).toBeNull();
    await waitFor(() => expect(two.result.current.data?.items).toEqual([{ id: 'p2' }]));
    expect(one.result.current.data?.items).toEqual([{ id: 'p1' }]);
  });
});

describe('회원 상세 훅', () => {
  it('userId 가 없으면 호출하지 않고 로딩도 아니다', () => {
    const { result } = renderHook(() => useGetAdminUser(undefined), { wrapper: makeWrapper(newClient()) });
    expect(api.getAdminUser).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ data: null, error: null, isLoading: false });
  });

  it('setData 는 받아 둔 회원 정보에 바뀐 값만 덮어쓴다(소유 관계는 그대로) — 다시 열어도 바뀐 값이 보인다', async () => {
    api.getAdminUser.mockResolvedValue({ id: 'u1', status: 'ACTIVE', ownerships: [{ id: 'o1' }] });
    const client = newClient();
    const first = renderHook(() => useGetAdminUser('u1'), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(first.result.current.data?.status).toBe('ACTIVE'));

    act(() => {
      first.result.current.setData({ status: 'SUSPENDED' });
    });

    // 캐시 변경은 옵저버에 한 박자 늦게 알려진다(react-query 가 모아서 보낸다)
    await waitFor(() => expect(first.result.current.data).toEqual({ id: 'u1', status: 'SUSPENDED', ownerships: [{ id: 'o1' }] }));
    first.unmount();
    api.getAdminUser.mockReturnValue(new Promise(() => {})); // 뒤에서 새로 받는 동안에도
    const second = renderHook(() => useGetAdminUser('u1'), { wrapper: makeWrapper(client) });
    expect(second.result.current.data?.status).toBe('SUSPENDED');
  });

  it('setData 는 데이터가 아직 없으면 아무것도 만들지 않는다', () => {
    api.getAdminUser.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useGetAdminUser('u1'), { wrapper: makeWrapper(newClient()) });
    act(() => {
      result.current.setData({ status: 'SUSPENDED' });
    });
    expect(result.current.data).toBeNull();
  });
});

describe('권리자 인증 설정 훅', () => {
  it('setData 는 저장 결과로 받아 둔 값을 바꿔, 다른 화면에 갔다 와도 저장 전 값이 보이지 않는다', async () => {
    api.getAdminOwnershipVerificationSetting.mockResolvedValue({ validityYears: 3, updatedAt: null });
    const client = newClient();
    const first = renderHook(() => useGetAdminOwnershipVerificationSetting(), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(first.result.current.data?.validityYears).toBe(3));

    act(() => {
      first.result.current.setData({ validityYears: 5, updatedAt: '2026-11-29T00:00:00Z' });
    });

    await waitFor(() => expect(first.result.current.data).toEqual({ validityYears: 5, updatedAt: '2026-11-29T00:00:00Z' }));
    first.unmount();
    api.getAdminOwnershipVerificationSetting.mockReturnValue(new Promise(() => {})); // 뒤에서 새로 받는 동안에도
    const second = renderHook(() => useGetAdminOwnershipVerificationSetting(), { wrapper: makeWrapper(client) });
    expect(second.result.current.data).toEqual({ validityYears: 5, updatedAt: '2026-11-29T00:00:00Z' });
  });
});

// "더 보기"(커서) 방식 목록 3개는 같은 바탕(useCursorList)을 쓴다.
const cursorPage = (items, nextCursor = null) => ({ data: items, meta: { nextCursor, hasNext: Boolean(nextCursor) } });
const CURSOR_HOOKS = [
  ['작업 목록', (params) => useGetAdminJobList(params), api.getAdminJobList],
  ['감사 로그', (params) => useGetAdminAuditLogList(params), api.getAdminAuditLogList],
  ['인증 시도', (params) => useGetAdminOwnershipVerificationAttemptList(params), api.getAdminOwnershipVerificationAttemptList],
];

describe.each(CURSOR_HOOKS)('%s 훅(더 보기 방식)', (_name, use, mock) => {
  it('첫 쪽을 받고, 더 보기는 nextCursor 로 다음 쪽을 읽어 앞 쪽 뒤에 이어 붙인다', async () => {
    const more = deferred(); // 응답을 쥐고 있어야 "더 불러오는 중" 상태를 놓치지 않고 볼 수 있다
    mock.mockResolvedValueOnce(cursorPage([{ id: 'a' }, { id: 'b' }], 'c1')).mockReturnValueOnce(more.promise);
    const { result } = renderHook(() => use({ size: 2 }), { wrapper: makeWrapper(newClient()) });

    expect(result.current).toMatchObject({ data: null, isLoading: true });
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'a' }, { id: 'b' }]));
    expect(result.current.data.meta).toEqual({ nextCursor: 'c1', hasNext: true });
    expect(mock).toHaveBeenLastCalledWith(expect.not.objectContaining({ cursor: expect.anything() }));

    act(() => {
      result.current.loadMore();
    });
    await waitFor(() => expect(result.current.isLoadingMore).toBe(true));
    expect(result.current.data.items).toHaveLength(2); // 더 불러오는 동안 앞 쪽은 그대로
    await act(async () => more.resolve(cursorPage([{ id: 'c' }])));
    await waitFor(() => expect(result.current.data.items).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]));
    expect(mock).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: 'c1', size: 2 }));
    expect(result.current.data.meta).toEqual({ nextCursor: null, hasNext: false });
    expect(result.current.isLoadingMore).toBe(false);
  });

  it('다음 쪽이 없으면 loadMore 는 아무것도 부르지 않는다', async () => {
    mock.mockResolvedValue(cursorPage([{ id: 'a' }]));
    const { result } = renderHook(() => use({ size: 2 }), { wrapper: makeWrapper(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(1));

    act(() => {
      result.current.loadMore();
    });

    expect(mock).toHaveBeenCalledTimes(1);
  });

  it('다시 열면 이어 붙인 목록까지 로딩 없이 바로 나온다', async () => {
    mock.mockResolvedValueOnce(cursorPage([{ id: 'a' }], 'c1')).mockResolvedValueOnce(cursorPage([{ id: 'b' }]));
    const client = newClient();
    const first = renderHook(() => use({ size: 1 }), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(first.result.current.data?.items).toHaveLength(1));
    act(() => {
      first.result.current.loadMore();
    });
    await waitFor(() => expect(first.result.current.data.items).toHaveLength(2));
    first.unmount();

    mock.mockReturnValue(new Promise(() => {}));
    const second = renderHook(() => use({ size: 1 }), { wrapper: makeWrapper(client) });

    expect(second.result.current).toMatchObject({ isLoading: false });
    expect(second.result.current.data.items).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('필터를 바꾸면 새 결과가 올 때까지 이전 목록을 두고(isPlaceholderData), 도착하면 바꿔 끼운다', async () => {
    const next = deferred();
    mock.mockResolvedValueOnce(cursorPage([{ id: 'old' }])).mockReturnValueOnce(next.promise);
    const { result, rerender } = renderHook(({ status }) => use({ status, size: 5 }), {
      wrapper: makeWrapper(newClient()),
      initialProps: { status: 'FAILED' },
    });
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'old' }]));
    expect(result.current.isPlaceholderData).toBe(false);

    rerender({ status: 'DONE' });

    expect(result.current.data?.items).toEqual([{ id: 'old' }]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isPlaceholderData).toBe(true);
    await act(async () => next.resolve(cursorPage([{ id: 'new' }])));
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'new' }]));
    expect(result.current.isPlaceholderData).toBe(false);
  });

  it('updateItem 은 목록의 한 줄만 바꾸고 캐시에 남긴다(재시도 뒤 상태 표시용)', async () => {
    mock.mockResolvedValue(cursorPage([{ id: 'a', status: 'FAILED' }, { id: 'b', status: 'FAILED' }]));
    const client = newClient();
    const first = renderHook(() => use({ size: 2 }), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(first.result.current.data?.items).toHaveLength(2));

    act(() => {
      first.result.current.updateItem('a', { status: 'PENDING' });
    });

    await waitFor(() => expect(first.result.current.data.items).toEqual([{ id: 'a', status: 'PENDING' }, { id: 'b', status: 'FAILED' }]));
    first.unmount();
    mock.mockReturnValue(new Promise(() => {}));
    const second = renderHook(() => use({ size: 2 }), { wrapper: makeWrapper(client) });
    expect(second.result.current.data.items[0]).toEqual({ id: 'a', status: 'PENDING' });
  });

  it('첫 쪽이 실패하면 오류 문구를 보이고 refetch 로 복구한다', async () => {
    mock.mockRejectedValueOnce(failure(500, '서버가 아파요')).mockResolvedValue(cursorPage([{ id: 'a' }]));
    const { result } = renderHook(() => use({ size: 2 }), { wrapper: makeWrapper(newClient()) });
    await waitFor(() => expect(result.current.error).toMatchObject({ status: 500, message: '서버가 아파요' }));
    expect(result.current).toMatchObject({ data: null, isLoading: false });

    act(() => {
      result.current.refetch();
    });
    await waitFor(() => expect(result.current.data?.items).toEqual([{ id: 'a' }]));
    expect(result.current.error).toBeNull();
  });

  it('더 보기가 실패해도 이미 받은 목록은 그대로 두고 오류 문구를 낸다', async () => {
    mock.mockResolvedValueOnce(cursorPage([{ id: 'a' }], 'c1')).mockRejectedValueOnce(failure(500, '서버가 아파요'));
    const { result } = renderHook(() => use({ size: 1 }), { wrapper: makeWrapper(newClient()) });
    await waitFor(() => expect(result.current.data?.items).toHaveLength(1));

    act(() => {
      result.current.loadMore();
    });

    await waitFor(() => expect(result.current.error).toMatchObject({ message: '서버가 아파요' }));
    expect(result.current.data.items).toEqual([{ id: 'a' }]);
    expect(result.current.isLoadingMore).toBe(false);
  });
});

// 대시보드 "최근 활동 로그"(첫 쪽 10건)와 감사 로그 화면(30건)은 같은 훅이지만 조건이 달라 캐시를 섞으면 안 된다.
describe('더 보기 방식 목록의 캐시 키', () => {
  it('조건(size)이 다르면 서로의 캐시를 쓰지 않는다', async () => {
    api.getAdminAuditLogList.mockImplementation(async ({ size }) => cursorPage(Array.from({ length: size }, (_, index) => ({ id: `${size}-${index}` }))));
    const client = newClient();
    const small = renderHook(() => useGetAdminAuditLogList({ size: 2 }), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(small.result.current.data?.items).toHaveLength(2));

    const big = renderHook(() => useGetAdminAuditLogList({ size: 3 }), { wrapper: makeWrapper(client) });

    expect(big.result.current.data).toBeNull();
    await waitFor(() => expect(big.result.current.data?.items).toHaveLength(3));
    expect(small.result.current.data.items).toHaveLength(2);
  });
});
