// 임대인 앱 예전 소유 호실 목록(#378, docs/28 D). 웹 예전 소유 목록과 같은 API로 읽기 전용 줄만 보여 준다.
// 실패 조건: 버튼(해지·삭제 등)이 생김 · 상태가 "소유 종료"가 아님 · 더 보기가 다음 페이지를 안 부름 · 관계 없는 /properties 가 내 자산으로 안 감.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getPropertyList: vi.fn(),
  getProperty: vi.fn(),
  getComplex: vi.fn(),
  getPropertyOwnership: vi.fn(),
  getLatestOwnershipVerification: vi.fn(),
  getPreviousOwnerContractNotice: vi.fn(),
  getManagementLogList: vi.fn(),
  getPropertyDocumentBox: vi.fn(),
  getDocumentList: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '김집주', email: 'landlord@butler.test', role: 'LANDLORD' };
const page = (data, meta = {}) => ({ data, meta: { page: 1, size: 20, total: data.length, hasNext: false, ...meta } });
const unauthorized = () => Object.assign(new Error('401'), { response: { status: 401, data: { error: { code: 'AUTH_REQUIRED', message: '로그인' } } } });

const FORMER = (overrides) => ({
  id: 'f1',
  displayName: '옛집 12동 1122호',
  complex: { id: 'cx1', name: '옛집', roadAddress: '서울시 강남구 테헤란로 12' },
  buildingNo: '12',
  unitNo: '1122',
  exclusiveArea: 84,
  floor: 12,
  status: 'VACANT',
  myRelation: { type: 'FORMER_OWNER', ownershipId: 'o1', verificationStatus: 'VERIFIED' },
  myListing: { unitType: 'THREE_ROOM' },
  createdAt: '2026-01-02T01:00:00.000Z',
  ...overrides,
});
const SECOND = FORMER({ id: 'f2', displayName: '새솔 907동 103호', complex: { id: 'cx2', name: '새솔' }, floor: 3, exclusiveArea: 23, myListing: { unitType: 'ONE_ROOM' } });

const LocationProbe = () => {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
};
const where = () => screen.getByTestId('location').textContent;

const renderAt = (entry, onUnauthorized = vi.fn()) => {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/landlord/*" element={<LandlordAppRoutes user={USER} onLogout={vi.fn()} onUnauthorized={onUnauthorized} />} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
  return { onUnauthorized };
};

beforeEach(() => {
  Object.values(api).filter((fn) => typeof fn === 'function').forEach((fn) => fn.mockReset());
  api.getPropertyList.mockImplementation(({ relation }) => Promise.resolve(relation === 'FORMER_OWNER' ? page([FORMER(), SECOND]) : page([])));
  api.getContractList.mockResolvedValue(page([]));
  api.getProperty.mockResolvedValue(FORMER());
  api.getComplex.mockResolvedValue({ id: 'cx1', roadAddress: '서울시 강남구 테헤란로 12', region: { fullName: '서울특별시 강남구' }, buildingInfo: {} });
  api.getPropertyOwnership.mockResolvedValue({ id: 'o1', verificationStatus: 'VERIFIED', isActive: false });
  api.getLatestOwnershipVerification.mockResolvedValue(null);
  api.getPreviousOwnerContractNotice.mockResolvedValue({ endDate: null });
  api.getManagementLogList.mockResolvedValue(page([]));
  api.getDocumentList.mockResolvedValue(page([]));
});

describe('앱 예전 소유 호실 목록', () => {
  it('흰 카드 하나에 호실 줄: 이름 · 방 구성·면적·층 · ● 소유 종료, 버튼은 없다', async () => {
    renderAt('/landlord/properties?relation=FORMER_OWNER');
    const list = await screen.findByRole('list', { name: '예전 소유 호실' });
    const [first, second] = within(list).getAllByRole('listitem');
    expect(within(first).getByText('옛집 12동 1122호')).toBeInTheDocument();
    expect(first).toHaveTextContent('쓰리룸 · 전용 84㎡ · 12층 ·소유 종료');
    expect(second).toHaveTextContent('원룸 · 전용 23㎡');
    expect(second).toHaveTextContent('소유 종료');
    expect(screen.getByText('소유가 끝난 호실이에요. 그때 남긴 계약·하우스 로그를 볼 수 있어요.')).toBeInTheDocument();
    expect(api.getPropertyList).toHaveBeenCalledWith({ relation: 'FORMER_OWNER', page: 1, size: 20 });
    // 줄 버튼(호실 상세) 말고 다른 동작 버튼은 없다
    expect(within(list).getAllByRole('button')).toHaveLength(2);
  });

  it('예전 소유가 없으면 빈 안내', async () => {
    api.getPropertyList.mockResolvedValue(page([]));
    renderAt('/landlord/properties?relation=FORMER_OWNER');
    expect(await screen.findByText('예전에 소유했던 부동산이 없습니다')).toBeInTheDocument();
    expect(screen.getByText('소유를 끝낸 호실은 여기에 모여요.')).toBeInTheDocument();
  });

  it('[더 보기]는 다음 페이지를 이어 붙인다', async () => {
    api.getPropertyList.mockImplementation(({ page: pageNo }) =>
      Promise.resolve(pageNo === 2 ? page([SECOND], { page: 2, total: 2 }) : page([FORMER()], { total: 2, hasNext: true })),
    );
    renderAt('/landlord/properties?relation=FORMER_OWNER');
    await userEvent.click(await screen.findByRole('button', { name: '더 보기' }));
    await waitFor(() => expect(api.getPropertyList).toHaveBeenCalledWith({ relation: 'FORMER_OWNER', page: 2, size: 20 }));
    expect(await screen.findByText('새솔 907동 103호')).toBeInTheDocument();
  });

  it('줄을 누르면 호실 상세로 간다', async () => {
    renderAt('/landlord/properties?relation=FORMER_OWNER');
    await userEvent.click(await screen.findByRole('button', { name: '옛집 12동 1122호 호실 상세' }));
    expect(where()).toBe('/landlord/properties/f1');
  });

  it('뒤로가기는 내 자산으로 간다', async () => {
    renderAt('/landlord/properties?relation=FORMER_OWNER');
    await screen.findByRole('list', { name: '예전 소유 호실' });
    await userEvent.click(within(screen.getByRole('banner')).getByRole('button', { name: /뒤로/ }));
    expect(where()).toBe('/landlord/buildings');
  });

  it('401이면 onUnauthorized', async () => {
    api.getPropertyList.mockRejectedValue(unauthorized());
    const { onUnauthorized } = renderAt('/landlord/properties?relation=FORMER_OWNER');
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });

  it('relation 없이 /properties 로 오면 내 자산으로 보낸다', async () => {
    renderAt('/landlord/properties');
    await waitFor(() => expect(where()).toBe('/landlord/buildings'));
  });
});
