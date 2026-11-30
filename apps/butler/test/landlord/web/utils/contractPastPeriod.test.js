// 지난 계약 한 줄 표시 종류(#307): 만료·중도 해지·시작 전 취소.
import { describe, expect, it } from 'vitest';
import { getPastContractDisplay } from '../../../../src/landlord/web/utils/contract';

const base = { status: 'EXPIRED', startDate: '2024-03-01', endDate: '2026-02-28', terminatedOn: null };

describe('getPastContractDisplay', () => {
  it('해지일이 없으면 만료: 기존 상태 칩', () => {
    expect(getPastContractDisplay(base)).toEqual({ kind: 'EXPIRED', badge: { tone: 'default', label: '만료' } });
  });

  it('시작 뒤 해지면 중도 해지(danger 칩)', () => {
    expect(getPastContractDisplay({ ...base, status: 'TERMINATED', terminatedOn: '2025-06-30' })).toEqual({
      kind: 'TERMINATED',
      badge: { tone: 'danger', label: '중도 해지' },
    });
  });

  it('시작일 당일 해지도 중도 해지', () => {
    expect(getPastContractDisplay({ ...base, status: 'TERMINATED', terminatedOn: '2024-03-01' }).kind).toBe('TERMINATED');
  });

  it('시작 전에 해지하면 시작 전 취소', () => {
    expect(getPastContractDisplay({ ...base, status: 'TERMINATED', terminatedOn: '2024-02-20' })).toEqual({
      kind: 'CANCELLED',
      badge: { tone: 'default', label: '시작 전 취소' },
    });
  });
});
