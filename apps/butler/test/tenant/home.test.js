import { describe, expect, it } from 'vitest';
import { formatHomeDate, getElapsedPercent, getEndedOn, getHeroHeadline, isEndedContract } from '../../src/tenant/utils/home';

const ACTIVE = { status: 'ACTIVE', startDate: '2026-01-01', endDate: '2026-12-31' };

describe('임차인 홈 도우미', () => {
  it('formatHomeDate: 날짜와 요일', () => {
    expect(formatHomeDate('2026-12-02')).toBe('12월 2일 수요일');
  });

  it('getHeroHeadline: 진행 중은 남은 일수, 시작 전은 시작까지, 끝난 계약·없음은 null', () => {
    expect(getHeroHeadline(ACTIVE, '2026-12-01')).toBe('계약이 30일 남았어요');
    expect(getHeroHeadline({ ...ACTIVE, status: 'UPCOMING', startDate: '2027-01-01' }, '2026-12-01')).toBe('계약이 31일 뒤 시작돼요');
    expect(getHeroHeadline({ ...ACTIVE, status: 'EXPIRED' }, '2027-01-02')).toBeNull();
    expect(getHeroHeadline({ ...ACTIVE, endReason: 'SOLD' }, '2026-12-01')).toBeNull();
    expect(getHeroHeadline(undefined)).toBeNull();
  });

  it('getElapsedPercent: 0~100 안으로', () => {
    expect(getElapsedPercent({ startDate: '2026-01-01', endDate: '2026-01-11' }, '2026-01-06')).toBe(50);
    expect(getElapsedPercent(ACTIVE, '2025-01-01')).toBe(0);
    expect(getElapsedPercent(ACTIVE, '2030-01-01')).toBe(100);
  });

  it('isEndedContract: 만료·해지·소유 관계 끝남', () => {
    expect(isEndedContract({ ...ACTIVE, status: 'EXPIRED' })).toBe(true);
    expect(isEndedContract({ ...ACTIVE, endReason: 'SOLD' })).toBe(true);
    expect(isEndedContract(ACTIVE)).toBe(false);
  });

  it('getEndedOn: 해지는 해지일, 만료는 종료일, 소유 관계 끝남은 끝난 날, 진행 중은 null', () => {
    expect(getEndedOn({ ...ACTIVE, status: 'TERMINATED', terminatedOn: '2026-06-30' })).toBe('2026-06-30');
    expect(getEndedOn({ ...ACTIVE, status: 'EXPIRED' })).toBe('2026-12-31');
    expect(getEndedOn({ ...ACTIVE, endReason: 'SOLD', ownershipEndedOn: '2026-11-30' })).toBe('2026-11-30');
    expect(getEndedOn({ ...ACTIVE, endReason: 'SOLD' })).toBeNull();
    expect(getEndedOn(ACTIVE)).toBeNull();
  });
});
