// 화면에 보이는 날짜 표기(슬래시). 서버 값·입력 칸·계산은 'YYYY-MM-DD' 그대로이고, 보여 줄 때만 바꾼다.
// 실패 조건: 하이픈·점이 그대로 남음 · 날짜가 아닌 숫자(소수·면적·번호)까지 바뀜 · 값이 없을 때 오류.
import { describe, expect, it } from 'vitest';
import { slashDate } from '../../src/shared/displayDate';

describe('slashDate', () => {
  it('년월일·년월·월일·연도 두 자리 날짜의 하이픈을 슬래시로 바꾼다', () => {
    expect(slashDate('2026-10-13')).toBe('2026/10/13');
    expect(slashDate('2026-01')).toBe('2026/01');
    expect(slashDate('10-13')).toBe('10/13');
    expect(slashDate('26-10-13')).toBe('26/10/13');
  });

  it('점으로 쓴 날짜도 슬래시로 바꾼다', () => {
    expect(slashDate('2026.05.12')).toBe('2026/05/12');
    expect(slashDate('11.24')).toBe('11/24');
    expect(slashDate('12.5')).toBe('12/5');
  });

  it('시각이 붙어 있으면 날짜만 바꾸고 시각은 그대로 둔다', () => {
    expect(slashDate('2026-10-20 14:32')).toBe('2026/10/20 14:32');
    expect(slashDate('10-20 14:32')).toBe('10/20 14:32');
  });

  it('값이 없으면 그대로 돌려준다', () => {
    expect(slashDate(null)).toBeNull();
    expect(slashDate(undefined)).toBeUndefined();
    expect(slashDate('')).toBe('');
  });

  it('문자열이 아니면 그대로 돌려준다', () => {
    expect(slashDate(20261013)).toBe(20261013);
  });

  it('이미 슬래시이면 그대로 둔다', () => {
    expect(slashDate('2026/10/13')).toBe('2026/10/13');
  });
});
