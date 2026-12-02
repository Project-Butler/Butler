import { describe, expect, it } from 'vitest';
import { getTicketCompletedOn, todayDateInputValue } from '../../src/shared/ticketDates';

describe('getTicketCompletedOn', () => {
  it('완료된 요청만 completedOn을 돌려준다', () => {
    expect(getTicketCompletedOn({ status: 'DONE', completedOn: '2026-11-30' })).toBe('2026-11-30');
    expect(getTicketCompletedOn({ status: 'DONE', completedOn: null })).toBeNull();
    expect(getTicketCompletedOn({ status: 'DONE' })).toBeNull();
    expect(getTicketCompletedOn({ status: 'CANCELED', completedOn: '2026-11-30' })).toBeNull();
    expect(getTicketCompletedOn(null)).toBeNull();
  });
});

describe('todayDateInputValue', () => {
  it('한국 시간 기준 YYYY-MM-DD', () => {
    // UTC 15:30 = 한국 다음 날 00:30
    expect(todayDateInputValue(new Date('2026-12-01T15:30:00Z'))).toBe('2026-12-02');
    expect(todayDateInputValue(new Date('2026-12-01T14:59:00Z'))).toBe('2026-12-01');
  });
});
