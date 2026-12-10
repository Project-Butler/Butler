import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

// 웹 글쓰기 · 글 수정 · 투표 만들기: 목록 위 폼 팝업(하우스 로그 · 유지보수 팝업과 같은 규칙).
// 화면에서 열면 쓰기 주소로 push(state fromPage) → 닫으면 뒤로, 주소로 바로 들어왔으면 목록(수정은 그 글) 주소로 바꿔 끼운다.
// 저장하면 그 글 · 투표 주소로 바꿔 끼워 오른쪽 패널에 연다. 앱(isApp)은 전체 화면 쓰기 페이지 그대로.

const api = vi.hoisted(() => ({
  getMyBuildings: vi.fn(),
  getCommunityProfile: vi.fn(),
  putCommunityProfile: vi.fn(),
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
const BUILDING = {
  complexId: 'complex-1',
  name: '잠실한빛아파트',
  legalDongCode: REGION.legalDongCode,
  regionName: REGION.fullName,
  unitCount: 2,
  unitAreas: [84.97],
  memberCount: 3,
  verificationStatus: 'VERIFIED',
  verifyPropertyId: null,
};
const POST = {
  id: 'post-1',
  legalDongCode: REGION.legalDongCode,
  category: 'MARKET',
  title: '내가 쓴 글',
  authorNickname: '삼전동 부자',
  authorLabel: '잠실한빛아파트 103동 임대인',
  commentCount: 0,
  isMine: true,
  createdAt: '2026-11-04T01:00:00.000Z',
  canWrite: true,
  writeBlockedReason: null,
  locked: false,
  body: '처음 본문',
  updatedAt: '2026-11-04T01:00:00.000Z',
  comments: [],
};
const NEW_POST = { ...POST, id: 'post-9', category: 'FREE', title: '새 글 제목', body: '새 글 본문' };
const POLL = {
  id: 'poll-9',
  scope: 'COMPLEX',
  complexId: 'complex-1',
  complexName: '잠실한빛아파트',
  region: REGION,
  title: '주차 규칙',
  description: null,
  authorNickname: '삼전동 부자',
  authorLabel: '잠실한빛아파트 103동 임대인',
  isMine: true,
  closesAt: '2099-01-01T14:59:00.000Z',
  isClosed: false,
  voteCount: 0,
  hasVoted: false,
  myOptionId: null,
  isEligible: true,
  canVote: true,
  myUnitCount: 1,
  myWeight: 1,
  canWrite: true,
  writeBlockedReason: null,
  locked: false,
  options: [
    { id: 'opt-1', label: '찬성', position: 1 },
    { id: 'opt-2', label: '반대', position: 2 },
  ],
  createdAt: '2026-11-04T01:00:00.000Z',
};
const listPage = (items) => ({
  data: items,
  meta: { page: 1, size: 20, total: items.length, hasNext: false, region: REGION, canWrite: true, writeBlockedReason: null },
});
const WITH_NICKNAME = { nickname: '삼전동 부자', nextChangeAt: null, previewLabel: '잠실한빛아파트 103동 임대인' };
const NO_NICKNAME = { ...WITH_NICKNAME, nickname: null };
const apiError = (status, code, message) => Object.assign(new Error(message), { response: { status, data: { error: { code, message, details: [] } } } });

let navigate;
const NavigateHandle = () => {
  navigate = useNavigate();
  return null;
};
const LocationProbe = () => {
  const { pathname, search, state } = useLocation();
  return (
    <>
      <output data-testid="location">{pathname + search}</output>
      <output data-testid="from-page">{state?.fromPage ? 'yes' : 'no'}</output>
    </>
  );
};
const location = () => screen.getByTestId('location').textContent;

// entries: 앞 기록(뒤로 가기 확인용) — 마지막이 처음 주소
const renderAt = (entries, page = <CommunityPage onNavigate={vi.fn()} />) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[].concat(entries).map((path) => `/landlord${path}`)} initialIndex={[].concat(entries).length - 1}>
        <NavigateHandle />
        <Routes>
          <Route path="/landlord/community/*" element={page} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const FIRST_RENDER = { timeout: 3000 };
const dialogNamed = (name) => screen.findByRole('dialog', { name }, FIRST_RENDER);
const postPanel = () => screen.getByRole('complementary', { name: '글 상세' });
const pollPanel = () => screen.getByRole('complementary', { name: '투표 상세' });

let confirmSpy;
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  api.getMyBuildings.mockResolvedValue([BUILDING]);
  api.getCommunityProfile.mockResolvedValue(WITH_NICKNAME);
  api.getCommunityPostList.mockResolvedValue(listPage([{ ...POST, body: undefined, comments: undefined }]));
  api.getCommunityPollList.mockResolvedValue(listPage([]));
  api.getCommunityPost.mockImplementation(async (postId) => (postId === NEW_POST.id ? NEW_POST : POST));
});
afterEach(() => {
  // 쓰기 팝업은 닫을 때 묻지 않는다(브라우저 confirm 없음)
  expect(confirmSpy).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

describe('글쓰기 팝업', () => {
  it('목록 [글쓰기] → 목록 위 팝업(주소 /posts/new, fromPage), 뒤 목록 · 패널 그대로 — [취소]는 뒤로', async () => {
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER));
    await within(postPanel()).findByText(POST.body);
    await userEvent.click(screen.getByRole('button', { name: '글쓰기' }));

    const dialog = await dialogNamed('글쓰기');
    expect(location()).toBe('/landlord/community/posts/new');
    expect(screen.getByTestId('from-page')).toHaveTextContent('yes');
    expect(screen.getByRole('region', { name: '게시글 목록' })).toBeInTheDocument();
    expect(within(postPanel()).getByText(POST.body)).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/landlord/community/board');
    expect(within(postPanel()).getByText(POST.body)).toBeInTheDocument();
  });

  it('글 주소에서 목록의 다른 글을 고른 뒤 팝업을 열고 [취소]해도 고른 글이 패널에 그대로', async () => {
    const OTHER = { ...POST, id: 'post-2', title: '다른 글 제목', body: '다른 글 본문' };
    api.getCommunityPostList.mockResolvedValue(listPage([POST, OTHER].map((post) => ({ ...post, body: undefined, comments: undefined }))));
    api.getCommunityPost.mockImplementation(async (postId) => (postId === OTHER.id ? OTHER : POST));
    renderAt(['/community/board', '/community/posts/post-1']);
    await within(await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER)).findByText(POST.body);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(OTHER.title) }));
    await within(postPanel()).findByText(OTHER.body);

    await userEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    const dialog = await dialogNamed('글쓰기');
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/landlord/community/posts/post-1');
    expect(within(postPanel()).getByText(OTHER.body)).toBeInTheDocument();
    expect(within(postPanel()).queryByText(POST.body)).not.toBeInTheDocument();
  });

  it('분류를 고른 목록에서 열면 그 분류로 시작하고 뒤 목록 필터도 그대로', async () => {
    renderAt('/community/board?category=MARKET');
    await userEvent.click(await screen.findByRole('button', { name: '글쓰기' }, FIRST_RENDER));
    const dialog = await dialogNamed('글쓰기');
    expect(location()).toBe('/landlord/community/posts/new?category=MARKET');
    expect(within(dialog).getByRole('radio', { name: '시세·거래' })).toHaveAttribute('aria-checked', 'true');
    expect(api.getCommunityPostList.mock.calls.at(-1)[0]).toMatchObject({ category: 'MARKET' });
  });

  it.each([['X', 'x'], ['Esc', 'esc'], ['바깥', 'outside']])(
    '주소로 바로 들어오면 목록 위 팝업 — %s 로 닫으면(입력 중이어도 묻지 않고) 목록 주소로 바꿔 끼운다',
    async (_label, closeBy) => {
      renderAt('/community/posts/new');
      const dialog = await dialogNamed('글쓰기');
      expect(await screen.findByRole('button', { name: new RegExp(POST.title) })).toBeInTheDocument();
      await userEvent.type(within(dialog).getByRole('textbox', { name: /제목/ }), '쓰던 글');
      if (closeBy === 'x') await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }));
      if (closeBy === 'esc') await userEvent.keyboard('{Escape}');
      if (closeBy === 'outside') await userEvent.click(dialog.parentElement);
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(location()).toBe('/landlord/community/board');
    },
  );

  it('[등록] → 팝업이 닫히고 새 글 주소(바꿔 끼움) · 패널에 새 글 · 목록을 다시 받는다', async () => {
    api.postCommunityPost.mockResolvedValue(NEW_POST);
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: '글쓰기' }, FIRST_RENDER));
    const dialog = await dialogNamed('글쓰기');
    const listCalls = api.getCommunityPostList.mock.calls.length;
    await userEvent.type(within(dialog).getByRole('textbox', { name: /제목/ }), '새 글 제목');
    await userEvent.type(within(dialog).getByRole('textbox', { name: '내용' }), '새 글 본문');
    await userEvent.click(within(dialog).getByRole('button', { name: '등록' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.postCommunityPost.mock.calls[0][0]).toEqual({
      legalDongCode: REGION.legalDongCode,
      complexId: 'complex-1',
      category: 'FREE',
      title: '새 글 제목',
      body: '새 글 본문',
    });
    expect(location()).toBe('/landlord/community/posts/post-9');
    expect(await within(postPanel()).findByText('새 글 본문')).toBeInTheDocument();
    await waitFor(() => expect(api.getCommunityPostList.mock.calls.length).toBeGreaterThan(listCalls));

    // 바꿔 끼웠으므로 뒤로 가면 빈 팝업이 아니라 목록
    act(() => navigate(-1));
    expect(location()).toBe('/landlord/community/board');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('제목 · 내용을 다 채우기 전에는 [등록]이 비활성(회색) — 공백만 넣어도 비활성', async () => {
    renderAt('/community/posts/new');
    const dialog = await dialogNamed('글쓰기');
    const submit = within(dialog).getByRole('button', { name: '등록' });
    expect(submit).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /제목/ }), '제목');
    expect(submit).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /내용/ }), '   ');
    expect(submit).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: /내용/ }), '본문');
    expect(submit).toBeEnabled();
    expect(api.postCommunityPost).not.toHaveBeenCalled();
  });

  it('여러 줄 칸(글 내용 · 투표 설명)은 유지보수 요청 팝업 칸과 같은 바탕 · 포커스 — 다크에서 브라우저 기본 회색이 되지 않게', async () => {
    renderAt('/community/posts/new');
    const dialog = await dialogNamed('글쓰기');
    expect(within(dialog).getByRole('textbox', { name: /내용/ })).toHaveClass('bg-surface', 'focus:ring-1', 'focus:ring-inset', 'focus:ring-accent');
  });
});

describe('글 수정 팝업', () => {
  it('수정 주소로 바로 들어오면 팝업(기존 값) + 뒤 패널에 그 글 — [취소]는 그 글 주소로 바꿔 끼운다', async () => {
    renderAt('/community/posts/post-1/edit');
    // 글을 받기 전에는 같은 제목의 팝업에 뼈대 — 받으면 폼 팝업으로 바뀐다
    await dialogNamed('글 수정');
    expect(await screen.findByDisplayValue(POST.title)).toBeInTheDocument();
    const dialog = screen.getByRole('dialog', { name: '글 수정' });
    expect(within(dialog).getByDisplayValue(POST.body)).toBeInTheDocument();
    expect(within(postPanel()).getByRole('heading', { name: POST.title })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/landlord/community/posts/post-1');
    expect(within(postPanel()).getByText(POST.body)).toBeInTheDocument();
  });

  it('화면에서 연 수정 [저장] → 뒤로(연 주소 그대로) · 패널이 고친 글 — 같은 주소가 기록에 두 번 쌓이지 않는다', async () => {
    const edited = { ...POST, title: '고친 제목', body: '고친 본문' };
    api.patchCommunityPost.mockImplementation(async () => {
      api.getCommunityPost.mockResolvedValue(edited);
      return edited;
    });
    renderAt(['/community/board', '/community/posts/post-1']);
    const panel = await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER);
    await within(panel).findByText(POST.body);
    await userEvent.click(within(panel).getByRole('button', { name: '수정' }));
    // 글은 이미 캐시에 있어 바로 폼 팝업
    await screen.findByDisplayValue(POST.title);
    const dialog = screen.getByRole('dialog', { name: '글 수정' });
    expect(location()).toBe('/landlord/community/posts/post-1/edit');

    const body = within(dialog).getByRole('textbox', { name: '내용' });
    await userEvent.clear(body);
    await userEvent.type(body, '고친 본문');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.patchCommunityPost.mock.calls[0][0]).toMatchObject({ postId: 'post-1', body: '고친 본문' });
    expect(location()).toBe('/landlord/community/posts/post-1');
    expect(await within(postPanel()).findByText('고친 본문')).toBeInTheDocument();
    expect(within(postPanel()).getByRole('heading', { name: '고친 제목' })).toBeInTheDocument();
    // 뒤로 한 번이면 팝업을 열기 전 화면의 이전 기록(목록)
    act(() => navigate(-1));
    expect(location()).toBe('/landlord/community/board');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('수정 주소로 바로 들어와 [저장] → 그 글 주소로 바꿔 끼운다(뒤로 가도 수정 팝업이 다시 열리지 않음)', async () => {
    const edited = { ...POST, body: '고친 본문' };
    api.patchCommunityPost.mockImplementation(async () => {
      api.getCommunityPost.mockResolvedValue(edited);
      return edited;
    });
    renderAt(['/community/board', '/community/posts/post-1/edit']);
    await screen.findByDisplayValue(POST.title, {}, FIRST_RENDER);
    const dialog = screen.getByRole('dialog', { name: '글 수정' });
    const body = within(dialog).getByRole('textbox', { name: '내용' });
    await userEvent.clear(body);
    await userEvent.type(body, '고친 본문');
    await userEvent.click(within(dialog).getByRole('button', { name: '저장' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/landlord/community/posts/post-1');
    expect(await within(postPanel()).findByText('고친 본문')).toBeInTheDocument();
    act(() => navigate(-1));
    expect(location()).toBe('/landlord/community/board');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('투표 만들기 팝업', () => {
  it('[투표 만들기] → 팝업, 범위 * 필수(안 고르면 서버를 부르지 않음), [등록] → 새 투표 주소 · 패널', async () => {
    api.postCommunityPoll.mockResolvedValue(POLL);
    api.getCommunityPoll.mockResolvedValue(POLL);
    renderAt('/community/polls');
    await userEvent.click(await screen.findByRole('button', { name: /투표 만들기/ }, FIRST_RENDER));
    const dialog = await dialogNamed('투표 만들기');
    expect(location()).toBe('/landlord/community/polls/new');
    expect(within(dialog).getByRole('radiogroup', { name: '투표 범위' }).previousElementSibling).toHaveTextContent('범위*');

    await userEvent.type(within(dialog).getByRole('textbox', { name: /제목/ }), '주차 규칙');
    await userEvent.type(within(dialog).getByRole('textbox', { name: '선택지 1' }), '찬성');
    await userEvent.type(within(dialog).getByRole('textbox', { name: '선택지 2' }), '반대');
    // 범위를 고르기 전에는 [등록] 비활성 — 서버를 부르지 않는다
    expect(within(dialog).getByRole('button', { name: '등록' })).toBeDisabled();
    expect(api.postCommunityPoll).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole('radio', { name: '우리 단지' }));
    await userEvent.click(within(dialog).getByRole('button', { name: '등록' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.postCommunityPoll.mock.calls[0][0]).toMatchObject({ scope: 'COMPLEX', title: '주차 규칙', options: ['찬성', '반대'] });
    expect(location()).toBe('/landlord/community/polls/poll-9');
    expect(await within(pollPanel()).findByRole('heading', { name: '주차 규칙' })).toBeInTheDocument();
  });

  it('설명 칸은 글 내용 칸과 같은 바탕 · 포커스', async () => {
    renderAt('/community/polls/new');
    const dialog = await dialogNamed('투표 만들기');
    expect(within(dialog).getByRole('textbox', { name: /설명/ })).toHaveClass('bg-surface', 'focus:ring-accent');
  });

  it('주소로 바로 들어와 [취소]하면 투표 목록 주소로 바꿔 끼운다', async () => {
    renderAt('/community/polls/new');
    const dialog = await dialogNamed('투표 만들기');
    await userEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location()).toBe('/landlord/community/polls');
  });
});

describe('닉네임', () => {
  it('닉네임 없이 [글쓰기] → 닉네임 대화상자 먼저(주소 그대로), 저장하면 글쓰기 팝업', async () => {
    api.getCommunityProfile.mockResolvedValue(NO_NICKNAME);
    api.putCommunityProfile.mockResolvedValue(WITH_NICKNAME);
    renderAt('/community/board');
    await screen.findByRole('button', { name: '닉네임 정하기' }, FIRST_RENDER);
    await userEvent.click(screen.getByRole('button', { name: '글쓰기' }));
    const nickname = screen.getByRole('dialog', { name: '커뮤니티 닉네임' });
    expect(location()).toBe('/landlord/community/board');

    await userEvent.type(within(nickname).getByLabelText('닉네임'), '삼전동 부자');
    await userEvent.click(within(nickname).getByRole('button', { name: '저장' }));
    expect(await dialogNamed('글쓰기')).toBeInTheDocument();
    expect(location()).toBe('/landlord/community/posts/new');
  });

  it('등록 때 서버가 닉네임을 요구하면 팝업 위에 닉네임 대화상자 — Esc 는 대화상자만 닫고 쓰던 내용은 그대로', async () => {
    api.getCommunityProfile.mockRejectedValue(apiError(500, 'INTERNAL_ERROR', '잠시 후 다시 시도해 주세요.'));
    api.postCommunityPost.mockRejectedValue(apiError(403, 'COMMUNITY_NICKNAME_REQUIRED', '커뮤니티 닉네임을 먼저 정해 주세요.'));
    renderAt('/community/posts/new');
    const dialog = await dialogNamed('글쓰기');
    await userEvent.type(within(dialog).getByRole('textbox', { name: /제목/ }), '쓰던 제목');
    await userEvent.type(within(dialog).getByRole('textbox', { name: '내용' }), '쓰던 본문');
    await userEvent.click(within(dialog).getByRole('button', { name: '등록' }));

    const nickname = await screen.findByRole('dialog', { name: '커뮤니티 닉네임' });
    // 팝업(z-50)보다 나중에 그려지는 같은 z-50 덮개 — 팝업 위
    const overlay = nickname.parentElement;
    expect(overlay).toHaveClass('fixed', 'z-50');
    expect(dialog.compareDocumentPosition(overlay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '커뮤니티 닉네임' })).not.toBeInTheDocument());
    expect(screen.getByRole('dialog', { name: '글쓰기' })).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: /제목/ })).toHaveValue('쓰던 제목');
    expect(location()).toBe('/landlord/community/posts/new');
  });
});

describe('앱(isApp)은 전체 화면 쓰기 페이지 그대로', () => {
  const appPage = <CommunityPage isApp onNavigate={vi.fn()} />;

  it.each([
    ['/community/posts/new', '글쓰기'],
    ['/community/posts/post-1/edit', '글 수정'],
    ['/community/polls/new', '투표 만들기'],
  ])('%s → 팝업 없이 폼 화면(%s)', async (path, title) => {
    renderAt(path, appPage);
    expect(await screen.findByRole('heading', { name: title }, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '게시글 목록' })).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: '등록 전 확인' })).not.toBeInTheDocument();
  });

  it('앱 글쓰기 · 투표 만들기 여러 줄 칸은 앱의 다른 여러 줄 칸과 같은 바탕(흰 바탕 · 막히면 회색), 웹 팝업 포커스 고리는 없다', async () => {
    renderAt('/community/posts/new', appPage);
    const body = await screen.findByRole('textbox', { name: /내용/ }, FIRST_RENDER);
    expect(body).toHaveClass('bg-surface', 'disabled:bg-surface-2', 'focus:border-accent');
    expect(body).not.toHaveClass('focus:ring-1');
    cleanup();
    renderAt('/community/polls/new', appPage);
    const description = await screen.findByRole('textbox', { name: /설명/ }, FIRST_RENDER);
    expect(description).toHaveClass('bg-surface', 'disabled:bg-surface-2', 'focus:border-accent');
    expect(description).not.toHaveClass('focus:ring-1');
  });
});
