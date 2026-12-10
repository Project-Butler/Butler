import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

// 커뮤니티 화면 이동 때 맨 위로 올리는 규칙(hooks/useCommunityScrollReset)

const api = vi.hoisted(() => ({
  getMyBuildings: vi.fn(),
  getCommunityProfile: vi.fn(),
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
  putCommunityProfile: vi.fn(),
}));

vi.mock('@butler/api-client', () => ({
  ...api,
  queryKey: {
    COMMUNITY_MY_BUILDINGS: 'community_my_buildings',
    COMMUNITY_PROFILE: 'community_profile',
    COMMUNITY_POSTS: 'community_posts',
    COMMUNITY_POST_DETAIL: 'community_post',
    COMMUNITY_POLLS: 'community_polls',
    COMMUNITY_POLL_DETAIL: 'community_poll',
    COMMUNITY_NEWS: 'community_news',
    MARKET_PRICES: 'market_prices',
  },
}));

const REGION = { legalDongCode: '1171010100', dongName: '잠실동', fullName: '서울특별시 송파구 잠실동' };
const building = (overrides = {}) => ({
  complexId: 'complex-1',
  name: '잠실한빛아파트',
  legalDongCode: REGION.legalDongCode,
  regionName: REGION.fullName,
  unitCount: 2,
  unitAreas: [84.97],
  memberCount: 3,
  verificationStatus: 'VERIFIED',
  verifyPropertyId: null,
  ...overrides,
});
const SECOND = building({ complexId: 'complex-2', name: '잠실서강아파트' });
const POST = {
  id: 'post-1',
  legalDongCode: REGION.legalDongCode,
  category: 'FREE',
  title: '관리비 고지서 항목 문의',
  authorNickname: '송파 집주인',
  authorLabel: '잠실서강아파트 201동 임대인',
  commentCount: 0,
  isMine: false,
  createdAt: '2026-11-04T01:00:00.000Z',
  canWrite: true,
  writeBlockedReason: null,
  locked: false,
  body: '본문',
  updatedAt: '2026-11-04T01:00:00.000Z',
  comments: [],
};
const listPage = (items, meta = {}) => ({
  data: items,
  meta: { page: 1, size: 20, total: items.length, hasNext: false, region: REGION, canWrite: true, writeBlockedReason: null, ...meta },
});

// 테스트 안에서 주소를 옮기는 손잡이(뒤로 가기 · 다른 메뉴로)
let navigate;
const NavigateHandle = () => {
  navigate = useNavigate();
  return null;
};

const renderAt = (path, { hiddenSlot = false } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = <CommunityPage onNavigate={vi.fn()} />;
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/landlord${path}`]}>
        <NavigateHandle />
        <Routes>
          <Route
            path="/landlord/community/*"
            element={
              // 웹 ReadyGate 가 다음 화면을 미리 그리는 숨은 칸 흉내
              hiddenSlot ? (
                <div data-testid="slot" hidden>
                  {page}
                </div>
              ) : (
                page
              )
            }
          />
          <Route path="/landlord/contracts" element={<p>다른 메뉴</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const FIRST_RENDER = { timeout: 3000 };

let scrollTo;
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  api.getMyBuildings.mockResolvedValue([building(), SECOND]);
  api.getCommunityProfile.mockResolvedValue({ nickname: '삼전동 부자', nextChangeAt: null, previewLabel: '잠실한빛아파트 103동 임대인' });
  api.getCommunityPostList.mockResolvedValue(listPage([POST], { total: 30, hasNext: true }));
  api.getCommunityPollList.mockResolvedValue(listPage([]));
  api.getCommunityNewsList.mockResolvedValue(listPage([], { sidoFallback: false }));
  api.getCommunityPost.mockResolvedValue(POST);
});
afterEach(() => scrollTo.mockRestore());

// 화면이 다 그려지고 첫 올림이 끝난 뒤 센다
const openBoard = async () => {
  renderAt('/community/board');
  await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
  scrollTo.mockClear();
};

describe('커뮤니티 스크롤 초기화', () => {
  it('처음 열 때(다른 메뉴에서 · 로그인 직후) 맨 위로', async () => {
    renderAt('/community/board');
    await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('탭 · 분류 칩으로 갈 때마다 맨 위로', async () => {
    await openBoard();
    await userEvent.click(screen.getByRole('button', { name: '자유' }));
    expect(scrollTo).toHaveBeenCalledTimes(1);

    await userEvent.click(within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getByRole('button', { name: '투표' }));
    expect(scrollTo).toHaveBeenCalledTimes(2);

    await userEvent.click(within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getByRole('button', { name: '게시판' }));
    await screen.findByRole('button', { name: new RegExp(POST.title) });
    expect(scrollTo).toHaveBeenCalledTimes(3);
  });

  it('웹 같은 목록 묶음 안(줄 고르기 · 글 주소 · 글쓰기 팝업 열고 닫기)은 올리지 않는다', async () => {
    await openBoard();
    // 줄 고르기는 주소가 바뀌지 않는다
    await userEvent.click(screen.getByRole('button', { name: new RegExp(POST.title) }));
    await screen.findByRole('heading', { name: POST.title });
    // 목록 → 글 주소 → 글쓰기(같은 게시판 묶음)
    act(() => navigate('/landlord/community/posts/post-1'));
    await userEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    await screen.findByRole('dialog', { name: '글쓰기' });
    await userEvent.click(screen.getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('다른 탭에서 글 주소로 들어오면 맨 위로', async () => {
    await openBoard();
    await userEvent.click(within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getByRole('button', { name: '투표' }));
    scrollTo.mockClear();

    act(() => navigate('/landlord/community/posts/post-1'));
    await screen.findByRole('heading', { name: POST.title });
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('건물을 바꾸면 맨 위로', async () => {
    await openBoard();
    await userEvent.click(screen.getByRole('button', { name: /건물 바꾸기/ }));
    await userEvent.click(screen.getByRole('menuitemradio', { name: /잠실서강아파트/ }));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('커뮤니티 안에서 다른 탭 → 뒤로 가기는 올리지 않는다(목록 위치 그대로)', async () => {
    await openBoard();
    await userEvent.click(within(screen.getByRole('navigation', { name: '커뮤니티 메뉴' })).getByRole('button', { name: '투표' }));
    await screen.findByText('진행 중인 투표가 없습니다.');
    scrollTo.mockClear();

    act(() => navigate(-1));
    await screen.findByRole('button', { name: new RegExp(POST.title) });
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('다른 메뉴에 갔다가 뒤로 가기로 돌아오면 맨 위로', async () => {
    await openBoard();
    act(() => navigate('/landlord/contracts'));
    expect(await screen.findByText('다른 메뉴')).toBeInTheDocument();

    act(() => navigate(-1));
    await screen.findByRole('button', { name: new RegExp(POST.title) });
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('주소가 바뀌지 않는 것(더 보기 · 닉네임 대화상자 열고 닫기)은 올리지 않는다', async () => {
    await openBoard();
    await userEvent.click(screen.getByRole('button', { name: '더 보기' }));
    await userEvent.click(screen.getByRole('button', { name: '닉네임 삼전동 부자 바꾸기' }));
    await userEvent.click(within(screen.getByRole('dialog', { name: '커뮤니티 닉네임' })).getByRole('button', { name: '취소' }));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('웹 ReadyGate 숨은 칸에서 그려지는 동안은 올리지 않고, 보이게 되면 그때 올린다', async () => {
    renderAt('/community/board', { hiddenSlot: true });
    await waitFor(() => expect(api.getCommunityPostList).toHaveBeenCalled(), FIRST_RENDER);
    expect(scrollTo).not.toHaveBeenCalled();

    screen.getByTestId('slot').hidden = false;
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith(0, 0));
  });
});
