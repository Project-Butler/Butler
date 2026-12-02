// 임대인 앱 계약 목록(#378, docs/28 시안 A). 웹과 같은 API·필터·요약 계산으로 앱 카드 모양에 맞게 나오는지 본다.
// 실패 조건: 칩 개수·보낸 조회 조건이 웹과 다름 · 요약 카드가 진행 중 칩이 아닌 곳에 보임 · 요약 숫자가 틀림
// · 입금일 없는 월세가 "입력 필요"로 안 보임 · 끝난 계약에 금액 줄이 보이거나 사유가 틀림 · 카드·버튼이 엉뚱한 주소로 감.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getPropertyList: vi.fn(),
  getPropertyOwnershipList: vi.fn(async () => ({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } })),
  getThreadList: vi.fn(async () => ({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } })),
  getNotificationUnreadCount: vi.fn(),
  getContract: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '최앱주', email: 'landapp@butler.test', role: 'LANDLORD' };

const meta = (total, hasNext = false) => ({ page: 1, size: 20, total, hasNext });
const RAEMIAN = { id: 'cx-1', name: '래미안' };
const VILLA = { id: 'cx-2', name: '빌라' };
const P1 = { id: 'p1', displayName: '래미안 101동 1001호', complex: RAEMIAN };
const P2 = { id: 'p2', displayName: '빌라 202호', complex: VILLA };
const P3 = { id: 'p3', displayName: '래미안 101동 1002호', complex: RAEMIAN };
const contract = (overrides) => ({
  id: 'c1',
  status: 'ACTIVE',
  leaseType: 'MONTHLY',
  tenantName: '이세입',
  deposit: 50000000,
  monthlyRent: 800000,
  rentPaymentDay: null,
  startDate: '2025-01-01',
  endDate: '2030-12-31',
  daysUntilEnd: 1500,
  endReason: null,
  terminatedOn: null,
  property: P1,
  ...overrides,
});

const ACTIVE_ITEMS = [
  contract({ id: 'c2', status: 'EXPIRING_SOON', tenantName: '박하늘', deposit: 100000000, monthlyRent: 450000, rentPaymentDay: 25, endDate: '2027-03-10', daysUntilEnd: 123, property: P2 }),
  contract({ id: 'c1' }),
  contract({ id: 'c4', leaseType: 'JEONSE', tenantName: '정전세', deposit: 200000000, monthlyRent: 0, endDate: '2029-06-30', daysUntilEnd: 960, property: P3 }),
];
const ENDED_ITEMS = [
  contract({ id: 'e1', status: 'EXPIRED', tenantName: '김하나', endDate: '2025-12-31', daysUntilEnd: -300 }),
  contract({ id: 'e2', status: 'ACTIVE', tenantName: '최임차', endDate: '2027-10-02', endReason: 'SOLD', property: P2 }),
  contract({ id: 'e3', status: 'TERMINATED', tenantName: '정세입', endDate: '2026-12-31', terminatedOn: '2025-08-15', property: P3 }),
];

// 필터(status 값)별 전체 개수. size:1 은 칩 개수용으로 meta.total 만 쓴다.
const TOTALS = { 'ACTIVE,EXPIRING_SOON': 3, UPCOMING: 2, 'EXPIRED,TERMINATED': 3, none: 8 };
const ITEMS = { 'ACTIVE,EXPIRING_SOON': ACTIVE_ITEMS, UPCOMING: [], 'EXPIRED,TERMINATED': ENDED_ITEMS, none: [...ACTIVE_ITEMS, ...ENDED_ITEMS] };

const withData = (overrides = {}) => {
  api.getContractList.mockImplementation(async (params) => {
    const key = params.status ?? 'none';
    if (params.size === 1) return { data: [], meta: meta(TOTALS[key]) };
    const items = overrides[key] ?? ITEMS[key];
    return { data: items, meta: meta(items.length, overrides.hasNext) };
  });
  api.getPropertyList.mockResolvedValue({ data: [P1, P2, P3], meta: { page: 1, size: 1, total: 10, hasNext: false } });
};

const LocationProbe = () => <p data-testid="location">{useLocation().pathname}</p>;
const where = () => screen.getByTestId('location').textContent;

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/landlord/contracts']}>
      <Routes>
        <Route path="/landlord/*" element={<LandlordAppRoutes user={USER} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );

const chips = () => within(screen.getByRole('group', { name: '계약 상태' }));

beforeEach(() => {
  vi.clearAllMocks();
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
  api.getContract.mockReturnValue(new Promise(() => {}));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-07T03:00:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('앱 계약 목록: 칩·요약', () => {
  it('칩 4개에 개수가 붙고, 처음에는 진행 중 조건(종료일 가까운 순)으로 부른다', async () => {
    withData();
    renderPage();

    expect(await chips().findByRole('button', { name: '시작 전2' })).toBeInTheDocument();
    expect(chips().getByRole('button', { name: '진행 중3' })).toBeInTheDocument();
    expect(chips().getByRole('button', { name: '끝남3' })).toBeInTheDocument();
    expect(chips().getByRole('button', { name: '전체8' })).toBeInTheDocument();
    expect(api.getContractList).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'ACTIVE,EXPIRING_SOON', activeOwnership: 'true', sort: 'endDate:asc', page: 1, size: 20 }),
    );
  });

  it('요약 카드는 진행 중 칩에서만 보이고 숫자는 웹과 같다(계약 중 호실 / 내 호실, 6개월 안 만료, 입금일 입력 필요, 시작 전)', async () => {
    withData();
    renderPage();

    const summary = within(await screen.findByRole('region', { name: '계약 요약' }));
    expect(summary.getByText('3')).toBeInTheDocument();
    expect(summary.getByText('/ 10곳')).toBeInTheDocument();
    expect(summary.getByText('6개월 안 만료').nextSibling).toHaveTextContent('1');
    expect(summary.getByText('입금일 입력 필요').nextSibling).toHaveTextContent('1');
    expect(summary.getByText('시작 전').nextSibling).toHaveTextContent('2');

    await userEvent.click(chips().getByRole('button', { name: /끝남/ }));
    expect(screen.queryByRole('region', { name: '계약 요약' })).toBeNull();
    await userEvent.click(chips().getByRole('button', { name: /전체/ }));
    expect(screen.queryByRole('region', { name: '계약 요약' })).toBeNull();
  });

  it('칩을 누르면 그 조건으로 다시 부른다', async () => {
    withData();
    renderPage();
    await userEvent.click(await chips().findByRole('button', { name: /끝남/ }));

    await waitFor(() =>
      expect(api.getContractList).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'EXPIRED,TERMINATED', includeEndedOwnership: 'true', sort: 'endDate:asc', size: 20 }),
      ),
    );
  });
});

describe('앱 계약 목록: 카드', () => {
  it('진행 중 카드: 호실·단지·임차인·유형, 보증금·월세·입금일, D-day · 종료일', async () => {
    withData();
    renderPage();

    const card = within(await screen.findByRole('button', { name: '빌라 202호 계약' }));
    expect(card.getByText('빌라 · 박하늘 · 월세')).toBeInTheDocument();
    expect(card.getByText('1억')).toBeInTheDocument();
    expect(card.getByText('45만')).toBeInTheDocument();
    expect(card.getByText('매월 25일')).toBeInTheDocument();
    expect(card.getByText('D-123 ·')).toBeInTheDocument();
    expect(card.getByText(/2027\.03\.10/)).toBeInTheDocument();
  });

  it('입금일이 없는 월세는 "입력 필요", 전세는 월세·입금일 칸이 —', async () => {
    withData();
    renderPage();

    const monthly = within(await screen.findByRole('button', { name: '래미안 101동 1001호 계약' }));
    expect(monthly.getByText('5,000만')).toBeInTheDocument();
    expect(monthly.getByText('80만')).toBeInTheDocument();
    expect(monthly.getByText('입력 필요')).toBeInTheDocument();

    const jeonse = within(screen.getByRole('button', { name: '래미안 101동 1002호 계약' }));
    expect(jeonse.getByText('2억')).toBeInTheDocument();
    expect(jeonse.getAllByText('—')).toHaveLength(2);
    expect(jeonse.queryByText('입력 필요')).toBeNull();
  });

  it('카드를 누르면 앱 계약 상세로 간다', async () => {
    withData();
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: '빌라 202호 계약' }));
    expect(where()).toBe('/landlord/contracts/c2');
  });

  it('[계약 등록]은 계약 등록 화면으로 간다', async () => {
    withData();
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: '계약 등록' }));
    expect(where()).toBe('/landlord/contracts/new');
  });
});

describe('앱 계약 목록: 끝남·더 보기·빈 화면', () => {
  it('끝남 칩: 금액 줄 없이 한 줄씩, 사유는 만료·매도로 종료·해지(해지는 해지일)', async () => {
    withData();
    renderPage();
    await userEvent.click(await chips().findByRole('button', { name: /끝남/ }));

    const list = within(await screen.findByRole('list', { name: '끝난 계약' }));
    expect(list.getAllByRole('listitem')).toHaveLength(3);
    expect(list.getByRole('button', { name: '래미안 101동 1001호 계약' })).toHaveTextContent(/김하나 ·\s*만료\s*· 2025\.12\.31/);
    expect(list.getByRole('button', { name: '빌라 202호 계약' })).toHaveTextContent(/최임차 ·\s*매도로 종료\s*· 2027\.10\.02/);
    expect(list.getByRole('button', { name: '래미안 101동 1002호 계약' })).toHaveTextContent(/정세입 ·\s*해지\s*· 2025\.08\.15/);
    expect(list.queryByText('보증금')).toBeNull();
    expect(screen.getByText('관리용 기록이며 법적 효력이 없어요.')).toBeInTheDocument();

    await userEvent.click(list.getByRole('button', { name: '빌라 202호 계약' }));
    expect(where()).toBe('/landlord/contracts/e2');
  });

  it('전체 칩: 끝난 계약은 카드 대신 한 줄로 아래에 모인다', async () => {
    withData();
    renderPage();
    await userEvent.click(await chips().findByRole('button', { name: /전체/ }));

    expect(await screen.findByRole('list', { name: '끝난 계약' })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: '계약' })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('[더 보기]는 다음 쪽을 이어 붙인다', async () => {
    withData({ hasNext: true });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: '더 보기' }));

    await waitFor(() => expect(api.getContractList).toHaveBeenCalledWith(expect.objectContaining({ page: 2, size: 20 })));
  });

  it('계약이 없으면 웹과 같은 빈 안내를 보여 준다', async () => {
    withData({ 'ACTIVE,EXPIRING_SOON': [] });
    renderPage();
    expect(await screen.findByText('진행 중 계약이 없어요')).toBeInTheDocument();
    expect(screen.getByText('계약을 등록하면 금액·기간·입금일을 여기서 한눈에 봐요.')).toBeInTheDocument();
  });

  it('조회가 실패하면 서버 문구를 보여 준다', async () => {
    withData();
    api.getContractList.mockRejectedValue(
      Object.assign(new Error('x'), { response: { status: 500, data: { error: { code: 'INTERNAL', message: '계약을 불러오지 못했습니다.' } } } }),
    );
    renderPage();
    expect((await screen.findAllByText('계약을 불러오지 못했습니다.')).length).toBeGreaterThan(0);
  });
});
