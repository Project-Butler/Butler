// 임대인 앱 하우스 로그 기록 상세(#322, docs/24 시안 A-상세). 전에는 "준비 중"이던 /landlord/logs/:logId.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getManagementLog: vi.fn(),
  deleteManagementLog: vi.fn(),
  postManagementLog: vi.fn(),
  patchManagementLog: vi.fn(),
  getManagementLogList: vi.fn(),
  getPropertyList: vi.fn(),
  getUploadRules: vi.fn(),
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

  it('제목·호실·날짜·구분·비용·내용을 보여 준다(하단 탭은 그대로, PC 안내 줄은 없다)', async () => {
    renderAt('/landlord/logs/l1');
    const card = await screen.findByRole('region', { name: '기록' });
    expect(within(card).getByRole('heading', { name: '주방 수리 완료' })).toBeInTheDocument();
    expect(within(card).getByText(/래미안 101동 101호 · 2026-11-24/)).toBeInTheDocument();
    expect(within(card).getByText('수리 요청 완료 · 주방')).toBeInTheDocument();
    expect(within(card).getByText('45,000원')).toBeInTheDocument();
    expect(screen.getByText('싱크대 하부 배관 연결부 패킹을 교체했어요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /수정|삭제/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/PC 하우스 로그에서/)).not.toBeInTheDocument();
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

  describe('[⋯] 메뉴(수정·삭제)', () => {
    const openMenu = async () => {
      await userEvent.click(await screen.findByRole('button', { name: '기록 메뉴' }));
      return screen.getByRole('dialog', { name: '기록 관리' });
    };

    beforeEach(() => {
      api.deleteManagementLog.mockReset().mockResolvedValue(undefined);
      api.getManagementLogList.mockResolvedValue({ data: [], meta: { page: 1, size: 20, total: 0, hasNext: false } });
      api.getPropertyList.mockResolvedValue({ data: [], meta: { page: 1, size: 100, total: 0, hasNext: false } });
      api.getUploadRules.mockRejectedValue(new Error('규칙 없음'));
    });

    it('고칠 수 있고 지울 수 있으면 [기록 수정]·[기록 삭제]가 있고, [기록 수정]은 수정 화면으로 간다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isDeletable: true });
      renderAt('/landlord/logs/l1');
      const menu = await openMenu();
      expect(within(menu).getByRole('button', { name: '기록 삭제' })).toBeInTheDocument();
      await userEvent.click(within(menu).getByRole('button', { name: '기록 수정' }));
      expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/l1/edit');
    });

    it('읽기 전용이면 [기록 수정]이 없고, 지울 수 없으면 [기록 삭제]가 없다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isReadOnly: true, isDeletable: true });
      renderAt('/landlord/logs/l1');
      const menu = await openMenu();
      expect(within(menu).queryByRole('button', { name: '기록 수정' })).not.toBeInTheDocument();
      expect(within(menu).getByRole('button', { name: '기록 삭제' })).toBeInTheDocument();
    });

    it('고칠 수 있지만 지울 수 없으면 [기록 수정]만 있다', async () => {
      renderAt('/landlord/logs/l1');
      const menu = await openMenu();
      expect(within(menu).getByRole('button', { name: '기록 수정' })).toBeInTheDocument();
      expect(within(menu).queryByRole('button', { name: /삭제/ })).not.toBeInTheDocument();
    });

    it('둘 다 할 수 없으면 [⋯]가 없다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isReadOnly: true, isDeletable: false });
      renderAt('/landlord/logs/l1');
      await screen.findByRole('region', { name: '기록' });
      expect(screen.queryByRole('button', { name: '기록 메뉴' })).not.toBeInTheDocument();
    });

    it('[기록 삭제] → 확인 팝업 [삭제]면 지우고 목록으로 간다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isDeletable: true });
      renderAt('/landlord/logs/l1');
      await userEvent.click(within(await openMenu()).getByRole('button', { name: '기록 삭제' }));
      const dialog = screen.getByRole('alertdialog', { name: '이 기록을 삭제할까요?' });
      expect(within(dialog).getByText('삭제하면 되돌릴 수 없어요.')).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: '삭제' }));
      expect(api.deleteManagementLog).toHaveBeenCalledWith('l1');
      await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/landlord\/logs$/));
    });

    it('[취소]는 요청하지 않고 닫는다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isDeletable: true });
      renderAt('/landlord/logs/l1');
      await userEvent.click(within(await openMenu()).getByRole('button', { name: '기록 삭제' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '취소' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(api.deleteManagementLog).not.toHaveBeenCalled();
      expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/l1');
    });

    it('매도 뒤 넘어간 기록은 "내 화면에서 삭제" 문구', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isReadOnly: true, isDeletable: true, isHideOnly: true });
      renderAt('/landlord/logs/l1');
      await userEvent.click(within(await openMenu()).getByRole('button', { name: '내 화면에서 삭제' }));
      expect(within(screen.getByRole('alertdialog')).getByText('내 화면에서만 지워요. 새 임대인에게는 그대로 보여요.')).toBeInTheDocument();
    });

    it('서버 오류는 팝업 안에 보여 주고 머문다', async () => {
      api.getManagementLog.mockResolvedValue({ ...LOG, isDeletable: true });
      api.deleteManagementLog.mockRejectedValue(
        Object.assign(new Error('409'), { response: { status: 409, data: { error: { code: 'CONFLICT', message: '지금은 지울 수 없어요' } } } }),
      );
      renderAt('/landlord/logs/l1');
      await userEvent.click(within(await openMenu()).getByRole('button', { name: '기록 삭제' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제' }));
      expect(await within(screen.getByRole('alertdialog')).findByText('지금은 지울 수 없어요')).toBeInTheDocument();
      expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/l1');
    });
  });
});
