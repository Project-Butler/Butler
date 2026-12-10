// 커뮤니티 날짜 표기(슬래시). 한국 시간 기준으로 바꿔 보여 주고, 남은 날 계산은 그대로다.
import { describe, expect, it } from 'vitest';
import { daysUntilKst, formatKstDate, formatKstDateTime, formatKstShortDate, toWebEmptyTone } from '../../src/landlord/web/utils/communityFormat';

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

describe('toWebEmptyTone — 웹 빈 상태 말투', () => {
  it('"~없습니다"(마침표 있든 없든)만 "~없어요"로 바꾸고 다른 안내는 그대로 둔다', () => {
    expect(toWebEmptyTone('최근 거래가 없습니다')).toBe('최근 거래가 없어요');
    expect(toWebEmptyTone('60~85㎡에는 최근 매매 거래가 없습니다.')).toBe('60~85㎡에는 최근 매매 거래가 없어요');
    expect(toWebEmptyTone('시세를 모으고 있어요.')).toBe('시세를 모으고 있어요.');
    expect(toWebEmptyTone('글을 고르세요')).toBe('글을 고르세요');
    const node = { type: 'span' };
    expect(toWebEmptyTone(node)).toBe(node);
  });
});
