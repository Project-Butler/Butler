// 하우스 로그 PC 화면(1단계): 집 선택(U-02), 거르기 카드(시안 E, U-05), 표 열(U-06).
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pickOption } from '../../../support/select';

vi.mock('@butler/api-client', () => ({
  queryKey: new Proxy({}, { get: (_, name) => String(name) }),
  getPropertyList: vi.fn(),
  getPropertyOwnershipList: vi.fn(),
  getContractList: vi.fn(),
  getRenewalNoticeList: vi.fn(),
  getManagementLogList: vi.fn(),
  getManagementLog: vi.fn(),
  getTicketList: vi.fn(),
  getUploadRules: vi.fn(),
  postDocumentDownloadUrl: vi.fn(),
}));

import { getContractList, getManagementLogList, getPropertyList, getPropertyOwnershipList, getRenewalNoticeList, getTicketList } from '@butler/api-client';
import { ManagementLogListPage } from '../../../../src/landlord/web/pages/ManagementLogListPage';

const home = (id, complexName, unitNo) => ({
  id,
  complex: { id: `c-${id}`, name: complexName, roadAddress: `${complexName} 도로명 1` },
  buildingNo: '101',
  unitNo,
  displayName: `${complexName} 101동 ${unitNo}호`,
  myRelation: { verificationStatus: 'VERIFIED' },
});
const HOME_A = home('p1', '하늘숲아파트', '1203');
const HOME_B = home('p2', '푸른마을', '702');
const FORMER = home('p9', '예전아파트', '301');

const log = (overrides) => ({
  id: 'log-1',
  propertyId: 'p1',
  property: HOME_A,
  type: 'REPAIR',
  scope: 'PRIVATE',
  room: 'KITCHEN',
  title: '주방 수전 교체',
  content: '카트리지 교체',
  occurredOn: '2026-11-21',
  cost: 180000,
  attachments: [],
  author: { id: 'me' },
  source: null,
  isReadOnly: false,
  ...overrides,
});

const page = (items) => ({ data: items, meta: { page: 1, size: 20, total: items.length, hasNext: false } });

const mockHomes = (owned, former = []) => {
  vi.mocked(getPropertyList).mockImplementation(async ({ relation }) => page(relation === 'OWNER' ? owned : former));
};

const renderPage = (props = {}) => {
  const handlers = { onNavigate: vi.fn(), onOpenModal: vi.fn(), onCloseModal: vi.fn() };
  render(<ManagementLogListPage modal={null} {...handlers} {...props} />);
  return handlers;
};

// 표의 목록 요청(20건씩). 타임라인은 100건씩 끝까지 따로 읽는다.
const tableCalls = () => vi.mocked(getManagementLogList).mock.calls.filter(([params]) => params.size !== 100);
const lastListParams = () => tableCalls().at(-1)[0];

// 타임라인 데이터(소유 관계·계약·통지)는 기본으로 비어 있다.
beforeEach(() => {
  vi.mocked(getPropertyOwnershipList).mockResolvedValue(page([]));
  vi.mocked(getContractList).mockResolvedValue(page([]));
  vi.mocked(getRenewalNoticeList).mockResolvedValue([]);
});

describe('하우스 로그 집 선택 (U-02)', () => {
  beforeEach(() => {
    vi.mocked(getPropertyList).mockReset();
    vi.mocked(getManagementLogList).mockReset();
    vi.mocked(getTicketList).mockReset();
    vi.mocked(getManagementLogList).mockResolvedValue(page([log()]));
    vi.mocked(getTicketList).mockResolvedValue(page([]));
  });

  it('활성 소유 집이 2개 이상이면 집 고르기 화면 없이 모든 집(?all=1)으로 바로 간다(docs/24 D-03)', async () => {
    mockHomes([HOME_A, HOME_B], [FORMER]);
    const { onNavigate } = renderPage();
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('logs', { all: true }, { replace: true }));
    expect(screen.queryByRole('button', { name: /하늘숲아파트 101동 1203호/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '모든 집 기록 보기' })).not.toBeInTheDocument();
    expect(getTicketList).not.toHaveBeenCalled();
  });

  it('활성 소유 집이 1개면 카드 없이 그 집 표로 바로 간다', async () => {
    mockHomes([HOME_A], [FORMER]);
    const { onNavigate } = renderPage();
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('logs', { propertyId: 'p1' }, { replace: true }));
    expect(getTicketList).not.toHaveBeenCalled();
  });

  it('all=1(전체 호실)이면 집이 2개 이상이어도 표를 보여 준다', async () => {
    mockHomes([HOME_A, HOME_B]);
    renderPage({ showAll: true });
    expect(await screen.findByRole('region', { name: '기록 찾기' })).toBeInTheDocument();
    expect(await screen.findByText('주방 수전 교체')).toBeInTheDocument();
    expect(getTicketList).not.toHaveBeenCalled();
  });

  it('기록 주소(/logs/:logId)로 들어오면 카드가 아니라 표 + 상세 패널', async () => {
    mockHomes([HOME_A, HOME_B]);
    renderPage({ selectedLogId: 'log-1' });
    expect(await screen.findByRole('region', { name: '기록 찾기' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '모든 집 기록 보기' })).not.toBeInTheDocument();
  });
});

describe('하우스 로그 거르기 카드 (시안 E)', () => {
  beforeEach(() => {
    vi.mocked(getPropertyList).mockReset();
    vi.mocked(getManagementLogList).mockReset();
    vi.mocked(getTicketList).mockReset();
    mockHomes([HOME_A, HOME_B]);
    vi.mocked(getManagementLogList).mockResolvedValue(page([log(), log({ id: 'log-2', room: null, title: '관리비 확인', type: 'NOTE', cost: null })]));
  });

  it('유형은 여러 개, 아무것도 안 고르면 전체에 체크, 전체를 누르면 풀린다. 방 거르기는 없다(#388)', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    const typeRow = screen.getByRole('group', { name: '유형' });
    expect(screen.queryByRole('group', { name: '방' })).toBeNull();
    expect(within(typeRow).getByRole('checkbox', { name: '전체' })).toHaveAttribute('aria-checked', 'true');

    await userEvent.click(within(typeRow).getByRole('checkbox', { name: '메모' }));
    await userEvent.click(within(typeRow).getByRole('checkbox', { name: '수리' }));
    expect(within(typeRow).getByRole('checkbox', { name: '전체' })).toHaveAttribute('aria-checked', 'false');
    await waitFor(() => expect(lastListParams()).toMatchObject({ propertyId: 'p1', type: 'REPAIR,NOTE' }));

    await userEvent.click(within(typeRow).getByRole('checkbox', { name: '전체' }));
    expect(within(typeRow).getByRole('checkbox', { name: '전체' })).toHaveAttribute('aria-checked', 'true');
    await waitFor(() => expect(lastListParams()).toMatchObject({ type: undefined }));
    expect(lastListParams().room).toBeUndefined();
  });

  it('[기록 추가]는 거르기 첫 줄(호실 칸과 같은 줄) 오른쪽, 검색은 둘째 줄(유형 칩 줄) 오른쪽에 있다(#426)', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    const filters = screen.getByRole('region', { name: '기록 찾기' });
    const button = within(filters).getByRole('button', { name: '기록 추가' });
    expect(button.closest('div.flex')).toContainElement(within(filters).getByRole('button', { name: '호실' }));
    const search = within(filters).getByRole('searchbox', { name: '검색' });
    expect(search.closest('div.flex.gap-4')).toContainElement(within(filters).getByRole('group', { name: '유형' }));
    expect(within(screen.getByRole('region', { name: '기록' })).queryByRole('searchbox')).toBeNull();
  });

  it('기록 머리는 표 머리: 기록 n건 · 칸 이름, 정렬 문구는 없다(#426)', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    const head = screen.getByTestId('log-list-head');
    expect(within(head).getByRole('heading', { name: '기록' })).toBeInTheDocument();
    expect([...head.children].slice(1).map((cell) => cell.textContent)).toEqual(['방', '날짜', '비용']);
    expect(head).toHaveClass('grid-cols-log');
    expect(screen.queryByText('최근 날짜 순')).toBeNull();
  });

  it('0건이면 표 머리 칸 이름만 숨기고, 1건 이상이면 보인다(#458)', async () => {
    vi.mocked(getManagementLogList).mockResolvedValue(page([]));
    renderPage({ propertyId: 'p1' });
    const head = await screen.findByTestId('log-list-head');
    await waitFor(() => expect(within(head).getByText('0건')).toBeInTheDocument());
    [...head.children].slice(1).forEach((cell) => {
      expect(cell).toHaveClass('invisible');
      expect(cell).toHaveAttribute('aria-hidden', 'true');
    });
  });

  it('전체 호실이면 표 머리 셋째 칸이 호실 · 방이다(#426)', async () => {
    renderPage({ showAll: true });
    const head = await screen.findByTestId('log-list-head');
    expect(head).toHaveClass('grid-cols-log-all');
    expect(head.children[1]).toHaveTextContent('호실 · 방');
  });

  it('검색어는 앞뒤 공백을 빼고 잠시 뒤에 보내고, ×로 지운다', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    await userEvent.type(screen.getByRole('searchbox', { name: '검색' }), '  수전 ');
    await waitFor(() => expect(lastListParams()).toMatchObject({ q: '수전' }));

    await userEvent.click(screen.getByRole('button', { name: '검색어 지우기' }));
    expect(screen.getByRole('searchbox', { name: '검색' })).toHaveValue('');
    await waitFor(() => expect(lastListParams()).toMatchObject({ q: undefined }));
  });

  it('공백만 적으면 검색어를 보내지 않는다', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    const before = tableCalls().length;
    await userEvent.type(screen.getByRole('searchbox', { name: '검색' }), '   ');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(tableCalls().length).toBe(before);
  });

  it('호실 칸: 전체 호실을 고르면 all, 집을 고르면 그 집으로', async () => {
    mockHomes([HOME_A, HOME_B], [FORMER]);
    const { onNavigate } = renderPage({ propertyId: 'p1' });
    const select = await screen.findByRole('button', { name: '호실' });
    // 소유가 끝난 집도 고를 수 있다(목록이 늦게 와도 열어 둔 채 기다린다).
    await userEvent.click(select);
    await screen.findByRole('option', { name: FORMER.displayName });
    await userEvent.click(screen.getByRole('option', { name: '전체 호실' }));
    expect(onNavigate).toHaveBeenCalledWith('logs', { all: true }, { replace: true });
    await pickOption(select, HOME_B.displayName);
    expect(onNavigate).toHaveBeenCalledWith('logs', { propertyId: 'p2' }, { replace: true });
  });

  it('조건에 맞는 기록이 없으면 초기화 버튼 없이 안내만', async () => {
    renderPage({ propertyId: 'p1' });
    await screen.findByText('주방 수전 교체');
    vi.mocked(getManagementLogList).mockResolvedValue(page([]));
    await userEvent.click(within(screen.getByRole('group', { name: '유형' })).getByRole('checkbox', { name: '점검' }));
    expect(await screen.findByText('조건에 맞는 기록이 없어요')).toBeInTheDocument();
    expect(screen.getByText('검색어나 유형을 바꿔 보세요.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /초기화/ })).not.toBeInTheDocument();
  });
});

describe('하우스 로그 표 (U-06)', () => {
  beforeEach(() => {
    vi.mocked(getPropertyList).mockReset();
    vi.mocked(getManagementLogList).mockReset();
    mockHomes([HOME_A, HOME_B]);
    vi.mocked(getManagementLogList).mockResolvedValue(page([log(), log({ id: 'log-2', room: null, title: '관리비 확인', type: 'NOTE', cost: null })]));
  });

  // 기록 줄(docs/24 시안): 표 대신 월별 목록 줄. 한 집이면 방 칸(없으면 -), 전체 호실이면 호실·방 칸.
  const rowOf = async (title) => (await screen.findByText(title)).closest('li');

  it('집을 하나 고르면 호실 칸이 없고, 방(없으면 -)을 보여 준다', async () => {
    renderPage({ propertyId: 'p1' });
    const first = await rowOf('주방 수전 교체');
    expect(within(first).getByText('주방')).toBeInTheDocument();
    expect(within(first).queryByText('하늘숲아파트 101동 1203호')).not.toBeInTheDocument();
    expect(within(await rowOf('관리비 확인')).getByText('-')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: /년 \d+월/ })).toBeInTheDocument();
  });

  it('전체 호실이면 호실·방 칸을 넣고, 줄을 누르면 오른쪽 상세 카드에 연다', async () => {
    renderPage({ showAll: true });
    const first = await rowOf('주방 수전 교체');
    expect(within(first).getByText('하늘숲아파트 101동 1203호')).toBeInTheDocument();
    expect(within(first).getByText('주방')).toBeInTheDocument();
    await userEvent.click(within(first).getByRole('button'));
    expect(within(first).getByRole('button')).toHaveAttribute('aria-current', 'true');
  });
});

describe('앞으로 할 일의 진행 중 수리 요청', () => {
  it('한 호실 화면 맨 위에 진행 중 요청이 보이고 누르면 요청 상세로 간다', async () => {
    vi.mocked(getPropertyList).mockReset();
    vi.mocked(getManagementLogList).mockReset().mockResolvedValue(page([log()]));
    mockHomes([HOME_A]);
    vi.mocked(getTicketList)
      .mockReset()
      .mockResolvedValue(
        page([{ id: 't7', title: '욕실 실리콘 교체', category: 'REPAIR', status: 'IN_PROGRESS', createdAt: '2026-11-28T03:00:00Z' }]),
      );
    const { onNavigate } = renderPage({ propertyId: 'p1' });
    const todo = await screen.findByRole('region', { name: '앞으로 할 일' });
    await userEvent.click(await within(todo).findByRole('button', { name: /욕실 실리콘 교체/ }));
    expect(onNavigate).toHaveBeenCalledWith('ticketDetail', { ticketId: 't7' });
    expect(getTicketList).toHaveBeenCalledWith(expect.objectContaining({ propertyId: 'p1', status: 'OPEN,IN_PROGRESS' }));
  });
});
