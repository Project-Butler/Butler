import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunityPage } from '../../src/landlord/web/pages/CommunityPage';

// 커뮤니티 웹 배치 — 다른 웹 목록 화면과 같은 틀(머리 한 줄 · 전체 폭 · 칩 · 두 칸 상세 / 폼)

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
  commentCount: 1,
  isMine: false,
  createdAt: '2026-11-04T01:00:00.000Z',
  canWrite: true,
  writeBlockedReason: null,
  locked: false,
  body: '본문',
  updatedAt: '2026-11-04T01:00:00.000Z',
  comments: [{ id: 'c-1', body: '댓글', authorNickname: null, authorLabel: '잠실한빛아파트 101동 임대인', isMine: false, createdAt: '2026-11-04T02:00:00.000Z' }],
};
const listPage = (items, meta = {}) => ({
  data: items,
  meta: { page: 1, size: 20, total: items.length, hasNext: false, region: REGION, canWrite: true, writeBlockedReason: null, ...meta },
});

const renderAt = (path) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/landlord${path}`]}>
        <Routes>
          <Route path="/landlord/community/*" element={<CommunityPage onNavigate={vi.fn()} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
};
const FIRST_RENDER = { timeout: 3000 };
const frame = () => screen.getByTestId('community-frame');

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  api.getMyBuildings.mockResolvedValue([building(), SECOND]);
  api.getCommunityProfile.mockResolvedValue({ nickname: '삼전동 부자', nextChangeAt: null, previewLabel: '잠실한빛아파트 103동 임대인' });
  api.getCommunityPostList.mockResolvedValue(listPage([POST], { total: 12 }));
  api.getCommunityPollList.mockResolvedValue(listPage([]));
  api.getCommunityNewsList.mockResolvedValue(listPage([], { sidoFallback: false }));
  api.getCommunityPost.mockResolvedValue(POST);
});

describe('머리 한 줄', () => {
  it('큰 제목 · 주소 · 범위 줄 없이 첫 줄에 건물 드롭다운(이름 + 법정동) · 탭 · 닉네임, 틀은 전체 폭', async () => {
    renderAt('/community/board');
    const switcher = await screen.findByRole('button', { name: /건물 바꾸기/ }, FIRST_RENDER);
    expect(switcher).toHaveTextContent('잠실한빛아파트잠실동');
    const row = switcher.closest('.border-b');
    expect(within(row).getByRole('navigation', { name: '커뮤니티 메뉴' })).toBeInTheDocument();
    expect(await within(row).findByRole('button', { name: '닉네임 삼전동 부자 바꾸기' })).toHaveTextContent('삼전동 부자');
    // 제목은 읽기 프로그램용으로만
    expect(screen.getByRole('heading', { level: 1, name: '잠실한빛아파트' })).toHaveClass('sr-only');
    // 제목이 틀의 첫 자식이면 space-y 간격이 머리 줄을 아래로 민다 — 머리 줄이 틀의 첫 자식
    expect(frame().firstElementChild).toBe(row);
    expect(screen.queryByText('서울특별시 송파구 잠실동')).not.toBeInTheDocument();
    expect(screen.queryByText('잠실동 임대인')).not.toBeInTheDocument();
    expect(frame()).toHaveClass('w-full');
    expect(frame()).not.toHaveClass('max-w-6xl');
  });

  it('인증을 마쳤으면 "인증 완료" 배지를 숨기고, 미인증 · 만료일 때만 보인다', async () => {
    renderAt('/community/board');
    await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(within(frame()).queryByText('인증 완료')).not.toBeInTheDocument();
  });

  it('미인증 건물이면 머리 줄에 "미인증"', async () => {
    api.getMyBuildings.mockResolvedValue([building({ verificationStatus: 'UNVERIFIED', verifyPropertyId: 'p-9' })]);
    api.getCommunityPostList.mockResolvedValue(listPage([], { canWrite: false, writeBlockedReason: 'UNVERIFIED' }));
    renderAt('/community/board');
    const row = (await screen.findByRole('navigation', { name: '커뮤니티 메뉴' }, FIRST_RENDER)).parentElement;
    expect(await within(row).findByText('미인증')).toBeInTheDocument();
  });

  it('건물이 하나면 드롭다운 대신 이름 + 법정동 글자', async () => {
    api.getMyBuildings.mockResolvedValue([building()]);
    renderAt('/community/board');
    await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(screen.queryByRole('button', { name: /건물 바꾸기/ })).not.toBeInTheDocument();
    const row = screen.getByRole('navigation', { name: '커뮤니티 메뉴' }).parentElement;
    expect(within(row).getByText('잠실한빛아파트', { selector: ':not(h1)' })).toBeInTheDocument();
  });
});

describe('보유 건물 목록 실패', () => {
  it('안내 옆 [다시 시도] — 누르면 건물 목록만 다시 받아 화면이 열린다', async () => {
    api.getMyBuildings.mockRejectedValueOnce(new Error('network'));
    renderAt('/community/board');
    const alert = await screen.findByRole('alert', {}, FIRST_RENDER);
    const retry = within(alert).getByRole('button', { name: '다시 시도' });
    expect(retry).toHaveClass('h-11');
    await userEvent.click(retry);
    expect(await screen.findByTestId('community-frame')).toBeInTheDocument();
    expect(api.getMyBuildings).toHaveBeenCalledTimes(2);
  });
});

describe('게시판 목록', () => {
  it('머리 줄은 "{법정동} 게시글 n건" + 칸 이름, 분류는 칩이 아니라 글자, 날짜는 슬래시', async () => {
    renderAt('/community/board');
    const row = await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    const head = screen.getByTestId('post-list-head');
    expect(head).toHaveTextContent('잠실동 게시글12건작성자작성일');
    expect(head).not.toHaveClass('bg-surface-2');
    const category = within(row).getByText('자유');
    expect(category).not.toHaveClass('rounded-chip');
    expect(within(row).getByText('11/04')).toBeInTheDocument();
  });

  it('줄 선은 틀 폭 그대로 li 위에, 칠 · 포커스는 안쪽 버튼(양옆 8px 넓게 · 둥글게 — 하우스 로그 줄과 같은 값), "더 보기"는 위 선 + 44px 보조 버튼', async () => {
    api.getCommunityPostList.mockResolvedValue(listPage([POST], { total: 30, hasNext: true }));
    renderAt('/community/board');
    const row = await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(screen.getByTestId('post-list-head')).not.toHaveClass('border-b');
    expect(row.parentElement.tagName).toBe('LI');
    expect(row.parentElement).toHaveClass('border-t', 'border-line');
    expect(row).not.toHaveClass('border-t');
    expect(row).toHaveClass('-mx-2', 'w-[calc(100%+1rem)]', 'rounded-btn', 'px-2', 'outline-none', 'hover:bg-surface-2', 'focus-visible:bg-surface-2');
    const more = screen.getByRole('button', { name: '더 보기' });
    expect(more).toHaveClass('h-11');
    expect(more.parentElement).toHaveClass('border-t', 'border-line', 'pt-4');
  });

  it('[글쓰기]는 하우스 로그 [기록 추가]와 같은 44px 주 버튼', async () => {
    renderAt('/community/board');
    await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(screen.getByRole('button', { name: '글쓰기' })).toHaveClass('h-11');
  });

  it('분류를 하나 고르면 줄마다 같은 분류 글자가 반복되지 않게 분류 칸을 숨기고, 전체면 보인다', async () => {
    renderAt('/community/board?category=FREE');
    const row = await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER);
    expect(within(row).queryByText('자유')).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('group', { name: '게시판 분류' })).getByRole('button', { name: '전체' }));
    expect(within(screen.getByRole('button', { name: new RegExp(POST.title) })).getByText('자유')).toBeInTheDocument();
  });

  it('0건이어도 머리 줄("{법정동} 게시글 0건" + 칸 이름)을 남긴다', async () => {
    api.getCommunityPostList.mockResolvedValue(listPage([]));
    renderAt('/community/board');
    expect(await screen.findByText('아직 글이 없어요', {}, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.getByTestId('post-list-head')).toHaveTextContent('잠실동 게시글0건작성자작성일');
  });

  it('필터(분류 · 내 글) 결과가 0건이면 하우스 로그처럼 "조건에 맞는 글이 없어요"', async () => {
    api.getCommunityPostList.mockResolvedValue(listPage([]));
    renderAt('/community/board?mine=true');
    expect(await screen.findByText('조건에 맞는 글이 없어요', {}, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.queryByText('아직 글이 없어요')).not.toBeInTheDocument();
  });
});

describe('투표 목록', () => {
  it('진행중 · 마감은 칩(눌림 버튼), 빈 상태는 카드 없는 아이콘 + 글자, 면책 문구는 목록 아래', async () => {
    renderAt('/community/polls');
    const status = await screen.findByRole('group', { name: '투표 상태' }, FIRST_RENDER);
    expect(within(status).getByRole('button', { name: '진행중' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(status).queryByRole('radio')).not.toBeInTheDocument();
    const empty = await screen.findByText('진행 중인 투표가 없어요');
    expect(empty.closest('.bg-surface-2')).toBeNull();
    const disclaimer = screen.getByText('투표 결과는 커뮤니티 의견이며 관리규약상 의결이 아닙니다.');
    expect(empty.compareDocumentPosition(disclaimer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('카드 그리드 대신 게시판 같은 표: 머리 줄 "진행 중인 투표 n건 │ 참여 · 내 참여 · 마감", 줄은 범위 · 제목 · N명 · 참여 상태 · D-day', async () => {
    const poll = { id: 'poll-1', scope: 'COMPLEX', title: '주차 규칙', closesAt: '2099-01-01T00:00:00.000Z', isClosed: false, voteCount: 12, hasVoted: true };
    api.getCommunityPollList.mockResolvedValue(listPage([poll], { total: 7, hasNext: true }));
    renderAt('/community/polls');
    const row = await screen.findByRole('button', { name: /주차 규칙/ }, FIRST_RENDER);
    expect(screen.getByRole('region', { name: '투표 목록' }).closest('.bg-surface-2')).toBeNull();
    const head = screen.getByTestId('poll-list-head');
    expect(head).toHaveTextContent('진행 중인 투표7건참여내 참여마감');
    expect(row.parentElement).toHaveClass('border-t', 'border-line');
    expect(row).toHaveClass('-mx-2', 'rounded-btn', 'hover:bg-surface-2', 'focus-visible:bg-surface-2');
    expect(row).toHaveTextContent(/^우리 단지주차 규칙12명참여함D-\d+$/);
    expect(within(row).getByText('우리 단지')).not.toHaveClass('rounded-chip');
    const more = screen.getByRole('button', { name: '더 보기' });
    expect(more).toHaveClass('h-11');
    expect(more.parentElement).toHaveClass('border-t', 'border-line', 'pt-4');
  });

  it('범위 필터 결과가 0건이면 "조건에 맞는 투표가 없어요", 머리 줄은 남긴다', async () => {
    renderAt('/community/polls?scope=COMPLEX');
    expect(await screen.findByText('조건에 맞는 투표가 없어요', {}, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.getByTestId('poll-list-head')).toHaveTextContent('진행 중인 투표0건참여내 참여마감');
  });

  it('[투표 만들기]는 하우스 로그 [기록 추가]와 같은 44px 주 버튼', async () => {
    renderAt('/community/polls');
    expect(await screen.findByText('진행 중인 투표가 없어요', {}, FIRST_RENDER)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '투표 만들기' })).toHaveClass('h-11');
  });
});

describe('글 주소 — 왼쪽 게시판 목록 · 오른쪽 글 상세 패널', () => {
  it('패널(회색 면 · sticky)에 제목 · 분류 · 작성자 · 작성일(슬래시) · 본문 · 신고, 왼쪽은 표 그대로 · "목록으로" 없음', async () => {
    renderAt('/community/posts/post-1');
    const panel = await screen.findByRole('complementary', { name: '글 상세' }, FIRST_RENDER);
    expect(panel).toHaveClass('bg-surface-2', 'rounded-card', 'sticky', 'top-6');
    expect(panel.parentElement).toHaveClass('grid', 'lg:grid-cols-home', 'items-start');
    expect(await within(panel).findByRole('heading', { name: POST.title })).toBeInTheDocument();
    expect(within(panel).getByText('자유')).toBeInTheDocument();
    expect(within(panel).getByText('송파 집주인')).toBeInTheDocument();
    expect(within(panel).getByText('2026/11/04 10:00')).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: '신고' })).toHaveClass('min-h-11');
    expect(screen.getByRole('region', { name: '게시글 목록' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '목록으로' })).not.toBeInTheDocument();
  });
});

describe('뉴스 — 왼쪽 목록 · 오른쪽 패널', () => {
  const article = (key, scope) => ({
    id: key,
    scope,
    title: `${key} 기사`,
    url: `https://news.example/${key}`,
    publisher: '한빛일보',
    publishedAt: '2026-11-04T01:00:00.000Z',
  });
  const newsPage = (items, meta = {}) =>
    listPage(items, { region: { ...REGION, sigunguName: '송파구', sidoLabel: '서울' }, sidoFallback: false, ...meta });

  it('왼쪽은 카드 없는 "우리 지역 송파구 n건 │ 출처 · 날짜" 목록, 오른쪽은 회색 패널 "전국 정책", 더 보기는 위 선 + 44px', async () => {
    api.getCommunityNewsList.mockImplementation(async ({ scope }) =>
      scope === 'SIGUNGU' ? newsPage([article('구1', 'SIGUNGU')], { total: 24, hasNext: true }) : newsPage([article('정책1', 'NATIONWIDE')], { total: 1 }),
    );
    renderAt('/community/news');
    const local = await screen.findByRole('region', { name: '우리 지역' }, FIRST_RENDER);
    await within(local).findByText('구1 기사');
    expect(local.closest('.bg-surface-2')).toBeNull();
    expect(local.parentElement).toHaveClass('lg:grid-cols-home');
    expect(within(local).getByTestId('news-list-head')).toHaveTextContent('우리 지역송파구24건출처날짜');
    const row = within(local).getByRole('link', { name: /구1 기사/ });
    expect(row).toHaveTextContent('한빛일보');
    // 날짜는 다른 웹 목록과 같은 월/일
    expect(row).toHaveTextContent('11/04');
    expect(row).not.toHaveTextContent('2026/11/04');
    const more = within(local).getByRole('button', { name: '더 보기' });
    expect(more).toHaveClass('h-11');
    expect(more.parentElement).toHaveClass('border-t', 'border-line', 'pt-4');

    const nationwide = screen.getByRole('region', { name: '전국 정책' });
    expect(nationwide).toHaveClass('bg-surface-2');
    expect(await within(nationwide).findByText('정책1 기사')).toBeInTheDocument();
    expect(within(nationwide).getByRole('link', { name: /정책1 기사/ })).toHaveTextContent('11/04');
    expect(within(nationwide).getByRole('link', { name: /정책1 기사/ })).not.toHaveTextContent('2026/11/04');
  });
});

describe('투표 상세 오른쪽 패널', () => {
  const POLL = {
    id: 'poll-1',
    scope: 'REGION',
    complexId: null,
    complexName: null,
    region: REGION,
    title: '분리수거장 위치 변경 의견',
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
      { id: 'opt-1', label: '가', position: 1 },
      { id: 'opt-2', label: '나', position: 2 },
    ],
    createdAt: '2026-11-04T01:00:00.000Z',
  };

  it('내 투표 · 참여 0이면 패널 맨 아래 "투표 삭제" 글자 버튼 → 패널 안 확인 줄([취소]면 닫힌다)', async () => {
    api.getCommunityPoll.mockResolvedValue(POLL);
    renderAt('/community/polls/poll-1');
    const remove = await screen.findByRole('button', { name: '투표 삭제' }, FIRST_RENDER);
    const panel = remove.closest('.bg-surface-2');
    expect(panel).not.toBeNull();
    expect(panel).toHaveTextContent('임대인만 참여할 수 있는 투표입니다.');
    await userEvent.click(remove);
    const question = within(panel).getByText('이 투표를 삭제할까요? 삭제하면 되돌릴 수 없어요.');
    expect(question.parentElement).toHaveClass('rounded-input', 'bg-surface');
    expect(within(panel).getByRole('button', { name: '삭제' })).toHaveClass('h-11');
    await userEvent.click(within(panel).getByRole('button', { name: '취소' }));
    expect(within(panel).queryByText('이 투표를 삭제할까요? 삭제하면 되돌릴 수 없어요.')).not.toBeInTheDocument();
    expect(api.deleteCommunityPoll).not.toHaveBeenCalled();
  });

  it('[투표하기]는 패널 폭 전체 44px 주 버튼', async () => {
    api.getCommunityPoll.mockResolvedValue({ ...POLL, isMine: false });
    renderAt('/community/polls/poll-1');
    expect(await screen.findByRole('button', { name: '투표하기' }, FIRST_RENDER)).toHaveClass('h-11', 'w-full');
  });

  it('마감된 투표 주소로 들어오면 목록 상태 칩도 "마감", 그 줄이 고른 줄', async () => {
    const closed = { ...POLL, isClosed: true, closesAt: '2026-11-01T14:59:00.000Z', voteCount: 3 };
    api.getCommunityPoll.mockResolvedValue(closed);
    api.getCommunityPollList.mockImplementation(({ status }) =>
      Promise.resolve(listPage(status === 'CLOSED' ? [{ id: closed.id, scope: closed.scope, complexId: null, title: closed.title, closesAt: closed.closesAt, isClosed: true, voteCount: 3, hasVoted: false }] : [])),
    );
    renderAt('/community/polls/poll-1');
    const row = await screen.findByRole('button', { name: new RegExp(closed.title) }, FIRST_RENDER);
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(within(screen.getByRole('group', { name: '투표 상태' })).getByRole('button', { name: '마감' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('참여자가 있으면 [삭제]가 없다', async () => {
    api.getCommunityPoll.mockResolvedValue({ ...POLL, voteCount: 1 });
    renderAt('/community/polls/poll-1');
    await screen.findByText('임대인만 참여할 수 있는 투표입니다.', { exact: false }, FIRST_RENDER);
    expect(screen.queryByRole('button', { name: '투표 삭제' })).not.toBeInTheDocument();
  });
});

describe('글쓰기 · 투표 만들기 팝업', () => {
  it('글쓰기: 목록 위 폼 팝업, 폼 위 "등록 전 확인" 안내, 아래 [취소] [등록]', async () => {
    renderAt('/community/posts/new');
    const dialog = await screen.findByRole('dialog', { name: '글쓰기' }, FIRST_RENDER);
    const guide = within(dialog).getByRole('complementary', { name: '등록 전 확인' });
    expect(within(guide).getByText('잠실동 임대인 게시판에 올라가 같은 동네 다른 단지 임대인도 봅니다.')).toBeInTheDocument();
    expect(guide).toHaveClass('bg-surface-2');
    expect(within(dialog).getByRole('textbox', { name: /제목/ })).toBeInTheDocument();
    const cancel = within(dialog).getByRole('button', { name: '취소' });
    const submit = within(dialog).getByRole('button', { name: '등록' });
    expect(cancel.nextElementSibling).toBe(submit);
    expect(submit).toHaveClass('h-12', 'min-w-32');
    expect(submit).toHaveAttribute('form', dialog.querySelector('form').id);
    expect(await screen.findByRole('button', { name: new RegExp(POST.title) })).toBeInTheDocument();
  });

  it('투표 만들기: 팝업 안내에 참여 규칙 · 면책 문구', async () => {
    renderAt('/community/polls/new');
    const dialog = await screen.findByRole('dialog', { name: '투표 만들기' }, FIRST_RENDER);
    const guide = within(dialog).getByRole('complementary', { name: '등록 전 확인' });
    expect(within(guide).getByText('마감 전에는 결과가 보이지 않습니다.')).toBeInTheDocument();
    expect(within(guide).getByText('투표 결과는 커뮤니티 의견이며 관리규약상 의결이 아닙니다.')).toBeInTheDocument();
  });
});

// 범위는 등록 뒤 바꿀 수 없어 기본값 없이 직접 고른다(앱도 같은 폼 · 같은 시작) — 두 칩이 다 꺼진 채 시작해도 고장처럼 보이지 않게
describe('투표 만들기 범위 칩 — 고르지 않은 채로 시작', () => {
  const scopeGroup = () => screen.findByRole('radiogroup', { name: '투표 범위' }, FIRST_RENDER);
  const hint = () => scopeGroup().then((group) => group.nextElementSibling);

  it('처음에는 둘 다 꺼져 있고, 라벨에 필수 * · 칸 아래 "둘 중 하나를 골라 주세요."', async () => {
    renderAt('/community/polls/new');
    const group = await scopeGroup();
    expect(within(group).getAllByRole('radio').map((chip) => chip.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    expect(group).toHaveAttribute('aria-required', 'true');
    expect(group.previousElementSibling).toHaveTextContent('범위*');
    expect(await hint()).toHaveTextContent('둘 중 하나를 골라 주세요. 등록한 뒤에는 범위를 바꿀 수 없습니다.');
    expect(await hint()).toHaveClass('text-ink-3');
  });

  it('고르면 "둘 중 하나를…" 대신 그 범위의 참여 안내', async () => {
    renderAt('/community/polls/new');
    await userEvent.click(within(await scopeGroup()).getByRole('radio', { name: '우리 단지' }));
    expect(await hint()).toHaveTextContent('잠실한빛아파트 임대인만 참여합니다. 등록한 뒤에는 범위를 바꿀 수 없습니다.');
    expect(await hint()).not.toHaveTextContent('둘 중 하나');
  });

  it('범위를 고르지 않으면 [등록]이 비활성(하우스 로그 [기록 저장]처럼) — 고르면 활성', async () => {
    renderAt('/community/polls/new');
    await scopeGroup();
    await userEvent.type(screen.getByRole('textbox', { name: /제목/ }), '주차 규칙');
    await userEvent.type(screen.getByRole('textbox', { name: '선택지 1' }), '찬성');
    await userEvent.type(screen.getByRole('textbox', { name: '선택지 2' }), '반대');
    expect(screen.getByRole('button', { name: '등록' })).toBeDisabled();
    expect(api.postCommunityPoll).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('radio', { name: '우리 단지' }));
    expect(screen.getByRole('button', { name: '등록' })).toBeEnabled();
  });
});

// 유지보수 요청 목록과 같게, 필터를 바꿔 고른 글이 목록에서 사라져도 패널은 닫기(X)를 누를 때까지 그대로다
describe('필터를 바꿔 고른 줄이 목록에서 사라져도 오른쪽 패널은 그대로', () => {
  const OPEN_POLL = {
    id: 'poll-open',
    scope: 'REGION',
    complexId: null,
    complexName: null,
    region: REGION,
    title: '분리수거장 위치 변경 의견',
    description: null,
    authorNickname: '송파 집주인',
    authorLabel: '잠실서강아파트 201동 임대인',
    isMine: false,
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
      { id: 'opt-1', label: '가', position: 1 },
      { id: 'opt-2', label: '나', position: 2 },
    ],
    createdAt: '2026-11-04T01:00:00.000Z',
  };
  const pollRow = (poll) => ({ id: poll.id, scope: poll.scope, complexId: poll.complexId, title: poll.title, closesAt: poll.closesAt, isClosed: poll.isClosed, voteCount: poll.voteCount, hasVoted: poll.hasVoted });
  const CLOSED_ROW = { id: 'poll-closed', scope: 'COMPLEX', complexId: 'complex-1', title: '주차 규칙', closesAt: '2026-11-01T14:59:00.000Z', isClosed: true, voteCount: 3, hasVoted: false };

  it('투표: 상태 칩 "마감" · 범위 칩 "우리 단지"로 바꿔 고른 투표가 목록에서 빠져도 패널은 남고, 닫기(X)를 눌러야 닫힌다', async () => {
    api.getCommunityPoll.mockResolvedValue(OPEN_POLL);
    api.getCommunityPollList.mockImplementation(({ status, scope }) => {
      if (status === 'CLOSED') return Promise.resolve(listPage([CLOSED_ROW]));
      return Promise.resolve(listPage(scope === 'COMPLEX' ? [] : [pollRow(OPEN_POLL)]));
    });
    renderAt('/community/polls');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(OPEN_POLL.title) }, FIRST_RENDER));
    const panel = await screen.findByRole('complementary', { name: '투표 상세' });
    expect(await within(panel).findByRole('heading', { name: OPEN_POLL.title })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '투표 상태' })).getByRole('button', { name: '마감' }));
    expect(await screen.findByRole('button', { name: /주차 규칙/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(OPEN_POLL.title) })).not.toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: '투표 상세' })).getByRole('heading', { name: OPEN_POLL.title })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '투표 상태' })).getByRole('button', { name: '진행중' }));
    await userEvent.click(within(screen.getByRole('group', { name: '투표 범위' })).getByRole('button', { name: '우리 단지' }));
    expect(await screen.findByText('조건에 맞는 투표가 없어요')).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: '투표 상세' })).getByRole('heading', { name: OPEN_POLL.title })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '투표 상세 닫기' }));
    expect(screen.queryByRole('heading', { name: OPEN_POLL.title })).not.toBeInTheDocument();
  });

  it('게시판: 분류 칩 · 내 글 토글로 고른 글이 목록에서 빠져도 패널은 남는다', async () => {
    api.getCommunityPostList.mockImplementation(({ category, mine }) => Promise.resolve(listPage(category || mine ? [] : [POST])));
    renderAt('/community/board');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(POST.title) }, FIRST_RENDER));
    const panel = await screen.findByRole('complementary', { name: '글 상세' });
    expect(await within(panel).findByRole('heading', { name: POST.title })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '게시판 분류' })).getByRole('button', { name: '시세·거래' }));
    expect(await screen.findByText('조건에 맞는 글이 없어요')).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: '글 상세' })).getByRole('heading', { name: POST.title })).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('group', { name: '게시판 분류' })).getByRole('button', { name: '전체' }));
    expect(await screen.findByRole('button', { name: new RegExp(POST.title) })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: '내 글 보기' }));
    expect(await screen.findByText('조건에 맞는 글이 없어요')).toBeInTheDocument();
    expect(within(screen.getByRole('complementary', { name: '글 상세' })).getByRole('heading', { name: POST.title })).toBeInTheDocument();
  });
});
