// 임대인 앱 하우스 로그 기록 추가·수정(#378, docs/28 시안 B·C). 보내는 본문·잠금 규칙은 웹 기록 팝업과 같다.
// 실패 조건: 웹과 다른 본문을 보냄 · 잠근 호실·유형을 바꿀 수 있음 · 덜 채웠거나 바뀐 칸이 없는데 저장할 수 있음 ·
// 목록 [+]·호실 상세 [기록 추가]가 기록 추가로 가지 않음 · 예전 소유 호실에 [기록 추가]가 보임.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getPropertyList: vi.fn(),
  getManagementLog: vi.fn(),
  getManagementLogList: vi.fn(),
  postManagementLog: vi.fn(),
  patchManagementLog: vi.fn(),
  getUploadRules: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getThreadList: vi.fn(),
  getContractList: vi.fn(),
  getProperty: vi.fn(),
  getComplex: vi.fn(),
  getLatestOwnershipVerification: vi.fn(),
  getPropertyOwnership: vi.fn(),
  getPropertyDocumentBox: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '김집주', email: 'landlord@butler.test', role: 'LANDLORD' };
const page = (data) => ({ data, meta: { page: 1, size: 100, total: data.length, hasNext: false } });
const VERIFIED = {
  id: 'p1',
  displayName: '하늘숲 101동 101호',
  buildingNo: '101',
  unitNo: '101',
  complex: { id: 'cx1', name: '하늘숲' },
  status: 'VACANT',
  myRelation: { type: 'OWNER', ownershipId: 'o1', verificationStatus: 'VERIFIED' },
};
const UNVERIFIED = {
  ...VERIFIED,
  id: 'p2',
  displayName: '하늘숲 101동 102호',
  unitNo: '102',
  myRelation: { type: 'OWNER', ownershipId: 'o2', verificationStatus: 'UNVERIFIED' },
};
const LOG = {
  id: 'log-1',
  propertyId: 'p1',
  property: VERIFIED,
  type: 'REPAIR',
  scope: 'PROPERTY_HISTORY',
  room: 'BATHROOM',
  title: '욕실 실리콘',
  content: null,
  occurredOn: '2026-11-13',
  cost: 85000,
  attachments: [],
  source: null,
  isReadOnly: false,
  isDeletable: true,
};
const HISTORY_NOTICE = '집 이력으로 남아요 — 이 집을 넘기면 다음 임대인도 봐요';

const Where = () => {
  const location = useLocation();
  return <span data-testid="where">{`${location.pathname}${location.search}`}</span>;
};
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

const cta = (name) => screen.getByRole('button', { name });
const typeTitle = (title) => userEvent.type(screen.getByLabelText(/제목/), title);

beforeEach(() => {
  Object.values(api).filter((fn) => typeof fn === 'function').forEach((fn) => fn.mockReset());
  api.getPropertyList.mockImplementation(async ({ relation }) => page(relation === 'OWNER' ? [VERIFIED, UNVERIFIED] : []));
  api.getUploadRules.mockRejectedValue(new Error('규칙 없음'));
  api.getThreadList.mockResolvedValue(page([]));
  api.getManagementLog.mockResolvedValue(LOG);
  api.getManagementLogList.mockResolvedValue(page([]));
  api.postManagementLog.mockImplementation(async (propertyId, body) => ({ ...LOG, ...body, id: 'log-new', propertyId }));
  api.patchManagementLog.mockImplementation(async (logId, body) => ({ ...LOG, ...body }));
});

describe('앱 기록 추가', () => {
  it('하단 탭 없는 폼이고, 호실을 시트에서 골라 웹과 같은 본문을 보낸 뒤 그 기록 상세로 간다', async () => {
    renderAt('/landlord/logs/new');
    expect(screen.getByRole('heading', { name: '기록 추가' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '홈' })).not.toBeInTheDocument();
    await typeTitle('욕실 배수구 교체');
    // 호실을 고르기 전에는 저장할 수 없다.
    expect(cta('기록 추가')).toBeDisabled();

    const picker = await screen.findByRole('button', { name: /호실을 골라 주세요/ });
    await waitFor(() => expect(picker).toBeEnabled());
    await userEvent.click(picker);
    const sheet = screen.getByRole('dialog', { name: '호실 고르기' });
    expect(within(sheet).getByText('하늘숲 · 권리자 인증 전')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /101동 101호/ }));
    expect(screen.queryByRole('dialog', { name: '호실 고르기' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /101동 101호 · 하늘숲/ })).toBeInTheDocument();
    expect(screen.getByText(HISTORY_NOTICE)).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole('radiogroup', { name: '유형' })).getByRole('radio', { name: /점검/ }));
    await userEvent.click(within(screen.getByRole('radiogroup', { name: '방' })).getByRole('radio', { name: '주방' }));
    await userEvent.type(screen.getByLabelText(/비용/), '85000');
    await userEvent.type(screen.getByLabelText(/^내용/), '트랩 교체');
    await userEvent.click(cta('기록 추가'));

    expect(api.postManagementLog).toHaveBeenCalledWith('p1', {
      type: 'INSPECTION',
      room: 'KITCHEN',
      title: '욕실 배수구 교체',
      content: '트랩 교체',
      occurredOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      cost: 85000,
      attachmentDocumentIds: [],
    });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/log-new'));
  });

  it('?propertyId= 로 미리 고른 호실은 바꿀 수 있고, 인증 전 호실은 나만 보기 안내', async () => {
    renderAt('/landlord/logs/new?propertyId=p2');
    const picker = await screen.findByRole('button', { name: /101동 102호 · 하늘숲/ });
    expect(screen.getByText('권리자 인증 전이라 나만 보기로 저장돼요')).toBeInTheDocument();
    await userEvent.click(picker);
    await userEvent.click(within(screen.getByRole('dialog', { name: '호실 고르기' })).getByRole('button', { name: /101동 101호/ }));
    expect(screen.getByRole('button', { name: /101동 101호 · 하늘숲/ })).toBeInTheDocument();
  });

  it('메모는 [나만 보기] 체크(기본 해제), 체크하면 keepPrivate: true', async () => {
    renderAt('/landlord/logs/new?propertyId=p1');
    await screen.findByRole('button', { name: /101동 101호 · 하늘숲/ });
    await userEvent.click(within(screen.getByRole('radiogroup', { name: '유형' })).getByRole('radio', { name: /메모/ }));
    const check = screen.getByRole('checkbox', { name: '나만 보기' });
    expect(check).not.toBeChecked();
    await userEvent.click(check);
    await typeTitle('도어락 비밀번호');
    await userEvent.click(cta('기록 추가'));
    expect(api.postManagementLog).toHaveBeenCalledWith('p1', expect.objectContaining({ type: 'NOTE', keepPrivate: true, room: null, cost: null }));
  });

  it('호실 상세에서 열면(/properties/:id/logs/new) 호실이 잠겨 있고 그 호실로 보낸다', async () => {
    renderAt('/landlord/properties/p1/logs/new');
    expect(await screen.findByText('101동 101호 · 하늘숲')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /호실/ })).not.toBeInTheDocument();
    await typeTitle('보일러 점검');
    await userEvent.click(cta('기록 추가'));
    expect(api.postManagementLog).toHaveBeenCalledWith('p1', expect.objectContaining({ title: '보일러 점검' }));
  });

  it('제목을 비우면 저장할 수 없다. 서버 칸 오류(400)는 칸 아래에 붙이고 화면에 남는다', async () => {
    api.postManagementLog.mockRejectedValue(
      Object.assign(new Error('400'), {
        response: { status: 400, data: { error: { code: 'VALIDATION_FAILED', message: '입력값을 확인해 주세요', details: [{ field: 'title', reason: '제목을 확인해 주세요' }] } } },
      }),
    );
    renderAt('/landlord/properties/p1/logs/new');
    await screen.findByText('101동 101호 · 하늘숲');
    await typeTitle('   ');
    expect(cta('기록 추가')).toBeDisabled();
    await typeTitle('욕실');
    await userEvent.click(cta('기록 추가'));
    expect(await screen.findByText('제목을 확인해 주세요')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/landlord/properties/p1/logs/new');
  });
});

describe('앱 기록 수정', () => {
  it('호실은 잠기고 저장된 값이 채워져 있다. 바뀐 칸이 없으면 [저장]이 꺼져 있다', async () => {
    renderAt('/landlord/logs/log-1/edit');
    expect(await screen.findByRole('heading', { name: '기록 수정' })).toBeInTheDocument();
    expect(await screen.findByDisplayValue('욕실 실리콘')).toBeInTheDocument();
    expect(screen.getByText('101동 101호 · 하늘숲')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /호실을 골라/ })).not.toBeInTheDocument();
    expect(within(screen.getByRole('radiogroup', { name: '방' })).getByRole('radio', { name: '욕실·화장실' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByDisplayValue('85,000')).toBeInTheDocument();
    expect(cta('저장')).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/제목/), ' 재시공');
    expect(cta('저장')).toBeEnabled();
    await userEvent.click(cta('저장'));
    expect(api.patchManagementLog).toHaveBeenCalledWith('log-1', {
      type: 'REPAIR',
      room: 'BATHROOM',
      title: '욕실 실리콘 재시공',
      content: null,
      occurredOn: '2026-11-13',
      cost: 85000,
      attachmentDocumentIds: [],
    });
    // 이전 화면이 없으면 그 기록 상세로 돌아간다.
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/log-1'));
  });

  it('고친 값을 원래대로 되돌리면 다시 [저장]이 꺼진다', async () => {
    renderAt('/landlord/logs/log-1/edit');
    const room = await screen.findByRole('radiogroup', { name: '방' });
    await userEvent.click(within(room).getByRole('radio', { name: '주방' }));
    expect(cta('저장')).toBeEnabled();
    await userEvent.click(within(room).getByRole('radio', { name: '욕실·화장실' }));
    expect(cta('저장')).toBeDisabled();
  });

  it('수리 요청 완료 기록은 유형을 잠그고 type을 보내지 않는다', async () => {
    api.getManagementLog.mockResolvedValue({ ...LOG, type: 'TICKET_SUMMARY', source: { resourceType: 'TICKET', resourceId: 't1' } });
    renderAt('/landlord/logs/log-1/edit');
    expect(await screen.findByText(/수리 요청 완료 · 바꿀 수 없어요/)).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: '유형' })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/제목/), '!');
    await userEvent.click(cta('저장'));
    expect(api.patchManagementLog.mock.calls[0][1]).not.toHaveProperty('type');
  });

  it('읽기 전용 기록은 폼을 열지 않는다', async () => {
    api.getManagementLog.mockResolvedValue({ ...LOG, isReadOnly: true });
    renderAt('/landlord/logs/log-1/edit');
    expect(await screen.findByText('이 기록은 수정할 수 없어요.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/제목/)).not.toBeInTheDocument();
  });
});

describe('앱 기록 추가로 가는 곳', () => {
  it('하우스 로그 목록 위 [+]는 기록 추가로, 고른 호실을 함께 넘긴다', async () => {
    renderAt('/landlord/logs?propertyId=p1');
    await userEvent.click(screen.getByRole('button', { name: '기록 추가' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/landlord/logs/new?propertyId=p1');
  });

  it('호실 상세 하우스 로그 카드 [기록 추가]는 그 호실로 잠긴 기록 추가로 간다', async () => {
    api.getProperty.mockResolvedValue(VERIFIED);
    api.getPropertyOwnership.mockResolvedValue({ id: 'o1', isActive: true, verificationStatus: 'VERIFIED' });
    api.getLatestOwnershipVerification.mockResolvedValue(null);
    api.getContractList.mockResolvedValue(page([]));
    api.getPropertyDocumentBox.mockResolvedValue({ ownership: [], contracts: [] });
    api.getComplex.mockResolvedValue({ id: 'cx1' });
    renderAt('/landlord/properties/p1');
    const card = await screen.findByRole('region', { name: '하우스 로그' });
    await userEvent.click(within(card).getByRole('button', { name: '기록 추가' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/landlord/properties/p1/logs/new');
  });

  it('예전 소유 호실의 하우스 로그 카드에는 [기록 추가]가 없다', async () => {
    api.getProperty.mockResolvedValue({ ...VERIFIED, myRelation: { type: 'FORMER_OWNER', ownershipId: 'o1', verificationStatus: 'VERIFIED' } });
    api.getPropertyOwnership.mockResolvedValue({ id: 'o1', isActive: false, verificationStatus: 'VERIFIED', endedAt: '2026-11-20T01:00:00.000Z' });
    api.getContractList.mockResolvedValue(page([]));
    api.getPropertyDocumentBox.mockResolvedValue({ ownership: [], contracts: [] });
    api.getComplex.mockResolvedValue({ id: 'cx1' });
    renderAt('/landlord/properties/p1');
    const card = await screen.findByRole('region', { name: '하우스 로그' });
    expect(within(card).queryByRole('button', { name: '기록 추가' })).not.toBeInTheDocument();
  });
});
