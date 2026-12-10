import { describe, expect, it } from 'vitest';
import {
  collectingBriefingText,
  collectingNotice,
  hasNoPartialDeals,
  needsCollectNow,
  nextCollectionLabel,
  partialBasisParts,
  partialCoverage,
  partialDealsEmptyText,
  partialMarketEmptyText,
} from '../../src/landlord/web/utils/communityMarketCollecting';

const progress = (values) => ({
  requiredMonths: 13, collectedMonths: 0, failedMonths: 0, notTriedMonths: 13, lastAttemptedAt: null, lastFailedAt: null, lastErrorCode: null, ...values,
});
const FIRST = { kind: 'FIRST', title: '이 단지의 실거래를 모으는 중이에요', progressParts: null, description: '매일 새벽에 모아요. 그때 다시 열어 주세요.', lastAttemptDate: null };
const text = (notice) => [notice.progressParts?.join(''), notice.description].filter(Boolean).join(' · ');

describe('시세 모으는 중 안내(collectingNotice) — 일부 모음 · 하나도 못 모음 + 실패 · 시도 전 (#267)', () => {
  it('아직 시도 전(모은 달 · 실패한 달 모두 0) · 다음 수집 시각 없음(이전 서버)이면 "매일 새벽에 모아요" — collectionProgress 없음도', () => {
    expect(collectingNotice({ collectionProgress: progress() })).toEqual(FIRST);
    expect(collectingNotice({ collectionStatus: 'COLLECTING' })).toEqual(FIRST);
  });

  it('실패 없이 일부만 모았으면(처음 모으는 중) "시세를 모으는 중이에요" + 최근 13개월 중 n개월 · 매일 새벽 이어서', () => {
    const notice = collectingNotice({ collectionProgress: progress({ collectedMonths: 3, notTriedMonths: 10, lastAttemptedAt: '2026-11-24T17:00:03.000Z' }) });
    expect(notice).toEqual({
      kind: 'PARTIAL',
      title: '시세를 모으는 중이에요',
      progressParts: ['최근 ', 13, '개월 중 ', 3, '개월을 모았어요'],
      description: '매일 새벽 이어서 모아요',
      lastAttemptDate: null,
    });
    expect(text(notice)).toBe('최근 13개월 중 3개월을 모았어요 · 매일 새벽 이어서 모아요');
  });

  it('일부 모았으면 실패한 달이 있어도 실패 안내가 아니다(11/27 배포 노원구 8 · 5 · 0, 옛 실패 코드 30) — 실패 코드 · 날짜 없음', () => {
    const notice = collectingNotice({
      collectionProgress: progress({
        collectedMonths: 8, failedMonths: 5, notTriedMonths: 0,
        lastAttemptedAt: '2026-11-26T17:32:00.000Z', lastFailedAt: '2026-11-24T17:32:00.000Z', lastErrorCode: '30',
      }),
    });
    expect(notice.kind).toBe('PARTIAL');
    expect(notice.title).toBe('시세를 모으는 중이에요');
    expect(text(notice)).toBe('최근 13개월 중 8개월을 모았어요 · 매일 새벽 이어서 모아요');
    expect(notice.lastAttemptDate).toBeNull();
    expect(JSON.stringify(notice)).not.toMatch(/30|불러오지 못했어요|2026/);
  });

  it('13 은 응답의 requiredMonths 그대로(박아 넣지 않는다)', () => {
    const notice = collectingNotice({ collectionProgress: progress({ requiredMonths: 12, collectedMonths: 7, notTriedMonths: 5 }) });
    expect(text(notice)).toBe('최근 12개월 중 7개월을 모았어요 · 매일 새벽 이어서 모아요');
  });

  it('하나도 못 모았는데 실패한 달이 있으면 "아직 불러오지 못했어요" + 매일 새벽 다시 시도 + 마지막 시도 한국 날짜', () => {
    // UTC 11/24 17:00 = 한국 11/25 02:00(정기 실행 시각)
    const notice = collectingNotice({ collectionProgress: progress({ failedMonths: 13, notTriedMonths: 0, lastAttemptedAt: '2026-11-24T17:00:05.000Z', lastErrorCode: 'NO_KEY' }) });
    expect(notice).toEqual({ kind: 'FAILED', title: '시세를 아직 불러오지 못했어요', progressParts: null, description: '매일 새벽 다시 시도하고 있어요', lastAttemptDate: '2026/11/25' });
  });

  it('실패 안내에도 실패 코드는 넣지 않는다 · 시도 시각이 없으면 날짜 없이', () => {
    const notice = collectingNotice({ collectionProgress: progress({ failedMonths: 13, notTriedMonths: 0, lastErrorCode: '30' }) });
    expect(notice.kind).toBe('FAILED');
    expect(notice.lastAttemptDate).toBeNull();
    expect(JSON.stringify(notice)).not.toContain('30');
  });
});

describe('일부 모음 데이터 보이기(partialCoverage · 문구) — #267 2차', () => {
  const month = (yearMonth, dealCount, collected) => ({ yearMonth, dealCount, avgPrice: dealCount ? 1 : null, minPrice: null, maxPrice: null, avgDeposit: null, avgMonthlyRent: null, collected });
  const partialPrices = (values) => ({
    collectionStatus: 'COLLECTING',
    collectionProgress: progress({ collectedMonths: 8, failedMonths: 5, notTriedMonths: 0 }),
    monthly: [month('2026-09', null, false), month('2026-10', 2, true), month('2026-11', 0, true)],
    recentDeals: [{ contractDate: '2026-10-03' }],
    ...values,
  });

  it('모은 달 데이터가 있으면 { collectedMonths, requiredMonths } — 숫자는 collectionProgress(서버와 같은 보관 기간 기준)', () => {
    expect(partialCoverage(partialPrices())).toEqual({ collectedMonths: 8, requiredMonths: 13, nextCollection: null });
    // collectionProgress 가 없으면 monthly 에서 센다
    expect(partialCoverage(partialPrices({ collectionProgress: undefined }))).toEqual({ collectedMonths: 2, requiredMonths: 3, nextCollection: null });
  });

  it('READY · 하나도 못 모음 · 이전 서버(monthly 빈 배열)이면 null — 그때는 데이터 대신 #268 안내', () => {
    expect(partialCoverage({ collectionStatus: 'READY', monthly: [month('2026-10', 2)] })).toBeNull();
    expect(partialCoverage(partialPrices({ monthly: [] }))).toBeNull();
    expect(partialCoverage(partialPrices({ monthly: [month('2026-10', null, false)] }))).toBeNull();
    expect(partialCoverage(undefined)).toBeNull();
  });

  it('카드 아래 한 줄 "최근 13개월 중 8개월 기준 · 나머지는 매일 새벽 채워요"(숫자는 조각 그대로 — 화면이 숫자 글꼴로)', () => {
    const parts = partialBasisParts({ collectedMonths: 8, requiredMonths: 13 });
    expect(parts.join('')).toBe('최근 13개월 중 8개월 기준 · 나머지는 매일 새벽 채워요');
    expect(parts.filter((part) => typeof part === 'number')).toEqual([13, 8]);
  });

  it('모은 달에 거래가 0건이면 본 범위를 밝힌다(최근 거래 · 시세 칸)', () => {
    expect(partialDealsEmptyText({ collectedMonths: 8 })).toBe('모은 8개월 동안 거래가 없습니다');
    expect(partialMarketEmptyText({ collectedMonths: 8 }, '60~85㎡', '매매')).toBe('모은 8개월 동안 60~85㎡ 매매 거래가 없습니다');
    expect(hasNoPartialDeals(partialPrices())).toBe(false);
    expect(hasNoPartialDeals(partialPrices({ recentDeals: [], monthly: [month('2026-09', null, false), month('2026-10', 0, true)] }))).toBe(true);
  });
});

describe('새 지역 바로 모으기 · 다음 수집 시각(12/8)', () => {
  // 한국 시간 2026-12-08 12:00. 다음 정기 수집 UTC 12/8 17:00 = 한국 12/9 02:00
  const NOW = new Date('2026-12-08T03:00:00Z');
  const NEXT = '2026-12-08T17:00:00.000Z';
  const withNext = (values, nextCollectionAt = NEXT) => ({ collectionStatus: 'COLLECTING', monthly: [], recentDeals: [], collectionProgress: { ...progress(values), nextCollectionAt } });

  it('다음 수집 시각 글자: 한국 날짜로 오늘 · 내일 · 그 뒤는 "M월 D일", 시각은 새벽 · 오전 · 낮 · 오후', () => {
    expect(nextCollectionLabel(NEXT, NOW)).toBe('내일 새벽 2시');
    expect(nextCollectionLabel(NEXT, new Date('2026-12-08T16:30:00Z'))).toBe('오늘 새벽 2시'); // 한국 12/9 01:30
    expect(nextCollectionLabel('2026-12-10T17:00:00.000Z', NOW)).toBe('12월 11일 새벽 2시');
    // 해 넘김 — 한국 12/31 낮에 본 다음 수집은 1/1 02:00(UTC 로는 아직 12/31)
    expect(nextCollectionLabel('2026-12-31T17:00:00.000Z', new Date('2026-12-31T03:00:00Z'))).toBe('내일 새벽 2시');
    expect(nextCollectionLabel('2026-12-09T00:30:00.000Z', NOW)).toBe('내일 오전 9시 30분');
    expect(nextCollectionLabel('2026-12-09T03:00:00.000Z', NOW)).toBe('내일 낮 12시');
    expect(nextCollectionLabel('2026-12-09T06:00:00.000Z', NOW)).toBe('내일 오후 3시');
  });

  it('다음 수집 시각이 없거나 잘못됐거나 이미 지났으면 null — 부르는 쪽이 "매일 새벽" 문구로', () => {
    expect(nextCollectionLabel(undefined, NOW)).toBeNull();
    expect(nextCollectionLabel('not-a-date', NOW)).toBeNull();
    expect(nextCollectionLabel('2026-12-07T17:00:00.000Z', NOW)).toBeNull(); // 화면을 오래 열어 둬 지난 시각
    expect(nextCollectionLabel(NOW.toISOString(), NOW)).toBeNull();
  });

  it('바로 모으기를 부를지: 하나도 못 모은 COLLECTING 만(실패했어도 · 이전 서버여도) — 다 모음 · 일부 모음이면 아니다', () => {
    expect(needsCollectNow(withNext({}))).toBe(true);
    expect(needsCollectNow(withNext({ failedMonths: 13, notTriedMonths: 0 }))).toBe(true);
    expect(needsCollectNow({ collectionStatus: 'COLLECTING', monthly: [], recentDeals: [] })).toBe(true); // collectionProgress 없음
    expect(needsCollectNow(withNext({ collectedMonths: 8, notTriedMonths: 5 }))).toBe(false); // 안내만 있는 일부 모음
    expect(needsCollectNow({ ...withNext({}), monthly: [{ yearMonth: '2026-11', dealCount: 0, collected: true }] })).toBe(false);
    expect(needsCollectNow({ collectionStatus: 'READY', monthly: [], recentDeals: [] })).toBe(false);
    expect(needsCollectNow(undefined)).toBe(false);
  });

  it('바로 모으는 중이면 무엇보다 먼저 NOW — "지금 실거래를 모으는 중이에요 · 30초쯤"', () => {
    const NOW_NOTICE = { kind: 'NOW', title: '지금 실거래를 모으는 중이에요', progressParts: null, description: '처음 여는 지역이라 바로 모으고 있어요. 30초쯤 걸려요', lastAttemptDate: null };
    expect(collectingNotice(withNext({}), { collectingNow: true, now: NOW })).toEqual(NOW_NOTICE);
    expect(collectingNotice(withNext({ failedMonths: 13 }), { collectingNow: true, now: NOW })).toEqual(NOW_NOTICE);
  });

  it('다 못 채웠거나 실패하면 "하루 안에" 대신 다음 수집 시각 — 시도 전 · 실패 · 일부 모음 · 브리핑 한 줄 · N개월 기준 줄', () => {
    expect(collectingNotice(withNext({}), { now: NOW })).toEqual({ ...FIRST, description: '다음 수집은 내일 새벽 2시예요. 그때 다시 열어 주세요.' });
    expect(collectingNotice(withNext({ failedMonths: 13, notTriedMonths: 0, lastAttemptedAt: '2026-12-08T02:59:00.000Z' }), { now: NOW })).toEqual({
      kind: 'FAILED',
      title: '시세를 아직 불러오지 못했어요',
      progressParts: null,
      description: '내일 새벽 2시에 다시 시도해요',
      lastAttemptDate: '2026/12/08',
    });
    expect(text(collectingNotice(withNext({ collectedMonths: 6, notTriedMonths: 7 }), { now: NOW }))).toBe('최근 13개월 중 6개월을 모았어요 · 내일 새벽 2시에 이어서 모아요');
    expect(collectingBriefingText(withNext({}), NOW)).toBe('실거래를 모으는 중이에요. 다음 수집은 내일 새벽 2시예요');
    expect(collectingBriefingText(withNext({}, null), NOW)).toBe('실거래를 모으는 중이에요. 매일 새벽에 모아요');
    const partial = { ...withNext({ collectedMonths: 6, notTriedMonths: 7 }), monthly: [{ yearMonth: '2026-12', dealCount: 1, collected: true }] };
    const coverage = partialCoverage(partial, NOW);
    expect(coverage).toEqual({ collectedMonths: 6, requiredMonths: 13, nextCollection: '내일 새벽 2시' });
    expect(partialBasisParts(coverage).join('')).toBe('최근 13개월 중 6개월 기준 · 나머지는 내일 새벽 2시에 채워요');
    // 지난 시각이면 "매일 새벽" 그대로
    expect(collectingNotice(withNext({}, '2026-12-07T17:00:00.000Z'), { now: NOW }).description).toBe('매일 새벽에 모아요. 그때 다시 열어 주세요.');
  });
});
