// 한 호실 계약 타임라인·작은 카드(#203 P-4b, H-25~H-27·H-30·H-34·H-39).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HouseLogTimeline } from '../../../../src/landlord/web/components/HouseLogTimeline/HouseLogTimeline';
import { classifyContracts, computeAxis, groupDotsByDate, toContractDots, toRecordDots } from '../../../../src/landlord/web/utils/houseLogTimeline';

const TODAY = '2026-11-24';
const notice = { windowStart: '2026-08-28', deadline: '2026-12-28', safeDeadline: '2026-12-27', phase: 'CLOSING_SOON', daysUntilDeadline: 34, hasDeliveredInTime: false, latestNotice: null };
const contract = (overrides) => ({
  id: 'c1',
  startDate: '2025-03-01',
  endDate: '2027-02-28',
  status: 'ACTIVE',
  terminatedOn: null,
  previousContractId: null,
  tenantName: '김임차',
  createdAt: null,
  renewalNotice: notice,
  ...overrides,
});
const log = (overrides) => ({
  id: 'l1',
  type: 'REPAIR',
  scope: 'PROPERTY_HISTORY',
  room: 'KITCHEN',
  title: '주방 수전 교체',
  content: '카트리지 교체\n둘째 줄',
  cost: 180000,
  occurredOn: '2026-11-21',
  isFromPreviousOwner: false,
  ...overrides,
});

// 화면과 같은 계산으로 props를 만든다.
const renderTimeline = ({ contracts = [contract()], logs = [log()], band = null, ownershipEndedOn = null, notices = [], filter = {}, today = TODAY, isVerificationLost = false } = {}) => {
  const split = classifyContracts(contracts, { ownershipEndedOn });
  const axis = computeAxis({ ...split, band, today, ownershipEndedOn });
  const groups = groupDotsByDate([...toRecordDots(logs, axis, filter), ...toContractDots({ ...split, notices }, axis)]);
  const handlers = { onShowLog: vi.fn(), onShowContract: vi.fn(), onRegisterContract: vi.fn() };
  render(
    <>
      <HouseLogTimeline
        axis={axis}
        groups={groups}
        {...split}
        band={band}
        today={today}
        endedOn={ownershipEndedOn}
        isSold={Boolean(ownershipEndedOn)}
        hiddenPastCount={axis.hiddenPastCount}
        propertyName="하늘숲 1203호"
        isVerificationLost={isVerificationLost}
        {...handlers}
      />
      <button type="button">바깥</button>
    </>,
  );
  return handlers;
};

describe('타임라인 그리기', () => {
  it('지금 계약 막대·오늘·통지 기간·마감·점, 머리에 기간·지난 비율·칩', () => {
    renderTimeline();
    const card = screen.getByRole('region', { name: '계약 타임라인' });
    expect(card).toHaveTextContent('2025/03/01 ~ 2027/02/28 · 2년 중 87% 지남 · 임차인 김임차');
    expect(within(card).getByText('갱신 거절 통지 기간')).toBeInTheDocument();
    expect(within(card).getByText('만료 D-96')).toBeInTheDocument();
    expect(screen.getByTestId('current-contract-bar')).toBeInTheDocument();
    expect(screen.getByTestId('today-line')).toHaveTextContent('오늘 11/24');
    expect(screen.getByTestId('notice-window')).toBeInTheDocument();
    expect(screen.getByTestId('notice-deadline')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2026/11/21 수리 주방 수전 교체' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2025/03/01 계약·통지 계약 시작' })).toBeInTheDocument();
  });

  it('지난 계약은 회색 칸(H-34)', () => {
    renderTimeline({ contracts: [contract({ id: 'p1', startDate: '2023-03-01', endDate: '2025-02-28', status: 'EXPIRED', tenantName: '정이전' }), contract()] });
    expect(screen.getAllByTestId('past-segment')).toHaveLength(1);
    expect(screen.getByRole('region', { name: '계약 타임라인' })).toHaveTextContent('지난 계약 1건');
    expect(screen.getByRole('button', { name: '2023/03/01 계약·통지 지난 계약 시작' })).toBeInTheDocument();
    expect(screen.getByText('지난 계약(한 칸 = 계약 한 건)')).toBeInTheDocument();
  });

  it('계약이 없으면 회색 빈 상태 + [계약 등록](H-39), 기록 점은 그대로', async () => {
    const { onRegisterContract } = renderTimeline({ contracts: [] });
    expect(screen.getByTestId('empty-track')).toBeInTheDocument();
    expect(screen.getByText('진행 중인 계약이 없어요')).toBeInTheDocument();
    expect(screen.getByText('계약 없음')).toBeInTheDocument();
    expect(screen.queryByTestId('notice-window')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2026/11/21 수리 주방 수전 교체' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /계약 등록/ }));
    expect(onRegisterContract).toHaveBeenCalled();
  });

  it('갱신 계약: 초록 점선 막대, 통지 흐림, "갱신 확정"', () => {
    renderTimeline({ contracts: [contract(), contract({ id: 'c2', startDate: '2027-03-01', endDate: '2029-02-28', status: 'UPCOMING', previousContractId: 'c1' })] });
    expect(screen.getByTestId('renewal-contract-bar')).toBeInTheDocument();
    expect(screen.getByTestId('notice-window').className).toContain('opacity-30');
    expect(screen.getByTestId('notice-deadline').className).toContain('opacity-30');
    expect(screen.getByText('갱신 확정')).toBeInTheDocument();
    expect(screen.queryByText('통지 기간 시작')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2027/03/01 계약·통지 갱신 계약 시작 · 2029/02/28까지' })).toBeInTheDocument();
  });

  it('새 임차인 계약: 파랑 점선 막대 + 경계선, 통지는 그대로', () => {
    renderTimeline({ contracts: [contract(), contract({ id: 'c2', startDate: '2027-03-01', endDate: '2029-02-28', status: 'UPCOMING', tenantName: '이새집' })] });
    expect(screen.getByTestId('new-tenant-contract-bar')).toBeInTheDocument();
    expect(screen.getByTestId('contract-boundary')).toBeInTheDocument();
    expect(screen.getByTestId('notice-window').className).not.toContain('opacity-30');
    expect(screen.getByText('다음 임차인 입주 예정')).toBeInTheDocument();
  });

  it('이전 소유 띠(H-30): 회색 띠·집 이력 n건·내 소유 시작, 그 전 기록 수', () => {
    const band = { start: '2024-09-01', end: '2026-09-01', count: 3, olderCount: 1 };
    renderTimeline({
      contracts: [contract({ startDate: '2026-10-01', endDate: '2028-09-30', renewalNotice: { ...notice, windowStart: '2028-03-30', deadline: '2028-07-30', phase: 'BEFORE_WINDOW' } })],
      logs: [log({ id: 'prev', occurredOn: '2025-03-18', isFromPreviousOwner: true })],
      band,
    });
    expect(screen.getByTestId('owner-band')).toBeInTheDocument();
    const card = screen.getByRole('region', { name: '계약 타임라인' });
    expect(card).toHaveTextContent('이전 소유 기간집 이력 3건');
    expect(card).toHaveTextContent('내 소유 시작2026/09/01');
    expect(card).toHaveTextContent('그 전 기록 1건');
    expect(card).toHaveTextContent('2026/09/01 소유 시작 · 지금 계약 2026/10/01 ~ 2028/09/30');
  });

  it('오늘이 축 밖이면(매도한 호실) 세로선 대신 끝에 "오늘 →" 표시', () => {
    renderTimeline({ ownershipEndedOn: '2026-10-31' });
    expect(screen.queryByTestId('today-line')).not.toBeInTheDocument();
    expect(screen.getByTestId('today-outside')).toHaveTextContent('오늘 11/24 →');
  });

  it('소유가 끝난 호실: 읽기 전용 머리, 빈 상태·통지 없음', () => {
    renderTimeline({ ownershipEndedOn: '2026-10-31' });
    const card = screen.getByRole('region', { name: '계약 타임라인' });
    expect(card).toHaveTextContent('2026/10/31 매도 · 읽기 전용 · 지난 계약 1건');
    expect(screen.queryByText('진행 중인 계약이 없어요')).not.toBeInTheDocument();
    expect(screen.queryByTestId('notice-window')).not.toBeInTheDocument();
  });
});

describe('작은 카드(H-26)', () => {
  const dotName = '2026/11/21 수리 주방 수전 교체';

  it('점을 누르면 열리고 날짜·유형·방·비용·내용 첫 줄, [상세 보기]는 그 기록', async () => {
    const { onShowLog } = renderTimeline({ logs: [log({ scope: 'PRIVATE' })] });
    const dot = screen.getByRole('button', { name: dotName });
    await userEvent.click(dot);
    expect(dot).toHaveAttribute('aria-expanded', 'true');
    const card = screen.getByRole('dialog', { name: '2026/11/21 주방 수전 교체' });
    expect(card).toHaveTextContent('2026/11/21');
    expect(card).toHaveTextContent('수리');
    expect(card).toHaveTextContent('주방');
    expect(card).toHaveTextContent('180,000원');
    expect(card).toHaveTextContent('카트리지 교체');
    expect(card).not.toHaveTextContent('둘째 줄');
    expect(within(card).getByText('나만 보기')).toBeInTheDocument();
    expect(card).toHaveFocus();
    await userEvent.click(within(card).getByRole('button', { name: /상세 보기/ }));
    expect(onShowLog).toHaveBeenCalledWith('l1');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Esc로 닫으면 포커스가 점으로 돌아간다', async () => {
    renderTimeline();
    const dot = screen.getByRole('button', { name: dotName });
    await userEvent.click(dot);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dot).toHaveFocus();
  });

  it('닫기 버튼으로 닫으면 포커스가 점으로', async () => {
    renderTimeline();
    const dot = screen.getByRole('button', { name: dotName });
    await userEvent.click(dot);
    await userEvent.click(screen.getByRole('button', { name: '작은 카드 닫기' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dot).toHaveFocus();
  });

  it('다시 누르면 닫힌다', async () => {
    renderTimeline();
    const dot = screen.getByRole('button', { name: dotName });
    await userEvent.click(dot);
    await userEvent.click(dot);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dot).toHaveAttribute('aria-expanded', 'false');
  });

  it('바깥을 누르면 닫힌다', async () => {
    renderTimeline();
    await userEvent.click(screen.getByRole('button', { name: dotName }));
    fireEvent.mouseDown(screen.getByRole('button', { name: '바깥' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('점은 Tab으로 차례로 닿는 버튼이고 Enter로 연다', async () => {
    renderTimeline({ logs: [log(), log({ id: 'l2', occurredOn: '2026-06-02', type: 'NOTE', title: '도배 메모' })] });
    const dots = screen.getAllByRole('button', { name: /^20\d\d\// });
    expect(dots.map((dot) => dot.getAttribute('aria-label'))).toEqual(['2025/03/01 계약·통지 계약 시작', '2026/06/02 메모 도배 메모', dotName]);
    dots[0].focus();
    await userEvent.tab();
    expect(dots[1]).toHaveFocus();
    await userEvent.tab();
    expect(dots[2]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('같은 날 점은 하나로 묶고 카드에 목록, 계약은 [계약 보기]', async () => {
    const { onShowContract, onShowLog } = renderTimeline({ logs: [log({ id: 'same', occurredOn: '2025-03-01', type: 'NOTE', title: '입주 메모', scope: 'PRIVATE' })] });
    const dot = screen.getByRole('button', { name: '2025/03/01 기록 2건' });
    expect(dot).toHaveTextContent('2');
    await userEvent.click(dot);
    const card = screen.getByRole('dialog', { name: '2025/03/01 기록 2건' });
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('입주 메모');
    expect(within(items[0]).getByText('나만 보기')).toBeInTheDocument();
    await userEvent.click(within(items[1]).getByRole('button', { name: /계약 보기/ }));
    expect(onShowContract).toHaveBeenCalledWith('c1');
    await userEvent.click(within(items[0]).getByRole('button', { name: /상세 보기/ }));
    expect(onShowLog).toHaveBeenCalledWith('same');
  });

  it('넘겨받은 기록은 "이전 소유자 기록 · 읽기 전용"', async () => {
    renderTimeline({ logs: [log({ isFromPreviousOwner: true })] });
    await userEvent.click(screen.getByRole('button', { name: dotName }));
    expect(within(screen.getByRole('dialog')).getByText('이전 소유자 기록 · 읽기 전용')).toBeInTheDocument();
  });
});

// 지난 계약 칸(#307 G1, docs/23 공통 규칙 A).
describe('지난 계약 칸(G1)', () => {
  const today = '2026-11-30';
  const now = contract({ id: 'c1', startDate: '2025-03-01', endDate: '2027-02-28', tenantName: '김지금', renewalNotice: null });
  const past = (overrides) => contract({ status: 'EXPIRED', renewalNotice: null, ...overrides });

  it('이어진 지난 계약 3건은 칸 3개, 빈틈이 없으면 공실 없음', () => {
    renderTimeline({
      today,
      logs: [],
      contracts: [
        past({ id: 'p1', startDate: '2021-03-01', endDate: '2023-02-28', tenantName: '이첫째' }),
        past({ id: 'p2', startDate: '2023-03-01', endDate: '2024-02-29', tenantName: '박둘째' }),
        past({ id: 'p3', startDate: '2024-03-01', endDate: '2025-02-28', tenantName: '최셋째' }),
        now,
      ],
    });
    expect(screen.getAllByTestId('past-segment')).toHaveLength(3);
    expect(screen.queryByTestId('past-vacancy')).not.toBeInTheDocument();
    expect(screen.getByText('이첫째')).toBeInTheDocument();
    expect(screen.queryByText('공실 기간: 계약이 없던 때')).not.toBeInTheDocument();
  });

  it('앞 계약 끝 다음 날보다 뒤 계약 시작이 늦으면 공실', () => {
    renderTimeline({ today, logs: [], contracts: [past({ id: 'p1', startDate: '2023-01-01', endDate: '2024-06-30', tenantName: '이전집' }), now] });
    expect(screen.getByTestId('past-vacancy')).toBeInTheDocument();
    expect(screen.getByText('공실 기간: 계약이 없던 때')).toBeInTheDocument();
  });

  it('중도 해지: 끝에 빨간 선 + "YY.MM.DD 해지", 범례 "중도 해지한 날"', () => {
    renderTimeline({
      today,
      logs: [],
      contracts: [past({ id: 'p1', status: 'TERMINATED', startDate: '2023-03-01', endDate: '2025-02-28', terminatedOn: '2024-08-31', tenantName: '정해지' }), now],
    });
    expect(screen.getByTestId('termination-mark')).toBeInTheDocument();
    expect(screen.getByText('24/08/31 해지')).toBeInTheDocument();
    expect(screen.getByText('중도 해지한 날')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지난 계약 정해지 2023/03/01 ~ 2024/08/31 해지' })).toBeInTheDocument();
  });

  it('좁은 칸(6% 미만)은 이름을 숨기고, 올리면 작은 카드에 기간', async () => {
    renderTimeline({
      today,
      logs: [],
      contracts: [
        past({ id: 'p0', startDate: '2021-03-01', endDate: '2024-12-31', tenantName: '이긴칸' }),
        past({ id: 'p1', startDate: '2025-01-01', endDate: '2025-02-28', tenantName: '박짧은' }),
        now,
      ],
    });
    expect(screen.getByText('이긴칸')).toBeInTheDocument();
    expect(screen.queryByText('박짧은')).not.toBeInTheDocument();
    const narrow = screen.getByRole('button', { name: '지난 계약 박짧은 2025/01/01 ~ 2025/02/28 만료' });
    await userEvent.hover(narrow);
    const popover = screen.getByTestId('segment-popover');
    expect(popover).toHaveTextContent('박짧은');
    expect(popover).toHaveTextContent('2025/01/01 ~ 2025/02/28');
    await userEvent.unhover(narrow);
    expect(screen.queryByTestId('segment-popover')).not.toBeInTheDocument();
  });

  it('Tab으로 닿으면 작은 카드(해지 사유 포함), 누르면 그 계약으로', async () => {
    const { onShowContract } = renderTimeline({
      today,
      logs: [],
      contracts: [
        past({ id: 'p1', status: 'TERMINATED', startDate: '2023-03-01', endDate: '2025-02-28', terminatedOn: '2024-08-31', terminationReason: '이사', tenantName: '정해지' }),
        now,
      ],
    });
    const segment = screen.getByRole('button', { name: /^지난 계약 정해지/ });
    act(() => segment.focus());
    expect(screen.getByTestId('segment-popover')).toHaveTextContent('2023/03/01 ~ 2024/08/31 해지');
    expect(screen.getByTestId('segment-popover')).toHaveTextContent('이사');
    act(() => segment.blur());
    expect(screen.queryByTestId('segment-popover')).not.toBeInTheDocument();
    await userEvent.click(segment);
    expect(onShowContract).toHaveBeenCalledWith('p1');
  });

  it('시작 전 취소 계약은 칸 없이 계약 점만', () => {
    renderTimeline({
      today,
      logs: [],
      contracts: [past({ id: 'p1', status: 'TERMINATED', startDate: '2026-01-01', endDate: '2027-12-31', terminatedOn: '2025-12-20', tenantName: '한취소' }), now],
    });
    expect(screen.queryAllByTestId('past-segment')).toHaveLength(0);
    expect(screen.getByRole('img', { name: '한취소 계약 시작 전 취소' })).toHaveAttribute('data-testid', 'cancelled-dot');
    // 기간이 뒤집힌 옛 계약 점(지난 계약 시작·계약 해지)은 두지 않는다.
    expect(screen.queryByRole('button', { name: /지난 계약 시작|계약 해지/ })).not.toBeInTheDocument();
  });

  it('지금 계약이 없어도 지난 계약 칸은 빈 상태 막대 위에 있어 누를 수 있다', async () => {
    const { onShowContract } = renderTimeline({ today, logs: [], contracts: [past({ id: 'p1', startDate: '2024-01-01', endDate: '2025-12-31', tenantName: '이만료' })] });
    const empty = screen.getByTestId('empty-track');
    const segment = screen.getByRole('button', { name: /^지난 계약 이만료/ });
    expect(empty).toHaveClass('pointer-events-none');
    expect(empty.compareDocumentPosition(segment) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(segment);
    expect(onShowContract).toHaveBeenCalledWith('p1');
  });

  it('뒤 계약과 겹쳐 잘린 해지 칸은 빨간 선 없이, 작은 카드에 실제 기간', () => {
    renderTimeline({
      today,
      logs: [],
      contracts: [past({ id: 'p1', status: 'TERMINATED', startDate: '2023-03-01', endDate: '2025-08-31', terminatedOn: '2025-06-30', tenantName: '정겹침' }), now],
    });
    expect(screen.queryByTestId('termination-mark')).not.toBeInTheDocument();
    act(() => screen.getByRole('button', { name: /^지난 계약 정겹침/ }).focus());
    expect(screen.getByTestId('segment-popover')).toHaveTextContent('2023/03/01 ~ 2025/06/30 해지');
    expect(screen.getByTestId('segment-popover')).toHaveTextContent('다음 계약과 겹쳐');
  });

  it('인증이 끊긴 호실: "다시 인증하면 계약이 보여요" + [권리자 인증하기]', async () => {
    const { onRegisterContract } = renderTimeline({ today, logs: [], contracts: [], isVerificationLost: true });
    expect(screen.getByText('다시 인증하면 계약이 보여요')).toBeInTheDocument();
    expect(screen.queryByText('진행 중인 계약이 없어요')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /권리자 인증하기/ }));
    expect(onRegisterContract).toHaveBeenCalled();
  });
});

// 글자 겹침 정리·연월 표기(#426).
describe('글자 겹침 정리 (#426)', () => {
  const LATER = '2026-12-09';
  const longHistory = () => [
    contract({ id: 'c8', startDate: '2020-03-01', endDate: '2021-12-31', status: 'EXPIRED', tenantName: '최유진', renewalNotice: null }),
    contract({ id: 'c0', startDate: '2022-01-01', endDate: '2023-12-31', status: 'TERMINATED', terminatedOn: '2023-11-15', tenantName: '한도윤', renewalNotice: null }),
    contract({ id: 'c9', startDate: '2023-11-16', endDate: '2025-12-31', status: 'EXPIRED', tenantName: '정민', renewalNotice: null }),
    contract({
      id: 'c1',
      startDate: '2026-01-01',
      endDate: '2027-12-31',
      tenantName: '박하늘',
      renewalNotice: { ...notice, windowStart: '2027-06-30', deadline: '2027-10-31', safeDeadline: '2027-10-30', phase: 'BEFORE_WINDOW', daysUntilDeadline: 326 },
    }),
  ];

  it('긴 축에서 통지 기간 시작·마감이 가까우면 이름표 하나 "통지 기간 06-30 ~ 10-31"로 묶는다', () => {
    renderTimeline({ contracts: longHistory(), logs: [], today: LATER });
    const axis = within(screen.getByTestId('timeline-axis'));
    expect(axis.queryByText('통지 기간 시작')).not.toBeInTheDocument();
    expect(axis.queryByText('통지 마감')).not.toBeInTheDocument();
    expect(axis.getByText('통지 기간')).toBeInTheDocument();
    expect(axis.getByText('06/30 ~ 10/31')).toBeInTheDocument();
  });

  it('2년 축처럼 넉넉하면 통지 기간 시작·마감 이름표를 따로 둔다', () => {
    renderTimeline();
    const axis = within(screen.getByTestId('timeline-axis'));
    expect(axis.getByText('통지 기간 시작')).toBeInTheDocument();
    expect(axis.getByText('통지 마감')).toBeInTheDocument();
  });

  it('축 아래 연·월은 yyyy/mm으로 적는다', () => {
    renderTimeline({ contracts: longHistory(), logs: [], today: LATER });
    const axis = screen.getByTestId('timeline-axis');
    expect(axis).toHaveTextContent('지금 계약2026/01');
    expect(axis).toHaveTextContent('만료2027/12');
    expect(axis.textContent).not.toMatch(/\d{4}-\d{2}(?!-)/);
  });

  it('오늘 이름표가 축 아래에서 계약 시작·만료 사이에 끼면 날짜를 빼고 "오늘"만 둔다', () => {
    // 1년 계약이 긴 축 끝에 있고, 통지 기간이 오늘과 가까워 '오늘'이 축 아래로 내려간 경우.
    const contracts = [
      contract({ id: 'c0', startDate: '2022-06-01', endDate: '2026-05-31', status: 'EXPIRED', tenantName: '정민', renewalNotice: null }),
      contract({
        id: 'c1',
        startDate: '2026-06-01',
        endDate: '2027-05-31',
        renewalNotice: { ...notice, windowStart: '2026-11-30', deadline: '2027-03-31', safeDeadline: '2027-03-30', phase: 'IN_WINDOW' },
      }),
    ];
    renderTimeline({ contracts, logs: [], today: LATER });
    expect(screen.getByTestId('today-line').textContent).toBe('오늘');
  });

  it('지난 계약 이름표는 이름과 상태를 나눠 칸 폭 안에 둔다(넘치면 상태가 먼저 빠진다)', () => {
    renderTimeline({ contracts: longHistory(), logs: [], today: LATER });
    const label = screen.getAllByTestId('past-segment-label')[0];
    expect(label).toHaveClass('right-2', 'overflow-hidden', 'flex-wrap');
    expect(within(label).getByText('한도윤')).toHaveClass('truncate');
    expect(label).toHaveTextContent('한도윤 · 해지');
  });
});
