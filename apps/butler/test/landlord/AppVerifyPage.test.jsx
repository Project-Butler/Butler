// Created: 2026-12-02
// 임대인 앱 권리자 인증 화면(VerifyPage) 새 디자인: 흰 카드 하나에 가운데 머리 → 구분선 → 상태별 내용.
// 데이터 훅은 대역으로 바꿔 상태(인증 시작 · 진행 중 · 완료)만 정한다. 흐름(본인인증 → 요청)은 웹 팝업 테스트(VerifyModal)가 본다.
// 실패 조건: 내용이 카드 밖 바탕에 놓임 · 동의 전에 [인증 시작]이 켜짐 · 진행 중에 동의 칸이 보임 · 완료에 인증일·만료일이 안 보임.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ ownership: null, latest: null, startVerification: null }));

vi.mock('../../src/landlord/web/hooks/useGetProperty', () => ({
  useGetProperty: () => ({
    data: { id: 'p1', displayName: '브라운스톤 돈암 아파트 115동 803호', myRelation: { type: 'OWNER', ownershipId: 'o1' } },
    error: null,
    refetch: vi.fn(),
  }),
}));
vi.mock('../../src/landlord/web/hooks/useGetPropertyOwnership', () => ({
  useGetPropertyOwnership: () => ({ data: state.ownership, error: null, refetch: vi.fn() }),
}));
vi.mock('../../src/landlord/web/hooks/useGetLatestOwnershipVerification', () => ({
  useGetLatestOwnershipVerification: () => state.latest,
}));
vi.mock('../../src/landlord/web/hooks/usePostOwnershipVerification', () => ({
  usePostOwnershipVerification: () => ({ startVerification: state.startVerification, isLoading: false, error: null }),
}));
// 본인인증(포트원) 창과 발급 가능 확인은 결과만 흉내 낸다.
vi.mock('../../src/landlord/web/utils/identityVerification', async (importOriginal) => ({
  ...(await importOriginal()),
  checkVerificationAvailability: vi.fn(),
  requestOwnerIdentityVerification: vi.fn(),
}));

const { checkVerificationAvailability, requestOwnerIdentityVerification } = await import('../../src/landlord/web/utils/identityVerification');

const { VerifyPage } = await import('../../src/landlord/app/pages/VerifyPage');

const UNVERIFIED = { id: 'o1', isActive: true, verificationStatus: 'UNVERIFIED', verifiedAt: null, verificationExpiresAt: null };
const idleLatest = () => ({ data: null, isActive: false, isLoading: false, error: null, trackAttempt: vi.fn() });

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/landlord/properties/p1/verify']}>
      <VerifyPage propertyId="p1" onUnauthorized={vi.fn()} />
    </MemoryRouter>,
  );
const card = () => screen.getByRole('region', { name: '권리자 인증' });

beforeEach(() => {
  state.ownership = UNVERIFIED;
  state.latest = idleLatest();
  state.startVerification = vi.fn().mockResolvedValue({ data: { id: 'a1', status: 'VERIFIED' }, error: null });
  vi.mocked(checkVerificationAvailability).mockReset();
  vi.mocked(requestOwnerIdentityVerification).mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('앱 권리자 인증 화면', () => {
  it('테스트 모드 체크박스는 기본으로 보이지 않고, 요청에는 testMode false만 실린다(#479)', async () => {
    vi.mocked(checkVerificationAvailability).mockResolvedValue({ identityVerificationRequired: false });
    renderPage();

    expect(within(card()).queryByRole('checkbox', { name: /테스트 모드/ })).toBeNull();
    await userEvent.click(within(card()).getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));
    await waitFor(() => expect(state.startVerification).toHaveBeenCalledWith(expect.objectContaining({ testMode: false })));
  });

  it('VITE_SHOW_VERIFY_TEST_MODE=true면 테스트 모드 체크박스가 보이고 체크한 값이 요청에 실린다(#479)', async () => {
    vi.stubEnv('VITE_SHOW_VERIFY_TEST_MODE', 'true');
    vi.mocked(checkVerificationAvailability).mockResolvedValue({ identityVerificationRequired: false });
    renderPage();

    await userEvent.click(within(card()).getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(within(card()).getByRole('checkbox', { name: /테스트 모드/ }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));
    await waitFor(() => expect(state.startVerification).toHaveBeenCalledWith(expect.objectContaining({ testMode: true })));
  });

  it('시연 주소 호실(본인인증 필요 없음)은 본인인증으로 떠나지 않고 ID 없이 바로 요청한다(#477)', async () => {
    vi.mocked(checkVerificationAvailability).mockResolvedValue({ identityVerificationRequired: false });
    renderPage();
    await userEvent.click(within(card()).getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));

    await waitFor(() =>
      expect(state.startVerification).toHaveBeenCalledWith({ ownershipId: 'o1', consent: true, identityVerificationId: undefined, testMode: false }),
    );
    expect(requestOwnerIdentityVerification).not.toHaveBeenCalled();
    expect(state.latest.trackAttempt).toHaveBeenCalledWith({ id: 'a1', status: 'VERIFIED' });
  });

  it('인증 시작: 흰 카드 하나에 머리(제목·호실)와 동의 문구, 동의해야 [인증 시작]이 켜진다', async () => {
    renderPage();
    const region = card();
    expect(within(region).getByRole('heading', { level: 2, name: '권리자 인증' })).toBeInTheDocument();
    expect(within(region).getByText('브라운스톤 돈암 아파트 115동 803호')).toBeInTheDocument();
    expect(within(region).getByText('개인정보 수집·이용 동의')).toBeInTheDocument();

    const start = screen.getByRole('button', { name: '인증 시작' });
    expect(start).toBeDisabled();
    await userEvent.click(within(region).getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    expect(start).toBeEnabled();
  });

  it('진행 중: 카드 머리에 도는 링과 안내만, 동의 칸은 없다', () => {
    state.latest = { ...idleLatest(), isActive: true, data: { id: 'a1', status: 'RUNNING' } };
    renderPage();
    const region = card();
    expect(within(region).getByRole('status', { name: '권리자 인증 진행 중' })).toBeInTheDocument();
    expect(within(region).getByRole('heading', { level: 2, name: '소유자 정보를 확인하고 있어요' })).toBeInTheDocument();
    expect(within(region).queryByRole('checkbox')).toBeNull();
    expect(screen.getByRole('button', { name: '닫기' })).toBeInTheDocument();
  });

  it('완료: 카드 안에 인증일·인증 만료일과 [다른 호실 등록]·[확인]', () => {
    state.ownership = { ...UNVERIFIED, verificationStatus: 'VERIFIED', verifiedAt: '2026-12-02T01:00:00.000Z', verificationExpiresAt: '2029-12-02T01:00:00.000Z' };
    renderPage();
    const region = card();
    expect(within(region).getByRole('heading', { level: 2, name: '권리자 인증을 마쳤어요' })).toBeInTheDocument();
    expect(within(region).getByText('인증일')).toBeInTheDocument();
    expect(within(region).getByText('2026-12-02')).toBeInTheDocument();
    expect(within(region).getByText('2029-12-02')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '다른 호실 등록' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '확인' })).toBeInTheDocument();
  });
});
