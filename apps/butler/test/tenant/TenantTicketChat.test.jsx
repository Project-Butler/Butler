// 임차인 요청 상세 [임대인과 대화하기](#320): 계약 대화방을 열고 대화 화면으로 간다.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { threadPath, ticketPath } from '../../src/tenant/routes';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getTicket: vi.fn(),
  patchTicket: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  postThread: vi.fn(),
  getThreadList: vi.fn(async () => ({ data: [], meta: {} })),
  getThread: vi.fn(),
  getThreadMessageList: vi.fn(),
  postThreadRead: vi.fn(),
  getUploadRules: vi.fn(),
  getNotificationUnreadCount: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { TenantRoutes } = await import('../../src/tenant/TenantRoutes');

const USER = { id: 'tenant-1', name: '이세입', email: 'tenant@butler.test', role: 'TENANT' };
const HOME = { id: 'p-1', displayName: '버틀러 단지 101동 1001호' };
// 테스트마다 다른 요청 id를 써서 useLoad 캐시가 섞이지 않게 한다.
let seq = 0;
const ticket = (overrides = {}) => ({
  id: `tk-chat-${(seq += 1)}`,
  propertyId: HOME.id,
  property: HOME,
  contractId: 'c-1',
  category: 'REPAIR',
  room: 'KITCHEN',
  title: '싱크대 아래 물이 새요',
  description: '문을 열면 바닥이 젖어 있어요.',
  status: 'OPEN',
  resolutionNote: null,
  cost: null,
  attachments: [],
  isReadOnly: false,
  closedAt: null,
  createdAt: '2026-11-24T01:12:00Z',
  updatedAt: '2026-11-24T01:12:00Z',
  ...overrides,
});

const LocationProbe = () => <output data-testid="location">{useLocation().pathname}</output>;
const where = () => screen.getByTestId('location').textContent;

const renderDetail = (data) => {
  api.getTicket.mockResolvedValue(data);
  render(
    <MemoryRouter initialEntries={[ticketPath(data.id)]}>
      <Routes>
        <Route path="/tenant/*" element={<TenantRoutes user={USER} onLogout={vi.fn()} onUnauthorized={vi.fn()} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  Element.prototype.scrollIntoView = vi.fn();
  api.getNotificationUnreadCount.mockResolvedValue({ count: 0 });
  api.getThread.mockReturnValue(new Promise(() => {}));
  api.getThreadMessageList.mockReturnValue(new Promise(() => {}));
});

describe('요청 상세 [임대인과 대화하기]', () => {
  it('누르면 그 계약 대화방을 열고 대화 화면으로 간다', async () => {
    api.postThread.mockResolvedValue({ id: 'th-1' });
    renderDetail(ticket());
    await userEvent.click(await screen.findByRole('button', { name: '임대인과 대화하기' }));
    expect(api.postThread).toHaveBeenCalledWith({ contextType: 'CONTRACT', contextId: 'c-1' });
    // 대화방 열기(POST)가 끝난 뒤에 옮기므로 기다린다.
    await waitFor(() => expect(where()).toBe(threadPath('th-1')));
  });

  it.each(['IN_PROGRESS', 'DONE', 'CANCELED'])('접수 상태가 아니어도(%s) 버튼이 있다 — [수정]·[요청 취소]는 접수 상태에만', async (status) => {
    renderDetail(ticket({ status, isReadOnly: true }));
    expect(await screen.findByRole('button', { name: '임대인과 대화하기' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '요청 취소' })).not.toBeInTheDocument();
  });

  it('계약이 없는 요청은 버튼이 없다', async () => {
    renderDetail(ticket({ contractId: null }));
    expect(await screen.findByText('문을 열면 바닥이 젖어 있어요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '임대인과 대화하기' })).not.toBeInTheDocument();
  });

  it('열지 못하면 서버 안내를 보여 주고 화면은 그대로', async () => {
    api.postThread.mockRejectedValue({ response: { status: 422, data: { error: { code: 'THREAD_CONTEXT_NOT_SUPPORTED', message: '대화를 열 수 없는 계약이에요.' } } } });
    const data = ticket();
    renderDetail(data);
    await userEvent.click(await screen.findByRole('button', { name: '임대인과 대화하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('대화를 열 수 없는 계약이에요.');
    expect(where()).toBe(ticketPath(data.id));
  });
});
