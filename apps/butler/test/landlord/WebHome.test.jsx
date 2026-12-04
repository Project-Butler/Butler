// 임대인 웹 홈 (docs/design/design.md §6-1, 시안 웹 B안 + 월세를 C안처럼 오른쪽 열로).
// 초록 배너 → 왼쪽 수리·점검 목록 / 오른쪽 통지 → 계약 중 → 월세. 숫자 계산은 homeBoard.test.js 에서 본다.
// 실패 조건: 배너 수치가 목록과 다름 · 오른쪽 열 순서가 다름 · 줄·버튼이 엉뚱한 화면으로 감 · 시안에 없는 초기 세팅 안내가 보임.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getPropertyList: vi.fn(),
  getTicketList: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordDashboard } = await import('../../src/landlord/web/dashboard/LandlordDashboard');

const page = (data) => ({ data, meta: { page: 1, size: 100, total: data.length, hasNext: false } });
const SEOCHO = { id: 'cx-1', name: '서초 한빛마을' };
const P1 = { id: 'p1', displayName: '서초 한빛마을 101동 1203호', complex: SEOCHO, status: 'LEASED' };
const P2 = { id: 'p2', displayName: '서초 한빛마을 102동 503호', complex: SEOCHO, status: 'LEASED' };
const P3 = { id: 'p3', displayName: '서초 한빛마을 103동 1801호', complex: SEOCHO, status: 'VACANT' };
const NOTICE = { windowStart: '2026-08-28', deadline: '2026-12-28', safeDeadline: '2026-12-27', phase: 'CLOSING_SOON', daysUntilDeadline: 32, hasDeliveredInTime: false };
const contract = (overrides) => ({
  id: 'c1',
  status: 'ACTIVE',
  monthlyRent: 0,
  rentPaymentDay: null,
  startDate: '2025-01-01',
  endDate: '2027-12-31',
  renewalNotice: null,
  property: P1,
  ...overrides,
});
const ticket = (overrides) => ({
  id: 't1',
  propertyId: 'p1',
  category: 'REPAIR',
  title: '욕실 천장 누수',
  description: '윗집에서 물이 새는 것 같음',
  status: 'OPEN',
  isReadOnly: false,
  createdAt: '2026-11-21T01:00:00Z',
  requester: { id: 'u-t', name: '박서윤', role: 'TENANT' },
  property: P1,
  ...overrides,
});

const withData = () => {
  api.getPropertyList.mockResolvedValue(page([P1, P2, P3]));
  api.getContractList.mockResolvedValue(
    page([
      contract({ id: 'c1', monthlyRent: 950000, rentPaymentDay: 5 }),
      contract({ id: 'c2', status: 'EXPIRING_SOON', monthlyRent: 1200000, rentPaymentDay: 25, endDate: '2027-02-28', renewalNotice: NOTICE, property: P2 }),
    ]),
  );
  api.getTicketList.mockResolvedValue(
    page([
      ticket({ id: 't1' }),
      ticket({ id: 't2', category: 'INSPECTION', title: '입주 1년 차 정기 점검 요청', createdAt: '2026-11-22T01:00:00Z', requester: { id: 'l', name: '나', role: 'LANDLORD' } }),
    ]),
  );
};

const renderHome = () => {
  const onNavigate = vi.fn();
  render(<LandlordDashboard onNavigate={onNavigate} onUnauthorized={vi.fn()} />);
  return onNavigate;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-26T03:00:00Z')); // 목요일
});
afterEach(() => vi.useRealTimers());

describe('웹 홈: 초록 배너', () => {
  it('날짜, 오늘 확인할 일(수리 요청 + 통지), 수리·점검 · 통지 기한 · 이번 달 월세 수', async () => {
    withData();
    renderHome();
    const hero = within(screen.getByRole('region', { name: '오늘 확인할 일' }));

    expect(hero.getByText('11월 26일 목요일')).toBeInTheDocument();
    expect(await hero.findByRole('heading', { level: 1, name: '오늘 확인할 일 3건이 있어요' })).toBeInTheDocument();
    const stats = hero.getAllByRole('term').map((term) => `${term.textContent} ${term.nextSibling.textContent}`);
    expect(stats).toEqual(['수리·점검 2', '통지 기한 1', '11월 월세 2']);
  });

  it('할 일이 없으면 "오늘 확인할 일이 없어요"', async () => {
    withData();
    api.getContractList.mockResolvedValue(page([]));
    api.getTicketList.mockResolvedValue(page([]));
    renderHome();
    expect(await screen.findByRole('heading', { level: 1, name: '오늘 확인할 일이 없어요' })).toBeInTheDocument();
  });
});

// 대기 중에는 글자 대신 뼈대가 보이고, 받기 전의 수는 0 이 아니라 —(#314). 0 이 보였다가 실제 값으로 바뀌는 따닥을 막는다.
// 실패 조건: 대기 중 "불러오는 중" 글자가 보임 · 수리·점검 수가 받기 전에 0 으로 보임 · 대기가 끝나도 뼈대가 남음.
describe('웹 홈: 데이터를 받는 동안', () => {
  const pending = () => new Promise(() => {});

  it('글자 없이 뼈대만 보이고, 수리·점검 수는 0 이 아니라 —', () => {
    api.getPropertyList.mockReturnValue(pending());
    api.getContractList.mockReturnValue(pending());
    api.getTicketList.mockReturnValue(pending());
    const { container } = render(<LandlordDashboard onNavigate={vi.fn()} onUnauthorized={vi.fn()} />);
    const visible = [...container.querySelectorAll('*')].filter((el) => !el.closest('.sr-only') && el.children.length === 0).map((el) => el.textContent);
    expect(visible.join(' ')).not.toMatch(/불러오/);
    const banner = screen.getByRole('region', { name: '오늘 확인할 일' });
    expect(within(banner).getByText('수리·점검').nextElementSibling).toHaveTextContent('-');
    expect(banner).not.toHaveTextContent('오늘 확인할 일이 없어요'); // 받기 전에 "없어요"가 먼저 보이지 않는다
    expect(container.querySelectorAll('[aria-busy="true"]').length).toBeGreaterThanOrEqual(3); // 수리·점검 · 통지 · 계약 중 · 월세
  });

  it('받으면 뼈대는 사라지고 실제 값이 들어온다', async () => {
    withData();
    const { container } = render(<LandlordDashboard onNavigate={vi.fn()} onUnauthorized={vi.fn()} />);
    expect(await screen.findByText('욕실 천장 누수')).toBeInTheDocument();
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
  });
});

describe('웹 홈: 왼쪽 수리·점검 목록', () => {
  it('새로 들어온 것부터 제목·설명·호실·요청자·접수일·상태. 줄을 누르면 그 요청 상세로', async () => {
    withData();
    const onNavigate = renderHome();
    const list = within(screen.getByRole('region', { name: '수리·점검' }));

    const rows = await list.findAllByRole('listitem');
    expect(rows.map((row) => within(row).getByRole('button').textContent)).toEqual([
      '입주 1년 차 정기 점검 요청윗집에서 물이 새는 것 같음서초 한빛마을 101동 1203호내가 등록11.22 접수확인 필요',
      '욕실 천장 누수윗집에서 물이 새는 것 같음서초 한빛마을 101동 1203호임차인 박서윤 요청11.21 접수확인 필요',
    ]);
    expect(list.getByText('확인 필요 2')).toBeInTheDocument();
    await userEvent.click(within(rows[1]).getByRole('button'));
    expect(onNavigate).toHaveBeenCalledWith('ticketDetail', { ticketId: 't1' });
  });

  it('[모두 보기]는 유지보수 요청 목록으로', async () => {
    withData();
    const onNavigate = renderHome();
    await userEvent.click(within(screen.getByRole('region', { name: '수리·점검' })).getByRole('button', { name: '모두 보기' }));
    expect(onNavigate).toHaveBeenCalledWith('tickets');
  });
});

describe('웹 홈: 오른쪽 열(통지 → 계약 중 → 월세)', () => {
  it('세 카드가 이 순서로 놓인다(월세는 C안처럼 오른쪽 맨 아래)', async () => {
    withData();
    renderHome();
    await screen.findByText('12월 27일');

    const order = ['12월 27일', '계약 중', '11월 월세 입금 예정'].map((text) => screen.getByText(text));
    expect(order[0].compareDocumentPosition(order[1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order[1].compareDocumentPosition(order[2]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('통지: 권장 마감일과 호실, [통지 기록하기]는 그 계약 상세로', async () => {
    withData();
    const onNavigate = renderHome();
    expect(await screen.findByText('12월 27일')).toBeInTheDocument();
    expect(screen.getByText('갱신 거절 통지 기한 · 서초 한빛마을 102동 503호')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '통지 기록하기' }));
    expect(onNavigate).toHaveBeenCalledWith('contractDetail', { contractId: 'c2' });
  });

  it('계약 중: 계약 있는 호실 / 전체 호실, 공실 이름', async () => {
    withData();
    renderHome();
    expect(await screen.findByText('공실 · 서초 한빛마을 103동 1801호')).toBeInTheDocument();
    expect(screen.getByText('/ 3곳').parentElement).toHaveTextContent('2/ 3곳');
  });

  it('월세 목록은 입금일이 늦은 것부터 4건만, 건수·합계는 이번 달 전부. [모두 보기]는 계약 목록으로', async () => {
    withData();
    api.getContractList.mockResolvedValue(
      page([1, 3, 8, 12, 20, 27].map((day) => contract({ id: `r${day}`, monthlyRent: 1000000, rentPaymentDay: day, property: { ...P1, displayName: `호실 ${day}` } }))),
    );
    const onNavigate = renderHome();

    expect(await screen.findByText('6건 · 600만')).toBeInTheDocument();
    const dates = ['11.27', '11.20', '11.12', '11.8'];
    for (const date of dates) expect(screen.getByText(date)).toBeInTheDocument();
    expect(screen.queryByText('11.3')).toBeNull();
    // 늦은 날짜가 위
    expect(screen.getByText('11.27').compareDocumentPosition(screen.getByText('11.8')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(screen.getAllByRole('button', { name: '모두 보기' })[1]);
    expect(onNavigate).toHaveBeenCalledWith('contracts');
  });

  it('월세: 건수·합계와 입금일·호실 한 줄씩', async () => {
    withData();
    renderHome();
    expect(await screen.findByText('2건 · 215만')).toBeInTheDocument();
    expect(screen.getByText('11.5').parentElement).toHaveTextContent('11.5서초 한빛마을 101동 1203호');
    expect(screen.getByText('11.25').parentElement).toHaveTextContent('11.25서초 한빛마을 102동 503호');
  });
});

describe('웹 홈: 시안에 없는 칸은 두지 않는다', () => {
  it('초기 세팅 안내가 없다(세팅 진행률을 부르지도 않는다)', async () => {
    withData();
    renderHome();
    await screen.findByText('12월 27일');
    expect(screen.queryByText(/초기 세팅/)).toBeNull();
    expect(screen.queryByText('첫 부동산을 등록해 보세요')).toBeNull();
  });
});
