// 임대인 앱 M05 내 자산 · M06 부동산 상세 · M07 계약 관리 · M08 하우스 로그. 웹과 같은 API로 Figma 배치대로 보이는지 본다.
// 실패 조건: 공실에 보증금 · API에 없는 반려 칩/문서가 실제처럼 보임 · 버튼이 엉뚱한 주소로 감 · 401에 onUnauthorized 를 안 부름
// · 하우스 로그에 수정·삭제 동작이 생김 · 정해진 기능이 없는 [갱신 의사 묻기]·갱신 진행 칸이 다시 생김.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getContractList: vi.fn(),
  getPreviousOwnerContractNotice: vi.fn(),
  getPropertyList: vi.fn(),
  getPropertyOwnershipList: vi.fn(),
  getProperty: vi.fn(),
  getComplex: vi.fn(),
  getContract: vi.fn(),
  getManagementLogList: vi.fn(),
  getLatestOwnershipVerification: vi.fn(),
  getPropertyOwnership: vi.fn(),
  postThread: vi.fn(),
  getThreadList: vi.fn(),
  getPropertyDocumentBox: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
  getDocumentList: vi.fn(),
  // 하우스 로그 기록 추가 화면(#378)으로 이동하면 그려진다
  postManagementLog: vi.fn(),
  patchManagementLog: vi.fn(),
  getManagementLog: vi.fn(),
}));
vi.mock('@butler/api-client', () => api);

const { LandlordAppRoutes } = await import('../../src/landlord/app/LandlordAppRoutes');

const USER = { id: 'l-1', name: '김집주', email: 'landlord@butler.test', role: 'LANDLORD' };
const page = (data) => ({ data, meta: { page: 1, size: 100, total: data.length, hasNext: false } });
const unauthorized = () => Object.assign(new Error('401'), { response: { status: 401, data: { error: { code: 'AUTH_REQUIRED', message: '로그인' } } } });

const PROPERTY = {
  id: 'p1',
  displayName: '래미안 101동 101호',
  complex: { id: 'cx1', name: '래미안', roadAddress: '서울시 강남구 테헤란로 12' },
  buildingNo: '101',
  unitNo: '101',
  exclusiveArea: 84.92,
  floor: 10,
  status: 'LEASED',
  myRelation: { type: 'OWNER', ownershipId: 'o1', verificationStatus: 'VERIFIED' },
  myListing: { unitType: 'THREE_ROOM' },
  createdAt: '2026-09-02T01:00:00.000Z',
};
const VACANT = {
  ...PROPERTY,
  id: 'p2',
  displayName: '래미안 101동 102호',
  unitNo: '102',
  status: 'VACANT',
  myRelation: { type: 'OWNER', ownershipId: 'o2', verificationStatus: 'UNVERIFIED' },
};
const CONTRACT = {
  id: 'c1',
  property: { id: 'p1', displayName: '래미안 101동 101호', buildingNo: '101', unitNo: '101' },
  tenantName: '김임차',
  tenant: { name: '김임차', userId: 'u-t', phone: null },
  leaseType: 'MONTHLY',
  deposit: 50000000,
  monthlyRent: 500000,
  rentPaymentDay: 25,
  startDate: '2024-10-28',
  endDate: '2026-10-27',
  status: 'EXPIRING_SOON',
  daysUntilEnd: 7,
  previousContractId: null,
  endReason: null,
  isReadOnly: false,
};
const LOG = (overrides) => ({
  id: 'l1',
  property: { id: 'p1', displayName: '래미안 101동 101호', buildingNo: '101', unitNo: '101' },
  type: 'REPAIR',
  scope: 'PRIVATE',
  title: '보일러 수리 완료',
  occurredOn: '2026-10-20',
  attachments: [{ id: 'd1' }],
  source: { feature: 'platform', resourceType: null, resourceId: null },
  ...overrides,
});

const LocationProbe = () => {
  const location = useLocation();
  return <p data-testid="location">{`${location.pathname}${location.search}`}</p>;
};
const where = () => screen.getByTestId('location').textContent;

const VERIFIED_OWNERSHIP = { id: 'o1', verificationStatus: 'VERIFIED', verifiedAt: '2026-09-05T01:00:00.000Z', isActive: true };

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
  api.getPropertyList.mockImplementation(({ relation }) => Promise.resolve(page(relation === 'OWNER' ? [PROPERTY, VACANT] : [])));
  // 다른 소유자의 계약(coOwners, #290)은 기본으로 없다.
  api.getContractList.mockImplementation((params) => Promise.resolve(page(params?.coOwners ? [] : [CONTRACT])));
  api.getPreviousOwnerContractNotice.mockResolvedValue({ endDate: null });
  api.getProperty.mockResolvedValue(PROPERTY);
  api.getComplex.mockResolvedValue({
    id: 'cx1',
    roadAddress: '서울시 강남구 테헤란로 12',
    region: { fullName: '서울특별시 강남구 역삼동' },
    buildingInfo: { approvalDate: '2009-05-01' },
  });
  api.getContract.mockResolvedValue(CONTRACT);
  api.getManagementLogList.mockResolvedValue(page([LOG(), LOG({ id: 'l2', occurredOn: '2026-09-03', title: '누수 점검', type: 'INSPECTION', attachments: [], source: { resourceType: 'TICKET' } })]));
  api.getLatestOwnershipVerification.mockResolvedValue({ id: 'a1', ownershipId: 'o1', status: 'VERIFIED', createdAt: '2026-09-02T00:00:00.000Z', finishedAt: '2026-09-02T01:00:00.000Z' });
  api.getPropertyOwnership.mockResolvedValue({ id: 'o1', verificationStatus: 'VERIFIED', verifiedAt: '2026-09-05T01:00:00.000Z', verificationExpiresAt: '2027-09-05T01:00:00.000Z', isActive: true });
  api.getDocumentList.mockResolvedValue(page([]));
});

describe('M05 내 자산', () => {
  it('단지별 카드: 머리에 단지 이름·n곳·공실, 호실 줄에 임차인·금액, 공실은 금액 없이, 미인증은 ● 인증 필요(버튼 없음)', async () => {
    renderAt('/landlord/buildings');
    const list = await screen.findByRole('list', { name: '부동산 목록' });
    const complex = within(list).getByRole('region', { name: '래미안' });
    expect(within(complex).getByText('2곳 · 공실 1')).toBeInTheDocument();
    const [leased, vacant] = within(within(complex).getByRole('list', { name: '래미안 호실' })).getAllByRole('listitem');
    expect(within(leased).getByText('101동 101호')).toBeInTheDocument();
    await waitFor(() => expect(within(leased).getByText('김임차 · 5,000만 / 50만')).toBeInTheDocument());
    expect(within(leased).getByText('2026-10-27 종료')).toBeInTheDocument();
    expect(within(leased).queryByText('인증 필요')).not.toBeInTheDocument();
    expect(within(vacant).getByText('공실 · 임차인 없음')).toBeInTheDocument();
    expect(within(vacant).queryByText(/5,000만/)).not.toBeInTheDocument();
    expect(within(vacant).getByText('인증 필요')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /인증하기/ })).not.toBeInTheDocument();

    const summary = screen.getByRole('region', { name: '요약' });
    expect(summary).toHaveTextContent('계약 중1/ 2곳');
    expect(within(summary).getByText('공실 1')).toBeInTheDocument();
  });

  it('거르기 칩·검색으로 거르고, 호실 줄을 누르면 부동산 상세로 간다', async () => {
    renderAt('/landlord/buildings');
    const segments = await screen.findByRole('group', { name: '계약 상태' });
    await userEvent.click(within(segments).getByRole('button', { name: /^공실\s*1$/ }));
    expect(within(screen.getByRole('list', { name: '래미안 호실' })).getAllByRole('listitem')).toHaveLength(1);

    await userEvent.click(within(segments).getByRole('button', { name: /^전체\s*2$/ }));
    await userEvent.type(screen.getByRole('searchbox', { name: '주소·단지명 검색' }), '없는 단지');
    expect(screen.getByText('조건에 맞는 부동산이 없어요')).toBeInTheDocument();

    await userEvent.clear(screen.getByRole('searchbox', { name: '주소·단지명 검색' }));
    await userEvent.click(screen.getByRole('button', { name: '래미안 101동 101호 상세' }));
    expect(where()).toBe('/landlord/properties/p1');
  });

  it('부동산이 없으면 안내와 [부동산 등록]', async () => {
    api.getPropertyList.mockResolvedValue(page([]));
    api.getContractList.mockResolvedValue(page([]));
    renderAt('/landlord/buildings');
    const empty = await screen.findByRole('region', { name: '부동산 없음' });
    await userEvent.click(within(empty).getByRole('button', { name: '부동산 등록' }));
    expect(where()).toBe('/landlord/properties/new');
  });

  it('예전 소유 호실이 있으면 맨 아래에 "예전 소유 호실 n곳" 줄, 누르면 예전 소유 목록으로 간다', async () => {
    api.getPropertyList.mockImplementation(({ relation, size }) =>
      Promise.resolve(relation === 'OWNER' ? page([PROPERTY, VACANT]) : { data: [], meta: { page: 1, size, total: 2, hasNext: true } }),
    );
    renderAt('/landlord/buildings');
    const row = await screen.findByRole('button', { name: /예전 소유 호실/ });
    expect(row).toHaveTextContent('2곳');
    expect(api.getPropertyList).toHaveBeenCalledWith(expect.objectContaining({ relation: 'FORMER_OWNER', size: 1 }));
    await userEvent.click(row);
    expect(where()).toBe('/landlord/properties?relation=FORMER_OWNER');
  });

  it('예전 소유 호실이 없으면 줄도 없다', async () => {
    renderAt('/landlord/buildings');
    await screen.findByRole('list', { name: '부동산 목록' });
    await waitFor(() => expect(api.getPropertyList).toHaveBeenCalledWith(expect.objectContaining({ relation: 'FORMER_OWNER', size: 1 })));
    expect(screen.queryByRole('button', { name: /예전 소유 호실/ })).not.toBeInTheDocument();
  });

  it('지금 소유한 호실이 없어도 예전 소유가 있으면 줄을 둔다', async () => {
    api.getPropertyList.mockImplementation(({ relation, size }) =>
      Promise.resolve(relation === 'OWNER' ? page([]) : { data: [], meta: { page: 1, size, total: 1, hasNext: false } }),
    );
    renderAt('/landlord/buildings');
    await screen.findByRole('region', { name: '부동산 없음' });
    expect(await screen.findByRole('button', { name: /예전 소유 호실/ })).toHaveTextContent('1곳');
  });

  it('오류는 안내로, 401은 onUnauthorized', async () => {
    api.getPropertyList.mockRejectedValue(unauthorized());
    const { onUnauthorized } = renderAt('/landlord/buildings');
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });
});

describe('M06 부동산 상세', () => {
  it('요약 카드: 칩·준공연도·임차인·보증금·월세·계약 기간', async () => {
    renderAt('/landlord/properties/p1');
    const summary = await screen.findByRole('region', { name: '요약' });
    expect(within(banner()).getByRole('heading', { name: '래미안 101동 101호' })).toBeInTheDocument();
    await waitFor(() => expect(within(summary).getByText('쓰리룸 · 전용 84.92m² · 2009년 준공')).toBeInTheDocument());
    expect(within(summary).getByText('✓ 인증 완료')).toBeInTheDocument();
    expect(within(summary).getByText('임대중')).toBeInTheDocument();
    expect(await within(summary).findByText('5,000만')).toBeInTheDocument();
    expect(within(summary).getByText('50만')).toBeInTheDocument();
    expect(within(summary).getByText('김임차')).toBeInTheDocument();
    expect(within(summary).getByText('2024-10-28 시작 · 2026-10-27 종료')).toBeInTheDocument();
  });

  it('탭 없이 카드를 쌓는다: 호실 정보(주소·법정동·동호·면적·등록일), 건축물대장 대조 카드는 소유 관계 인증일만, 등기 고유번호 없음', async () => {
    renderAt('/landlord/properties/p1');
    const info = await screen.findByRole('region', { name: '호실 정보' });
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    // 법정동은 주소 바로 아래 줄이다
    const labels = await within(info).findAllByRole('term');
    expect(labels.map((term) => term.textContent).slice(0, 3)).toEqual(['주소', '법정동', '동·호']);
    expect(await within(info).findByText('서울특별시 강남구 역삼동')).toBeInTheDocument();
    expect(within(info).getByText('101동 101호')).toBeInTheDocument();
    expect(within(info).getByText('2026-09-02')).toBeInTheDocument();
    const sealed = await screen.findByRole('region', { name: '건축물대장 대조 완료' });
    expect(sealed).toHaveTextContent('대장의 소유자와 일치 · 2026-09-05');
    expect(sealed).not.toHaveTextContent('SHA-256');
    expect(screen.queryByText(/고유번호/)).not.toBeInTheDocument();
    expect(screen.queryByText(/등기부 대조/)).not.toBeInTheDocument();
  });

  it('인증 시도 기록 없이 인증된 호실(운영자 처리·시드)도 대조 카드를 보여 준다', async () => {
    api.getLatestOwnershipVerification.mockResolvedValue(null);
    renderAt('/landlord/properties/p1');
    const sealed = await screen.findByRole('region', { name: '건축물대장 대조 완료' });
    expect(sealed).toHaveTextContent('대장의 소유자와 일치 · 2026-09-05');
  });

  it('대조 카드 오른쪽에 인증 만료까지 남은 날을 보여 준다', async () => {
    api.getPropertyOwnership.mockResolvedValue({ ...VERIFIED_OWNERSHIP, verificationExpiresAt: '2099-09-05T01:00:00.000Z' });
    renderAt('/landlord/properties/p1');
    expect(await screen.findByRole('region', { name: '건축물대장 대조 완료' })).toHaveTextContent(/만료까지\d+일/);
  });

  it('만료일이 지났으면 남은 날을 감춘다', async () => {
    api.getPropertyOwnership.mockResolvedValue({ ...VERIFIED_OWNERSHIP, verificationExpiresAt: '2001-09-05T01:00:00.000Z' });
    renderAt('/landlord/properties/p1');
    expect(await screen.findByRole('region', { name: '건축물대장 대조 완료' })).not.toHaveTextContent('만료까지');
  });

  // 만료(서버가 EXPIRED로 내려 줌): 위 카드가 만료와 막히는 일을 알리고, 아래 대조 카드는 회색 "지난 대조"로만 남는다.
  it('인증이 만료되면 위 카드가 만료·막히는 일·[인증 다시 하기]를 보여 주고, 대조 카드는 지난 대조로 바뀐다', async () => {
    api.getProperty.mockResolvedValue({ ...PROPERTY, myRelation: { ...PROPERTY.myRelation, verificationStatus: 'EXPIRED' } });
    api.getPropertyOwnership.mockResolvedValue({ ...VERIFIED_OWNERSHIP, verificationExpiresAt: '2026-10-01T01:00:00.000Z' });
    renderAt('/landlord/properties/p1');
    const verify = await screen.findByRole('region', { name: '권리자 인증' });
    expect(within(verify).getByText('권리자 인증이 만료됐어요')).toBeInTheDocument();
    expect(verify).toHaveTextContent('2026-10-01에 끝났어요');
    expect(verify).toHaveTextContent('이 호실의 계약을 보거나 등록·수정할 수 없고, 면적·층 수정과 하우스 로그를 호실 이력으로 남기는 일도 막혀요');
    expect(within(verify).getByRole('button', { name: '인증 다시 하기' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: '지난 건축물대장 대조' })).toHaveTextContent('2026-09-05 대조 · 만료됨');
    expect(screen.queryByRole('region', { name: '건축물대장 대조 완료' })).not.toBeInTheDocument();
  });

  // #296 만료면 서버가 이 호실 계약을 내주지 않아 목록이 비어 온다. 지워진 것처럼 "계약이 없어요"로 보이면 안 된다.
  it('인증이 만료돼 계약 목록이 비어 오면 "계약이 없어요" 대신 다시 인증하면 보인다고 알린다', async () => {
    api.getProperty.mockResolvedValue({ ...PROPERTY, myRelation: { ...PROPERTY.myRelation, verificationStatus: 'EXPIRED' } });
    api.getPropertyOwnership.mockResolvedValue({ ...VERIFIED_OWNERSHIP, verificationExpiresAt: '2026-10-01T01:00:00.000Z' });
    api.getContractList.mockResolvedValue(page([]));
    renderAt('/landlord/properties/p1');
    const contracts = await screen.findByRole('region', { name: '계약' });
    expect(await within(contracts).findByText('권리자 인증을 다시 하면 이 호실의 계약이 다시 보여요')).toBeInTheDocument();
    expect(within(contracts).queryByText('등록한 계약이 없어요')).not.toBeInTheDocument();
  });

  it('인증이 유효한데 계약이 없으면 지금처럼 "등록한 계약이 없어요"', async () => {
    api.getContractList.mockResolvedValue(page([]));
    renderAt('/landlord/properties/p1');
    const contracts = await screen.findByRole('region', { name: '계약' });
    expect(await within(contracts).findByText('등록한 계약이 없어요')).toBeInTheDocument();
  });

  it('만료 전 갱신 기간에는 지금처럼 "…에 끝나요" 갱신 안내다', async () => {
    const soon = new Date(Date.now() + 10 * 86400000).toISOString();
    api.getPropertyOwnership.mockResolvedValue({ ...VERIFIED_OWNERSHIP, verificationExpiresAt: soon });
    renderAt('/landlord/properties/p1');
    const verify = await screen.findByRole('region', { name: '권리자 인증' });
    expect(within(verify).getByText('권리자 인증 갱신')).toBeInTheDocument();
    expect(verify).toHaveTextContent('에 끝나요');
    expect(verify).not.toHaveTextContent('할 수 없어요');
  });

  it('하단 고정 버튼: 임차인이 연결된 지금 계약이면 [OOO님과 대화]로 대화를 연다', async () => {
    api.postThread.mockResolvedValue({ id: 'th1' });
    renderAt('/landlord/properties/p1');
    await userEvent.click(await screen.findByRole('button', { name: '김임차님과 대화' }));
    expect(api.postThread).toHaveBeenCalledWith({ contextType: 'CONTRACT', contextId: 'c1' });
    expect(where()).toBe('/landlord/threads/th1');
  });

  it('하단 고정 버튼: 임차인 계정이 연결되지 않았으면 대화 대신 [임차인 초대], 계약 카드에 안내', async () => {
    api.getContractList.mockResolvedValue(page([{ ...CONTRACT, tenant: { ...CONTRACT.tenant, userId: null } }]));
    renderAt('/landlord/properties/p1');
    const card = await screen.findByRole('region', { name: '계약' });
    expect(await within(card).findByText(/김임차님이 아직 앱에 연결되지 않았어요/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /님과 대화/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '임차인 초대' }));
    expect(where()).toBe('/landlord/contracts/c1/invite');
  });

  it('하단 고정 버튼: 인증된 공실이면 [계약 등록]', async () => {
    api.getProperty.mockResolvedValue({ ...VACANT, myRelation: { ...VACANT.myRelation, verificationStatus: 'VERIFIED' } });
    api.getContractList.mockResolvedValue(page([]));
    renderAt('/landlord/properties/p2');
    await userEvent.click(await screen.findByRole('button', { name: '계약 등록' }));
    expect(where()).toMatch(/^\/landlord\/contracts\/new/);
  });

  it('계약 카드의 계약을 누르면 계약 관리로 간다', async () => {
    renderAt('/landlord/properties/p1');
    const card = await screen.findByRole('region', { name: '계약' });
    await userEvent.click(await within(card).findByRole('button', { name: /김임차/ }));
    expect(where()).toBe('/landlord/contracts/c1');
  });

  it('#301 계약 카드: 이전 소유자의 진행 중 계약이 있으면 종료일만 안내한다', async () => {
    api.getPreviousOwnerContractNotice.mockResolvedValue({ endDate: '2028-02-28' });
    renderAt('/landlord/properties/p1');
    expect(
      await screen.findByText('이 호실에 이전 소유자가 등록한 진행 중 계약이 있어요(2028-02-28 종료). 임차인과 새 계약을 등록하고 초대해 주세요.'),
    ).toBeInTheDocument();
    expect(api.getPreviousOwnerContractNotice).toHaveBeenCalledWith('p1');
  });

  it('#290 계약 카드: 인증된 소유자면 다른 소유자가 등록한 계약을 등록한 소유자 이름과 함께 보여 준다', async () => {
    const theirs = { ...CONTRACT, id: 'c9', tenantName: '박공동', landlord: { id: 'u9', name: '이공유' } };
    api.getContractList.mockImplementation((params) => Promise.resolve(page(params?.coOwners ? [theirs] : [CONTRACT])));
    renderAt('/landlord/properties/p1');
    const coOwnerList = await screen.findByRole('list', { name: '다른 소유자의 계약 목록' });
    expect(coOwnerList).toHaveTextContent('박공동');
    expect(coOwnerList).toHaveTextContent('등록한 소유자 · 이공유');
    expect(api.getContractList).toHaveBeenCalledWith(expect.objectContaining({ propertyId: 'p1', coOwners: 'true' }));
  });

  it('문서 카드는 최근 문서와 [문서함 열기]로 그 호실 문서함에 간다', async () => {
    api.getPropertyDocumentBox.mockResolvedValue({
      property: { id: 'p1', displayName: '래미안 101동 101호' },
      documentCount: 1,
      ownerships: [{ id: 'o1', isActive: true, isUploadable: true, documents: [{ id: 'd1', fileName: '등기부.pdf', documentType: 'REGISTRY_CERTIFICATE', mimeType: 'application/pdf', sizeBytes: 1000, createdAt: '2026-10-01T00:00:00.000Z' }] }],
      contracts: [],
    });
    renderAt('/landlord/properties/p1');
    const recent = await screen.findByRole('list', { name: '최근 문서' });
    expect(within(recent).getByText('등기부.pdf')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '문서함 열기 1' }));
    expect(where()).toBe('/landlord/documents?propertyId=p1');
  });

  it('하우스 로그 카드: 최근 기록과 [전체 보기]는 호실 필터로 간다', async () => {
    renderAt('/landlord/properties/p1');
    const recent = await screen.findByRole('list', { name: '최근 하우스 로그' });
    expect(within(recent).getByText('보일러 수리 완료')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '전체 보기' }));
    expect(where()).toBe('/landlord/logs?propertyId=p1');
  });

  it('⋯ 메뉴는 이동형 동작과 맨 아래 [호실 삭제]', async () => {
    renderAt('/landlord/properties/p1');
    await userEvent.click(await within(banner()).findByRole('button', { name: '더보기' }));
    const menu = screen.getByRole('menu', { name: '더보기' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['하우스 로그 기록 추가', '수리·점검', '호실 삭제']);
    await userEvent.click(within(menu).getByRole('menuitem', { name: '하우스 로그 기록 추가' }));
    expect(where()).toBe('/landlord/properties/p1/logs/new');
  });

  it('없는 호실이면 오류 안내', async () => {
    api.getProperty.mockRejectedValue(Object.assign(new Error('404'), { response: { status: 404, data: { error: { code: 'PROPERTY_NOT_FOUND', message: '호실을 찾을 수 없습니다.' } } } }));
    renderAt('/landlord/properties/p9');
    expect(await screen.findByText('호실을 찾을 수 없습니다.')).toBeInTheDocument();
  });
});

describe('M07 계약 관리', () => {
  it('현재 계약 행과 D-day, 하단은 [계약 수정]만이고 갱신 진행·[갱신 의사 묻기]는 없다', async () => {
    renderAt('/landlord/contracts/c1');
    const card = await screen.findByRole('region', { name: '현재 계약' });
    expect(within(banner()).getByRole('heading', { name: '계약 · 101동 101호' })).toBeInTheDocument();
    expect(within(card).getByText('D-7')).toBeInTheDocument();
    expect(within(card).getByText('김임차 · 초대 수락')).toBeInTheDocument();
    expect(within(card).getByText('50,000,000원')).toBeInTheDocument();
    expect(within(card).getByText('500,000원 · 매월 25일')).toBeInTheDocument();
    expect(within(card).getByText('월세 · 갱신 1회 남음')).toBeInTheDocument();
    // 임차인 대화는 부동산 상세 [기본 정보]에서만 연다
    expect(screen.queryByRole('button', { name: /님과 대화/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '갱신 진행' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /갱신 의사 묻기/ })).not.toBeInTheDocument();
    expect(screen.queryByText('준비 중')).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: '하단 메뉴' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '계약 수정' }));
    expect(where()).toBe('/landlord/contracts/c1/edit');
  });

  // 첨부 문서: 이 계약의 문서(GET /documents?resourceType=CONTRACT&resourceId) 최근 3개, [문서함에서 보기]는 이 호실 문서함
  it('첨부 문서는 이 계약의 문서를 최근 순 3개와 문서 수로 보여 주고, [문서함에서 보기]는 이 호실 문서함으로 간다', async () => {
    const doc = (id, fileName, createdAt, extra = {}) => ({ id, fileName, documentType: 'CONTRACT_DOCUMENT', mimeType: 'application/pdf', sizeBytes: 1024, createdAt, ...extra });
    api.getDocumentList.mockResolvedValue(
      page([
        doc('d1', '가장_예전.pdf', '2026-01-01T00:00:00.000Z'),
        doc('d2', '계약서.pdf', '2026-03-01T00:00:00.000Z'),
        doc('d3', '입주_사진.jpg', '2026-03-02T00:00:00.000Z', { documentType: 'MOVE_PHOTO', mimeType: 'image/jpeg' }),
        doc('d4', '신고필증.pdf', '2026-03-04T00:00:00.000Z', { documentType: 'LEASE_REPORT' }),
      ]),
    );
    renderAt('/landlord/contracts/c1');
    const docs = await screen.findByRole('region', { name: /첨부 문서/ });
    const rows = await within(docs).findAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining('신고필증.pdf'), expect.stringContaining('입주_사진.jpg'), expect.stringContaining('계약서.pdf')]);
    expect(within(docs).queryByText('가장_예전.pdf')).not.toBeInTheDocument();
    expect(within(docs).getByRole('heading', { name: /^첨부 문서\s*4$/ })).toBeInTheDocument();
    expect(within(docs).queryByText('준비 중')).not.toBeInTheDocument();
    expect(api.getDocumentList).toHaveBeenCalledWith(expect.objectContaining({ resourceType: 'CONTRACT', resourceId: 'c1' }));

    await userEvent.click(within(docs).getByRole('button', { name: /문서함에서 보기/ }));
    expect(where()).toBe('/landlord/documents?propertyId=p1');
  });

  it('첨부 문서가 없으면 안내만 보인다', async () => {
    renderAt('/landlord/contracts/c1');
    const docs = await screen.findByRole('region', { name: /첨부 문서/ });
    expect(await within(docs).findByText('아직 이 계약에 올린 문서가 없어요')).toBeInTheDocument();
  });

  it('끝난(읽기 전용) 계약은 [계약 수정]이 비활성', async () => {
    api.getContract.mockResolvedValueOnce({ ...CONTRACT, isReadOnly: true });
    renderAt('/landlord/contracts/c1');
    expect(await screen.findByRole('button', { name: '계약 수정' })).toBeDisabled();
  });

  it('끝난 계약은 이미 있는 대화방을 [지난 대화 보기]로 연다(새로 만들지 않는다)', async () => {
    api.getContract.mockResolvedValue({ ...CONTRACT, status: 'EXPIRED', isReadOnly: true });
    api.getThreadList.mockResolvedValue(page([{ id: 'th-old' }]));
    renderAt('/landlord/contracts/c1');
    await userEvent.click(await screen.findByRole('button', { name: '김임차님과의 대화 보기' }));
    expect(api.getThreadList).toHaveBeenCalledWith({ contextType: 'CONTRACT', contextId: 'c1', size: 1 });
    expect(api.postThread).not.toHaveBeenCalled();
    expect(where()).toBe('/landlord/threads/th-old');
  });

  it('끝난 계약에 대화방이 없으면 버튼이 없다', async () => {
    api.getContract.mockResolvedValue({ ...CONTRACT, status: 'TERMINATED', isReadOnly: true });
    api.getThreadList.mockResolvedValue(page([]));
    renderAt('/landlord/contracts/c1');
    await screen.findByRole('region', { name: '지난 계약' });
    await waitFor(() => expect(api.getThreadList).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /대화/ })).not.toBeInTheDocument();
  });

  it('끝난 계약은 지난 계약: 갱신 안내가 없고 [계약 수정]은 비활성', async () => {
    api.getContract.mockResolvedValue({ ...CONTRACT, status: 'EXPIRED', daysUntilEnd: null, isReadOnly: true });
    api.getThreadList.mockResolvedValue(page([]));
    renderAt('/landlord/contracts/c1');
    const card = await screen.findByRole('region', { name: '지난 계약' });
    expect(within(card).getByText('만료')).toBeInTheDocument();
    expect(within(card).queryByText(/갱신 \d회 남음/)).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '현재 계약' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '갱신 진행' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /갱신 의사 묻기/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/계약갱신청구권/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '계약 수정' })).toBeDisabled();
  });

  it('진행 중 계약은 지난 대화방을 찾지 않는다', async () => {
    renderAt('/landlord/contracts/c1');
    await screen.findByRole('region', { name: '현재 계약' });
    expect(api.getThreadList).not.toHaveBeenCalled();
  });

  it('401이면 onUnauthorized', async () => {
    api.getContract.mockRejectedValue(unauthorized());
    const { onUnauthorized } = renderAt('/landlord/contracts/c1');
    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
  });
});

describe('M08 하우스 로그', () => {
  it('월별로 묶고, 수정·삭제 동작은 없다(안내 문구도 없음, B8). 행을 누르면 기록 상세', async () => {
    renderAt('/landlord/logs');
    const october = await screen.findByRole('region', { name: '2026년 10월' });
    expect(within(october).getByText(/101동 101호/)).toBeInTheDocument();
    expect(within(october).getByText(/보일러 수리 완료/)).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: '2026년 9월' })).getByText(/수리 요청/)).toBeInTheDocument();
    expect(screen.queryByText(/하우스 로그는 수정·삭제할 수 없습니다/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /삭제|수정/ })).not.toBeInTheDocument();

    await userEvent.click(within(october).getByRole('button'));
    expect(where()).toBe('/landlord/logs/l1');
  });

  it('유형 칩은 현재 type 그대로, 고르면 그 type 으로 다시 부른다', async () => {
    renderAt('/landlord/logs');
    const chips = await screen.findByRole('group', { name: '유형' });
    expect(within(chips).getAllByRole('button').map((chip) => chip.textContent)).toEqual(['전체', '수리', '점검', '메모', '수리 요청 완료']);
    await userEvent.click(within(chips).getByRole('button', { name: '점검' }));
    await waitFor(() => expect(api.getManagementLogList).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'INSPECTION' })));
  });

  it('방 칩(거르기 시트 안)은 전체 + 9가지 + 방 없음, 여러 개 고르면 쉼표로, 전체를 누르면 풀린다', async () => {
    renderAt('/landlord/logs');
    // 방 칩 줄은 시안대로 상단 바 거르기 아이콘의 시트로 옮겼다(docs/24 Q5).
    await userEvent.click(await within(banner()).findByRole('button', { name: '호실·방 거르기' }));
    const chips = within(screen.getByRole('dialog', { name: '호실·방 거르기' })).getByRole('group', { name: '방' });
    expect(within(chips).getAllByRole('button').map((chip) => chip.textContent)).toEqual([
      '전체', '현관', '거실', '주방', '욕실·화장실', '침실', '다용도실', '베란다', '보일러실', '기타', '방 없음',
    ]);
    expect(within(chips).getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(chips).getByRole('button', { name: '방 없음' }));
    await userEvent.click(within(chips).getByRole('button', { name: '주방' }));
    expect(within(chips).getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'false');
    await waitFor(() => expect(api.getManagementLogList).toHaveBeenLastCalledWith(expect.objectContaining({ room: 'KITCHEN,NONE' })));
    await userEvent.click(within(chips).getByRole('button', { name: '전체' }));
    await waitFor(() => expect(api.getManagementLogList).toHaveBeenLastCalledWith(expect.objectContaining({ room: undefined })));
  });

  it('기록 줄에 방을 보여 준다', async () => {
    api.getManagementLogList.mockResolvedValue(page([LOG({ room: 'BOILER_ROOM' })]));
    renderAt('/landlord/logs');
    const october = await screen.findByRole('region', { name: '2026년 10월' });
    expect(within(october).getByText(/보일러실/)).toBeInTheDocument();
  });

  it('필터 아이콘으로 호실을 고르면 주소에 남긴다', async () => {
    renderAt('/landlord/logs');
    await userEvent.click(await within(banner()).findByRole('button', { name: '호실·방 거르기' }));
    const dialog = screen.getByRole('dialog', { name: '호실·방 거르기' });
    await userEvent.click(await within(dialog).findByRole('button', { name: '래미안 101동 102호' }));
    expect(where()).toBe('/landlord/logs?propertyId=p2');
    await waitFor(() => expect(api.getManagementLogList).toHaveBeenLastCalledWith(expect.objectContaining({ propertyId: 'p2' })));
  });

  it('기록이 없으면 빈 안내', async () => {
    api.getManagementLogList.mockResolvedValue(page([]));
    renderAt('/landlord/logs');
    expect(await screen.findByText('아직 하우스 로그가 없어요')).toBeInTheDocument();
  });
});

function banner() {
  return screen.getByRole('banner');
}
