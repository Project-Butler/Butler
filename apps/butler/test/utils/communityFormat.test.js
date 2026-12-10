// 커뮤니티 날짜 표기(슬래시). 한국 시간 기준으로 바꿔 보여 주고, 남은 날 계산은 그대로다.
import { describe, expect, it } from 'vitest';
import { daysUntilKst, formatKstDate, formatKstDateTime, formatKstShortDate } from '../../src/landlord/web/utils/communityFormat';

describe('community 날짜 표기', () => {
  it('날짜·짧은 날짜·날짜+시각을 슬래시로 쓴다', () => {
    expect(formatKstDate('2026-10-20T05:32:00Z')).toBe('2026/10/20');
    expect(formatKstShortDate('2026-10-20T05:32:00Z')).toBe('10/20');
    expect(formatKstDateTime('2026-10-20T05:32:00Z')).toBe('2026/10/20 14:32');
  });

  it('한국 날짜 기준(UTC 15시 이후는 다음 날)', () => {
    expect(formatKstDate('2026-10-20T15:00:00Z')).toBe('2026/10/21');
  });

  it('남은 날 계산은 표기와 상관없이 맞다', () => {
    expect(daysUntilKst('2026-10-25T00:00:00Z', new Date('2026-10-20T03:00:00Z'))).toBe(5);
    expect(daysUntilKst('2026-10-20T00:00:00Z', new Date('2026-10-20T03:00:00Z'))).toBe(0);
  });
});
