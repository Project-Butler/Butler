// 임대인 앱 수리 요청: 완료 시트(완료한 날·로그 제목·사진·영수증)와 등록의 생긴 날(#352).
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getTicket: vi.fn(),
  patchTicket: vi.fn(),
  postTicket: vi.fn(),
  getPropertyList: vi.fn(),
  getUploadRules: vi.fn(),
  postDocument: vi.fn(),
  deleteDocument: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getThreadList: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const upload = vi.hoisted(() => ({ uploadFile: vi.fn() }));
vi.mock('../../src/shared/upload/uploadFile', () => upload);
vi.mock('../../src/shared/upload/prepareUpload', () => ({
  checkUploadType: () => null,
  willShrink: () => false,
  prepareUpload: async (file) => ({ ok: true, file, mimeType: file.type }),
}));

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');
const { todayDateInputValue } = await import('../../src/shared/ticketDates');

const USER = { id: 'l-1', name: '김집주', email: 'landlord@butler.test', role: 'LANDLORD' };
const TICKET = {
  id: 't1',
  propertyId: 'p1',
  property: { id: 'p1', displayName: '래미안 101동 101호', buildingNo: '101', unitNo: '101', complex: { name: '래미안' } },
  category: 'REPAIR',
  room: 'KITCHEN',
  status: 'IN_PROGRESS',
  title: '싱크대 누수',
  description: '밑이 새요',
  attachments: [],
  occurredOn: '2026-11-20',
  completedOn: null,
  isReadOnly: false,
};

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/landlord/*"
          element={<LandlordAppRoutes user={USER} verifiedLegalDongCodes={[]} onLogout={vi.fn()} onUnauthorized={vi.fn()} onRefreshMe={vi.fn()} />}
        />
      </Routes>
    </MemoryRouter>,
  );

describe('앱 완료 시트', () => {
  beforeEach(() => {
    api.getTicket.mockReset().mockResolvedValue(TICKET);
    api.patchTicket.mockReset().mockResolvedValue({ ...TICKET, status: 'DONE' });
    api.getUploadRules.mockReset().mockRejectedValue(new Error('규칙 없음'));
    api.getThreadList.mockResolvedValue({ data: [], meta: { page: 1, size: 20, total: 0, hasNext: false } });
    let n = 0;
    upload.uploadFile.mockReset().mockImplementation(async () => ({ id: `s${(n += 1)}` }));
    api.postDocument.mockReset().mockImplementation(async ({ uploadSessionId }) => ({ id: `d-${uploadSessionId}` }));
  });

  const openSheet = async () => {
    renderAt('/landlord/tickets/t1');
    await userEvent.click(await screen.findByRole('button', { name: '완료 처리' }));
    return screen.findByLabelText('완료한 날');
  };

  it('완료한 날은 오늘이 기본이고, 제목을 안 바꾸면 보내지 않는다', async () => {
    const dateInput = await openSheet();
    expect(dateInput).toHaveValue(todayDateInputValue());
    expect(screen.getByText('자동 제목')).toBeInTheDocument();
    await userEvent.click(document.querySelector('form button[type="submit"]'));
    await waitFor(() => expect(api.patchTicket).toHaveBeenCalled());
    const body = api.patchTicket.mock.calls[0][1];
    expect(body).toEqual({ status: 'DONE', completedOn: todayDateInputValue() });
  });

  it('제목을 고치면 logTitle을 보내고 자동 제목 표시가 사라진다', async () => {
    await openSheet();
    const title = screen.getByLabelText(/하우스 로그 제목/);
    await userEvent.clear(title);
    await userEvent.type(title, '배관 교체');
    expect(screen.queryByText('자동 제목')).not.toBeInTheDocument();
    await userEvent.click(document.querySelector('form button[type="submit"]'));
    await waitFor(() => expect(api.patchTicket).toHaveBeenCalled());
    expect(api.patchTicket.mock.calls[0][1].logTitle).toBe('배관 교체');
  });

  it('영수증은 RECEIPT 종류로 올리고 completionDocumentIds로 보낸다', async () => {
    await openSheet();
    const inputs = document.querySelectorAll('input[type="file"]');
    const receiptInput = inputs[1];
    await userEvent.upload(receiptInput, new File(['x'], 'receipt.pdf', { type: 'application/pdf' }));
    await waitFor(() => expect(api.postDocument).toHaveBeenCalled());
    expect(upload.uploadFile.mock.calls[0][1]).toMatchObject({ documentType: 'RECEIPT' });
    await waitFor(() => expect(document.querySelector('form button[type="submit"]')).toBeEnabled());
    await userEvent.click(document.querySelector('form button[type="submit"]'));
    await waitFor(() => expect(api.patchTicket).toHaveBeenCalled());
    expect(api.patchTicket.mock.calls[0][1].completionDocumentIds).toHaveLength(1);
  });

  it('사진과 영수증은 합쳐서 10개까지라 한쪽이 차면 다른 쪽 한도가 줄어든다', async () => {
    await openSheet();
    const inputs = document.querySelectorAll('input[type="file"]');
    const files = Array.from({ length: 4 }, (_, i) => new File(['x'], `r${i}.pdf`, { type: 'application/pdf' }));
    await userEvent.upload(inputs[1], files);
    await waitFor(() => expect(screen.getByText(/사진·동영상 \(선택\)/).textContent).toMatch(/0\/6/));
    expect(screen.getByText(/영수증 \(선택\)/).textContent).toMatch(/4\/10/);
  });
});

describe('앱 요청 등록 생긴 날', () => {
  it('생긴 날은 오늘이 기본이고 occurredOn으로 보낸다', async () => {
    api.getPropertyList.mockReset().mockResolvedValue({ data: [{ id: 'p1', displayName: '래미안 101동 101호' }], meta: { page: 1, size: 100, total: 1, hasNext: false } });
    api.getUploadRules.mockReset().mockRejectedValue(new Error('규칙 없음'));
    api.postTicket.mockReset().mockResolvedValue({ ...TICKET, id: 't9' });
    api.getTicket.mockReset().mockResolvedValue(TICKET);
    renderAt('/landlord/tickets/new?propertyId=p1');
    const date = await screen.findByLabelText('생긴 날');
    expect(date).toHaveValue(todayDateInputValue());
    await userEvent.type(screen.getByLabelText(/제목/), '벽지 들뜸');
    await userEvent.type(screen.getByPlaceholderText(/증상·위치/), '안방 벽지');
    const submit = screen.getByRole('button', { name: '요청 등록' });
    await waitFor(() => expect(submit).toBeEnabled());
    await userEvent.click(submit);
    await waitFor(() => expect(api.postTicket).toHaveBeenCalled());
    expect(api.postTicket.mock.calls[0][0]).toMatchObject({ propertyId: 'p1', occurredOn: todayDateInputValue() });
  });
});
