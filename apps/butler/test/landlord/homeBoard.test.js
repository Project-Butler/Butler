// #311 후속: 임대인 홈(웹 B안 + 월세 오른쪽 · 앱 C안) 계산 (docs/design/design.md §6-1·§6-3).
// 실패 조건: 할 일 수가 수리 요청 + 통지와 다름 · 이미 기한 안에 통지했거나 구간이 아닌 계약이 통지에 나옴 ·
// 월세가 이번 달 입금일과 다름 · 공실·계약 중 수가 다름 · 단지 칸이 할 일 많은 순 4개가 아님.
import { describe, expect, it } from 'vitest';
import { toHomeBoard } from '../../src/landlord/web/utils/homeBoard';

const TODAY = '2026-11-26';
const page = (items, total = items.length) => ({ items, meta: { page: 1, size: 100, total, hasNext: false } });
const complexA = { id: 'cx-a', name: '서초 한빛마을' };
const complexB = { id: 'cx-b', name: '공덕 리버하임' };
const complexC = { id: 'cx-c', name: '잠실 그린파크' };
const complexD = { id: 'cx-d', name: '정자 숲속마을' };
const complexE = { id: 'cx-e', name: '판교 푸른마을' };
const property = (id, complex, status = 'LEASED') => ({ id, complex, displayName: `${complex.name} ${id}`, status });
const contract = (overrides) => ({
  id: 'c1',
  status: 'ACTIVE',
  monthlyRent: 0,
  rentPaymentDay: null,
  startDate: '2025-01-01',
  endDate: '2027-12-31',
  renewalNotice: null,
  property: property('p1', complexA),
  ...overrides,
});
const ticket = (overrides) => {
  const value = { id: 't1', status: 'OPEN', category: 'REPAIR', isReadOnly: false, createdAt: '2026-11-21T01:00:00Z', property: property('p1', complexA), ...overrides };
  return { ...value, propertyId: value.property.id };
};
const openNotice = (overrides) => ({
  windowStart: '2026-08-28',
  deadline: '2026-12-28',
  safeDeadline: '2026-12-27',
  phase: 'CLOSING_SOON',
  daysUntilDeadline: 32,
  hasDeliveredInTime: false,
  ...overrides,
});

const properties = page([
  property('p1', complexA),
  property('p2', complexA, 'VACANT'),
  property('p3', complexB),
  property('p4', complexC),
  property('p5', complexD, 'VACANT'),
]);

describe('toHomeBoard: 할 일(수리·점검 + 갱신 거절 통지)', () => {
  it('할 일 수 = 처리할 수 있는 확인 필요 수리 요청 + 챙길 통지. 월세는 할 일에 넣지 않는다', () => {
    const board = toHomeBoard({
      today: TODAY,
      properties,
      contracts: page([
        contract({ id: 'c1', renewalNotice: openNotice() }),
        contract({ id: 'c2', monthlyRent: 1000000, rentPaymentDay: 5, property: property('p3', complexB) }),
      ]),
      openTickets: [
        ticket({ id: 't1' }),
        ticket({ id: 't2', createdAt: '2026-11-22T01:00:00Z', property: property('p3', complexB) }),
        ticket({ id: 't3', isReadOnly: true }),
        ticket({ id: 't4', property: property('p-old', complexE) }),
      ],
    });
    expect(board.tickets.map((item) => item.id)).toEqual(['t2', 't1']);
    expect(board.noticeCount).toBe(1);
    expect(board.taskCount).toBe(3);
    expect(board.rent.count).toBe(1);
  });

  it('통지: 구간 안(OPEN·CLOSING_SOON)이고 아직 기한 안 도달 기록이 없는 계약만, 마감이 가까운 것부터', () => {
    const board = toHomeBoard({
      today: TODAY,
      properties,
      openTickets: [],
      contracts: page([
        contract({ id: 'later', renewalNotice: openNotice({ deadline: '2027-03-01', safeDeadline: '2027-02-28', phase: 'OPEN', daysUntilDeadline: 95 }) }),
        contract({ id: 'soon', renewalNotice: openNotice() }),
        contract({ id: 'done', renewalNotice: openNotice({ hasDeliveredInTime: true }) }),
        contract({ id: 'before', renewalNotice: openNotice({ phase: 'BEFORE_WINDOW' }) }),
        contract({ id: 'closed', renewalNotice: openNotice({ phase: 'CLOSED' }) }),
        contract({ id: 'upcoming', status: 'UPCOMING', renewalNotice: openNotice() }),
      ]),
    });
    expect(board.noticeCount).toBe(2);
    expect(board.notice.contract.id).toBe('soon');
    // 막대: 시작(8.28)~권장 마감(12.27) 중 오늘(11.26)의 위치
    expect(board.notice).toMatchObject({ windowStart: '2026-08-28', safeDeadline: '2026-12-27' });
    expect(board.notice.todayPercent).toBeCloseTo((90 / 121) * 100, 5);
  });

  it('통지할 계약이 없으면 notice 는 null', () => {
    const board = toHomeBoard({ today: TODAY, properties, openTickets: [], contracts: page([contract({})]) });
    expect(board.notice).toBeNull();
    expect(board.noticeCount).toBe(0);
  });
});

describe('toHomeBoard: 이번 달 월세 입금', () => {
  it('진행 중 계약 중 월세가 있는 것만, 이번 달 입금일(말일 넘는 날은 말일) 순서. 합계·건수·가장 큰 금액', () => {
    const board = toHomeBoard({
      today: TODAY,
      properties,
      openTickets: [],
      contracts: page([
        contract({ id: 'r31', monthlyRent: 1200000, rentPaymentDay: 31 }),
        contract({ id: 'r5', monthlyRent: 950000, rentPaymentDay: 5 }),
        contract({ id: 'r10', monthlyRent: 2100000, rentPaymentDay: 10 }),
        contract({ id: 'jeonse', monthlyRent: 0, rentPaymentDay: null }),
        contract({ id: 'upcoming', status: 'UPCOMING', monthlyRent: 500000, rentPaymentDay: 3 }),
        contract({ id: 'ends', monthlyRent: 700000, rentPaymentDay: 20, endDate: '2026-11-15' }),
        contract({ id: 'starts', monthlyRent: 800000, rentPaymentDay: 2, startDate: '2026-11-10' }),
      ]),
    });
    expect(board.rent.month).toBe(11);
    expect(board.rent.lastDay).toBe(30);
    expect(board.rent.items.map((item) => [item.contract.id, item.date])).toEqual([
      ['r5', '2026-11-05'],
      ['r10', '2026-11-10'],
      ['r31', '2026-11-30'],
    ]);
    expect(board.rent.total).toBe(4250000);
    expect(board.rent.count).toBe(3);
    expect(board.rent.max).toBe(2100000);
  });
});

describe('toHomeBoard: 계약 중 · 공실', () => {
  it('계약 중 = 진행 중 계약이 있는 호실 수, 전체 = 내 호실 수(meta.total), 공실 = API status VACANT 인 호실', () => {
    const board = toHomeBoard({
      today: TODAY,
      properties,
      openTickets: [],
      contracts: page([
        contract({ id: 'c1', property: property('p1', complexA) }),
        contract({ id: 'c1b', status: 'EXPIRING_SOON', property: property('p1', complexA) }),
        contract({ id: 'c3', property: property('p3', complexB) }),
        contract({ id: 'c4', status: 'UPCOMING', property: property('p4', complexC) }),
      ]),
    });
    expect(board.occupancy).toEqual({ contracted: 2, total: 5, vacant: ['서초 한빛마을 p2', '정자 숲속마을 p5'] });
  });
});

describe('toHomeBoard: 단지별 할 일 칸(앱 초록 카드)', () => {
  it('내 호실 순서로 단지 색을 정하고(index), 할 일이 많은 순으로 4칸. 할 일 0 인 단지도 칸을 채운다', () => {
    const board = toHomeBoard({
      today: TODAY,
      properties: page([...properties.items, property('p6', complexE)]),
      contracts: page([contract({ id: 'n1', renewalNotice: openNotice(), property: property('p4', complexC) })]),
      openTickets: [
        ticket({ id: 't1', property: property('p3', complexB) }),
        ticket({ id: 't2', property: property('p3', complexB) }),
        ticket({ id: 't3', property: property('p1', complexA) }),
      ],
    });
    expect(board.complexes.map(({ name, index, count }) => [name, index, count])).toEqual([
      ['공덕 리버하임', 1, 2],
      ['서초 한빛마을', 0, 1],
      ['잠실 그린파크', 2, 1],
      ['정자 숲속마을', 3, 0],
    ]);
  });
});

describe('toHomeBoard: 불러오는 중', () => {
  it('계약·호실을 아직 못 받았으면 숫자는 null(0 으로 보이지 않게)', () => {
    const board = toHomeBoard({ today: TODAY, properties: null, contracts: null, openTickets: [] });
    expect(board.taskCount).toBeNull();
    expect(board.occupancy).toBeNull();
    expect(board.rent).toBeNull();
    expect(board.complexes).toEqual([]);
  });
});
