// 짧은 날짜+시각 표기(채팅·이력). 한국 시간 'MM/DD HH:mm'.
import { describe, expect, it } from 'vitest';
import { formatShortDateTime } from '../../src/landlord/web/utils/formatDateTime';

describe('formatShortDateTime', () => {
  it('한국 시간으로 MM/DD HH:mm 이다', () => {
    expect(formatShortDateTime('2026-10-20T09:30:00Z')).toBe('10/20 18:30');
  });
});
