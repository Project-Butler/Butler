// 호실 상세 계약 영역의 '다음 계약' 한 줄(#295, docs/22 시안): 표시 조건·종류 칩·펼치기·초대 뒤 새로고침·focus.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getContractList: vi.fn(),
  getContract: vi.fn(),
  getTenantInvitationList: vi.fn(),
}));
vi.mock('@butler/api-client', async (importOriginal) => ({ ...(await importOriginal()), ...api }));

// 초대 팝업은 이 테스트의 관심 밖이라, 띄워졌는지와 onInvited만 흉내 낸다.
vi.mock('../../../../src/landlord/web/components/TenantInviteModal/TenantInviteModal', () => ({
  TenantInviteModal: ({ contract, onInvited, onClose }) => (
    <div role="dialog" aria-label={`초대 팝업 ${contract.id}`}>
      <button
        type="button"
        onClick={() => {
          onInvited({ id: 'inv-1' });
          onClose();
        }}
      >
        링크 만들기
      </button>
    </div>
  ),
}));

const { PropertyContractArea } = await import('../../../../src/landlord/web/components/PropertyContractArea/PropertyContractArea');

const OWNERSHIP = 'own-1';
const contract = (overrides) => ({
  id: 'c-cur',
  ownershipId: OWNERSHIP,
  property: { id: 'p-1', displayName: '101동 803호' },
  tenantName: '김서준',
  leaseType: 'MONTHLY',
  deposit: 50000000,
  monthlyRent: 850000,
  rentPaymentDay: 25,
  startDate: '2024-03-01',
  endDate: '2027-02-28',
  status: 'EXPIRING_SOON',
  daysUntilEnd: 90,
  terminatedOn: null,
  previousContractId: null,
  endReason: null,
  memo: null,
  isReadOnly: false,
  tenant: { name: '김서준', phone: '01024817730', invitationStatus: null, accountName: null },
  ...overrides,
});
const CURRENT = contract();
const NEW_TENANT = contract({
  id: 'c-next',
  tenantName: '이도윤',
  startDate: '2027-03-02',
  endDate: '2029-03-01',
  status: 'UPCOMING',
  tenant: { name: '이도윤', phone: '01055556666', invitationStatus: null, accountName: null },
  memo: '입주 전 도배',
});

// 목록 응답: 지금 계약(ACTIVE·EXPIRING_SOON·UPCOMING)과 지난 계약(EXPIRED·TERMINATED)을 상태 쿼리로 나눠 돌려준다.
const mockLists = ({ current = [CURRENT], past = [] } = {}) => {
  api.getContractList.mockImplementation(async (params) => {
    const items = params.status === 'EXPIRED,TERMINATED' ? past : params.coOwners ? [] : current;
    return { data: items, meta: { page: 1, size: params.size, total: items.length, hasNext: false } };
  });
};
const details = new Map();
const setDetail = (item) => details.set(item.id, item);

const renderArea = (props = {}) =>
  render(
    <PropertyContractArea propertyId="p-1" ownershipId={OWNERSHIP} canRegister onNavigate={vi.fn()} onUnauthorized={vi.fn()} {...props} />,
  );

beforeEach(() => {
  details.clear();
  [CURRENT, NEW_TENANT].forEach(setDetail);
  api.getContract.mockImplementation(async (id) => {
    if (!details.has(id)) throw Object.assign(new Error('계약을 찾을 수 없습니다.'), { status: 404 });
    return details.get(id);
  });
  api.getTenantInvitationList.mockResolvedValue([]);
});

afterEach(() => vi.clearAllMocks());

describe('다음 계약 한 줄', () => {
  it('진행 중 + 시작 전이면 지금 계약 아래에 새 임차인 다음 계약(종류·이름·기간·입주 D-n·퇴거→입주)', async () => {
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea();
    const row = await screen.findByRole('region', { name: '다음 계약' });
    expect(within(row).getByText('새 임차인')).toBeInTheDocument();
    expect(within(row).getByText('이도윤')).toBeInTheDocument();
    expect(within(row).getByText('2027-03-02 ~ 2029-03-01')).toBeInTheDocument();
    expect(within(row).getByText(/^입주 D-\d+$/)).toBeInTheDocument();
    expect(within(row).getByText('퇴거 2027-02-28 → 입주 2027-03-02')).toBeInTheDocument();
    // 지금 계약 목록은 두 건을 받는다.
    expect(api.getContractList).toHaveBeenCalledWith(expect.objectContaining({ status: 'ACTIVE,EXPIRING_SOON,UPCOMING', size: 2 }));
  });

  it('갱신 계약이면 칩이 갱신이고 새 조건을 보여 준다', async () => {
    const renewal = contract({ id: 'c-renew', startDate: '2027-03-01', endDate: '2029-02-28', status: 'UPCOMING', previousContractId: 'c-cur', monthlyRent: 900000 });
    mockLists({ current: [CURRENT, renewal] });
    renderArea();
    const row = await screen.findByRole('region', { name: '다음 계약' });
    expect(within(row).getByText('갱신')).toBeInTheDocument();
    expect(within(row).queryByText(/퇴거/)).not.toBeInTheDocument();
  });

  it('시작 전 + 시작 전이면 둘째가 줄에 보인다', async () => {
    const firstUpcoming = contract({ id: 'c-up1', startDate: '2026-12-10', endDate: '2027-02-28', status: 'UPCOMING' });
    setDetail(firstUpcoming);
    mockLists({ current: [firstUpcoming, NEW_TENANT] });
    renderArea();
    const row = await screen.findByRole('region', { name: '다음 계약' });
    expect(within(row).getByText('이도윤')).toBeInTheDocument();
  });

  it('지금 계약만 있거나 시작 전 계약 한 건뿐이면 줄이 없다', async () => {
    mockLists({ current: [CURRENT] });
    const { unmount } = renderArea();
    expect(await screen.findByText('김서준')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '다음 계약' })).not.toBeInTheDocument();
    unmount();

    setDetail(NEW_TENANT);
    mockLists({ current: [NEW_TENANT] });
    renderArea();
    expect(await screen.findByText('이도윤')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '다음 계약' })).not.toBeInTheDocument();
  });

  it('[계약 보기]로 그 자리에서 펼쳐 연락처·금액·입금일·메모·초대·[수정]을 보여 준다', async () => {
    const onNavigate = vi.fn();
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea({ onNavigate });
    const row = await screen.findByRole('region', { name: '다음 계약' });
    await userEvent.click(within(row).getByRole('button', { name: /계약 보기/ }));
    expect(await within(row).findByText('010-5555-6666')).toBeInTheDocument();
    expect(within(row).getByText('입주 전 도배')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /임차인 초대/ })).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: '수정' }));
    expect(onNavigate).toHaveBeenCalledWith('contractEdit', { contractId: 'c-next' });
  });

  it('읽기 전용 다음 계약은 [수정]·[초대]가 없다', async () => {
    setDetail({ ...NEW_TENANT, isReadOnly: true });
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea();
    const row = await screen.findByRole('region', { name: '다음 계약' });
    await userEvent.click(within(row).getByRole('button', { name: /계약 보기/ }));
    expect(await within(row).findByText('010-5555-6666')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /임차인 초대/ })).not.toBeInTheDocument();
  });

  it('다음 계약에 초대하면 그 계약을 다시 불러와 초대 상태 칩이 바뀐다', async () => {
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea();
    const row = await screen.findByRole('region', { name: '다음 계약' });
    await userEvent.click(within(row).getByRole('button', { name: /계약 보기/ }));
    await userEvent.click(await within(row).findByRole('button', { name: /임차인 초대/ }));
    expect(screen.getByRole('dialog', { name: '초대 팝업 c-next' })).toBeInTheDocument();

    setDetail({ ...NEW_TENANT, tenant: { ...NEW_TENANT.tenant, invitationStatus: 'PENDING' } });
    const callsBefore = api.getContract.mock.calls.filter(([id]) => id === 'c-next').length;
    await userEvent.click(screen.getByRole('button', { name: '링크 만들기' }));
    expect(await within(row).findByText('초대 대기')).toBeInTheDocument();
    expect(api.getContract.mock.calls.filter(([id]) => id === 'c-next').length).toBeGreaterThan(callsBefore);
  });
});

describe('focusContractId (/contracts/:id 로 들어온 계약)', () => {
  it('다음 계약이면 펼친 채로 시작한다', async () => {
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea({ focusContractId: 'c-next' });
    const row = await screen.findByRole('region', { name: '다음 계약' });
    expect(await within(row).findByText('010-5555-6666')).toBeInTheDocument();
  });

  it('목록 밖의 내 시작 전 계약은 따로 불러와 다음 계약 자리에 펼친다', async () => {
    const later = contract({ id: 'c-later', tenantName: '최하린', startDate: '2029-03-02', endDate: '2031-03-01', status: 'UPCOMING' });
    setDetail(later);
    mockLists({ current: [CURRENT, NEW_TENANT] });
    renderArea({ focusContractId: 'c-later' });
    const row = await screen.findByRole('region', { name: '다음 계약' });
    expect(await within(row).findByText('최하린')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: /계약 보기/ })).toHaveAttribute('aria-expanded', 'true');
  });

  it('목록 밖의 내 지난 계약은 지난 계약 맨 위에 펼친다', async () => {
    const old = contract({ id: 'c-old', tenantName: '박하늘', startDate: '2018-03-01', endDate: '2020-02-29', status: 'EXPIRED', isReadOnly: true });
    setDetail(old);
    mockLists({ current: [CURRENT], past: [] });
    renderArea({ focusContractId: 'c-old' });
    const toggle = await screen.findByRole('button', { name: /박하늘/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });

  it('다른 소유 관계(공동 소유자·예전 소유)의 계약이면 아무것도 펼치지 않고 오류도 없다', async () => {
    const other = contract({ id: 'c-other', ownershipId: 'own-2', tenantName: '남의계약', status: 'UPCOMING', startDate: '2027-03-02', endDate: '2029-03-01' });
    setDetail(other);
    mockLists({ current: [CURRENT] });
    renderArea({ focusContractId: 'c-other' });
    expect(await screen.findByText('김서준')).toBeInTheDocument();
    await vi.waitFor(() => expect(api.getContract).toHaveBeenCalledWith('c-other'));
    expect(screen.queryByText('남의계약')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '다음 계약' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('지난 계약 줄(#307)', () => {
  const terminated = contract({ id: 'c-term', tenantName: '정우진', status: 'TERMINATED', startDate: '2024-03-01', endDate: '2026-02-28', terminatedOn: '2025-06-30', isReadOnly: true });
  const cancelled = contract({ id: 'c-cancel', tenantName: '한소율', status: 'TERMINATED', startDate: '2026-12-10', endDate: '2028-12-09', terminatedOn: '2026-11-20', isReadOnly: true });

  it('지난 계약 목록은 시작일 내림차순으로 요청한다', async () => {
    mockLists({ past: [] });
    renderArea();
    await screen.findByText('김서준');
    expect(api.getContractList).toHaveBeenCalledWith(expect.objectContaining({ status: 'EXPIRED,TERMINATED', sort: 'startDate:desc' }));
  });

  it('중도 해지는 칩·해지일·취소선 원래 종료일을 보여 준다', async () => {
    mockLists({ past: [terminated] });
    renderArea();
    const toggle = await screen.findByRole('button', { name: /정우진/ });
    expect(within(toggle).getByText('중도 해지')).toBeInTheDocument();
    expect(within(toggle).getByText('2025-06-30 해지')).toBeInTheDocument();
    expect(within(toggle).getByText('2026-02-28')).toHaveClass('line-through');
  });

  it('시작 전 취소는 시작 예정일과 취소일로 보여 준다', async () => {
    mockLists({ past: [cancelled] });
    renderArea();
    const toggle = await screen.findByRole('button', { name: /한소율/ });
    expect(within(toggle).getByText('시작 전 취소')).toBeInTheDocument();
    expect(within(toggle).getByText('시작 예정 2026-12-10 · 2026-11-20 취소')).toBeInTheDocument();
  });
});
