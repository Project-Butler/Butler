// 임차인 앱 대화(#305): 위 막대 말풍선 → 대화 목록 → 대화(수리 요청 카드 · 제목 링크 · 읽기 전용).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IMMUTABLE_NOTICE, READ_ONLY_NOTICE } from '../../src/shared/threads/threadRules';
import { THREADS_PATH, threadPath } from '../../src/tenant/routes';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getContract: vi.fn(),
  getDocumentList: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getTicketList: vi.fn(),
  getTicket: vi.fn(),
  getNotificationUnreadCount: vi.fn(),
  getThreadList: vi.fn(),
  getThread: vi.fn(),
  getThreadMessageList: vi.fn(),
  postThreadMessage: vi.fn(),
  postThreadRead: vi.fn(),
  getUploadRules: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { TenantRoutes } = await import('../../src/tenant/TenantRoutes');

const USER = { id: 'tenant-1', name: '이세입', email: 'tenant@butler.test', role: 'TENANT' };
const LANDLORD = { id: 'landlord-1', name: '김주인', role: 'LANDLORD' };
const page = (data) => ({ data, meta: { page: 1, size: 100, total: data.length, hasNext: false } });
const msg = (id, overrides = {}) => ({ id, body: `본문 ${id}`, sender: { id: LANDLORD.id }, attachments: [], isHidden: false, sentAt: '2026-11-26T05:20:00.000Z', ...overrides });
const thread = (id, overrides = {}) => ({
  id,
  contextType: 'CONTRACT',
  contextId: `c-${id}`,
  title: `101동 301호 계약 ${id}`,
  participants: [LANDLORD, { id: USER.id, name: USER.name, role: 'TENANT' }],
  lastMessage: msg(`last-${id}`),
  unreadCount: 0,
  isReadOnly: false,
  createdAt: '2026-11-20T00:00:00.000Z',
  ...overrides,
});
const card = (id, status) =>
  msg(id, { kind: 'TICKET_EVENT', body: `카드 ${id}`, sender: { id: USER.id }, ticket: { id: 'k1', title: '보일러 누수', status } });

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;
const where = () => screen.getByTestId('location').textContent;

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/tenant/*" element={<TenantRoutes user={USER} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.getContractList.mockResolvedValue({ data: [], meta: {} });
  api.getContract.mockReturnValue(new Promise(() => {}));
  api.getTicket.mockReturnValue(new Promise(() => {}));
  api.getDocumentList.mockResolvedValue({ data: [], meta: {} });
  api.getTicketList.mockResolvedValue({ data: [], meta: { total: 0 } });
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
  api.getThreadList.mockResolvedValue(page([thread('a', { unreadCount: 2 }), thread('old', { isReadOnly: true, title: '지난 계약' }), thread('b', { unreadCount: 1 })]));
  api.getThread.mockImplementation(async (id) => thread(id));
  api.getThreadMessageList.mockResolvedValue({ data: [card('c2', 'IN_PROGRESS'), msg('m1', { body: '언제 오세요?', sender: { id: USER.id } }), card('c1', 'OPEN')], meta: { nextCursor: null, hasNext: false } });
  api.postThreadRead.mockResolvedValue({});
  api.getUploadRules.mockRejectedValue(new Error('규칙 없음'));
  api.postThreadMessage.mockImplementation(async (_id, body) => msg('sent', { body: body.body, sender: { id: USER.id }, sentAt: '2026-11-26T05:30:00.000Z' }));
});

describe('위 막대 말풍선', () => {
  it('종 옆 말풍선에 안 읽은 대화 수, 누르면 대화 목록', async () => {
    renderAt('/tenant/home');
    await userEvent.click(await screen.findByRole('button', { name: '대화, 안 읽은 대화 2개' }));
    expect(where()).toBe(THREADS_PATH);
  });
});

describe('대화 목록', () => {
  it('상대(임대인) 이름 · 제목, 끝난 대화는 맨 아래, 누르면 그 대화', async () => {
    renderAt(THREADS_PATH);
    const list = await screen.findByRole('list', { name: '대화 목록' });
    const rows = within(list).getAllByRole('button');
    expect(rows[0]).toHaveAccessibleName(/^김주인 · 101동 301호 계약 a/);
    expect(rows[1]).toHaveAccessibleName(/^김주인 · 101동 301호 계약 b/);
    expect(rows[2]).toHaveAccessibleName(/^김주인 · 지난 계약.*지난 대화/);
    await userEvent.click(rows[0]);
    expect(where()).toBe(threadPath('a'));
  });

  it('대화가 없으면 안내', async () => {
    api.getThreadList.mockResolvedValue(page([]));
    renderAt(THREADS_PATH);
    expect(await screen.findByText(/아직 대화가 없어요\./)).toHaveTextContent('수리 요청을 보내면 임대인과의 대화방에 진행 상황이 남아요.');
  });
});

describe('대화 화면', () => {
  it('위 막대는 임대인 이름과 계약 제목, 수리 요청 카드와 말풍선, 들어오면 읽음 처리', async () => {
    renderAt(threadPath('a'));
    expect(await screen.findByRole('heading', { name: '김주인 임대인' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '수리 처리 중: 보일러 누수' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '수리 요청 접수: 보일러 누수' })).toBeInTheDocument();
    expect(screen.getByText('언제 오세요?').closest('li').className).toMatch(/items-end/);
    // 메시지 API는 최신 것부터 준다 — 마지막 메시지는 c2
    await waitFor(() => expect(api.postThreadRead).toHaveBeenCalledWith('a', 'c2'));
  });

  it('수정·삭제 안내는 회색 상자 없이 가운데 작은 글자(#339, 앱 회색 바탕 위라 상자가 안 보임)', async () => {
    renderAt(threadPath('a'));
    const notice = await screen.findByText(IMMUTABLE_NOTICE);
    expect(notice.className).toMatch(/\btext-center\b/);
    expect(notice.className).not.toMatch(/bg-surface-2/);
  });

  it('카드의 [요청 상세 보기]는 임차인 요청 상세로 간다', async () => {
    renderAt(threadPath('a'));
    const [firstCardButton] = await screen.findAllByRole('button', { name: '요청 상세 보기' });
    await userEvent.click(firstCardButton);
    expect(where()).toBe('/tenant/tickets/k1');
  });

  it('제목 줄을 누르면 그 계약서', async () => {
    renderAt(threadPath('a'));
    await userEvent.click(await screen.findByRole('button', { name: /101동 301호 계약 a/ }));
    expect(where()).toBe('/tenant/contracts/c-a');
  });

  it('글을 보내면 { body } 로 보내고 말풍선이 붙는다', async () => {
    renderAt(threadPath('a'));
    const input = await screen.findByLabelText('메시지');
    await userEvent.type(input, '내일 괜찮아요');
    await userEvent.click(screen.getByRole('button', { name: '보내기' }));
    expect(api.postThreadMessage).toHaveBeenCalledWith('a', { body: '내일 괜찮아요' });
    expect(await screen.findByText('내일 괜찮아요')).toBeInTheDocument();
  });

  it('끝난 대화는 입력칸 대신 잠금 안내', async () => {
    api.getThread.mockImplementation(async (id) => thread(id, { isReadOnly: true }));
    renderAt(threadPath('old'));
    expect(await screen.findByRole('heading', { name: '김주인 임대인' })).toBeInTheDocument();
    expect(screen.queryByLabelText('메시지')).not.toBeInTheDocument();
    expect(screen.getByText(READ_ONLY_NOTICE)).toBeInTheDocument();
  });
});
