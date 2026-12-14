import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  postOwnershipVerification: vi.fn(),
  getOwnershipVerificationAvailability: vi.fn(),
}));
// 본인인증(포트원) 창은 테스트에서 열 수 없어 결과만 흉내 낸다.
vi.mock('../../src/landlord/web/utils/identityVerification', async (importOriginal) => ({
  ...(await importOriginal()),
  requestOwnerIdentityVerification: vi.fn(),
}));

import { getOwnershipVerificationAvailability, postOwnershipVerification } from '@butler/api-client';
import { VerifyModal } from '../../src/landlord/web/components/VerifyModal/VerifyModal';
import { requestOwnerIdentityVerification } from '../../src/landlord/web/utils/identityVerification';

const unverified = { id: 'o1', isActive: true, verificationStatus: 'UNVERIFIED', verifiedAt: null, verificationExpiresAt: null };
const idleLatest = () => ({ data: null, isActive: false, isLoading: false, error: null, trackAttempt: vi.fn() });

const renderModal = (props = {}) => {
  const handlers = { onClose: vi.fn(), onRegisterAnother: vi.fn(), onRevoked: vi.fn() };
  const latest = props.latest ?? idleLatest();
  render(<VerifyModal propertyName="테스트 단지 1동 101호" ownership={unverified} latest={latest} {...handlers} {...props} />);
  return { ...handlers, latest };
};

describe('VerifyModal (권리자 인증 팝업)', () => {
  beforeEach(() => {
    vi.mocked(postOwnershipVerification).mockReset();
    vi.mocked(requestOwnerIdentityVerification).mockReset();
    vi.mocked(getOwnershipVerificationAvailability).mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('테스트 모드 체크박스는 기본으로 보이지 않고, 요청에는 testMode false만 실린다(#479)', async () => {
    vi.mocked(getOwnershipVerificationAvailability).mockResolvedValue({ available: true, retryAt: null, identityVerificationRequired: false });
    vi.mocked(postOwnershipVerification).mockResolvedValue({ id: 'a1', status: 'VERIFIED' });
    renderModal();

    expect(screen.queryByRole('checkbox', { name: /테스트 모드/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));
    await waitFor(() => expect(postOwnershipVerification).toHaveBeenCalledWith(expect.objectContaining({ testMode: false })));
  });

  it('VITE_SHOW_VERIFY_TEST_MODE=true면 테스트 모드 체크박스가 보이고 체크한 값이 요청에 실린다(#479)', async () => {
    vi.stubEnv('VITE_SHOW_VERIFY_TEST_MODE', 'true');
    vi.mocked(getOwnershipVerificationAvailability).mockResolvedValue({ available: true, retryAt: null, identityVerificationRequired: false });
    vi.mocked(postOwnershipVerification).mockResolvedValue({ id: 'a1', status: 'VERIFIED' });
    renderModal();

    await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('checkbox', { name: /테스트 모드/ }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));
    await waitFor(() => expect(postOwnershipVerification).toHaveBeenCalledWith(expect.objectContaining({ testMode: true })));
  });

  it('시연 주소 호실(본인인증 필요 없음)은 본인인증 창을 열지 않고 ID 없이 요청한다(#477)', async () => {
    vi.mocked(getOwnershipVerificationAvailability).mockResolvedValue({ available: true, retryAt: null, identityVerificationRequired: false });
    vi.mocked(postOwnershipVerification).mockResolvedValue({ id: 'a1', status: 'VERIFIED' });
    const { latest } = renderModal();

    await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));

    await waitFor(() =>
      expect(postOwnershipVerification).toHaveBeenCalledWith({ ownershipId: 'o1', consent: true, identityVerificationId: undefined, testMode: false }),
    );
    expect(requestOwnerIdentityVerification).not.toHaveBeenCalled();
    await waitFor(() => expect(latest.trackAttempt).toHaveBeenCalledWith({ id: 'a1', status: 'VERIFIED' }));
  });

  it('동의해야 [인증 시작]이 켜지고, 본인인증을 마치면 인증을 요청하고 시도를 추적한다', async () => {
    vi.mocked(requestOwnerIdentityVerification).mockResolvedValue({ identityVerificationId: 'iv1' });
    vi.mocked(postOwnershipVerification).mockResolvedValue({ id: 'a1', status: 'PENDING' });
    const { latest } = renderModal();
    expect(screen.getByRole('dialog', { name: '권리자 인증' })).toBeInTheDocument();
    const startButton = screen.getByRole('button', { name: '인증 시작' });
    expect(startButton).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(startButton);

    expect(requestOwnerIdentityVerification).toHaveBeenCalled();
    await waitFor(() =>
      expect(postOwnershipVerification).toHaveBeenCalledWith({ ownershipId: 'o1', consent: true, identityVerificationId: 'iv1', testMode: false }),
    );
    await waitFor(() => expect(latest.trackAttempt).toHaveBeenCalledWith({ id: 'a1', status: 'PENDING' }));
  });

  it('인증이 취소된 호실은 안내와 [닫기]만 있고 문의 버튼이 없다', () => {
    renderModal({ ownership: { ...unverified, verificationStatus: 'REVOKED' } });
    expect(screen.getByText('권리자 인증 취소')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '닫기' }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /문의/ })).not.toBeInTheDocument();
  });

  it('최근 시도가 실패면 실패 안내만 있고 문의 버튼이 없다', () => {
    renderModal({ latest: { ...idleLatest(), data: { id: 'a1', status: 'FAILED' } } });
    expect(screen.getByText(/소유자 정보를 확인하지 못했어요/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /문의/ })).not.toBeInTheDocument();
  });

  it('본인인증을 마치지 못하면 권리자 인증을 요청하지 않고 안내를 보여 준다', async () => {
    vi.mocked(requestOwnerIdentityVerification).mockResolvedValue({ error: { message: '본인인증을 완료하지 못했어요. 다시 시도해 주세요.' } });
    renderModal();

    await userEvent.click(screen.getByRole('checkbox', { name: '개인정보 수집·이용에 동의해요' }));
    await userEvent.click(screen.getByRole('button', { name: '인증 시작' }));

    expect(await screen.findByText('본인인증을 완료하지 못했어요. 다시 시도해 주세요.')).toBeInTheDocument();
    expect(postOwnershipVerification).not.toHaveBeenCalled();
  });

  it('[나중에 하기]는 팝업을 닫는다', async () => {
    const { onClose } = renderModal();
    await userEvent.click(screen.getByRole('button', { name: '나중에 하기' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('진행 중이면 동의 없이 안내와 [닫기]만 보인다', () => {
    renderModal({ latest: { ...idleLatest(), isActive: true } });
    expect(screen.getByRole('dialog', { name: '소유자 정보를 확인하고 있어요' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('인증을 마친 호실은 유효 기간과 [확인]을 보여 준다', async () => {
    const verified = { ...unverified, verificationStatus: 'VERIFIED', verifiedAt: '2026-11-01T00:00:00.000Z', verificationExpiresAt: '2099-11-01T00:00:00.000Z' };
    const { onClose } = renderModal({ ownership: verified });
    expect(screen.getByRole('dialog', { name: '권리자 인증을 마쳤어요' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '확인' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('소유 중이 아닌 호실이면 안내만 보인다', () => {
    renderModal({ ownership: undefined, isNotOwner: true });
    expect(screen.getByText('지금 소유 중인 호실만 인증할 수 있어요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '인증 시작' })).not.toBeInTheDocument();
  });
});
