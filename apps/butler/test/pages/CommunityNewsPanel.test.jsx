import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

const api = vi.hoisted(() => ({
  getMyBuildings: vi.fn(),
  getCommunityPostList: vi.fn(),
  getCommunityPollList: vi.fn(),
  getCommunityNewsList: vi.fn(),
  getCommunityComplexNewsList: vi.fn(),
}));

vi.mock('@butler/api-client', () => ({
  ...api,
  queryKey: {
    COMMUNITY_MY_BUILDINGS: 'community_my_buildings',
    COMMUNITY_POSTS: 'community_posts',
    COMMUNITY_POLLS: 'community_polls',
    COMMUNITY_NEWS: 'community_news',
    COMMUNITY_COMPLEX_NEWS: 'community_complex_news',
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
  unitAreas: [84.97],
  memberCount: 3,
  verificationStatus: 'VERIFIED',
  verifyPropertyId: null,
};
const article = (key, scope) => ({
  id: key,
  scope,
  title: `${key} 기사`,
  url: `https://news.example/${key}`,
  publisher: '한빛일보',
  publishedAt: '2026-11-04T01:00:00.000Z',
});
const regionPage = (items, meta = {}) => ({
  data: items,
  meta: { page: 1, size: 10, total: items.length, hasNext: false, region: { ...REGION, sidoLabel: '서울' }, sidoFallback: false, ...meta },
});
const nationwide = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => article(`정책${from + i}`, 'NATIONWIDE'));

const renderNews = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/landlord/community/news']}>
        <Routes>
          <Route path="/landlord/community/*" element={<CommunityPage onNavigate={vi.fn()} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
// 파일의 첫 렌더는 화면 코드를 처음 불러와 전체 실행 때 1초를 넘기기도 한다 — 첫 대기만 여유를 둔다
const FIRST_RENDER = { timeout: 3000 };

const panel = () => screen.findByRole('region', { name: '전국 정책' }, FIRST_RENDER);
const panelTitles = (region) => within(within(region).getByRole('list', { name: '전국 정책 기사' })).getAllByRole('heading').map((h) => h.textContent);

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  api.getMyBuildings.mockResolvedValue([BUILDING]);
  api.getCommunityPostList.mockResolvedValue(regionPage([]));
  api.getCommunityPollList.mockResolvedValue(regionPage([]));
  api.getCommunityComplexNewsList.mockResolvedValue(regionPage([]));
});

describe('뉴스 오른쪽 "전국 정책" 패널', () => {
  it('처음 5건, 더 보기는 받아 둔 것을 5건 펼치고 다 보였으면 다음 페이지를 받는다', async () => {
    api.getCommunityNewsList.mockImplementation(async ({ scope, page }) => {
      if (scope !== 'NATIONWIDE') return regionPage([article('송파1', 'SIGUNGU')]);
      return page === 1 ? regionPage(nationwide(1, 10), { total: 12, hasNext: true }) : regionPage(nationwide(11, 12), { page: 2, total: 12 });
    });
    renderNews();
    const region = await panel();
    await within(region).findByText('정책1 기사');
    expect(panelTitles(region)).toEqual(nationwide(1, 5).map((item) => item.title));

    // 받아 둔 10건 중 나머지 5건 — 서버는 다시 부르지 않는다
    await userEvent.click(within(region).getByRole('button', { name: '더 보기' }));
    expect(panelTitles(region)).toHaveLength(10);
    expect(api.getCommunityNewsList).not.toHaveBeenCalledWith(expect.objectContaining({ scope: 'NATIONWIDE', page: 2 }));

    // 다 보였으니 다음 페이지
    await userEvent.click(within(region).getByRole('button', { name: '더 보기' }));
    await within(region).findByText('정책12 기사');
    expect(panelTitles(region)).toHaveLength(12);
    expect(api.getCommunityNewsList).toHaveBeenCalledWith(expect.objectContaining({ scope: 'NATIONWIDE', page: 2, size: 10 }));
    expect(within(region).queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
  });

  it('5건 이하면 더 보기 없음. 패널은 sticky 를 두지 않는다(펼치면 길어지므로)', async () => {
    api.getCommunityNewsList.mockImplementation(async ({ scope }) =>
      regionPage(scope === 'NATIONWIDE' ? nationwide(1, 5) : [article('송파1', 'SIGUNGU')]),
    );
    renderNews();
    const region = await panel();
    await within(region).findByText('정책5 기사');
    expect(panelTitles(region)).toHaveLength(5);
    expect(within(region).queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
    expect(region).toHaveClass('bg-surface-2');
    expect(region).not.toHaveClass('sticky');
  });

  it('더 보기는 왼쪽 목록 끝과 같은 모양(위 선 + 44px 보조 버튼)', async () => {
    api.getCommunityNewsList.mockImplementation(async ({ scope }) =>
      regionPage(scope === 'NATIONWIDE' ? nationwide(1, 6) : [article('송파1', 'SIGUNGU')]),
    );
    renderNews();
    const region = await panel();
    const more = await within(region).findByRole('button', { name: '더 보기' });
    expect(more).toHaveClass('h-11');
    expect(more.parentElement).toHaveClass('border-t', 'border-line', 'pt-4');
    await userEvent.click(more);
    expect(panelTitles(region)).toHaveLength(6);
    expect(within(region).queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
  });
});
