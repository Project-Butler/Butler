// 임차인 앱(#109): 항상 앱 화면(PC 에서는 가운데 모바일 폭). 하단 탭은 홈 · 계약 · 수리 요청 · 내 정보 네 칸이다(계약 칸 #460).
// 홈은 내 계약 카드(E1), 계약서 화면(E2)은 공유받은 계약서를 보기만 한다. 수리 요청 화면은 TenantTickets.test.jsx.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BASE_PATH, HOME_PATH, TICKETS_PATH } from '../../src/tenant/routes';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getContract: vi.fn(),
  getDocumentList: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getTicketList: vi.fn(),
  // 홈의 요청 줄을 눌러 상세로 가도 응답을 기다리기만 한다.
  getTicket: vi.fn(() => new Promise(() => {})),
  getNotificationUnreadCount: vi.fn(),
  // 위 막대 말풍선(#305)이 대화 목록으로 안 읽은 대화 수를 센다.
  getThreadList: vi.fn(async () => ({ data: [], meta: {} })),
  // 내 정보(#428)의 알림 받기. 자세한 동작은 TenantMyInfo.test.jsx.
  getNotificationPreference: vi.fn(async () => ({ webPushEnabled: true, mutedTypes: [] })),
  patchNotificationPreference: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { TenantRoutes } = await import('../../src/tenant/TenantRoutes');

const USER = { id: 't-1', name: '이세입', email: 'tenant@butler.test', role: 'TENANT' };
const CONTRACT = {
  id: 'c-1',
  property: { displayName: '잠실엘스 101동 1203호' },
  landlord: { name: '김임대' },
  status: 'ACTIVE',
  leaseType: 'MONTHLY',
  deposit: 50000000,
  monthlyRent: 1200000,
  rentPaymentDay: 25,
  nextRentPaymentDate: '2099-12-25',
  startDate: '2026-12-01',
  endDate: '2028-11-30',
  memo: null,
};

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;
const where = () => screen.getByTestId('location').textContent;

beforeEach(() => {
  vi.clearAllMocks();
  api.getContractList.mockResolvedValue({ data: [], meta: {} });
  api.getContract.mockResolvedValue(CONTRACT);
  api.getDocumentList.mockResolvedValue({ data: [], meta: {} });
  api.getTicketList.mockResolvedValue({ data: [], meta: { total: 0 } });
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
});

const renderAt = (path, { onLogout = vi.fn() } = {}) => {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tenant/*" element={<TenantRoutes user={USER} onLogout={onLogout} onUnauthorized={vi.fn()} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  return { ...view, onLogout };
};
const activeTabs = () => screen.getAllByRole('button').filter((button) => button.getAttribute('aria-current') === 'page').map((button) => button.textContent);

describe('임차인 routes 상수', () => {
  it('접두어와 홈', () => {
    expect(BASE_PATH).toBe('/tenant');
    expect(HOME_PATH).toBe('/tenant/home');
    expect(TICKETS_PATH).toBe('/tenant/tickets');
  });
});

describe('임차인 앱 틀', () => {
  it('앱 셸(data-shell="tenant")에 탭 4칸(홈 · 계약 · 수리 요청 · 내 정보)이 이 순서로 그려진다', () => {
    const { container } = renderAt('/tenant/home');
    expect(container.querySelector('[data-shell="tenant"]')).not.toBeNull();
    const nav = screen.getByRole('navigation', { name: '하단 메뉴' });
    expect(within(nav).getAllByRole('button').map((button) => button.textContent)).toEqual(['홈', '계약', '수리 요청', '내 정보']);
  });

  it.each([
    ['/tenant/home', '홈'],
    ['/tenant/contracts', '계약'],
    ['/tenant/tickets', '수리 요청'],
    ['/tenant/settings', '내 정보'],
  ])('%s 에서는 [%s] 탭이 활성이다', (path, label) => {
    renderAt(path);
    expect(activeTabs()).toEqual([label]);
  });

  it.each(['/tenant/homeless', '/tenant/settingsx', '/tenant/no-such-page'])('%s 는 어느 탭도 활성이 아니다', (path) => {
    renderAt(path);
    expect(activeTabs()).toEqual([]);
  });

  it.each([
    ['홈', '/tenant/home'],
    ['계약', '/tenant/contracts'],
    ['수리 요청', '/tenant/tickets'],
    ['내 정보', '/tenant/settings'],
  ])('[%s] 탭을 누르면 %s 로 이동하고 그 탭이 활성이 된다', async (label, expectedPath) => {
    renderAt(label === '홈' ? '/tenant/settings' : '/tenant/home');
    await userEvent.click(within(screen.getByRole('navigation', { name: '하단 메뉴' })).getByRole('button', { name: label }));
    expect(where()).toBe(expectedPath);
    expect(activeTabs()).toEqual([label]);
  });

  it('/tenant 로 들어오면 /tenant/home 으로 간다', () => {
    renderAt('/tenant');
    expect(where()).toBe('/tenant/home');
    expect(activeTabs()).toEqual(['홈']);
  });
});

describe('임차인 앱: 준비 중 자리 · 내 정보', () => {
  it('없는 주소는 앱 셸 안의 "준비 중"이다', () => {
    renderAt('/tenant/no-such-page');
    expect(within(screen.getByRole('main')).getByRole('region', { name: '준비 중' })).toBeInTheDocument();
  });

  it('내 정보는 준비 중이 아니라 내 정보 화면이다(#428)', async () => {
    renderAt('/tenant/settings');
    expect(screen.getByRole('heading', { name: '내 정보' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '준비 중' })).not.toBeInTheDocument();
    expect(await screen.findByRole('switch', { name: '수리 요청 알림' })).toBeInTheDocument();
  });

  it('수리 요청 탭은 준비 중이 아니라 수리 요청 목록이다', async () => {
    renderAt(TICKETS_PATH);
    expect(screen.getByRole('heading', { name: '수리 요청' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '준비 중' })).not.toBeInTheDocument();
  });

  it('내 정보 자리에는 계정 정보와 [로그아웃]이 있고, 누르면 onLogout 이 불린다', async () => {
    const { onLogout } = renderAt('/tenant/settings');
    const main = within(screen.getByRole('main'));
    expect(main.getByText('이세입')).toBeInTheDocument();
    expect(main.getByText('tenant@butler.test')).toBeInTheDocument();
    await userEvent.click(main.getByRole('button', { name: '로그아웃' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('상단 바의 아바타(내 계정)를 누르면 내 정보로 간다', async () => {
    renderAt('/tenant/home');
    const avatar = within(screen.getByRole('banner')).getByRole('button', { name: '내 계정' });
    expect(avatar).toHaveTextContent('이');
    await userEvent.click(avatar);
    expect(where()).toBe('/tenant/settings');
  });
});

describe('임차인 홈(E1)', () => {
  it('인사와 계약이 없을 때의 안내. 요청할 집이 없으니 수리 요청 바로가기는 없다(#295)', async () => {
    renderAt('/tenant/home');
    expect(screen.getByRole('heading', { name: '이세입 님, 안녕하세요' })).toBeInTheDocument();
    expect(await screen.findByText('아직 연결된 계약이 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /요청하기/ })).not.toBeInTheDocument();
  });

  it('진행 중 계약이 있으면 수리 요청 바로가기로 새 요청 화면', async () => {
    api.getContractList.mockResolvedValue({ data: [{ ...CONTRACT, property: { id: 'p-1', displayName: '잠실엘스 101동 1203호' } }], meta: {} });
    renderAt('/tenant/home');
    await userEvent.click(await screen.findByRole('button', { name: /요청하기/ }));
    expect(where()).toBe('/tenant/tickets/new');
  });

  it('초록 요약 카드: 남은 일수 · 내 집 · 진행 중 수리 · 다음 월세, 아래 수리 요청 카드에 진행 중 요청 줄', async () => {
    api.getContractList.mockResolvedValue({ data: [{ ...CONTRACT, startDate: '2020-01-01', endDate: '2099-12-31' }], meta: {} });
    api.getTicketList.mockResolvedValue({
      data: [{ id: 't-1', title: '욕실 환풍기가 안 돌아요', status: 'IN_PROGRESS', category: 'REPAIR', room: 'BATHROOM', createdAt: '2026-11-24T05:00:00Z', attachments: [] }],
      meta: { total: 2 },
    });
    renderAt('/tenant/home');
    const hero = await screen.findByRole('region', { name: '내 계약 요약' });
    expect(await within(hero).findByRole('heading', { name: /^계약이 .+일 남았어요$/ })).toBeInTheDocument();
    expect(within(hero).getByText('1곳')).toBeInTheDocument();
    expect(await within(hero).findByText('2건')).toBeInTheDocument();
    expect(within(hero).getByText('12월 25일')).toBeInTheDocument();
    const tickets = screen.getByRole('region', { name: '수리 요청' });
    await userEvent.click(await within(tickets).findByRole('button', { name: /욕실 환풍기가 안 돌아요/ }));
    expect(where()).toBe('/tenant/tickets/t-1');
  });

  it('진행 중 수리 요청이 없으면 한 줄 안내', async () => {
    api.getContractList.mockResolvedValue({ data: [{ ...CONTRACT, property: { id: 'p-1', displayName: '잠실엘스 101동 1203호' } }], meta: {} });
    renderAt('/tenant/home');
    expect(await screen.findByText('진행 중인 수리 요청이 없어요')).toBeInTheDocument();
  });

  it('매도로 끝난 계약(#295): 칩 만료 · 사유 한 줄, 끝난 계약 쪽으로 정렬, 바로가기 없음', async () => {
    const sold = { ...CONTRACT, id: 'c-sold', property: { id: 'p-1', displayName: '잠실엘스 101동 1203호' }, endReason: 'SOLD', ownershipEndedOn: '2026-11-30', nextRentPaymentDate: null };
    const next = { ...CONTRACT, id: 'c-new', property: { id: 'p-1', displayName: '잠실엘스 101동 1203호 (새 임대인)' }, endDate: '2029-11-30', landlord: { name: '박새주' } };
    api.getContractList.mockResolvedValue({ data: [sold], meta: {} });
    const { unmount } = renderAt('/tenant/home');
    const card = await screen.findByRole('region', { name: '잠실엘스 101동 1203호' });
    expect(within(card).getByText('만료')).toBeInTheDocument();
    expect(within(card).queryByText('계약 중')).not.toBeInTheDocument();
    expect(within(card).getByText('2026/11/30')).toBeInTheDocument();
    expect(within(card).getByText('임대인이 매도 처리했어요. 이 계약은 기록으로만 남아요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /요청하기/ })).not.toBeInTheDocument();
    unmount();

    // 같은 호실에 새 임대인 계약이 생기면 그 계약이 먼저 나오고, 다시 요청할 수 있다.
    api.getContractList.mockResolvedValue({ data: [sold, next], meta: {} });
    renderAt('/tenant/home');
    await screen.findByRole('region', { name: '잠실엘스 101동 1203호 (새 임대인)' });
    const names = screen.getAllByRole('region').map((element) => element.getAttribute('aria-label'));
    expect(names.filter((name) => name.startsWith('잠실엘스'))).toEqual(['잠실엘스 101동 1203호 (새 임대인)', '잠실엘스 101동 1203호']);
    expect(screen.getByRole('button', { name: /요청하기/ })).toBeInTheDocument();
  });

  it('계약 카드: 기간 · 상태 · 다음 월세 · 임대인, [계약서 보기]로 계약서 화면', async () => {
    api.getContractList.mockResolvedValue({ data: [CONTRACT], meta: {} });
    renderAt('/tenant/home');
    const card = await screen.findByRole('region', { name: '잠실엘스 101동 1203호' });
    expect(within(card).getByText('계약 중')).toBeInTheDocument();
    expect(within(card).getByText('2026/12/01 ~ 2028/11/30')).toBeInTheDocument();
    expect(within(card).getByText(/12월 25일/)).toBeInTheDocument();
    expect(within(card).getByText('김임대')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: /계약서 보기/ }));
    expect(where()).toBe('/tenant/contracts/c-1');
  });
});

describe('임차인 내 계약 목록(#460)', () => {
  it('계약이 없으면 안내', async () => {
    renderAt('/tenant/contracts');
    expect(screen.getByRole('heading', { name: '내 계약' })).toBeInTheDocument();
    expect(await screen.findByText('아직 연결된 계약이 없어요')).toBeInTheDocument();
  });

  it('진행 중 계약은 홈과 같은 카드로 위에, 끝난 계약은 "지난 계약" 아래 흐린 줄로. 누르면 계약서 화면', async () => {
    const ended = { ...CONTRACT, id: 'c-old', property: { id: 'p-0', displayName: '행복빌라 202호' }, status: 'EXPIRED', startDate: '2022-01-01', endDate: '2024-12-31', nextRentPaymentDate: null };
    api.getContractList.mockResolvedValue({ data: [ended, CONTRACT], meta: {} });
    renderAt('/tenant/contracts');

    const card = await screen.findByRole('region', { name: '잠실엘스 101동 1203호' });
    expect(within(card).getByText('계약 중')).toBeInTheDocument();
    expect(within(card).getByText('김임대')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '지난 계약' })).toBeInTheDocument();
    const names = screen.getAllByRole('region').map((element) => element.getAttribute('aria-label'));
    expect(names).toEqual(['잠실엘스 101동 1203호', '행복빌라 202호']);

    await userEvent.click(within(screen.getByRole('region', { name: '행복빌라 202호' })).getByRole('button'));
    expect(where()).toBe('/tenant/contracts/c-old');
  });

  it('끝난 계약이 없으면 "지난 계약" 제목도 없다', async () => {
    api.getContractList.mockResolvedValue({ data: [CONTRACT], meta: {} });
    renderAt('/tenant/contracts');
    await screen.findByRole('region', { name: '잠실엘스 101동 1203호' });
    expect(screen.queryByRole('heading', { name: '지난 계약' })).not.toBeInTheDocument();
  });

  it('불러오기에 실패하면 서버 문구와 [다시 불러오기]', async () => {
    api.getContractList.mockRejectedValueOnce({ response: { status: 500, data: { error: { code: 'X', message: '계약을 불러오지 못했어요.' } } } });
    renderAt('/tenant/contracts');
    expect(await screen.findByRole('alert')).toHaveTextContent('계약을 불러오지 못했어요.');
    await userEvent.click(screen.getByRole('button', { name: '다시 불러오기' }));
    expect(await screen.findByText('아직 연결된 계약이 없어요')).toBeInTheDocument();
  });

  it('목록에서 계약서로 들어가면 뒤로 가기로 목록에 돌아온다', async () => {
    api.getContractList.mockResolvedValue({ data: [CONTRACT], meta: {} });
    renderAt('/tenant/contracts');
    const card = await screen.findByRole('region', { name: '잠실엘스 101동 1203호' });
    await userEvent.click(within(card).getByRole('button', { name: /계약서 보기/ }));
    expect(where()).toBe('/tenant/contracts/c-1');
    await userEvent.click(await screen.findByRole('button', { name: /뒤로/ }));
    expect(where()).toBe('/tenant/contracts');
  });

  it('계약서 주소로 바로 들어오면 뒤로 가기는 홈으로 간다', async () => {
    renderAt('/tenant/contracts/c-1');
    await userEvent.click(await screen.findByRole('button', { name: /뒤로/ }));
    expect(where()).toBe('/tenant/home');
  });
});

describe('임차인 계약서(E2)', () => {
  it('매도로 끝난 계약은 위쪽에 사유 안내(#295)와 계약 조건에 끝난 날', async () => {
    api.getContract.mockResolvedValue({ ...CONTRACT, endReason: 'SUPERSEDED', ownershipEndedOn: '2026-11-30' });
    api.getDocumentList.mockResolvedValue({ data: [], meta: {} });
    renderAt('/tenant/contracts/c-1');
    expect(await screen.findByText('집주인이 바뀌었어요. 이 계약은 기록으로만 남아요.')).toBeInTheDocument();
    const terms = screen.getByRole('region', { name: '계약 조건' });
    expect(within(terms).getByText('끝난 날')).toBeInTheDocument();
    expect(within(terms).getByText('2026/11/30')).toBeInTheDocument();
  });

  it('소유 관계가 살아 있는 계약은 안내가 없다', async () => {
    api.getDocumentList.mockResolvedValue({ data: [], meta: {} });
    renderAt('/tenant/contracts/c-1');
    expect(await screen.findByText('5,000만 원')).toBeInTheDocument();
    expect(screen.queryByText(/기록으로만 남아요/)).not.toBeInTheDocument();
    expect(screen.queryByText('끝난 날')).not.toBeInTheDocument();
  });

  it('금액 · 기간 · 임대인과 공유받은 계약서(PDF 줄 · 사진 격자). 올리기 버튼·하단 탭은 없다', async () => {
    api.getContract.mockResolvedValue(CONTRACT);
    api.getDocumentList.mockResolvedValue({
      data: [
        { id: 'd-1', fileName: '임대차계약서.pdf', mimeType: 'application/pdf', sizeBytes: 1258291 },
        { id: 'd-2', fileName: '1.jpg', mimeType: 'image/jpeg', sizeBytes: 2048 },
      ],
      meta: {},
    });
    api.postDocumentDownloadUrl.mockResolvedValue({ url: 'https://files.example/d', expiresAt: 'x' });
    renderAt('/tenant/contracts/c-1');
    expect(await screen.findByText('5,000만 원')).toBeInTheDocument();
    expect(screen.getByText('120만 원 · 매월 25일')).toBeInTheDocument();
    expect(screen.getByText('김임대')).toBeInTheDocument();
    expect(await screen.findByText('임대차계약서.pdf')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '사진 1 크게 보기' })).toBeInTheDocument();
    expect(api.getDocumentList).toHaveBeenCalledWith(expect.objectContaining({ resourceType: 'CONTRACT', resourceId: 'c-1' }));
    expect(screen.queryByRole('button', { name: /올리기|업로드/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '하단 메뉴' })).not.toBeInTheDocument();
  });

  it('사진을 누르면 전체 화면 뷰어가 열리고 닫을 수 있다', async () => {
    api.getContract.mockResolvedValue(CONTRACT);
    api.getDocumentList.mockResolvedValue({ data: [{ id: 'd-2', fileName: '1.jpg', mimeType: 'image/jpeg', sizeBytes: 2048 }], meta: {} });
    api.postDocumentDownloadUrl.mockResolvedValue({ url: 'https://files.example/d', expiresAt: 'x' });
    renderAt('/tenant/contracts/c-1');
    await userEvent.click(await screen.findByRole('button', { name: '사진 1 크게 보기' }));
    const dialog = screen.getByRole('dialog', { name: '계약서 크게 보기' });
    expect(within(dialog).getByText('1 / 1')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /돌리기/ })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /저장/ })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
