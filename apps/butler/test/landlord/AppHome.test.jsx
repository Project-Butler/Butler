// 임대인 앱 홈 (docs/design/design.md §6-3, 시안 앱 C안): 초록 요약 → 수리·점검 → 갱신 거절 통지 → 월세.
// 숫자는 웹 홈과 같은 계산(utils/homeBoard, 단위 테스트는 homeBoard.test.js)을 쓴다. 여기서는 화면에 맞게 나오는지·버튼이 어디로 가는지 본다.
// 실패 조건: 숫자가 API 와 다름 · 처리할 수 없는 수리 요청이 보임 · 버튼이 엉뚱한 곳으로 감 · 등록 안내가 두 번 보임.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getPropertyList: vi.fn(),
  getPropertyOwnershipList: vi.fn(async () => ({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } })),
  // 위 막대 말풍선(안 읽은 대화 수, docs/19 A0)
  getThreadList: vi.fn(async () => ({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } })),
  getNotificationUnreadCount: vi.fn(),
  getTicketList: vi.fn(),
  getTicket: vi.fn(),
  getContract: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '최앱주', email: 'landapp@butler.test', role: 'LANDLORD' };

const page = (data) => ({ data, meta: { page: 1, size: 100, total: data.length, hasNext: false } });
const RAEMIAN = { id: 'cx-1', name: '래미안' };
const VILLA = { id: 'cx-2', name: '빌라' };
const P1 = { id: 'p1', displayName: '래미안 101동 1001호', buildingNo: '101', unitNo: '1001', complex: RAEMIAN, status: 'LEASED' };
const P2 = { id: 'p2', displayName: '빌라 202호', buildingNo: null, unitNo: '202', complex: VILLA, status: 'LEASED' };
const P3 = { id: 'p3', displayName: '래미안 101동 1002호', buildingNo: '101', unitNo: '1002', complex: RAEMIAN, status: 'VACANT' };
const contract = (overrides) => ({
  id: 'c1',
  status: 'ACTIVE',
  deposit: 50000000,
  monthlyRent: 0,
  rentPaymentDay: null,
  startDate: '2025-01-01',
  endDate: '2027-12-31',
  renewalNotice: null,
  property: P1,
  ...overrides,
});

const LocationProbe = () => {
  const location = useLocation();
  // <output> 은 role=status 라 안내(status)와 겹친다. 그래서 <p> 로 둔다.
  return <p data-testid="location">{`${location.pathname}|${JSON.stringify(location.state)}`}</p>;
};
const where = () => screen.getByTestId('location').textContent.split('|')[0];
const historyState = () => screen.getByTestId('location').textContent.split('|')[1];

const renderAt = (entry) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/landlord/*" element={<LandlordAppRoutes user={USER} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );

const withData = () => {
  api.getContractList.mockResolvedValue(
    page([
      contract({ id: 'c1', monthlyRent: 500000, rentPaymentDay: 5 }),
      contract({
        id: 'c2',
        status: 'EXPIRING_SOON',
        monthlyRent: 1200000,
        rentPaymentDay: 20,
        endDate: '2027-03-10',
        property: P2,
        renewalNotice: {
          windowStart: '2026-09-10',
          deadline: '2027-01-10',
          safeDeadline: '2027-01-09',
          phase: 'OPEN',
          daysUntilDeadline: 64,
          hasDeliveredInTime: false,
        },
      }),
      contract({ id: 'c3', status: 'UPCOMING', monthlyRent: 990000, rentPaymentDay: 1 }),
    ]),
  );
  api.getPropertyList.mockResolvedValue(page([P1, P2, P3]));
  api.getTicketList.mockResolvedValue(
    page([
      { id: 't1', propertyId: 'p1', category: 'REPAIR', title: '싱크대 누수', status: 'OPEN', isReadOnly: false, attachments: [], createdAt: '2026-11-05T01:00:00Z', property: P1 },
      {
        id: 't9',
        propertyId: 'p9',
        category: 'REPAIR',
        title: '예전 집 요청',
        status: 'OPEN',
        isReadOnly: false,
        attachments: [],
        createdAt: '2026-11-06T01:00:00Z',
        property: { id: 'p9', displayName: '예전 101동 1호', buildingNo: '101', unitNo: '1', complex: { id: 'cx-9', name: '예전' } },
      },
    ]),
  );
};

const withEmptyAccount = () => {
  api.getContractList.mockResolvedValue(page([]));
  api.getPropertyList.mockResolvedValue(page([]));
};

beforeEach(() => {
  vi.clearAllMocks();
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
  api.getTicketList.mockResolvedValue(page([]));
  api.getTicket.mockReturnValue(new Promise(() => {}));
  api.getContract.mockReturnValue(new Promise(() => {}));
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-07T03:00:00Z')); // 토요일
});
afterEach(() => vi.useRealTimers());

describe('앱 홈: 데이터', () => {
  it('웹 홈과 같은 조건으로 계약·호실·확인 필요 수리 요청을 부른다', async () => {
    withData();
    renderAt('/landlord/home');
    await screen.findByText('2건 · 170만');

    expect(api.getContractList).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'UPCOMING,ACTIVE,EXPIRING_SOON', activeOwnership: 'true', size: 100 }),
    );
    expect(api.getPropertyList).toHaveBeenCalledWith(expect.objectContaining({ relation: 'OWNER', size: 100 }));
    expect(api.getTicketList).toHaveBeenCalledWith(expect.objectContaining({ status: 'OPEN', size: 100 }));
  });

  it('초록 카드: 날짜, 오늘 확인할 일(수리 요청 + 통지), 단지별 할 일 수', async () => {
    withData();
    renderAt('/landlord/home');
    const hero = within(await screen.findByRole('region', { name: '오늘 확인할 일' }));

    expect(hero.getByText('11월 7일 토요일')).toBeInTheDocument();
    expect(await hero.findByRole('heading', { level: 1, name: '오늘 확인할 일 2건' })).toBeInTheDocument();
    await waitFor(() => expect(hero.getAllByRole('listitem').map((cell) => cell.textContent)).toEqual(['래미안1건', '빌라1건']));
  });

  it('초록 카드 맨 아래: 진행 중 계약 n건 줄, 누르면 계약 목록으로 간다(불러오는 동안은 —)', async () => {
    withData();
    renderAt('/landlord/home');
    await userEvent.click(await screen.findByRole('button', { name: '진행 중 계약 3건 보기' }));

    expect(api.getContractList).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'ACTIVE,EXPIRING_SOON', activeOwnership: 'true', size: 1 }),
    );
    expect(where()).toBe('/landlord/contracts');
  });

  it('진행 중 계약 줄은 불러오는 동안 건수 대신 —', () => {
    api.getContractList.mockReturnValue(new Promise(() => {}));
    api.getPropertyList.mockReturnValue(new Promise(() => {}));
    renderAt('/landlord/home');
    expect(screen.getByRole('button', { name: '진행 중 계약 -건 보기' })).toHaveTextContent('진행 중 계약 -');
  });

  it('월세 카드 머리(건수·합계)를 누르면 계약 목록으로 간다', async () => {
    withData();
    renderAt('/landlord/home');
    const head = await screen.findByRole('button', { name: '계약 목록 보기' });
    expect(head).toHaveTextContent('2건 · 170만');
    await userEvent.click(head);
    expect(where()).toBe('/landlord/contracts');
  });

  it('이번 달 월세가 없어도 월세 카드 머리 "0건"으로 계약 목록에 들어갈 수 있다', async () => {
    withEmptyAccount();
    renderAt('/landlord/home');
    expect(await screen.findByRole('button', { name: '계약 목록 보기' })).toHaveTextContent('0건');
  });

  it('수리·점검: 처리할 수 있는 요청만, 분류·호실·접수일. 누르면 상세로', async () => {
    withData();
    renderAt('/landlord/home');

    const row = await screen.findByRole('button', { name: /싱크대 누수/ });
    expect(row).toHaveTextContent('수리 · 래미안 101동 1001호 · 11.5 접수');
    expect(screen.queryByText('예전 집 요청')).toBeNull();
    await userEvent.click(row);
    expect(where()).toBe('/landlord/tickets/t1');
  });

  it('[확인 필요 N >]은 수리·점검 목록으로 간다', async () => {
    withData();
    renderAt('/landlord/home');
    await userEvent.click(await screen.findByRole('button', { name: '확인 필요 1' }));
    expect(where()).toBe('/landlord/tickets');
  });

  it('갱신 거절 통지: 마감이 가까운 계약의 권장 마감일, [통지 기록하기]는 그 계약 상세로', async () => {
    withData();
    renderAt('/landlord/home');

    expect(await screen.findByText('1월 9일까지 도달')).toBeInTheDocument();
    // 통지 카드 머리 + 월세 줄
    expect(screen.getAllByText('빌라 202호')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: '통지 기록하기' }));
    expect(where()).toBe('/landlord/contracts/c2');
  });

  it('월세: 이번 달 진행 중 계약의 입금일·금액(시작 전 계약은 뺀다)', async () => {
    withData();
    renderAt('/landlord/home');

    expect(await screen.findByText('2건 · 170만')).toBeInTheDocument();
    expect(screen.getByText('11월 월세 입금 예정')).toBeInTheDocument();
    expect(screen.getByText('11.5')).toBeInTheDocument();
    expect(screen.getByText('11.20')).toBeInTheDocument();
  });

  it('부동산이 없는 계정은 각 카드에 빈 안내를 보여 준다(시안에 없는 등록 안내는 두지 않는다)', async () => {
    withEmptyAccount();
    renderAt('/landlord/home');

    expect(await screen.findByRole('heading', { level: 1, name: '오늘 확인할 일 0건' })).toBeInTheDocument();
    expect(screen.queryByText('첫 부동산을 등록해 보세요')).toBeNull();
    expect(await screen.findByText('확인할 수리·점검 요청이 없어요')).toBeInTheDocument();
    expect(screen.getByText('지금 챙길 통지가 없어요')).toBeInTheDocument();
    expect(screen.getByText('이번 달 월세 입금이 없어요')).toBeInTheDocument();
  });

  it('불러오는 중에는 0 대신 — 를 보여 준다', () => {
    api.getContractList.mockReturnValue(new Promise(() => {}));
    api.getPropertyList.mockReturnValue(new Promise(() => {}));
    renderAt('/landlord/home');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('오늘 확인할 일 -');
    expect(screen.queryByText('이번 달 월세 입금이 없어요')).toBeNull();
  });

  it('API 오류는 해당 칸에 서버 문구로 보여 준다', async () => {
    withData();
    api.getContractList.mockRejectedValue(
      Object.assign(new Error('x'), { response: { status: 500, data: { error: { code: 'INTERNAL', message: '계약을 불러오지 못했습니다.' } } } }),
    );
    renderAt('/landlord/home');

    expect((await screen.findAllByText('계약을 불러오지 못했습니다.')).length).toBeGreaterThan(0);
  });
});

describe('앱 홈: 상단 알림(#163)', () => {
  it('종에 안 읽은 알림 수를 붙이고, 누르면 일정·알림의 알림 탭으로 간다', async () => {
    withData();
    api.getNotificationUnreadCount.mockResolvedValue({ count: 3 });
    renderAt('/landlord/home');

    const bell = await within(screen.getByRole('banner')).findByRole('button', { name: '알림, 안 읽은 알림 3개' });
    await userEvent.click(bell);
    expect(screen.getByTestId('location').textContent).toContain('/landlord/schedules');
  });

  it('돋보기를 누르면 통합 검색(M13, #172)으로 간다', async () => {
    withData();
    renderAt('/landlord/home');
    await userEvent.click(await within(screen.getByRole('banner')).findByRole('button', { name: '통합 검색' }));
    expect(screen.getByTestId('location').textContent).toContain('/landlord/search');
  });

  it('안 읽은 알림이 없으면 숫자 없이 "알림"', async () => {
    withData();
    renderAt('/landlord/home');
    expect(await within(screen.getByRole('banner')).findByRole('button', { name: '알림' })).toBeInTheDocument();
  });
});

describe('앱 홈: 등록 안내(history state)는 한 번만', () => {
  it('state.notice 로 들어오면 안내를 보여 주고, 주소의 state 는 바로 비운다(새로고침·뒤로 가기에 다시 안 보임)', async () => {
    withData();
    renderAt({ pathname: '/landlord/home', state: { notice: '부동산을 등록했어요' } });

    expect(await screen.findByRole('status')).toHaveTextContent('부동산을 등록했어요');
    await waitFor(() => expect(historyState()).toBe('null'));
  });

  it('다른 탭에 갔다가 홈으로 돌아오면 안내가 없다', async () => {
    withData();
    renderAt({ pathname: '/landlord/home', state: { notice: '부동산을 등록했어요' } });
    await screen.findByRole('status');

    await userEvent.click(screen.getByRole('button', { name: '내 자산' }));
    await userEvent.click(screen.getByRole('button', { name: '홈' }));

    await screen.findByText('2건 · 170만');
    expect(screen.queryByText('부동산을 등록했어요')).toBeNull();
  });

  it('state 없이 들어오면 안내가 없다', async () => {
    withData();
    renderAt('/landlord/home');
    await screen.findByText('2건 · 170만');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
