// 세션 스토어(zustand): user, verifiedLegalDongCodes, login, logout, clearSession
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }), getMe: vi.fn(), postLogout: vi.fn() }));
vi.mock('@butler/api-client', () => api);

const { useSessionStore } = await import('../../src/store/sessionStore');
const { queryClient } = await import('../../src/queryClient');

const LANDLORD = { id: 'u-1', email: 'landlord@butler.test', name: '김집주', role: 'LANDLORD' };
const reset = () => useSessionStore.setState({ user: null, verifiedLegalDongCodes: [], isRestoring: true });
const state = () => useSessionStore.getState();

beforeEach(() => {
  vi.clearAllMocks();
  reset();
});

describe('처음 상태', () => {
  it('로그인 전이고, 세션 복원 중이다', () => {
    expect(state().user).toBeNull();
    expect(state().verifiedLegalDongCodes).toEqual([]);
    expect(state().isRestoring).toBe(true);
  });
});

describe('restoreSession: 새로고침해도 로그인이 풀리지 않게 GET /auth/me 로 복원', () => {
  it('성공하면 user·법정동 코드를 채우고 복원을 끝낸다', async () => {
    api.getMe.mockResolvedValue({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    await state().restoreSession();
    expect(state().user).toEqual(LANDLORD);
    expect(state().verifiedLegalDongCodes).toEqual(['1171010100']);
    expect(state().isRestoring).toBe(false);
    expect(api.getMe).toHaveBeenCalledTimes(1);
  });

  it('법정동 코드가 응답에 없으면 빈 배열', async () => {
    api.getMe.mockResolvedValue({ user: LANDLORD });
    await state().restoreSession();
    expect(state().verifiedLegalDongCodes).toEqual([]);
  });

  it('401 같은 실패는 로그아웃 상태로 두고 복원을 끝낸다 (예외를 밖으로 던지지 않는다)', async () => {
    api.getMe.mockRejectedValue(Object.assign(new Error('401'), { response: { status: 401 } }));
    await expect(state().restoreSession()).resolves.toBeUndefined();
    expect(state().user).toBeNull();
    expect(state().isRestoring).toBe(false);
  });
});

describe('login / clearSession', () => {
  it('login 은 user·코드를 채우고 복원 중이 아니게 한다 (복원이 끝나기 전에 로그인해도)', () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    expect(state().user).toEqual(LANDLORD);
    expect(state().verifiedLegalDongCodes).toEqual(['1171010100']);
    expect(state().isRestoring).toBe(false);
  });

  it('login 의 법정동 코드가 없으면 빈 배열', () => {
    state().login({ user: LANDLORD });
    expect(state().verifiedLegalDongCodes).toEqual([]);
  });

  it('clearSession 은 user·코드를 비운다. 복원 중 상태로 되돌리지 않는다', () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    state().clearSession();
    expect(state().user).toBeNull();
    expect(state().verifiedLegalDongCodes).toEqual([]);
    expect(state().isRestoring).toBe(false);
  });

  it('clearSession 참조는 상태가 바뀌어도 같다 (데이터 훅이 onUnauthorized 를 useEffect 의존성에 넣으므로, 바뀌면 요청이 무한 반복된다)', () => {
    const before = state().clearSession;
    state().login({ user: LANDLORD });
    state().clearSession();
    state().login({ user: LANDLORD });
    expect(state().clearSession).toBe(before);
  });
});

describe('logout', () => {
  it('서버 로그아웃 → onLoggedOut(이동) → 세션 삭제 순서로 한다. 이동이 먼저여야 다음 로그인이 이전 경로로 돌아가지 않는다', async () => {
    state().login({ user: LANDLORD });
    const order = [];
    api.postLogout.mockImplementation(async () => order.push('postLogout'));
    await state().logout(() => order.push(`onLoggedOut(user=${state().user ? 'still' : 'none'})`));
    order.push(`after(user=${state().user ? 'still' : 'none'})`);
    expect(order).toEqual(['postLogout', 'onLoggedOut(user=still)', 'after(user=none)']);
  });

  it('onLoggedOut 없이도 동작한다', async () => {
    state().login({ user: LANDLORD });
    api.postLogout.mockResolvedValue();
    await state().logout();
    expect(state().user).toBeNull();
  });

  it('서버 로그아웃이 실패하면 세션을 지우지 않고 오류를 전달한다 (로그아웃된 척하지 않는다)', async () => {
    state().login({ user: LANDLORD });
    const onLoggedOut = vi.fn();
    api.postLogout.mockRejectedValue(new Error('network'));
    await expect(state().logout(onLoggedOut)).rejects.toThrow('network');
    expect(state().user).toEqual(LANDLORD);
    expect(onLoggedOut).not.toHaveBeenCalled();
  });
});

describe('refreshMe: 인증 완료·만료가 바로 보이게 법정동 권한만 다시 읽는다', () => {
  it('성공하면 법정동 코드만 바꾸고 user 는 그대로', async () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: [] });
    api.getMe.mockResolvedValue({ user: { ...LANDLORD, name: '바뀐 이름' }, verifiedLegalDongCodes: ['1168010100'] });
    await state().refreshMe();
    expect(state().verifiedLegalDongCodes).toEqual(['1168010100']);
    expect(state().user).toEqual(LANDLORD);
  });

  it('실패해도 현재 화면을 막지 않는다: 상태 유지, 예외 없음', async () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    api.getMe.mockRejectedValue(new Error('network'));
    await expect(state().refreshMe()).resolves.toBeUndefined();
    expect(state().verifiedLegalDongCodes).toEqual(['1171010100']);
    expect(state().user).toEqual(LANDLORD);
  });

  it('로그아웃된 뒤에 늦게 도착한 응답이 법정동 권한을 되살리지 않는다', async () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: [] });
    let resolveMe;
    api.getMe.mockReturnValue(new Promise((resolve) => { resolveMe = resolve; }));
    const pending = state().refreshMe();
    state().clearSession();
    resolveMe({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    await pending;
    expect(state().user).toBeNull();
    expect(state().verifiedLegalDongCodes).toEqual([]);
  });
});

// 새로고침 때 세션 확인(GET /auth/me)을 기다리지 않고 그리도록, 이 탭에서 마지막으로 확인한 세션을 sessionStorage 에 둔다(#314).
// sessionStorage 는 탭을 닫으면 사라진다. 휴대폰 번호는 화면을 그리는 데 필요 없어 남기지 않는다.
describe('resumeSession: 이 탭에서 마지막으로 확인한 세션으로 바로 그린다', () => {
  const WITH_PHONE = { ...LANDLORD, phone: '010-1234-5678' };
  // 새로고침: 탭 저장소는 남기고 스토어만 처음 상태로(스토어를 비우면 기억도 지워지므로 되돌려 놓는다)
  const reload = () => {
    const saved = sessionStorage.getItem('butler.session');
    reset();
    if (saved !== null) sessionStorage.setItem('butler.session', saved);
  };

  beforeEach(() => sessionStorage.clear());

  it('로그인한 뒤 새로고침하면 그 사람·법정동 코드로 바로 복원 상태를 끝낸다', () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: ['1171010100'] });
    reload();
    state().resumeSession();
    expect(state().user).toEqual(LANDLORD);
    expect(state().verifiedLegalDongCodes).toEqual(['1171010100']);
    expect(state().isRestoring).toBe(false);
  });

  it('세션 확인으로 받은 사람도 남는다', async () => {
    api.getMe.mockResolvedValue({ user: LANDLORD, verifiedLegalDongCodes: [] });
    await state().restoreSession();
    reload();
    state().resumeSession();
    expect(state().user).toEqual(LANDLORD);
  });

  it('남긴 세션에 휴대폰 번호는 없다', () => {
    state().login({ user: WITH_PHONE });
    expect(Object.values(sessionStorage).join('')).not.toContain('010-1234-5678');
    reload();
    state().resumeSession();
    expect(state().user).toEqual(LANDLORD);
  });

  it('남긴 세션이 없으면 아무것도 바꾸지 않는다 (복원 중 그대로)', () => {
    state().resumeSession();
    expect(state().user).toBeNull();
    expect(state().isRestoring).toBe(true);
  });

  it('남긴 값이 깨져 있으면 무시한다', () => {
    sessionStorage.setItem('butler.session', '{broken');
    state().resumeSession();
    expect(state().isRestoring).toBe(true);
    sessionStorage.setItem('butler.session', JSON.stringify({ user: { id: 'u-1' } })); // 역할 없음
    state().resumeSession();
    expect(state().isRestoring).toBe(true);
  });

  it.each([
    ['clearSession(401·다른 탭 로그아웃)', async () => state().clearSession()],
    ['logout', async () => { api.postLogout.mockResolvedValue(); await state().logout(); }],
    ['세션 확인 실패', async () => { api.getMe.mockRejectedValue(new Error('401')); await state().restoreSession(); }],
  ])('%s 뒤에는 남긴 세션이 지워진다', async (_, end) => {
    state().login({ user: LANDLORD });
    await end();
    reload();
    state().resumeSession();
    expect(state().user).toBeNull();
    expect(state().isRestoring).toBe(true);
  });

  it('법정동 권한을 다시 읽으면 남긴 세션에도 반영된다', async () => {
    state().login({ user: LANDLORD, verifiedLegalDongCodes: [] });
    api.getMe.mockResolvedValue({ user: LANDLORD, verifiedLegalDongCodes: ['1168010100'] });
    await state().refreshMe();
    reload();
    state().resumeSession();
    expect(state().verifiedLegalDongCodes).toEqual(['1168010100']);
  });

  it('남긴 세션으로 그렸는데 확인해 보니 다른 사람이면 그 사람으로 바꾸고 서버 데이터 캐시를 비운다', async () => {
    state().login({ user: LANDLORD });
    reload();
    state().resumeSession();
    const clear = vi.spyOn(queryClient, 'clear');
    const OTHER = { id: 'u-2', name: '다른 사람', role: 'LANDLORD' };
    api.getMe.mockResolvedValue({ user: OTHER, verifiedLegalDongCodes: [] });
    await state().restoreSession();
    expect(state().user).toEqual(OTHER);
    expect(clear).toHaveBeenCalled();
    clear.mockRestore();
  });

  it('같은 사람이면 서버 데이터 캐시를 비우지 않는다 (이미 받아 둔 화면 데이터를 버리지 않는다)', async () => {
    state().login({ user: LANDLORD });
    reload();
    state().resumeSession();
    const clear = vi.spyOn(queryClient, 'clear');
    api.getMe.mockResolvedValue({ user: WITH_PHONE, verifiedLegalDongCodes: [] });
    await state().restoreSession();
    expect(state().user).toEqual(WITH_PHONE); // 확인 결과(휴대폰 번호 포함)로 바뀐다
    expect(clear).not.toHaveBeenCalled();
    clear.mockRestore();
  });

  it('저장소를 못 쓰는 환경에서도 예외 없이 동작한다', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => state().login({ user: LANDLORD })).not.toThrow();
    reset();
    expect(() => state().resumeSession()).not.toThrow();
    expect(state().isRestoring).toBe(true);
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
