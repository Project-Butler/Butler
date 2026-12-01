// 전체 호실 계약 타임라인 줄(#307 G2): 지난 계약 칸·계약 없음·인증 끊김·그 전 계약·매도 이름표.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AllHomesTimeline } from '../../../../src/landlord/web/components/AllHomesTimeline/AllHomesTimeline';
import { buildHomeRows, computeAllHomesAxis, getHomeRowSummary } from '../../../../src/landlord/web/utils/houseLogTimeline';

const TODAY = '2026-11-30';
const home = (id, displayName) => ({ id, displayName });
const ownership = (id, propertyId, overrides = {}) => ({
  id,
  property: { id: propertyId },
  endedAt: null,
  endReason: null,
  verificationStatus: 'VERIFIED',
  firstVerifiedAt: '2023-01-10T00:00:00Z',
  ...overrides,
});
const contract = (overrides) => ({
  startDate: '2025-03-01',
  endDate: '2027-02-28',
  status: 'ACTIVE',
  terminatedOn: null,
  previousContractId: null,
  tenantName: '김임차',
  renewalNotice: null,
  ...overrides,
});

// 훅(useAllHomesTimeline)과 같은 순서: 축 없이 줄 → 축 → 축 넣어 다시 줄.
const renderAllHomes = () => {
  const input = {
    homes: [home('p1', '가 호실'), home('p2', '나 호실'), home('p3', '다 호실'), home('p4', '라 호실')],
    ownerships: [
      ownership('o1', 'p1'),
      ownership('o2', 'p2'),
      ownership('o3', 'p3', { verificationStatus: 'UNVERIFIED' }),
      ownership('o4', 'p4', { endedAt: '2026-10-31T03:00:00Z', endReason: 'SOLD' }),
    ],
    contracts: [
      contract({ id: 'po', ownershipId: 'o1', startDate: '2018-03-01', endDate: '2020-02-29', status: 'EXPIRED', tenantName: '오래전' }),
      contract({ id: 'pa', ownershipId: 'o1', startDate: '2023-03-01', endDate: '2025-02-28', status: 'EXPIRED', tenantName: '이지난' }),
      contract({ id: 'c1', ownershipId: 'o1', tenantName: '김지금' }),
      contract({ id: 'c4', ownershipId: 'o4', startDate: '2025-01-01', endDate: '2026-12-31', tenantName: '박매도' }),
    ],
    today: TODAY,
  };
  const axis = computeAllHomesAxis(buildHomeRows(input), TODAY);
  const rows = buildHomeRows({ ...input, axis });
  render(<AllHomesTimeline axis={axis} rows={rows} today={TODAY} summaryOf={(row) => getHomeRowSummary(row, TODAY)} onOpenHome={vi.fn()} />);
  const laneOf = (name) => screen.getAllByTestId('home-lane').find((lane) => within(lane).queryByText(name, { exact: false }));
  return { laneOf };
};

describe('전체 호실 줄(G2)', () => {
  it('줄마다 지난 계약 칸, 지금 계약 막대는 그대로', () => {
    const { laneOf } = renderAllHomes();
    const first = laneOf('가 호실');
    expect(within(first).getAllByTestId('past-segment')).toHaveLength(1);
    expect(within(first).getByRole('button', { name: '지난 계약 이지난 2023-03-01 ~ 2025-02-28 만료' })).toBeInTheDocument();
    expect(within(first).getByTestId('lane-bar')).toBeInTheDocument();
    expect(within(first).queryByTestId('lane-empty')).not.toBeInTheDocument();
  });

  it('축 앞에 숨은 계약은 이름 옆 "그 전 계약 n건"', () => {
    const { laneOf } = renderAllHomes();
    expect(within(laneOf('가 호실')).getByText('그 전 계약 1건')).toBeInTheDocument();
  });

  it('계약이 하나도 없으면 옅은 줄 + "계약 없음"', () => {
    const { laneOf } = renderAllHomes();
    const lane = laneOf('나 호실');
    expect(within(lane).getByTestId('lane-empty')).toBeInTheDocument();
    expect(within(lane).queryAllByTestId('past-segment')).toHaveLength(0);
    // 이름 칸의 칩(getHomeRowSummary)과 줄 안 안내 둘 다 '계약 없음'
    expect(within(lane).getAllByText('계약 없음')).toHaveLength(2);
  });

  it('인증이 끊긴 호실: "권리자 인증 필요" 칩 + "다시 인증하면 계약이 보여요"', () => {
    const { laneOf } = renderAllHomes();
    const lane = laneOf('다 호실');
    expect(within(lane).getByText('권리자 인증 필요')).toBeInTheDocument();
    expect(within(lane).getByText('다시 인증하면 계약이 보여요')).toBeInTheDocument();
    expect(within(lane).queryByText('계약 없음')).not.toBeInTheDocument();
  });

  it('매도한 호실: 지난 계약 칸 + 끝난 날 "YY.MM.DD 매도"', () => {
    const { laneOf } = renderAllHomes();
    const lane = laneOf('라 호실');
    expect(within(lane).getAllByTestId('past-segment')).toHaveLength(1);
    expect(within(lane).getByText('26.10.31 매도')).toBeInTheDocument();
    expect(within(lane).queryByTestId('lane-bar')).not.toBeInTheDocument();
    expect(within(lane).queryByText('계약 없음')).not.toBeInTheDocument();
  });
});
