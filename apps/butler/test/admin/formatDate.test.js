// 관리자 화면의 날짜 표기(슬래시). 서버 시각(ISO)을 한국 달력으로 바꿔 2026/11/02 로 보여 준다.
import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime, formatTodayHeading } from '../../src/admin/utils/formatDate';

describe('admin formatDate', () => {
  it('날짜는 한국 달력 기준 yyyy/mm/dd', () => {
    expect(formatDate('2026-11-02T14:59:00Z')).toBe('2026/11/02');
    expect(formatDate('2026-11-02T15:00:00Z')).toBe('2026/11/03');
  });

  it('날짜와 시각은 yyyy/mm/dd HH:mm', () => {
    expect(formatDateTime('2026-11-02T05:05:00Z')).toBe('2026/11/02 14:05');
  });

  it('값이 없으면 -', () => {
    expect(formatDate(null)).toBe('-');
    expect(formatDateTime(undefined)).toBe('-');
  });

  it('머리말 날짜는 yyyy/mm/dd (요일)', () => {
    expect(formatTodayHeading(new Date('2026-11-02T01:00:00Z'))).toBe('2026/11/02 (월)');
  });
});
