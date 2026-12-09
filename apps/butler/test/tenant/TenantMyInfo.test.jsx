// 임차인 앱 내 정보(#428): 계정 · 알림 받기(수리 요청 · 계약 만료 #430) · 로그아웃.
// 실패 조건: 임대인 전용 칸(권리자 인증·내 권한)이 보임 · 수리 요청 토글이 엉뚱한 type 을 끔 · 다른 type 을 지움
// · 저장 실패에 스위치가 되돌아가지 않음 · 401에 onUnauthorized 를 안 부름.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getNotificationPreference: vi.fn(),
  patchNotificationPreference: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { MyInfoPage } = await import('../../src/tenant/pages/MyInfoPage');
const { isToggleOn, setToggle, TENANT_NOTIFICATION_TOGGLES } = await import('../../src/tenant/utils/myInfo');

const USER = { id: 't-1', name: '이세입', email: 'tenant@butler.test', role: 'TENANT' };
const pref = (mutedTypes = []) => ({ webPushEnabled: true, mutedTypes });
const apiError = (status, message) => ({ response: { status, data: { error: { code: 'X', message } } } });

const renderPage = () => {
  const onLogout = vi.fn();
  const onUnauthorized = vi.fn();
  render(<MyInfoPage user={USER} onLogout={onLogout} onUnauthorized={onUnauthorized} />);
  return { onLogout, onUnauthorized };
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getNotificationPreference.mockResolvedValue(pref());
});

describe('임차인 내 정보 화면', () => {
  it('계정(이름 · 임차인 · 이메일) · 알림 받기 · 로그아웃이 있고, 임대인 전용 칸은 없다', async () => {
    renderPage();
    const account = screen.getByRole('region', { name: '계정' });
    expect(account).toHaveTextContent('이세입');
    expect(account).toHaveTextContent('임차인');
    expect(account).toHaveTextContent('tenant@butler.test');
    expect(screen.getByRole('region', { name: '알림 받기' })).toBeInTheDocument();
    expect(await screen.findByRole('switch', { name: '수리 요청 알림' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '권리자 인증' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '내 권한' })).not.toBeInTheDocument();
  });

  it('[로그아웃]을 누르면 onLogout 이 불린다', async () => {
    const { onLogout } = renderPage();
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('수리 요청 알림을 끄면 TICKET_STATUS_CHANGED 를 mutedTypes 에 넣어 저장한다(다른 type 은 그대로)', async () => {
    api.getNotificationPreference.mockResolvedValue(pref(['CONTRACT_EXPIRING_SOON']));
    api.patchNotificationPreference.mockImplementation(async (body) => pref(body.mutedTypes));
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '수리 요청 알림' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(toggle);

    expect(api.patchNotificationPreference).toHaveBeenCalledWith({ mutedTypes: ['CONTRACT_EXPIRING_SOON', 'TICKET_STATUS_CHANGED'] });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  });

  it('꺼져 있던 수리 요청 알림을 켜면 TICKET_STATUS_CHANGED 만 뺀다', async () => {
    api.getNotificationPreference.mockResolvedValue(pref(['TICKET_STATUS_CHANGED', 'RENT_PAYMENT_DUE']));
    api.patchNotificationPreference.mockImplementation(async (body) => pref(body.mutedTypes));
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '수리 요청 알림' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(toggle);

    expect(api.patchNotificationPreference).toHaveBeenCalledWith({ mutedTypes: ['RENT_PAYMENT_DUE'] });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
  });

  it('계약 만료 알림을 끄면 CONTRACT_EXPIRING_SOON 을 mutedTypes 에 넣어 저장한다(수리 요청 설정은 그대로)', async () => {
    api.getNotificationPreference.mockResolvedValue(pref(['TICKET_STATUS_CHANGED']));
    api.patchNotificationPreference.mockImplementation(async (body) => pref(body.mutedTypes));
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '계약 만료 알림' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: '수리 요청 알림' })).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(toggle);

    expect(api.patchNotificationPreference).toHaveBeenCalledWith({ mutedTypes: ['TICKET_STATUS_CHANGED', 'CONTRACT_EXPIRING_SOON'] });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
    expect(screen.getByRole('switch', { name: '수리 요청 알림' })).toHaveAttribute('aria-checked', 'false');
  });

  it('저장에 실패하면 스위치를 되돌리고 서버 문구를 보여 준다', async () => {
    api.patchNotificationPreference.mockRejectedValue(apiError(500, '알림 설정을 저장하지 못했어요.'));
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '수리 요청 알림' });
    await userEvent.click(toggle);

    expect(await screen.findByRole('alert')).toHaveTextContent('알림 설정을 저장하지 못했어요.');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('불러오기에 실패하면 서버 문구를 보여 주고 스위치는 그리지 않는다', async () => {
    api.getNotificationPreference.mockRejectedValue(apiError(500, '알림 설정을 불러오지 못했어요.'));
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('알림 설정을 불러오지 못했어요.');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('401이면 onUnauthorized 를 부른다', async () => {
    api.getNotificationPreference.mockRejectedValue(apiError(401, '로그인이 필요합니다.'));
    const { onUnauthorized } = renderPage();
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalledTimes(1));
  });
});

describe('임차인 알림 토글 계산', () => {
  it('토글은 수리 요청 · 계약 만료 두 개이고, 각각 임차인이 받는 알림 type 을 끈다(#430)', () => {
    expect(TENANT_NOTIFICATION_TOGGLES.map(({ key, types }) => ({ key, types }))).toEqual([
      { key: 'ticketStatus', types: ['TICKET_STATUS_CHANGED'] },
      { key: 'contractEnd', types: ['CONTRACT_EXPIRING_SOON'] },
    ]);
  });

  it('isToggleOn · setToggle', () => {
    expect(isToggleOn([], ['A'])).toBe(true);
    expect(isToggleOn(['A'], ['A'])).toBe(false);
    expect(setToggle(['B'], ['A'], false)).toEqual(['B', 'A']);
    expect(setToggle(['A', 'B'], ['A'], true)).toEqual(['B']);
    expect(setToggle(['A'], ['A'], false)).toEqual(['A']);
  });
});
