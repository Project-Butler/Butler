// 임대인 앱 하우스 로그 기록 상세(#322, docs/24 시안 A-상세). 전에는 "준비 중"이던 /landlord/logs/:logId.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getManagementLog: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getThreadList: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '김집주', email: 'landlord@butler.test', role: 'LANDLORD' };
const LOG = {
  id: 'l1',
  propertyId: 'p1',
  property: { id: 'p1', displayName: '래미안 101동 101호', buildingNo: '101', unitNo: '101' },
  type: 'TICKET_SUMMARY',
  scope: 'HISTORY',
  room: 'KITCHEN',
  title: '주방 수리 완료',
  content: '싱크대 하부 배관 연결부 패킹을 교체했어요.',
  occurredOn: '2026-11-24',
  cost: 45000,
  attachments: [],
  isReadOnly: false,
  isDeletable: false,
};

const Where = () => <span data-testid="where">{useLocation().pathname}</span>;
const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/landlord/*"
          element={
            <>
              <LandlordAppRoutes user={USER} verifiedLegalDongCodes={[]} onLogout={vi.fn()} onUnauthorized={vi.fn()} onRefreshMe={vi.fn()} />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

describe('앱 하우스 로그 기록 상세', () => {
  beforeEach(() => {
    api.getManagementLog.mockReset().mockResolvedValue(LOG);
    api.getThreadList.mockResolvedValue({ data: [], meta: { page: 1, size: 20, total: 0, hasNext: false } });
  });

  it('제목·호실·날짜·구분·비용·내용을 보여 주고, 수정·삭제 버튼은 없다(하단 탭은 그대로)', async () => {
    renderAt('/landlord/logs/l1');
    const card = await screen.findByRole('region', { name: '기록' });
    expect(within(card).getByRole('heading', { name: '주방 수리 완료' })).toBeInTheDocument();
    expect(within(card).getByText(/래미안 101동 101호 · 2026-11-24/)).toBeInTheDocument();
    expect(within(card).getByText('수리 요청 완료 · 주방')).toBeInTheDocument();
    expect(within(card).getByText('45,000원')).toBeInTheDocument();
    expect(screen.getByText('싱크대 하부 배관 연결부 패킹을 교체했어요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /수정|삭제/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '준비 중' })).not.toBeInTheDocument();
    expect(api.getManagementLog).toHaveBeenCalledWith('l1');
  });

  it('수리 요청 기록이면 완료 사진·영수증 카드(영수증은 나만 보기)와 수리 요청 보기 링크를 보여 준다', async () => {
    api.getManagementLog.mockResolvedValue({
      ...LOG,
      source: { resourceType: 'TICKET', resourceId: 't1' },
      attachments: [
        { id: 'a1', fileName: 'after.jpg', mimeType: 'image/jpeg', sizeBytes: 10, documentType: 'PHOTO' },
        { id: 'a2', fileName: '영수증.pdf', mimeType: 'application/pdf', sizeBytes: 10, documentType: 'RECEIPT' },
      ],
    });
    renderAt('/landlord/logs/l1');
    const card = await screen.findByRole('region', { name: '완료 사진·영수증' });
    expect(within(card).getByText('영수증.pdf')).toBeInTheDocument();
    expect(within(card).getByText('나만 보기')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '수리 요청 보기' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/landlord/tickets/t1');
  });

  it('수리 요청이 아닌 기록에는 완료 카드와 수리 요청 링크가 없다', async () => {
    renderAt('/landlord/logs/l1');
    await screen.findByRole('region', { name: '기록' });
    expect(screen.queryByRole('region', { name: '완료 사진·영수증' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '수리 요청 보기' })).not.toBeInTheDocument();
  });

  it('[호실 보기]는 그 호실 상세로 간다', async () => {
    renderAt('/landlord/logs/l1');
    await userEvent.click(await screen.findByRole('button', { name: '호실 보기' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/landlord/properties/p1');
  });
});
