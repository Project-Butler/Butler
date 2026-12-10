import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

// 웹은 정보 조각을 span 으로 나눠 그린다(InfoParts) — 조각이 나뉜 글자를 가장 안쪽 요소의 전체 글자로 찾는다
const partsText = (text) => (_, el) => el?.textContent === text && ![...el.children].some((child) => child.textContent === text);

const api = vi.hoisted(() => ({
  getMyBuildings: vi.fn(),
  getCommunityPost: vi.fn(),
  getCommunityPoll: vi.fn(),
  getCommunityPostList: vi.fn(),
  getCommunityPollList: vi.fn(),
  getCommunityNewsList: vi.fn(),
  postCommunityPost: vi.fn(),
  patchCommunityPost: vi.fn(),
  deleteCommunityPost: vi.fn(),
  postCommunityComment: vi.fn(),
  deleteCommunityComment: vi.fn(),
  postCommunityReport: vi.fn(),
  postCommunityPoll: vi.fn(),
  postCommunityVote: vi.fn(),
  deleteCommunityPoll: vi.fn(),
  getComplexMarketPrices: vi.fn(),
  postComplexMarketPriceCollection: vi.fn(),
}));

vi.mock('@butler/api-client', () => ({
  ...api,
  queryKey: {
    COMMUNITY_MY_BUILDINGS: 'community_my_buildings',
    COMMUNITY_POSTS: 'community_posts',
    COMMUNITY_POST_DETAIL: 'community_post',
    COMMUNITY_POLLS: 'community_polls',
    COMMUNITY_POLL_DETAIL: 'community_poll',
    COMMUNITY_NEWS: 'community_news',
    MARKET_PRICES: 'market_prices',
  },
}));

const REGION = { legalDongCode: '1171010100', dongName: '잠실동', fullName: '서울특별시 송파구 잠실동', sigunguName: '송파구' };
const BUILDING = {
  complexId: '0c000000-0000-4000-8000-000000000001',
  name: '잠실한빛아파트',
  legalDongCode: REGION.legalDongCode,
  regionName: REGION.fullName,
  unitCount: 2,
  unitAreas: [84.97, 59.84],
  memberCount: 3,
  verificationStatus: 'UNVERIFIED',
  verifyPropertyId: 'property-9',
};
const page = (items, meta = {}) => ({
  data: items,
  meta: { page: 1, size: 5, total: items.length, hasNext: false, region: REGION, canWrite: false, writeBlockedReason: 'UNVERIFIED', ...meta },
});
const post = (i) => ({ id: `post-${i}`, category: 'FREE', title: `게시글 ${i}`, authorLabel: '잠실한빛아파트 103동 임대인', commentCount: i, isMine: false, createdAt: '2026-10-22T01:00:00.000Z' });
const news = (i, scope) => ({ id: `${scope}-${i}`, scope, title: `${scope} 기사 ${i}`, url: `https://news.example/${scope}/${i}`, publisher: '한빛일보', publishedAt: '2026-10-24T01:00:00.000Z' });
const poll = (i, isClosed) => ({ id: `poll-${i}`, scope: 'REGION', complexId: null, title: `투표 ${i}`, closesAt: '2099-01-01T00:00:00.000Z', isClosed, voteCount: i, hasVoted: false });

// 시세 API 응답(금액은 원). 거래 있는 달만 monthly 에 온다
const marketReady = (dealType) => ({
  scope: 'COMPLEX', complexId: BUILDING.complexId, legalDongCode: REGION.legalDongCode, dealType, areaMin: 60, areaMax: 85,
  coveredFromYearMonth: '2025-11', asOf: '2026-11-17', source: '국토교통부 실거래가', collectionStatus: 'READY', jobId: null,
  monthly: [
    { yearMonth: '2026-08', dealCount: 4, avgPrice: 2310000000, minPrice: 2250000000, maxPrice: 2380000000, avgDeposit: null, avgMonthlyRent: null },
    { yearMonth: '2026-10', dealCount: 6, avgPrice: 2405000000, minPrice: 2330000000, maxPrice: 2470000000, avgDeposit: null, avgMonthlyRent: null },
  ],
  recentDeals: [
    { contractDate: '2026-10-28', dealType, complexName: '잠실한빛아파트', exclusiveArea: 84.79, floor: 15, price: 2470000000, deposit: null, monthlyRent: null },
    { contractDate: '2026-10-12', dealType, complexName: '잠실한빛아파트', exclusiveArea: 84.9, floor: 7, price: 2330000000, deposit: null, monthlyRent: null },
  ],
});
const marketCollecting = { ...marketReady('SALE'), coveredFromYearMonth: null, asOf: null, collectionStatus: 'COLLECTING', jobId: 'job-1', monthly: [], recentDeals: [] };
// 모으기 진행(COLLECTING 에만 온다). 받기 실패 — 마지막 시도 UTC 11/24 17:00 = 한국 11/25 02:00
// 세 상태: 아직 시도 전 · 일부 모음(실패 없음 / 실패한 달도 있음) · 하나도 못 모음 + 실패
const collectionProgress = (values) => ({
  requiredMonths: 13, collectedMonths: 0, failedMonths: 0, notTriedMonths: 13, lastAttemptedAt: null, lastFailedAt: null, lastErrorCode: null, ...values,
});
const marketCollectingNotTried = { ...marketCollecting, collectionProgress: collectionProgress() };
const marketCollectingPartial = { ...marketCollecting, collectionProgress: collectionProgress({ collectedMonths: 2, notTriedMonths: 11, lastAttemptedAt: '2026-11-24T17:00:01.000Z' }) };
const marketCollectingPartialFailed = {
  ...marketCollecting,
  collectionProgress: collectionProgress({
    collectedMonths: 12, failedMonths: 1, notTriedMonths: 0, lastAttemptedAt: '2026-11-24T17:00:05.000Z', lastFailedAt: '2026-11-24T17:00:05.000Z', lastErrorCode: '30',
  }),
};
const marketCollectFailed = {
  ...marketCollecting,
  collectionProgress: collectionProgress({
    failedMonths: 13, notTriedMonths: 0, lastAttemptedAt: '2026-11-24T17:00:05.000Z', lastFailedAt: '2026-11-24T17:00:05.000Z', lastErrorCode: '30',
  }),
};

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;

const renderAt = (path) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/landlord${path}`]}>
        <Routes>
          <Route path="/landlord/community/*" element={<CommunityPage onNavigate={vi.fn()} />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  api.getMyBuildings.mockResolvedValue([BUILDING]);
  api.getCommunityPostList.mockResolvedValue(page([1, 2, 3, 4, 5].map(post)));
  api.getCommunityNewsList.mockImplementation(async ({ scope }) =>
    scope === 'SIDO' ? page([1, 2, 3].map((i) => news(i, 'SIDO'))) : page([1, 2].map((i) => news(i, 'SIGUNGU')), { sidoFallback: true }),
  );
  api.getCommunityPollList.mockImplementation(async ({ status }) => (status === 'OPEN' ? page([poll(1, false)]) : page([poll(2, true), poll(3, true)])));
  api.getComplexMarketPrices.mockImplementation(async ({ dealType }) => marketReady(dealType));
  // 하나도 못 모은 단지를 열면 바로 모으기를 부른다 — 기본은 "이미 모으는 중이라 건너뜀"
  api.postComplexMarketPriceCollection.mockResolvedValue({ sigunguCode: '11710', status: 'SKIPPED', reason: 'ALREADY_COLLECTING', planned: 0, done: 0, calls: 0, failedCode: null, nextCollectionAt: '2099-01-01T17:00:00.000Z', elapsedMs: 3 });
});

const section = (name) => screen.findByRole('region', { name });

describe('브리핑', () => {
  it('/community 는 브리핑으로 가고, 탭 순서는 브리핑 · 뉴스 · 시세 · 게시판 · 투표', async () => {
    renderAt('/community');
    await section('시세');
    expect(screen.getByTestId('location')).toHaveTextContent('/landlord/community/briefing');
    const tabs = within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getAllByRole('button');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['브리핑', '뉴스', '시세', '게시판', '투표']);
    expect(tabs[0]).toHaveAttribute('aria-current', 'page');
  });

  it('다섯 섹션이 각자 내용을 보인다(게시글 5 · 뉴스는 시·군·구가 모자라 시·도로 채워 5 · 투표는 진행 중 먼저 3)', async () => {
    renderAt('/community/briefing');
    for (const name of ['시세', '최근 거래', '최근 게시글', '최근 뉴스', '최근 투표']) expect(await section(name)).toBeInTheDocument();
    // 같은 줄 두 칸은 같은 높이(grid 기본 stretch — items-start 를 두지 않는다), 남는 자리는 카드 본문(flex-1) 아래로
    for (const name of ['시세', '최근 게시글']) expect((await section(name)).parentElement).not.toHaveClass('items-start');
    expect((await section('최근 게시글')).lastElementChild).toHaveClass('flex-1');
    // 한 칸 줄(최근 투표)도 grid(minmax(0, 1fr)) 안 — 긴 제목의 한 줄 폭이 페이지를 넓히지 않게
    expect((await section('최근 투표')).parentElement).toHaveClass('grid', 'grid-cols-1');

    const posts = await section('최근 게시글');
    expect(await within(posts).findAllByRole('button', { name: /게시글 \d/ })).toHaveLength(5);
    const newsCard = await section('최근 뉴스');
    const links = await within(newsCard).findAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining('SIGUNGU 기사 1'),
      expect.stringContaining('SIGUNGU 기사 2'),
      expect.stringContaining('SIDO 기사 1'),
      expect.stringContaining('SIDO 기사 2'),
      expect.stringContaining('SIDO 기사 3'),
    ]);
    const polls = await section('최근 투표');
    // 최근 게시글과 같은 줄 목록(카드 안 카드 없음): 범위 · 제목 · 참여 N명 · 참여 상태 · D-day
    const rows = await within(polls).findAllByRole('button', { name: /투표 \d/ });
    expect(rows.map((row) => within(row).getByText(/^투표 \d$/).textContent)).toEqual(['투표 1', '투표 2', '투표 3']);
    expect(rows[0].closest('li')).toHaveClass('border-t', 'border-line');
    expect(rows[0]).not.toHaveClass('bg-surface');
    expect(within(rows[0]).queryByRole('heading')).toBeNull();
    expect(rows[1]).toHaveTextContent('잠실동투표 2참여 2명미참여마감');
    // 시세: 예시 배지 대신 출처 줄, 매매 · 내 호실 면적대로 시세 API 를 부른다
    const market = await section('시세');
    expect(await within(market).findByText((_, el) => el?.tagName === 'P' && el.textContent === '출처: 국토교통부 실거래가 기준 2026/11/17')).toBeInTheDocument();
    expect(within(market).queryByText(/예시 데이터/)).not.toBeInTheDocument();
    expect(api.getComplexMarketPrices).toHaveBeenCalledWith(expect.objectContaining({ complexId: BUILDING.complexId, dealType: 'SALE' }));
    expect(await within(await section('최근 거래')).findAllByRole('listitem')).toHaveLength(2);

    // 브리핑은 적게 부른다(size)
    expect(api.getCommunityPostList).toHaveBeenCalledWith(expect.objectContaining({ size: 5 }));
    expect(api.getCommunityPollList).toHaveBeenCalledWith(expect.objectContaining({ status: 'OPEN', size: 3 }));
  });

  // 카드 머리 링크 문구는 "모두 보기"
  it('모두 보기 › 는 해당 탭으로', async () => {
    renderAt('/community/briefing');
    const cases = [
      ['최근 게시글', '/landlord/community/board'],
      ['최근 뉴스', '/landlord/community/news'],
      ['최근 투표', '/landlord/community/polls'],
      ['시세', '/landlord/community/market'],
    ];
    for (const [name, path] of cases) {
      await userEvent.click(await within(await section(name)).findByRole('button', { name: `${name} 모두 보기` }));
      expect(screen.getByTestId('location')).toHaveTextContent(path);
      await userEvent.click(within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getByRole('button', { name: '브리핑' }));
    }
  });

  it('게시글 줄을 누르면 글 주소로 — 게시판 목록 + 그 글이 열린 패널(인증 전이면 패널이 잠금 안내)', async () => {
    api.getCommunityPost.mockResolvedValue({ ...post(1), legalDongCode: REGION.legalDongCode, canWrite: false, writeBlockedReason: 'UNVERIFIED', locked: true });
    renderAt('/community/briefing');
    await userEvent.click(await within(await section('최근 게시글')).findByRole('button', { name: /게시글 1/ }));
    expect(screen.getByTestId('location')).toHaveTextContent('/landlord/community/posts/post-1');
    expect(await screen.findByText('인증한 임대인만 볼 수 있어요')).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: '글 상세' })).toHaveTextContent('인증한 임대인만 볼 수 있어요');
  });

  it('섹션 하나가 실패해도 나머지는 보인다', async () => {
    api.getCommunityPostList.mockRejectedValue(new Error('boom'));
    renderAt('/community/briefing');
    const posts = await section('최근 게시글');
    expect(await within(posts).findByRole('alert')).toHaveTextContent('불러오지 못했어요');
    expect(await within(await section('최근 뉴스')).findAllByRole('link')).toHaveLength(5);
    expect(await within(await section('최근 투표')).findAllByRole('button', { name: /투표 \d/ })).toHaveLength(3);
  });

  it('시세를 아직 모으는 단지면 시세 · 거래 섹션에 같은 안내 한 줄 — 거래 섹션도 "최근 거래가 없습니다" 가 아니다(나머지 섹션은 그대로)', async () => {
    api.getComplexMarketPrices.mockResolvedValue(marketCollecting);
    renderAt('/community/briefing');
    const market = await section('시세');
    expect(await within(market).findByText('실거래를 모으는 중이에요. 매일 새벽에 모아요')).toBeInTheDocument();
    expect(within(market).queryByText(/출처:/)).not.toBeInTheDocument();
    const deals = await section('최근 거래');
    expect(await within(deals).findByText('실거래를 모으는 중이에요. 매일 새벽에 모아요')).toHaveAttribute('role', 'status');
    expect(within(deals).queryByText('최근 거래가 없습니다')).not.toBeInTheDocument();
    expect(await within(await section('최근 게시글')).findAllByRole('button', { name: /게시글 \d/ })).toHaveLength(5);
  });

  // 서버는 COLLECTING 이면 recentDeals 를 비워 준다 — 거래가 없는 게 아니라 아직 안 보여 주는 것
  it.each([
    ['일부 모음', marketCollectingPartial, '시세를 모으는 중이에요', '최근 13개월 중 2개월을 모았어요 매일 새벽 이어서 모아요'],
    ['일부 모음 + 실패', marketCollectingPartialFailed, '시세를 모으는 중이에요', '최근 13개월 중 12개월을 모았어요 매일 새벽 이어서 모아요'],
    ['하나도 못 모음 + 실패', marketCollectFailed, '시세를 아직 불러오지 못했어요', '매일 새벽 다시 시도하고 있어요 마지막 시도 2026/11/25'],
    ['아직 시도 전', marketCollectingNotTried, '실거래를 모으는 중이에요. 매일 새벽에 모아요', ''],
  ])('최근 거래 섹션 · 모으는 중(%s)이면 시세 섹션과 같은 안내 — "최근 거래가 없습니다" 없음', async (_, prices, title, description) => {
    api.getComplexMarketPrices.mockResolvedValue(prices);
    renderAt('/community/briefing');
    const deals = await section('최근 거래');
    const note = (await within(deals).findByText(title)).closest('p');
    expect(note).toHaveTextContent(`${title}${description}`);
    expect(within(deals).queryByText('최근 거래가 없습니다')).not.toBeInTheDocument();
    // 시세 섹션과 같은 글
    expect((await within(await section('시세')).findByText(title)).closest('p').textContent).toBe(note.textContent);
  });

  it('최근 거래 섹션 · 다 모았는데(READY) 그 면적대 거래가 0건이면 "최근 거래가 없습니다"', async () => {
    api.getComplexMarketPrices.mockResolvedValue({ ...marketReady('SALE'), monthly: [], recentDeals: [] });
    renderAt('/community/briefing');
    const deals = await section('최근 거래');
    expect(await within(deals).findByText('최근 거래가 없습니다')).toHaveAttribute('role', 'status');
    expect(within(deals).queryByText(/모으는 중|불러오지 못했어요/)).not.toBeInTheDocument();
  });

  it('모으는 중 · 아직 시도 전(모은 달 · 실패한 달 0) · 다음 수집 시각 없음(이전 서버)이면 "매일 새벽에 모아요" 한 줄', async () => {
    api.getComplexMarketPrices.mockResolvedValue(marketCollectingNotTried);
    renderAt('/community/briefing');
    const market = await section('시세');
    expect(await within(market).findByText('실거래를 모으는 중이에요. 매일 새벽에 모아요')).toBeInTheDocument();
    expect(within(market).queryByText(/불러오지 못했어요|개월을 모았어요/)).not.toBeInTheDocument();
  });

  it('모으는 중 · 실패 없이 일부만 모았으면 "시세를 모으는 중이에요" + 최근 13개월 중 n개월 · 매일 새벽 이어서(두 줄)', async () => {
    api.getComplexMarketPrices.mockResolvedValue(marketCollectingPartial);
    renderAt('/community/briefing');
    const market = await section('시세');
    const note = (await within(market).findByText('시세를 모으는 중이에요')).closest('p');
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveTextContent('시세를 모으는 중이에요최근 13개월 중 2개월을 모았어요 매일 새벽 이어서 모아요');
    expect(within(note).getByText('시세를 모으는 중이에요')).toHaveClass('block');
    expect(within(note).getByText('2')).toHaveClass('font-num', 'tabular-nums');
    // 덩어리마다 inline-block — 좁은 칸(최근 거래)에서도 "이어 / 서" 처럼 낱말 안에서 끊기지 않고 덩어리 사이에서만 줄이 바뀐다
    expect(within(note).getByText('매일 새벽 이어서 모아요')).toHaveClass('inline-block', 'break-keep');
    expect(within(market).queryByText(/하루 안에|불러오지 못했어요|마지막 시도|출처:/)).not.toBeInTheDocument();
  });

  it('모으는 중 · 일부 모았으면 실패한 달이 있어도 실패 안내가 아니라 모은 개월 수(실패 코드 · 날짜 없음)', async () => {
    api.getComplexMarketPrices.mockResolvedValue(marketCollectingPartialFailed);
    renderAt('/community/briefing');
    const market = await section('시세');
    const note = (await within(market).findByText('시세를 모으는 중이에요')).closest('p');
    expect(note).toHaveTextContent('시세를 모으는 중이에요최근 13개월 중 12개월을 모았어요 매일 새벽 이어서 모아요');
    expect(within(market).queryByText(/불러오지 못했어요|마지막 시도|30/)).not.toBeInTheDocument();
  });

  it('모으는 중 · 하나도 못 모았는데 받기가 실패한 달이 있으면 "아직 불러오지 못했어요" + 매일 새벽 다시 시도 · 마지막 시도 한국 날짜(두 줄)', async () => {
    api.getComplexMarketPrices.mockResolvedValue(marketCollectFailed);
    renderAt('/community/briefing');
    const market = await section('시세');
    const note = (await within(market).findByText('시세를 아직 불러오지 못했어요')).closest('p');
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveTextContent('시세를 아직 불러오지 못했어요매일 새벽 다시 시도하고 있어요 마지막 시도 2026/11/25');
    expect(within(note).getByText('시세를 아직 불러오지 못했어요')).toHaveClass('block');
    expect(within(note).getByText('2026/11/25')).toHaveClass('font-num', 'tabular-nums');
    expect(within(market).queryByText(/하루 안에/)).not.toBeInTheDocument();
    expect(within(market).queryByText(/30|출처:/)).not.toBeInTheDocument();
  });

  it('비었을 때는 섹션 안 한 줄', async () => {
    api.getCommunityPostList.mockResolvedValue(page([]));
    api.getCommunityPollList.mockResolvedValue(page([]));
    renderAt('/community/briefing');
    expect(await within(await section('최근 게시글')).findByText('아직 올라온 글이 없습니다')).toBeInTheDocument();
    expect(await within(await section('최근 투표')).findByText('아직 올라온 투표가 없습니다')).toBeInTheDocument();
  });
});

describe('브리핑 시세 — 시세 탭과 같은 규칙(지난달까지 최근 3개월 평균 · 빈 달 점선)', () => {
  const row = (yearMonth, dealCount, avgPrice) => ({ yearMonth, dealCount, avgPrice, minPrice: avgPrice, maxPrice: avgPrice, avgDeposit: null, avgMonthlyRent: null });
  beforeEach(() => {
    // 한국 시간 2026-11-17 — 이번 달(11월)은 빼고 8~10월로
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-17T03:00:00Z'));
    api.getComplexMarketPrices.mockResolvedValue({
      ...marketReady('SALE'),
      monthly: [row('2026-05', 2, 2000000000), row('2026-07', 1, 2100000000), row('2026-08', 1, 2200000000), row('2026-10', 2, 2400000000), row('2026-11', 1, 3000000000)],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('큰 숫자 · 설명 한 줄(최근 3개월 평균 · 면적대 · 매매), 차트는 빈 달을 점선으로', async () => {
    renderAt('/community/briefing');
    const market = await section('시세');
    expect(await within(market).findByText('23억 3,300만')).toBeInTheDocument();
    expect(within(market).getByText(partsText('최근 3개월 평균 60~85㎡'))).toBeInTheDocument();
    expect(within(market).getByText('직전 3개월보다 ▲14.8%')).toHaveClass('text-ink-2');
    const chart = within(market).getByRole('img');
    expect(chart).toHaveAttribute('aria-label', '최근 12개월 매매 추이');
    expect(chart.querySelectorAll('[data-segment="gap"]')).toHaveLength(2);
    expect(chart.querySelectorAll('circle[data-month="2026-11"]')).toHaveLength(0);
  });
});

describe('브리핑 — 일부만 모았을 때 시세 · 최근 거래 카드에 모은 달의 데이터 (#267 2차)', () => {
  const MONTHS = ['2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
  const row = (yearMonth, dealCount, avgPrice = null) => ({ yearMonth, dealCount, avgPrice, minPrice: avgPrice, maxPrice: avgPrice, avgDeposit: null, avgMonthlyRent: null });
  const deal = (contractDate, price) => ({ contractDate, dealType: 'SALE', complexName: '잠실한빛아파트', exclusiveArea: 84.79, floor: 9, price, deposit: null, monthlyRent: null });
  const DEALS = { '2026-05': [2, 2000000000], '2026-07': [1, 2100000000], '2026-08': [1, 2200000000], '2026-10': [2, 2400000000], '2026-11': [1, 3000000000] };
  const RECENT = [deal('2026-11-05', 3000000000), deal('2026-10-28', 2400000000), deal('2026-05-20', 2000000000)];
  const partialSale = (missing, deals = DEALS) => ({
    ...marketReady('SALE'),
    coveredFromYearMonth: null,
    asOf: '2026-11-16',
    collectionStatus: 'COLLECTING',
    jobId: 'job-1',
    collectionProgress: collectionProgress({ collectedMonths: 13 - missing.length, failedMonths: missing.length, notTriedMonths: 0, lastErrorCode: '30' }),
    monthly: MONTHS.map((yearMonth) => {
      if (missing.includes(yearMonth)) return { ...row(yearMonth, null), collected: false };
      return deals[yearMonth] ? { ...row(yearMonth, ...deals[yearMonth]), collected: true } : { ...row(yearMonth, 0), collected: true };
    }),
    recentDeals: RECENT.filter((item) => !missing.includes(item.contractDate.slice(0, 7)) && deals[item.contractDate.slice(0, 7)]),
  });
  const BASIS = '최근 13개월 중 8개월 기준 나머지는 매일 새벽 채워요';
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-17T03:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('① 오래된 5개월이 빠짐: 시세 카드는 평균 · 증감 · 차트("수집 중") · 출처 · "N개월 기준", 최근 거래 카드는 거래만("N개월 기준"은 시세 카드에만, #433)', async () => {
    api.getComplexMarketPrices.mockResolvedValue(partialSale(MONTHS.slice(0, 5)));
    renderAt('/community/briefing');
    const market = await section('시세');
    expect(await within(market).findByText('23억 3,300만')).toBeInTheDocument();
    expect(within(market).getByText('직전 3개월보다 ▲14.8%')).toBeInTheDocument();
    expect(within(market).getByRole('img')).toHaveAttribute('aria-label', '최근 12개월 매매 추이 · 매매 수집 중 5개월');
    expect(within(market).getByText('매매 수집 중', { selector: 'span' })).toBeInTheDocument();
    expect(within(market).getByText((_, el) => el?.tagName === 'P' && el.textContent === BASIS)).toBeInTheDocument();
    expect(within(market).queryByText(/시세를 모으는 중이에요|불러오지 못했어요/)).not.toBeInTheDocument();
    const deals = await section('최근 거래');
    expect(within(deals).getAllByRole('listitem')).toHaveLength(3);
    expect(within(deals).queryByText((_, el) => el?.tagName === 'P' && el.textContent === BASIS)).not.toBeInTheDocument();
    expect(within(deals).queryByText(/거래가 없습니다|모으는 중/)).not.toBeInTheDocument();
  });

  it('② 최근 달이 빠짐(7 ~ 11월): 시세 카드는 "최근 3개월 평균은 모으는 중"(큰 숫자 · 증감 없음), 최근 거래 카드는 모은 달(5월)의 거래', async () => {
    api.getComplexMarketPrices.mockResolvedValue(partialSale(MONTHS.slice(8)));
    renderAt('/community/briefing');
    const market = await section('시세');
    expect(await within(market).findByText(partsText('최근 3개월 평균은 모으는 중 60~85㎡'))).toBeInTheDocument();
    expect(market.querySelector('.text-kpi')).toBeNull();
    expect(within(market).queryByText(/직전 3개월/)).not.toBeInTheDocument();
    expect(within(market).getByRole('img').querySelector('[data-missing-band]')).toHaveAttribute('data-missing-band', '2026-07~2026-10');
    const deals = await section('최근 거래');
    const items = within(deals).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('05/20');
  });

  it('③ 모은 달에 거래가 없으면 범위를 밝힌다 — 최근 거래 "모은 8개월 동안 거래가 없습니다", 시세 "모은 8개월 동안 60~85㎡ 매매 거래가 없습니다"', async () => {
    api.getComplexMarketPrices.mockResolvedValue(partialSale(MONTHS.slice(0, 5), {}));
    renderAt('/community/briefing');
    const deals = await section('최근 거래');
    expect(await within(deals).findByText('모은 8개월 동안 거래가 없습니다')).toHaveAttribute('role', 'status');
    expect(within(deals).queryByText('최근 거래가 없습니다')).not.toBeInTheDocument();
    expect(await within(await section('시세')).findByText('모은 8개월 동안 60~85㎡ 매매 거래가 없습니다')).toBeInTheDocument();
  });
});


// 브리핑 시세 · 최근 거래 카드는 시세 탭의 기본 선택 구간으로 연다(그 단지가 가진 면적대 안에서, 같은 함수 pickAreaBands)
describe('브리핑 — 면적대는 그 단지가 가진 면적대 안에서 (#274)', () => {
  const JUNGGYE = [39.6, 49.85, 59.39]; // 60㎡ 이하만
  const marketCalls = () => api.getComplexMarketPrices.mock.calls.map(([params]) => params);
  // 카드 머리의 범위 조각(제목 옆 글자들)
  const scopeParts = (card) => [...card.querySelector('h2').nextElementSibling.children].map((part) => part.textContent);

  it('하나만 남은 단지(중계그린 모양, 내 호실 면적 없음)는 그 구간(60㎡ 이하)으로 연다 — 60~85 로 열려 비어 보이지 않는다', async () => {
    api.getMyBuildings.mockResolvedValue([{ ...BUILDING, name: '중계그린아파트', unitAreas: [], dealAreas: JUNGGYE }]);
    renderAt('/community/briefing');
    const market = await section('시세');
    // 카드 머리 범위는 "매매  60㎡ 이하"(가운데 점 없이 간격) — 단지 이름은 머리 줄 드롭다운에만
    expect(scopeParts(market)).toEqual(['매매', '60㎡ 이하']);
    expect(scopeParts(await section('최근 거래'))).toEqual(['매매', '60㎡ 이하']);
    await within(market).findByText((_, el) => el?.tagName === 'P' && el.textContent === '출처: 국토교통부 실거래가 기준 2026/11/17');
    expect(marketCalls().length).toBeGreaterThan(0);
    for (const params of marketCalls()) expect(params).toEqual({ complexId: BUILDING.complexId, dealType: 'SALE', areaMin: undefined, areaMax: 60 });
  });

  it('내 호실 구간이 있으면 그 구간, 없으면 60~85 가 보일 때 60~85(파크리오 모양) — 시세 탭 기본 선택과 같다', async () => {
    api.getMyBuildings.mockResolvedValue([{ ...BUILDING, unitAreas: [144.77], dealAreas: [35.24, 59.98, 84.79, 144.77] }]);
    renderAt('/community/briefing');
    expect(scopeParts(await section('시세'))).toEqual(['매매', '105㎡ 초과']);
  });

  it('내 호실 면적이 없고 60~85 도 없으면 보이는 구간 중 첫째', async () => {
    api.getMyBuildings.mockResolvedValue([{ ...BUILDING, unitAreas: [], dealAreas: [59.9, 120.36] }]);
    renderAt('/community/briefing');
    expect(scopeParts(await section('시세'))).toEqual(['매매', '60㎡ 이하']);
  });
});

// 브리핑 시세 칸도 시세 탭과 같은 부품 · 같은 문구(고른 면적대 = 시세 탭의 기본 선택)
describe('브리핑 시세 칸: 면적대 안 평형이 여럿이면 한 줄 (#341)', () => {
  const PARKRIO = [35.24, 59, 59.98, 84.79, 84.97, 121.63, 144.77];
  const note = async () => (await section('시세')).querySelector('[data-area-mix]');
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-17T03:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('기본 면적대가 60㎡ 이하(35 · 59)면 같은 문구 한 줄', async () => {
    api.getMyBuildings.mockResolvedValue([{ ...BUILDING, unitAreas: [35.24], dealAreas: PARKRIO }]);
    renderAt('/community/briefing');
    await within(await section('시세')).findByText((_, el) => el?.tagName === 'P' && el.textContent.startsWith('출처:'));
    expect((await note()).textContent).toBe('이 면적대에는 전용 35, 59㎡가 함께 있어요');
    expect(await note()).toHaveClass('text-label', 'text-ink-3');
  });

  it('기본 면적대가 60~85(평형 하나)면 없음', async () => {
    api.getMyBuildings.mockResolvedValue([{ ...BUILDING, unitAreas: [84.97], dealAreas: PARKRIO }]);
    renderAt('/community/briefing');
    await within(await section('시세')).findByText((_, el) => el?.tagName === 'P' && el.textContent.startsWith('출처:'));
    expect(await note()).toBeNull();
  });
});

describe('브리핑 · 새 지역 바로 모으기 · 다음 수집 시각(12/8)', () => {
  // 다음 수집 시각은 먼 미래로 — 시계를 고정하지 않아도 "1월 2일 새벽 2시"(UTC 2099-01-01 17:00 = 한국 1/2 02:00). 오늘 · 내일은 utils 테스트
  const NEXT = '2099-01-01T17:00:00.000Z';
  const withNext = (prices) => ({ ...prices, collectionProgress: { ...prices.collectionProgress, nextCollectionAt: NEXT } });

  it('하나도 못 모은 단지: 시세 · 최근 거래 칸 모두 "지금 실거래를 모으는 중이에요"(두 줄) — 바로 모으기는 한 번만, 끝나면 다시 조회해 거래', async () => {
    let resolvePost;
    api.postComplexMarketPriceCollection.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }),
    );
    let collected = false;
    api.getComplexMarketPrices.mockImplementation(async ({ dealType }) => (collected ? marketReady(dealType) : withNext(marketCollectingNotTried)));
    renderAt('/community/briefing');
    const market = await section('시세');
    const note = (await within(market).findByText('지금 실거래를 모으는 중이에요')).closest('p');
    expect(note).toHaveAttribute('role', 'status');
    expect(note).toHaveTextContent('지금 실거래를 모으는 중이에요처음 여는 지역이라 바로 모으고 있어요. 30초쯤 걸려요');
    const deals = await section('최근 거래');
    expect((await within(deals).findByText('지금 실거래를 모으는 중이에요')).closest('p').textContent).toBe(note.textContent);
    expect(api.postComplexMarketPriceCollection).toHaveBeenCalledTimes(1); // 두 칸이 같은 훅 — 한 번만
    expect(api.postComplexMarketPriceCollection).toHaveBeenCalledWith({ complexId: BUILDING.complexId });

    collected = true;
    await act(async () => resolvePost({ status: 'COLLECTED', reason: null, nextCollectionAt: NEXT }));
    expect(await within(deals).findByText(partsText('10/28 84㎡ 15층'))).toBeInTheDocument();
    expect(within(market).queryByText(/지금 실거래를|모으는 중/)).not.toBeInTheDocument();
    expect(api.postComplexMarketPriceCollection).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['아직 시도 전(건너뜀)', marketCollectingNotTried, '실거래를 모으는 중이에요. 다음 수집은 1월 2일 새벽 2시예요', ''],
    ['하나도 못 모음 + 실패', marketCollectFailed, '시세를 아직 불러오지 못했어요', '1월 2일 새벽 2시에 다시 시도해요 마지막 시도 2026/11/25'],
    ['일부 모음(안내만 — 이전 모양)', marketCollectingPartial, '시세를 모으는 중이에요', '최근 13개월 중 2개월을 모았어요 1월 2일 새벽 2시에 이어서 모아요'],
  ])('다 못 채웠으면 "하루 안에" 대신 다음 수집 시각 — %s', async (_, prices, title, description) => {
    api.getComplexMarketPrices.mockResolvedValue(withNext(prices));
    renderAt('/community/briefing');
    for (const name of ['시세', '최근 거래']) {
      const scope = await section(name);
      const note = (await within(scope).findByText(title)).closest('p');
      expect(note).toHaveTextContent(`${title}${description}`);
      expect(note.textContent).not.toMatch(/하루 안에|매일 새벽|지금 실거래를/);
    }
  });
});

// 바로 모으기가 끝나면 내 건물 목록(dealAreas)도 다시 받아 섞인 평형 안내가 새로고침 없이 나온다(시세 탭과 같은 훅)
describe('브리핑 · 바로 모으기 뒤 섞인 평형 안내도 새로 (12/8 2차)', () => {
  const JUNGGYE_AREAS = [39.6, 44.1, 49.85, 59.39]; // 중계그린 평형(전용 39 · 44 · 49 · 59㎡)
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-17T03:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('처음 들어온 시군구: 바로 모으기가 끝나면 시세 칸에 "이 면적대에는 전용 39 · 44 · 49 · 59㎡가 함께 있어요"', async () => {
    let resolvePost;
    api.postComplexMarketPriceCollection.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }),
    );
    let done = false;
    api.getMyBuildings.mockImplementation(async () => [{ ...BUILDING, name: '중계그린아파트', unitAreas: [49.5], dealAreas: done ? JUNGGYE_AREAS : [] }]);
    api.getComplexMarketPrices.mockImplementation(async ({ dealType }) => (done ? marketReady(dealType) : marketCollectingNotTried));
    renderAt('/community/briefing');
    const market = await section('시세');
    await within(market).findByText('지금 실거래를 모으는 중이에요');
    expect(document.querySelector('[data-area-mix]')).toBeNull();
    const buildingCalls = api.getMyBuildings.mock.calls.length;

    done = true;
    await act(async () => resolvePost({ status: 'COLLECTED', reason: null, nextCollectionAt: '2099-01-01T17:00:00.000Z' }));
    await waitFor(() => expect(document.querySelector('[data-area-mix]')?.textContent).toBe('이 면적대에는 전용 39, 44, 49, 59㎡가 함께 있어요'));
    expect(api.getMyBuildings.mock.calls.length).toBeGreaterThan(buildingCalls);
  });
});
