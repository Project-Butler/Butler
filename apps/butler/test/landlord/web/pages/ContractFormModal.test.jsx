// 웹 계약 등록·수정 폼 팝업(docs/25 D-03·D-04, #343 PR 2).
// 실패 조건: 등록이 팝업(dialog)이 아님 · [계약서로 채우기]가 팝업을 겹쳐 띄움 · 계약서 화면에서 돌아오면 입력해 둔 값이 사라짐 ·
// 취소·닫기가 onClose를 부르지 않음 · 등록 뒤 호실 상세(초대 팝업)로 가지 않음 · 진행 중 계약 수정에 잠금 안내·갱신 바로가기가 없음.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickOption } from '../../../support/select';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContract: vi.fn(),
  getContractList: vi.fn(),
  getPropertyList: vi.fn(),
  postContract: vi.fn(),
  patchContract: vi.fn(),
  postContractOcr: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { ContractRegisterPage } = await import('../../../../src/landlord/web/pages/ContractRegisterPage');
const { ContractEditPage } = await import('../../../../src/landlord/web/pages/ContractEditPage');

const page = (items) => ({ data: items, meta: { page: 1, size: 100, total: items.length, hasNext: false } });
const VERIFIED = {
  id: 'p1',
  displayName: '테스트아파트 101동 1203호',
  status: 'VACANT',
  myRelation: { type: 'OWNER', ownershipId: 'o1', verificationStatus: 'VERIFIED' },
};
const ACTIVE = {
  id: 'c1',
  ownershipId: 'o1',
  property: { id: 'p1', displayName: VERIFIED.displayName, buildingNo: '101', unitNo: '1203' },
  tenantName: '이임차',
  tenant: { name: '이임차', phone: '01098765432', userId: 'u-t', invitationStatus: null },
  leaseType: 'MONTHLY',
  deposit: 50000000,
  monthlyRent: 850000,
  rentPaymentDay: 19,
  startDate: '2025-01-01',
  endDate: '2027-12-31',
  memo: null,
  status: 'ACTIVE',
  daysUntilEnd: 400,
  previousContractId: null,
  endReason: null,
  isReadOnly: false,
  renewalNotice: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getPropertyList.mockResolvedValue(page([VERIFIED]));
  api.getContractList.mockResolvedValue(page([]));
  api.getContract.mockResolvedValue(ACTIVE);
});

const renderRegister = (params = {}) => {
  const onClose = vi.fn();
  const onNavigate = vi.fn();
  render(<ContractRegisterPage params={params} onClose={onClose} onNavigate={onNavigate} onUnauthorized={vi.fn()} />);
  return { onClose, onNavigate };
};

describe('웹 계약 등록 폼 팝업', () => {
  it('계약 등록은 팝업(dialog)이고, 취소·닫기는 onClose를 부른다', async () => {
    const { onClose } = renderRegister();
    const dialog = await screen.findByRole('dialog', { name: '계약 등록' });
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('[계약서로 채우기]는 같은 팝업 안 화면을 바꾸고(팝업 하나), 뒤로 가면 입력해 둔 값이 남는다', async () => {
    renderRegister({ propertyId: 'p1' });
    await screen.findByRole('dialog', { name: '계약 등록' });
    await waitFor(() => expect(screen.getByRole('button', { name: /^호실/ })).toHaveTextContent(/1203호/));
    await userEvent.type(screen.getByLabelText(/^보증금/), '30000000');

    await userEvent.click(screen.getByRole('button', { name: '계약서로 채우기' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: '계약서로 채우기' })).toBeInTheDocument();
    // 처음 열면 외부 처리 동의부터 보여 준다
    expect(screen.getByText('계약서를 외부 서비스에서 읽어요')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '뒤로' }));
    expect(screen.getByRole('dialog', { name: '계약 등록' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^보증금/)).toHaveValue('30,000,000');
  });

  it('필수 칸을 채워 등록하면 그 호실 상세로 가서 임차인 초대 팝업을 띄운다(기록 바꿈)', async () => {
    api.postContract.mockImplementation(async (body) => ({ ...ACTIVE, id: 'c-new', ...body, status: 'UPCOMING' }));
    const { onNavigate } = renderRegister({ propertyId: 'p1' });
    await waitFor(() => expect(screen.getByRole('button', { name: /^호실/ })).toHaveTextContent(/1203호/));
    await userEvent.type(screen.getByLabelText(/^보증금/), '30000000');
    await userEvent.type(screen.getByLabelText(/^월세\*?$/), '700000');
    await pickOption(screen.getByRole('button', { name: /^월세 입금일/ }), '매월 25일');
    await userEvent.type(screen.getByLabelText(/^시작일/), '2026-01-01');
    await userEvent.type(screen.getByLabelText(/^종료일/), '2027-12-31');
    await userEvent.type(screen.getByLabelText(/^임차인 이름/), '홍길동');
    await userEvent.type(screen.getByLabelText(/^임차인 연락처/), '01012345678');
    await userEvent.click(screen.getByRole('button', { name: '계약 등록' }));

    await waitFor(() => expect(api.postContract).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(onNavigate).toHaveBeenCalledWith('propertyDetail', { propertyId: 'p1', inviteContractId: 'c-new' }, { replace: true }),
    );
  });
});

describe('웹 계약 수정 폼 팝업', () => {
  it('진행 중 계약은 잠금 안내와 [갱신 계약 등록 ›] 바로가기를 보여 주고, 조건 칸은 고칠 수 없다', async () => {
    const onNavigate = vi.fn();
    const onClose = vi.fn();
    render(<ContractEditPage contractId="c1" onClose={onClose} onNavigate={onNavigate} onUnauthorized={vi.fn()} />);
    await screen.findByRole('button', { name: '갱신 계약 등록 ›' });
    const dialog = screen.getByRole('dialog', { name: '계약 수정' });
    expect(dialog).toHaveTextContent('진행 중인 계약은 월세 입금일·연락처·메모만 고칠 수 있어요');
    expect(screen.getByLabelText(/^보증금/)).toBeDisabled();
    expect(screen.getByLabelText(/^임차인 연락처/)).toBeEnabled();

    await userEvent.click(within(dialog).getByRole('button', { name: '갱신 계약 등록 ›' }));
    expect(onNavigate).toHaveBeenCalledWith('contractRegister', { renewFrom: 'c1' }, { replace: true });
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
