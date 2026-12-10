import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

// 웹 게시판 · 투표: 상세는 목록 오른쪽 패널(하우스 로그 · 유지보수와 같은 두 칸).
// 줄을 고르면 주소는 그대로, 글 · 투표 주소로 들어오면 목록 + 그 항목이 열린 패널. 앱(isApp)은 상세 화면.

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

const JAMSIL = { legalDongCode: '1171010100', dongName: '잠실동', fullName: '서울특별시 송파구 잠실동' };
const UDONG = { legalDongCode: '2635010500', dongName: '우동', fullName: '부산광역시 해운대구 우동' };
const building = (complexId, name, region) => ({
  complexId,
  name,
  legalDongCode: region.legalDongCode,
  regionName: region.fullName,
  unitCount: 2,
  unitAreas: [84.97],
  memberCount: 3,
  verificationStatus: 'VERIFIED',
  verifyPropertyId: null,
});
const BUILDINGS = [building('complex-1', '잠실한빛아파트', JAMSIL), building('complex-2', '해운대서강아파트', UDONG)];

const POST = {
  id: 'post-1',
  legalDongCode: JAMSIL.legalDongCode,
  category: 'FREE',
  title: '관리비 고지서 항목 문의',
  authorNickname: '송파 집주인',
  authorLabel: '잠실서강아파트 201동 임대인',
  commentCount: 1,
  isMine: false,
  createdAt: '2026-11-04T01:00:00.000Z',
  canWrite: true,
  writeBlockedReason: null,
  locked: false,
  body: '이번 달 고지서에 처음 보는 항목이 있어요',
  updatedAt: '2026-11-04T01:00:00.000Z',
  comments: [{ id: 'c-1', body: '저희도 있었어요', authorNickname: '삼전동 부자', authorLabel: '잠실한빛아파트 103동 임대인', isMine: true, createdAt: '2026-11-04T02:00:00.000Z' }],
};
const MY_POST = { ...POST, id: 'post-2', title: '내가 쓴 글', isMine: true, commentCount: 0, comments: [], body: '내 글 본문' };
const POLL = {
  id: 'poll-1',
  scope: 'REGION',
  complexId: null,
  complexName: null,
  region: JAMSIL,
  title: '분리수거장 위치 변경 의견',
  description: '정문 쪽이 낫다는 의견이 있어요',
  authorNickname: '송파 집주인',
  authorLabel: '잠실서강아파트 201동 임대인',
  isMine: false,
  closesAt: '2099-01-01T14:59:00.000Z',
  isClosed: false,
  voteCount: 2,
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
    { id: 'opt-1', label: '지금 위치 유지', position: 1 },
    { id: 'opt-2', label: '정문 쪽으로 이동', position: 2 },
  ],
  createdAt: '2026-11-04T01:00:00.000Z',
};
const listPage = (items, region = JAMSIL) => ({
  data: items,
  meta: { page: 1, size: 20, total: items.length, hasNext: false, region, canWrite: true, writeBlockedReason: null },
});
const postRow = (post) => ({ ...post, body: undefined, comments: undefined });
const pollRow = ({ id, scope, title, closesAt, isClosed, voteCount, hasVoted }) => ({ id, scope, complexId: null, title, closesAt, isClosed, voteCount, hasVoted });

let navigate;
const NavigateHandle = () => {
  navigate = useNavigate();
  return null;
};
const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{pathname + search}</output>;
};
const location = () => screen.getByTestId('location').textContent;

const renderAt = (path, page = <CommunityPage onNavigate={vi.fn()} />) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/landlord${path}`]}>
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
const postPanel = () => screen.getByRole('complementary', { name: '글 상세' });
const pollPanel = () => screen.getByRole('complementary', { name: '투표 상세' });
const switchBuilding = async (name) => {
  await userEvent.click(screen.getByRole('button', { name: /건물 바꾸기/ }));
  await userEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(name) }));
};

let scrollTo;
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  api.getMyBuildings.mockResolvedValue(BUILDINGS);
  api.getCommunityProfile.mockResolvedValue({ nickname: '삼전동 부자', nextChangeAt: null, previewLabel: '잠실한빛아파트 103동 임대인' });
  api.getCommunityPostList.mockImplementation(async ({ legalDongCode }) =>
    legalDongCode === UDONG.legalDongCode ? listPage([], UDONG) : listPage([postRow(POST), postRow(MY_POST)]),
  );
  api.getCommunityPollList.mockImplementation(async ({ legalDongCode }) =>
    legalDongCode === UDONG.legalDongCode ? listPage([], UDONG) : listPage([pollRow(POLL)]),
  );
  api.getCommunityPost.mockImplementation(async (postId) => (postId === MY_POST.id ? MY_POST : POST));
  api.getCommunityPoll.mockResolvedValue(POLL);
});
afterEach(() => {
  scrollTo.mockRestore();
  vi.restoreAllMocks();
});

describe('게시판 — 목록 오른쪽 글 상세 패널', () => {
  it('목록만이면 패널은 "글을 고르세요" 빈 상태(회색 패널, 두 칸 grid-cols-home)', async () => {
    renderAt('/community/board');
    await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    const panel = postPanel();
    expect(panel).toHaveClass('sticky', 'top-6', 'self-start', 'rounded-card', 'bg-surface-2');
    expect(panel.parentElement).toHaveClass('grid', 'items-start', 'gap-7', 'lg:grid-cols-home');
    expect(within(panel).getByText('글을 고르세요')).toBeInTheDocument();
    expect(within(panel).getByText('목록에서 글을 누르면 본문·댓글을 여기서 봐요.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: '글 상세 닫기' })).not.toBeInTheDocument();
    // 도구 줄은 두 칸 위 전체 폭
    expect(panel.parentElement.contains(screen.getByRole('button', { name: '글쓰기' }))).toBe(false);
  });

  it('줄을 누르면 패널이 열리고 주소는 그대로, 고른 줄은 aria-current + 회색 면', async () => {
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER));
    expect(await within(postPanel()).findByRole('heading', { name: POST.title })).toBeInTheDocument();
    expect(within(postPanel()).getByText(POST.body)).toBeInTheDocument();
    expect(location()).toBe('/landlord/community/board');

    const first = screen.getByRole('button', { name: new RegExp(POST.title) });
    const second = screen.getByRole('button', { name: new RegExp(MY_POST.title) });
    expect(first).toHaveAttribute('aria-current', 'true');
    expect(first).toHaveClass('bg-surface-2');
    expect(second).not.toHaveAttribute('aria-current');
    expect(second).toHaveClass('hover:bg-surface-2');
    expect(second).not.toHaveClass('bg-surface-2');

    // 다른 줄을 고르면 그 글로 바뀐다(주소는 그대로)
    await userEvent.click(second);
    expect(await within(postPanel()).findByText(MY_POST.body)).toBeInTheDocument();
    expect(within(postPanel()).queryByText(POST.body)).not.toBeInTheDocument();
    expect(location()).toBe('/landlord/community/board');
  });

  it('닫기 X 를 누르면 패널이 빈 상태로(주소는 그대로)', async () => {
    renderAt('/community/posts/post-1');
    await within(await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER)).findByRole('heading', { name: POST.title });
    await userEvent.click(within(postPanel()).getByRole('button', { name: '글 상세 닫기' }));
    expect(within(postPanel()).getByText('글을 고르세요')).toBeInTheDocument();
    expect(location()).toBe('/landlord/community/posts/post-1');
  });

  it('글 주소로 바로 들어오면 목록 + 그 글이 열린 패널 — 지금 필터(분류)에 없는 글이어도 패널은 그 글', async () => {
    api.getCommunityPostList.mockResolvedValue(listPage([]));
    renderAt('/community/posts/post-1?category=MARKET');
    const panel = await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER);
    expect(await within(panel).findByRole('heading', { name: POST.title })).toBeInTheDocument();
    expect(screen.getByText('조건에 맞는 글이 없어요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '목록으로' })).not.toBeInTheDocument();
  });

  it('남의 글: 정보 줄(분류 · 작성자 · 작성일 · 댓글) · 본문 · 댓글 목록 · 댓글 등록 · 내 댓글 삭제 · 신고', async () => {
    api.postCommunityComment.mockResolvedValue({ id: 'c-2' });
    api.deleteCommunityComment.mockResolvedValue(null);
    renderAt('/community/posts/post-1');
    const panel = await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER);
    await within(panel).findByText(POST.body);
    expect(within(panel).getByText('자유')).toBeInTheDocument();
    expect(within(panel).getByText('송파 집주인')).toBeInTheDocument();
    expect(within(panel).getByText('2026/11/04 10:00')).toBeInTheDocument();
    expect(within(panel).getByText('1개')).toBeInTheDocument();

    const comments = within(panel).getByRole('region', { name: /댓글/ });
    expect(within(comments).getByText('저희도 있었어요')).toBeInTheDocument();
    await userEvent.type(within(comments).getByRole('textbox', { name: '댓글' }), '저도 궁금해요');
    await userEvent.click(within(comments).getByRole('button', { name: '등록' }));
    await waitFor(() => expect(api.postCommunityComment).toHaveBeenCalledTimes(1));
    expect(api.postCommunityComment.mock.calls[0][0]).toEqual({ postId: 'post-1', complexId: 'complex-1', body: '저도 궁금해요' });

    // 댓글 삭제도 브라우저 확인창 대신 그 댓글 아래 확인 줄 — [취소]면 그대로, [삭제]면 지운다
    await userEvent.click(within(comments).getByRole('button', { name: '삭제' }));
    const confirmRow = within(comments).getByText('이 댓글을 삭제할까요? 삭제하면 되돌릴 수 없어요.').parentElement;
    await userEvent.click(within(confirmRow).getByRole('button', { name: '취소' }));
    expect(within(comments).queryByText('이 댓글을 삭제할까요? 삭제하면 되돌릴 수 없어요.')).not.toBeInTheDocument();
    expect(api.deleteCommunityComment).not.toHaveBeenCalled();
    await userEvent.click(within(comments).getByRole('button', { name: '삭제' }));
    await userEvent.click(within(within(comments).getByText('이 댓글을 삭제할까요? 삭제하면 되돌릴 수 없어요.').parentElement).getByRole('button', { name: '삭제' }));
    await waitFor(() => expect(api.deleteCommunityComment).toHaveBeenCalledTimes(1));
    expect(window.confirm).not.toHaveBeenCalled();

    // 남의 글은 수정 · 삭제 대신 신고(패널 맨 아래 글자 버튼)
    const report = within(panel).getByRole('button', { name: '신고' });
    expect(report).toHaveClass('mx-auto', 'min-h-11');
    expect(within(panel).queryByRole('button', { name: '수정' })).not.toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: '글 삭제' })).not.toBeInTheDocument();
    await userEvent.click(report);
    expect(screen.getByRole('dialog', { name: '신고' })).toBeInTheDocument();
  });

  it('내 글: [수정]은 목록 위 수정 팝업(뒤 패널도 그 글), 닫으면 목록 + 그 글', async () => {
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(MY_POST.title) }, FIRST_RENDER));
    const panel = postPanel();
    await within(panel).findByText(MY_POST.body);
    expect(within(panel).queryByRole('button', { name: '신고' })).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: '수정' }));
    expect(location()).toBe('/landlord/community/posts/post-2/edit');
    expect(await screen.findByRole('dialog', { name: '글 수정' })).toBeInTheDocument();
    expect(within(postPanel()).getByText(MY_POST.body)).toBeInTheDocument();

    act(() => navigate(-1));
    expect(location()).toBe('/landlord/community/board');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(postPanel()).getByText(MY_POST.body)).toBeInTheDocument();
  });

  it('내 글: 패널 폭 [수정] · 글 삭제는 패널 안 확인 줄, 지우면 패널이 닫히고 목록을 다시 받는다 — 글 주소로 들어왔으면 목록 주소로 바뀐다', async () => {
    api.deleteCommunityPost.mockResolvedValue(null);
    renderAt('/community/posts/post-2');
    const panel = await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER);
    await within(panel).findByText(MY_POST.body);
    expect(within(panel).getByRole('button', { name: '수정' })).toHaveClass('h-11', 'w-full');
    await userEvent.click(within(panel).getByRole('button', { name: '글 삭제' }));
    // 브라우저 확인창 대신 패널 안 확인 줄 — [취소]면 그대로, [삭제]면 지운다
    expect(within(panel).getByText('이 글을 삭제할까요? 삭제하면 되돌릴 수 없어요.')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: '취소' }));
    expect(api.deleteCommunityPost).not.toHaveBeenCalled();
    await userEvent.click(within(panel).getByRole('button', { name: '글 삭제' }));
    await userEvent.click(within(panel).getByRole('button', { name: '삭제' }));
    expect(window.confirm).not.toHaveBeenCalled();

    await waitFor(() => expect(location()).toBe('/landlord/community/board'));
    expect(api.deleteCommunityPost.mock.calls[0][0]).toBe('post-2');
    expect(within(postPanel()).getByText('글을 고르세요')).toBeInTheDocument();
    await waitFor(() => expect(api.getCommunityPostList).toHaveBeenCalledTimes(2));
  });

  it('건물을 바꾸면 열린 글이 닫히고 글 주소는 목록 주소로 바뀐다(맨 위로도 올린다)', async () => {
    renderAt('/community/posts/post-1');
    await within(await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER)).findByText(POST.body);
    scrollTo.mockClear();
    await switchBuilding('해운대서강아파트');

    await waitFor(() => expect(location()).toBe('/landlord/community/board'));
    expect(within(postPanel()).getByText('글을 고르세요')).toBeInTheDocument();
    expect(screen.queryByText(POST.body)).not.toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('목록에서 고른 채(주소 /board) 건물을 바꿔도 패널이 닫힌다', async () => {
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER));
    await within(postPanel()).findByText(POST.body);
    await switchBuilding('해운대서강아파트');

    expect(await screen.findByText('아직 글이 없어요')).toBeInTheDocument();
    expect(within(postPanel()).getByText('글을 고르세요')).toBeInTheDocument();
    expect(location()).toBe('/landlord/community/board');
  });
});

describe('투표 — 목록 오른쪽 투표 상세 패널', () => {
  it('목록만이면 "투표를 고르세요", 줄을 누르면 패널이 열리고 주소는 그대로', async () => {
    renderAt('/community/polls');
    await screen.findByRole('button', { name: new RegExp(POLL.title) }, FIRST_RENDER);
    expect(within(pollPanel()).getByText('투표를 고르세요')).toBeInTheDocument();
    expect(within(pollPanel()).getByText('목록에서 투표를 누르면 선택지·결과를 여기서 봐요.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: new RegExp(POLL.title) }));
    const panel = pollPanel();
    expect(await within(panel).findByRole('heading', { name: POLL.title })).toBeInTheDocument();
    expect(location()).toBe('/landlord/community/polls');
    expect(screen.getByRole('button', { name: new RegExp(POLL.title) })).toHaveAttribute('aria-current', 'true');
  });

  it('범위 · 설명 · D-day · 마감 · 참여 수 · 선택지 · [투표하기] · 면책 문구, 참여자가 있으면 [삭제] 없음', async () => {
    api.postCommunityVote.mockResolvedValue({ pollId: 'poll-1' });
    renderAt('/community/polls/poll-1');
    const panel = await screen.findByRole('complementary', { name: '투표 상세' }, FIRST_RENDER);
    await within(panel).findByRole('heading', { name: POLL.title });
    expect(within(panel).getByText('잠실동')).toBeInTheDocument();
    expect(within(panel).getByText(POLL.description)).toBeInTheDocument();
    expect(within(panel).getByText(/^D-\d+$/)).toBeInTheDocument();
    expect(within(panel).getByText('2099/01/01 23:59')).toBeInTheDocument();
    expect(within(panel).getByText('잠실동 임대인만 참여할 수 있는 투표입니다.')).toBeInTheDocument();
    expect(within(panel).getByText('투표 결과는 커뮤니티 의견이며 관리규약상 의결이 아닙니다.')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: '투표 삭제' })).not.toBeInTheDocument();

    const vote = within(panel).getByRole('button', { name: '투표하기' });
    expect(vote).toBeDisabled();
    await userEvent.click(within(panel).getByRole('radio', { name: '정문 쪽으로 이동' }));
    await userEvent.click(vote);
    await waitFor(() => expect(api.postCommunityVote).toHaveBeenCalledTimes(1));
    expect(api.postCommunityVote.mock.calls[0][0]).toEqual({ pollId: 'poll-1', optionId: 'opt-2' });
  });

  it('마감된 투표는 결과(표 수 · 비율)와 "마감된 투표입니다"', async () => {
    api.getCommunityPoll.mockResolvedValue({
      ...POLL,
      isClosed: true,
      canVote: false,
      weightTotal: 2,
      options: [
        { ...POLL.options[0], voteCount: 2, weightTotal: 2, percent: 100 },
        { ...POLL.options[1], voteCount: 0, weightTotal: 0, percent: 0 },
      ],
    });
    renderAt('/community/polls/poll-1');
    const panel = await screen.findByRole('complementary', { name: '투표 상세' }, FIRST_RENDER);
    expect(await within(panel).findByRole('list', { name: '투표 결과' })).toBeInTheDocument();
    expect(within(panel).getByText('마감된 투표입니다')).toBeInTheDocument();
    expect(within(panel).queryByRole('button', { name: '투표하기' })).not.toBeInTheDocument();
  });

  it('내 투표 · 참여 0: 투표 삭제는 패널 안 확인 줄, 지우면 패널이 닫히고 목록 주소로', async () => {
    api.getCommunityPoll.mockResolvedValue({ ...POLL, isMine: true, voteCount: 0 });
    api.deleteCommunityPoll.mockResolvedValue(null);
    renderAt('/community/polls/poll-1');
    const panel = await screen.findByRole('complementary', { name: '투표 상세' }, FIRST_RENDER);
    await userEvent.click(await within(panel).findByRole('button', { name: '투표 삭제' }));
    expect(within(panel).getByText('이 투표를 삭제할까요? 삭제하면 되돌릴 수 없어요.')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: '삭제' }));
    expect(window.confirm).not.toHaveBeenCalled();

    await waitFor(() => expect(location()).toBe('/landlord/community/polls'));
    expect(api.deleteCommunityPoll.mock.calls[0][0]).toBe('poll-1');
    expect(within(pollPanel()).getByText('투표를 고르세요')).toBeInTheDocument();
  });

  it('투표를 연 채 건물을 바꾸면 앞 동네 투표가 남지 않는다 — 패널 닫힘 · 목록 주소', async () => {
    renderAt('/community/polls/poll-1');
    await within(await screen.findByRole('complementary', { name: '투표 상세' }, FIRST_RENDER)).findByRole('heading', { name: POLL.title });
    await switchBuilding('해운대서강아파트');

    await waitFor(() => expect(location()).toBe('/landlord/community/polls'));
    expect(await screen.findByText('진행 중인 투표가 없어요')).toBeInTheDocument();
    expect(within(pollPanel()).getByText('투표를 고르세요')).toBeInTheDocument();
    expect(screen.queryByText(POLL.title)).not.toBeInTheDocument();
  });
});

describe('앱(isApp)은 지금 라우팅 그대로 — 글 · 투표 주소는 앱 상세 화면', () => {
  const AppBoard = ({ building }) => <p>앱 게시판 {building.name}</p>;
  const AppPolls = () => <p>앱 투표 목록</p>;
  const AppPostDetail = ({ postId }) => <p>앱 글 상세 {postId}</p>;
  const AppPollDetail = () => {
    const { pollId } = useParams();
    return <p>앱 투표 상세 {pollId}</p>;
  };
  const appPage = (
    <CommunityPage isApp onNavigate={vi.fn()} pages={{ board: AppBoard, polls: AppPolls, postDetail: AppPostDetail, pollDetail: AppPollDetail }} />
  );

  it.each([
    ['/community/board', '앱 게시판 잠실한빛아파트'],
    ['/community/posts/post-1', '앱 글 상세 post-1'],
    ['/community/polls', '앱 투표 목록'],
    ['/community/polls/poll-1', '앱 투표 상세 poll-1'],
  ])('%s → %s', async (path, text) => {
    renderAt(path, appPage);
    expect(await screen.findByText(text, {}, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: /상세/ })).not.toBeInTheDocument();
  });

  it('앱은 목록 → 상세 주소 이동에 맨 위로 올린다(웹만 같은 묶음 안에서 둔다)', async () => {
    renderAt('/community/board', appPage);
    await screen.findByText('앱 게시판 잠실한빛아파트', {}, FIRST_RENDER);
    scrollTo.mockClear();
    act(() => navigate('/landlord/community/posts/post-1'));
    await screen.findByText('앱 글 상세 post-1');
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
