// 달 · 날짜 계산(한국 시간). 계약월은 'YYYY-MM', 날짜는 'YYYY-MM-DD'.

import { INCLUDE_CURRENT_MONTH, KEEP_MONTHS, SCHEDULE } from './marketPriceRules.js';

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// 한국 날짜 'YYYY-MM-DD'
export const kstDate = (date) => new Date(date.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
export const kstYearMonth = (date) => kstDate(date).slice(0, 7);

export const isYearMonth = (text) => typeof text === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

const toIndex = (yearMonth) => Number(yearMonth.slice(0, 4)) * 12 + Number(yearMonth.slice(5, 7)) - 1;
const fromIndex = (index) => `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
export const shiftYearMonth = (yearMonth, delta) => fromIndex(toIndex(yearMonth) + delta);

// from ~ to (둘 다 포함, 오름차순)
export const yearMonthsBetween = (from, to) => {
  const list = [];
  for (let index = toIndex(from); index <= toIndex(to); index += 1) list.push(fromIndex(index));
  return list;
};

// 보관 기간의 달들(오름차순) — 이번 달(한국 시간)부터 거꾸로 KEEP_MONTHS 개
export const retentionMonths = (now) => {
  const last = INCLUDE_CURRENT_MONTH ? kstYearMonth(now) : shiftYearMonth(kstYearMonth(now), -1);
  return yearMonthsBetween(shiftYearMonth(last, -(KEEP_MONTHS - 1)), last);
};

// now 뒤의 가장 가까운 한국 시각 hour:minute(Date). 정확히 그 시각이면 다음 날
export const nextKstTime = (now, { hour, minute = 0 }) => {
  const kst = new Date(now.getTime() + KST_OFFSET_MS); // UTC 칸이 한국 시각
  let at = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate(), hour, minute) - KST_OFFSET_MS;
  if (at <= now.getTime()) at += DAY_MS;
  return new Date(at);
};

// 다음 정기 실행 시각(규칙 파일 SCHEDULE.kstTime — 지금은 매일 02:00) — 시세 응답(COLLECTING) · 바로 모으기 응답의 nextCollectionAt
export const nextScheduledRunAt = (now) => nextKstTime(now, SCHEDULE.kstTime);

// 'YYYY-MM' 의 첫날 · 마지막 날(UTC 자정 Date — DB date 칸과 비교용)
export const firstDayOf = (yearMonth) => new Date(`${yearMonth}-01T00:00:00Z`);
export const lastDayOf = (yearMonth) => {
  const [year, month] = yearMonth.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0));
};
