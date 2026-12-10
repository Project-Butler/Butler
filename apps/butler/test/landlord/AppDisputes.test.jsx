// 임대인 앱 임대차 분쟁(3팀). 실패 조건: 앱에서 /disputes 가 '준비 중'으로 감 · 웹 제목 줄(PageHeader)이 상단 바와 겹쳐 제목이 둘 ·
// 상단 바 제목이 화면과 다름 · 사례 상세의 AI 버튼이 화면에 고정돼 따라다님 · AI 상담에 하단 탭이 남아 입력창과 겹침 · AI 상담 제목이 둘이거나 입력창이 대화를 따라 떠다님 · 주소로 바로 들어온 화면에서 뒤로 가기가 앱 밖으로 나감.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  getDisputeReferenceList: vi.fn(),
  getDisputeReference: vi.fn(),
  getDisputeRelatedReferences: vi.fn(),
  getDisputeFaqList: vi.fn(),
  getDisputeChatList: vi.fn(),
  getDisputeChat: vi.fn(),
  postDisputeChat: vi.fn(),
  postDisputeChatMessage: vi.fn(),
  deleteDisputeChat: vi.fn(),
  // 위 막대 말풍선(안 읽은 대화 수, docs/19 A0)
  getThreadList: vi.fn(async () => ({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } })),
  getNotificationUnreadCount: vi.fn(),
}));

vi.mock('@butler/api-client', () => ({
  ...api,
  queryKey: {
    DISPUTE_REFERENCES: 'dispute_references',
    DISPUTE_REFERENCE_DETAIL: 'dispute_reference',
    DISPUTE_REFERENCE_RELATED: 'dispute_reference_related',
    DISPUTE_FAQS: 'dispute_faqs',
    DISPUTE_CHATS: 'dispute_chats',
    DISPUTE_CHAT_DETAIL: 'dispute_chat',
    THREADS: 'threads',
  },
}));

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '최앱주', role: 'LANDLORD' };

const CASE_DETAIL = {
  id: 'ref-case',
  type: 'CASE',
  propertyKind: 'HOUSING',
  category: 'DAMAGES',
  title: '퇴거 후 벽지·장판 손상, 원상복구 비용은 어디까지?',
  summary: '통상 사용에 따른 마모는 임차인 부담이 아니라는 판단이 많았어요',
  keywords: ['원상복구'],
  sourceTitle: '2025 주택·상가건물 임대차분쟁 조정사례집 (한국부동산원)',
  sourcePage: 88,
  content: '[사실관계] 6년 거주 후 퇴거.\n[쟁점] 통상 손모와 과실 손상의 구분',
  outcome: '과실 손상 부분만 감가 후 일부 인정',
  caseNumber: null,
  relatedLaws: ['민법 제654조'],
};

const LocationProbe = () => {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
};
const where = () => screen.getByTestId('location').textContent;

const renderAt = (entry) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/landlord/*" element={<LandlordAppRoutes user={USER} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );

const topBarTitle = () => screen.getByRole('heading', { level: 1 });
const tabBar = () => screen.queryByRole('navigation', { name: '하단 메뉴' });

beforeEach(() => {
  vi.clearAllMocks();
  // 펼친 단계·스크롤 위치는 sessionStorage에 기억되므로 테스트마다 비운다(useDisputeScroll).
  sessionStorage.clear();
  api.getDisputeReferenceList.mockResolvedValue({
    data: [],
    meta: { page: 1, size: 20, total: 0, hasNext: false, countsByType: { CASE: 0, PRECEDENT: 0, GUIDELINE: 0 }, countsByCategory: {} },
  });
  api.getDisputeFaqList.mockResolvedValue([]);
  api.getDisputeReference.mockResolvedValue(CASE_DETAIL);
  api.getDisputeRelatedReferences.mockResolvedValue([]);
  api.getDisputeChatList.mockResolvedValue({ data: [], meta: { page: 1, size: 50, total: 0, hasNext: false } });
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
});

describe('앱 분쟁 화면 틀', () => {
  it('첫 화면은 다른 탭 첫 화면처럼 홈형 상단 바(검색·알림·내 계정, 뒤로 가기 없음) + 하단 탭이고, 제목은 본문에 하나', async () => {
    renderAt('/landlord/disputes');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(topBarTitle()).toHaveTextContent('임대차 분쟁 센터');
    expect(screen.queryByRole('button', { name: '뒤로 가기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '통합 검색' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '내 계정' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: '알림' })).toBeInTheDocument();
    expect(tabBar()).toBeInTheDocument();
    expect(screen.queryByText('준비 중인 화면')).not.toBeInTheDocument();
  });

  it.each([
    ['/landlord/disputes/search', '자료 찾기'],
    ['/landlord/disputes/topics/deposit', '보증금 반환'],
  ])('%s 의 상단 바 제목은 %s', (entry, title) => {
    renderAt(entry);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(topBarTitle()).toHaveTextContent(title);
    expect(tabBar()).toBeInTheDocument();
  });

  it('사례 상세는 [AI로 내 상황에 적용해 보기]를 고정하지 않고 맨 아래에 둔다', async () => {
    renderAt('/landlord/disputes/references/ref-case');
    expect(topBarTitle()).toHaveTextContent('사례 상세');
    const button = await screen.findByRole('button', { name: /AI로 내 상황에 적용해 보기/ });
    expect(button.closest('.sticky, .fixed')).toBeNull();
    expect(tabBar()).toBeInTheDocument();
  });

  it('AI 상담은 하단 탭 없는 앱 틀로 열리고, 제목은 상단 바 하나 · 입력창은 화면 아래에 붙는다', () => {
    renderAt('/landlord/disputes/chat');
    expect(screen.getByRole('heading', { level: 1, name: 'AI 상담' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'AI 분쟁 상담' })).not.toBeInTheDocument();
    expect(screen.queryByText('AI 도움 · 법률 자문 아님')).not.toBeInTheDocument();
    expect(screen.getByText(/법률 자문이 아니에요/)).toBeInTheDocument();
    expect(screen.getByLabelText('상담 질문').closest('.sticky')).not.toBeNull();
    expect(tabBar()).not.toBeInTheDocument();
  });
});

describe('앱 입구·이동(#215)', () => {
  it('하단 탭은 홈 · 커뮤니티 · 내 자산(가운데) · 분쟁 센터 · 내 정보 순서다', () => {
    renderAt('/landlord/disputes');
    const labels = within(tabBar()).getAllByRole('button').map((button) => button.textContent);
    expect(labels).toEqual(['홈', '커뮤니티', '내 자산', '분쟁 센터', '내 정보']);
  });

  it.each(['/landlord/disputes', '/landlord/disputes/search', '/landlord/disputes/topics/deposit'])('%s 에서는 [분쟁 센터] 탭이 켜진다', (entry) => {
    renderAt(entry);
    expect(within(tabBar()).getByRole('button', { name: '분쟁 센터' })).toHaveAttribute('aria-current', 'page');
    expect(within(tabBar()).getByRole('button', { name: '홈' })).not.toHaveAttribute('aria-current');
  });

  it('다른 화면에서 [분쟁 센터] 탭을 누르면 임대차 분쟁 센터로 간다', async () => {
    renderAt('/landlord/disputes/search');
    await userEvent.click(within(tabBar()).getByRole('button', { name: '분쟁 센터' }));
    expect(where()).toBe('/landlord/disputes');
  });

  it('자료 찾기의 결과 탭 줄은 상단 바(h-14)만큼 띄워 스크롤한다', () => {
    renderAt('/landlord/disputes/search');
    expect(screen.getByRole('group', { name: '결과 종류' }).closest('.scroll-mt-16')).not.toBeNull();
  });

  it('자료 찾기: 질문이 먼저 오면 질문 카드는 그대로 두고, 그 아래 사례·판례 카드 자리에만 뼈대를 남긴다', async () => {
    const FAQ = {
      key: 'restore-normal-wear',
      category: 'DAMAGES',
      question: '세입자가 나가면서 벽에 못 자국이 많아요. 도배비를 보증금에서 빼도 되나요?',
      answer: '통상의 손모는 특약이 없으면 임차인이 원상회복할 의무가 없어요.',
      references: [],
    };
    api.getDisputeFaqList.mockResolvedValue([FAQ]);
    let resolveList;
    api.getDisputeReferenceList.mockReturnValue(new Promise((resolve) => { resolveList = resolve; }));
    renderAt('/landlord/disputes/search?q=%EB%8F%84%EB%B0%B0%EB%B9%84');

    // 질문 카드가 오면 질문 뼈대는 사라지고, 사례·판례 뼈대는 질문 카드 아래에 있다(위에 있으면 목록이 올 때 질문이 위로 올라간다)
    const question = await screen.findByText(FAQ.question);
    expect(screen.queryByText('질문을 찾는 중…')).not.toBeInTheDocument();
    const placeholder = screen.getByText('사례·판례를 찾는 중…');
    expect(question.compareDocumentPosition(placeholder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    resolveList({
      data: [{ ...CASE_DETAIL }],
      meta: { page: 1, size: 5, total: 1, hasNext: false, countsByType: { CASE: 1, PRECEDENT: 0, GUIDELINE: 0 }, countsByCategory: {} },
    });
    expect(await screen.findByRole('button', { name: new RegExp(CASE_DETAIL.title.slice(0, 10)) })).toBeInTheDocument();
    expect(screen.queryByText('사례·판례를 찾는 중…')).not.toBeInTheDocument();
  });

  it('사례 상세의 [AI로 내 상황에 적용해 보기]는 AI 상담 입력창에 질문을 채우고, 기록 state 는 비운다', async () => {
    renderAt('/landlord/disputes/references/ref-case');
    await userEvent.click(await screen.findByRole('button', { name: /AI로 내 상황에 적용해 보기/ }));
    expect(where()).toBe('/landlord/disputes/chat');
    expect(screen.getByLabelText('상담 질문')).toHaveValue(
      '"퇴거 후 벽지·장판 손상, 원상복구 비용은 어디까지?" 사례가 제 상황에도 해당하는지 알고 싶어요.\n제 상황: ',
    );
    expect(api.postDisputeChat).not.toHaveBeenCalled();
  });
});

// 첫 화면(/landlord/disputes)은 탭 첫 화면이라 뒤로 가기가 없다(위 '앱 분쟁 화면 틀').
describe('주소로 바로 들어왔을 때 뒤로 가기', () => {
  it.each([
    ['/landlord/disputes/search', '/landlord/disputes'],
    ['/landlord/disputes/references/ref-case', '/landlord/disputes'],
    ['/landlord/disputes/chat', '/landlord/disputes'],
  ])('%s → %s', async (entry, expected) => {
    renderAt(entry);
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(where()).toBe(expected);
  });
});

// 앱 상황 안내는 한 화면에 모든 단계를 펼치면 너무 길어서 '해결 단계'를 접어 둔다. 실패 조건: 처음부터 단계 내용이 펼쳐짐 · 눌러도 안 펼쳐짐.
describe('앱 상황 안내 해결 단계', () => {
  it('처음엔 단계 줄만 보이고, 단계를 누르면 그 자리에서 펼친다', async () => {
    renderAt('/landlord/disputes/topics/deposit');
    const steps = screen.getByRole('region', { name: '해결 단계' });
    const first = within(steps).getByRole('button', { name: /지금 상황 확인/ });
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: '먼저 확인하세요' })).not.toBeInTheDocument();
    await userEvent.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('region', { name: '먼저 확인하세요' })).toBeInTheDocument();
    expect(where()).toBe('/landlord/disputes/topics/deposit');
  });

  it('펼친 단계 맨 아래 [접기]로도 접는다', async () => {
    renderAt('/landlord/disputes/topics/deposit');
    const first = within(screen.getByRole('region', { name: '해결 단계' })).getByRole('button', { name: /지금 상황 확인/ });
    await userEvent.click(first);
    await userEvent.click(screen.getByRole('button', { name: '지금 상황 확인 접기' }));
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: '먼저 확인하세요' })).not.toBeInTheDocument();
  });
});
