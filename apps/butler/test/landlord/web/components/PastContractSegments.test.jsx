// 지난 계약 칸 이름표 자리(#426).
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PastContractSegments } from '../../../../src/landlord/web/components/PastContractSegments/PastContractSegments';
import { buildPastSegments, toPercent } from '../../../../src/landlord/web/utils/houseLogTimeline';

const axis = { start: '2020-01-01', end: '2027-12-31' };
const past = [{ id: 'p1', startDate: '2023-11-16', endDate: '2025-12-31', status: 'EXPIRED', terminatedOn: null, tenantName: '정민' }];
const renderSegments = (props = {}) =>
  render(
    <div className="relative">
      <PastContractSegments layout={buildPastSegments(past, axis)} axis={axis} {...props} />
    </div>,
  );

describe('PastContractSegments 이름표 (#426)', () => {
  it('이름표는 칸 폭 안(right-2)에서 이름 · 상태로 나뉜다', () => {
    renderSegments();
    const label = screen.getByTestId('past-segment-label');
    expect(label).toHaveClass('left-1', 'right-2', 'overflow-hidden', 'flex-wrap');
    expect(label).toHaveTextContent('정민 · 만료');
  });

  it('칸 시작에 숫자 묶음 점이 있으면 이름표를 숫자 오른쪽(left-6)에서 시작한다', () => {
    renderSegments({ countDotPercents: [toPercent('2023-11-15', axis)] });
    expect(screen.getByTestId('past-segment-label')).toHaveClass('left-6');
  });

  it('숫자 묶음 점이 칸 시작에서 멀면 그대로(left-1)', () => {
    renderSegments({ countDotPercents: [toPercent('2024-12-01', axis)] });
    expect(screen.getByTestId('past-segment-label')).toHaveClass('left-1');
  });
});
