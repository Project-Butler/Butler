// 임대인 웹 위 막대 경로(breadcrumb)의 커뮤니티 화면 이름.
// 실패 조건: 커뮤니티 하위 주소가 [커뮤니티 › 화면 이름]으로 나오지 않음 · 커뮤니티 주소끼리 묶음이 갈라짐(탭 이동 때 화면을 다시 만듦) ·
// 첫 화면(/community) · 건물 고르기가 '커뮤니티'만이 아님 · 커뮤니티 밖 화면의 key · 묶음 · 경로 표시가 바뀜.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolvePageGroup, resolveViewKey, ROUTE_TABLE } from '../../src/landlord/web/routes';

// 서버 호출은 끝나지 않는 요청으로 둔다(화면은 불러오는 중 상태로 남고 위 막대만 본다).
vi.mock('@butler/api-client', async (importOriginal) => {
  const actual = await importOriginal();
  const pending = () => new Promise(() => {});
  return Object.fromEntries(
    Object.entries(actual).map(([name, value]) => [name, typeof value === 'function' && name !== 'axiosInstance' ? vi.fn(pending) : value]),
  );
});
vi.mock('../../src/landlord/web/pages/CommunityPage', () => ({ CommunityPage: () => <div>커뮤니티 화면</div> }));
vi.mock('../../src/landlord/web/pages/ManagementLogListPage', () => ({ ManagementLogListPage: () => <div>하우스 로그 화면</div> }));

const { LandlordWebRoutes } = await import('../../src/landlord/web/LandlordWebRoutes');

// 화면 설정(시스템 테마)이 matchMedia 를 본다. jsdom 에는 없어 밝은 테마로 둔다.
beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const COMMUNITY_VIEWS = [
  ['/landlord/community/briefing', 'communityBriefing'],
  ['/landlord/community/news', 'communityNews'],
  ['/landlord/community/market', 'communityMarket'],
  ['/landlord/community/board', 'communityBoard'],
  ['/landlord/community/polls', 'communityPolls'],
  ['/landlord/community/posts/new', 'communityPostRegister'],
  ['/landlord/community/posts/post-1/edit', 'communityPostEdit'],
  ['/landlord/community/posts/post-1', 'communityPostDetail'],
  ['/landlord/community/polls/new', 'communityPollRegister'],
  ['/landlord/community/polls/poll-1', 'communityPollDetail'],
];

// 커뮤니티 밖 화면: [경로 표의 key, 그 주소, 묶음]. 경로 표 순서 그대로다.
const OTHER_VIEWS = [
  ['home', '/home', 'home'],
  ['buildingList', '/buildings', 'buildingList'],
  ['properties', '/properties', 'properties'],
  ['propertyRegister', '/properties/new', 'propertyRegister'],
  ['propertyDetail', '/properties/x', 'property:x'],
  ['propertyVerify', '/properties/x/verify', 'property:x'],
  ['contracts', '/contracts', 'contracts'],
  ['contractRegister', '/contracts/new', 'contractRegister'],
  ['contractEdit', '/contracts/x/edit', 'contractEdit'],
  ['contractInvite', '/contracts/x/invite', 'contractInvite'],
  ['contractDetail', '/contracts/x', 'contractDetail'],
  ['logs', '/logs', 'logs'],
  ['logRegister', '/logs/new', 'logs'],
  ['logEdit', '/logs/x/edit', 'logs'],
  ['logDetail', '/logs/x', 'logs'],
  ['propertyLogRegister', '/properties/x/logs/new', 'property:x'],
  ['documents', '/documents', 'documents'],
  ['tickets', '/tickets', 'tickets'],
  ['ticketRegister', '/tickets/new', 'tickets'],
  ['ticketDetail', '/tickets/x', 'tickets'],
  ['threads', '/threads', 'threads'],
  ['thread', '/threads/x', 'thread'],
  ['setup', '/setup', 'setup'],
  ['schedules', '/schedules', 'schedules'],
  ['search', '/search', 'search'],
  ['settings', '/settings', 'settings'],
  ['disputes', '/disputes', 'disputes'],
  ['disputeChat', '/disputes/chat', 'disputeChat'],
  ['disputeSearch', '/disputes/search', 'disputes'],
  ['disputeTopic', '/disputes/topics/x', 'disputes'],
  ['disputeReference', '/disputes/references/x', 'disputes'],
];

describe('커뮤니티 경로 key · 묶음', () => {
  it('커뮤니티 하위 주소 10개는 각자의 key 이고 묶음은 모두 community', () => {
    for (const [pathname, key] of COMMUNITY_VIEWS) {
      expect(resolveViewKey(pathname), pathname).toBe(key);
      expect(resolvePageGroup(pathname), pathname).toBe('community');
    }
  });

  it('첫 화면 · 건물 고르기는 community', () => {
    for (const pathname of ['/landlord/community', '/landlord/community/buildings']) {
      expect(resolveViewKey(pathname), pathname).toBe('community');
      expect(resolvePageGroup(pathname), pathname).toBe('community');
    }
  });

  it('커뮤니티 밖 화면의 경로 표 · key · 묶음은 그대로다', () => {
    const otherTable = ROUTE_TABLE.filter((route) => !route.key.startsWith('community'));
    expect(otherTable.map((route) => route.key)).toEqual(OTHER_VIEWS.map(([key]) => key));
    for (const [key, path, group] of OTHER_VIEWS) {
      expect(resolveViewKey(`/landlord${path}`), path).toBe(key);
      expect(resolvePageGroup(`/landlord${path}`), path).toBe(group);
    }
  });
});

const renderAt = (pathname) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[pathname]}>
        <LandlordWebRoutes user={{ id: 'l-1', name: '김임대' }} verifiedLegalDongCodes={[]} onRefreshMe={vi.fn()} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

// 첫 이름은 사이드바에서 선택된 메뉴 이름이다(커뮤니티 하위 화면도 사이드바는 커뮤니티).
// 위 막대 경로 = 마지막 이름이 굵은 span 묶음. 그 이름에서 바깥 칸을 찾아 이름들을 읽는다.
const readBreadcrumb = async (lastLabel) => {
  const last = await screen.findByText(lastLabel, { selector: 'header span.font-bold' });
  return [...last.closest('header > div').children].map((crumb) => crumb.textContent);
};

describe('위 막대 경로(breadcrumb)', () => {
  it.each([
    ['/landlord/community/board', ['커뮤니티', '게시판']],
    ['/landlord/community/news', ['커뮤니티', '뉴스']],
    ['/landlord/community/market', ['커뮤니티', '시세']],
    ['/landlord/community/polls', ['커뮤니티', '투표']],
    ['/landlord/community/posts/new', ['커뮤니티', '글쓰기']],
    ['/landlord/community/posts/post-1/edit', ['커뮤니티', '글 수정']],
    ['/landlord/community/posts/post-1', ['커뮤니티', '글 상세']],
    ['/landlord/community/polls/new', ['커뮤니티', '투표 만들기']],
    ['/landlord/community/polls/poll-1', ['커뮤니티', '투표 상세']],
    ['/landlord/community/briefing', ['커뮤니티', '브리핑']],
    ['/landlord/community/buildings', ['커뮤니티']],
    ['/landlord/logs', ['하우스 로그', '기록 목록']],
  ])('%s → %j', async (pathname, expected) => {
    renderAt(pathname);
    expect(await readBreadcrumb(expected.at(-1))).toEqual(expected);
  });
});
