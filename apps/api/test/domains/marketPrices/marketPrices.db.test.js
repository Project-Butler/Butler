// 시세 DB 테스트(RUN_DB_TESTS=1 · 로컬 DB). 외부 호출은 가짜(fetchImpl) — 실제 국토부 API 를 부르지 않는다.
// 수집 테스트는 시군구 11350(서울 노원구, 법정동 1135010600 중계동 — dbTest.createComplex 의 동)을 쓴다. 고정 응답(송파구 실제 행)의
// 시군구 · 법정동만 노원구 중계동으로 바꿔 넣는다. 끝나면 이 테스트가 만든 시군구의 market_* 행 · 작업 · 단지 · 사용자를 지운다.
import { createDbFixture, dbTestSkip } from '../../helpers/dbTest.js';
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import app from '../../../src/app.js';
import { signAccessToken } from '../../../src/domains/auth/service.js';
import { prisma } from '../../../src/platform/prismaClient.js';
import { formatCollectionLog } from '../../../src/domains/marketPrices/controller.js';
import { roadKeyOf } from '../../../src/domains/marketPrices/linkComplex.js';
import { nextScheduledRunAt, retentionMonths } from '../../../src/domains/marketPrices/months.js';
import {
  BACKFILL_JOB_TYPE,
  COLLECT_NOW_JOB_TYPE,
  COLLECT_NOW_RETRY_AFTER_MS,
  REFRESH_MIN_AGE_MS,
  REFRESH_MONTHS,
  REQUEST_TIMEOUT_MS,
  RETRY_DELAY_MS,
} from '../../../src/domains/marketPrices/marketPriceRules.js';
import { normalizeItem, parseRtmsXml } from '../../../src/domains/marketPrices/rtmsProvider.js';
import { collectMarketPrices, loadLinkIndex, rebuildSigunguLinks, relinkSigungu } from '../../../src/domains/marketPrices/service/collect.js';
import { collectComplexNow } from '../../../src/domains/marketPrices/service/collectNow.js';
import { findComplexMarketPrices, findRegionMarketPrices } from '../../../src/domains/marketPrices/service/prices.js';
import { JUNGGYE_GREEN_LINES, JUNGGYE_GREEN_XML } from './fixtures/junggyeGreenTrades.js';
import { EMPTY_XML, KEY_ERROR_XML, RENT_ITEMS, TRADE_ITEMS, wrapResponse } from './fixtures/rtmsResponses.js';

const SGG = '11350';
const DONG = '1135010600';
const HOUR = 60 * 60 * 1000;
// 고정 응답 행을 노원구 중계동으로
const toNowon = (itemXml) =>
  itemXml.replaceAll('11710', SGG).replace(/<umdCd>\d+<\/umdCd>/, '<umdCd>10600</umdCd>').replace(/<umdNm>[^<]*<\/umdNm>/, '<umdNm>중계동</umdNm>');
const tradeItems = TRADE_ITEMS.map(toNowon);
// 헬리오시티 전세의 다른 동(도로명 번호만 다름) — 매매 헬리오시티(도로명으로 이어짐)의 aptSeq 로 이어지는지
const otherBuilding = toNowon(RENT_ITEMS[1]).replace('<roadnmbonbun>00345</roadnmbonbun>', '<roadnmbonbun>00347</roadnmbonbun>');
const rentItems = [...RENT_ITEMS.map(toNowon), otherBuilding];
const deal = (kind, xml) => normalizeItem(kind, parseRtmsXml(wrapResponse([xml])).items[0]);
// COLLECTING 의 collectionProgress 에서 다음 수집 시각(12/8)을 떼어 본다 — 응답하는 순간의 시계로 계산하므로 칸 모양만 확인하고 나머지를 비교한다
const withoutNext = (progress) => {
  const { nextCollectionAt, ...rest } = progress;
  assert.match(nextCollectionAt, /^\d{4}-\d{2}-\d{2}T17:00:00\.000Z$/); // 한국 시간 02:00
  return rest;
};
const [TRIZIUM, JUGONG5, HELIO] = tradeItems.map((xml) => deal('TRADE', xml));
const HYUNDAI1 = deal('RENT', rentItems[2]); // 지번 "413-1"
const HANGANG = deal('RENT', rentItems[0]); // 한강극동 — 처음엔 우리 단지 아님

// 가짜 fetch: 계약월 · 종류별 응답. 기본은 2026-10 에 고정 응답, 나머지 달은 0건
const fakeFetch = ({ trade = wrapResponse(tradeItems), rent = wrapResponse(rentItems), month = '202610' } = {}) => {
  const calls = [];
  const fetchImpl = async (url) => {
    const params = new URL(url).searchParams;
    const kind = url.includes('RTMSDataSvcAptTradeDev') ? 'TRADE' : 'RENT';
    calls.push(`${kind} ${params.get('LAWD_CD')} ${params.get('DEAL_YMD')}`);
    const xml = params.get('DEAL_YMD') === month ? (kind === 'TRADE' ? trade : rent) : EMPTY_XML;
    return { ok: true, status: 200, headers: new Headers(), text: async () => xml };
  };
  return { fetchImpl, calls };
};

describe('시세(실거래가)', { skip: dbTestSkip }, () => {
  const fixture = createDbFixture();
  const userIds = [];
  const sigungus = new Set([SGG]);
  let server;
  let origin;
  let landlord;
  let tenant;
  let complexes;
  // 수집 기준 시각 — 2026-10 이 이번 달 + 지난달(다시 모으기 대상, 12/8 전에는 최근 3개월) 안이도록 고정
  const NOW = Date.parse('2026-11-17T03:00:00Z');

  const api = (user, pathname) =>
    fetch(`${origin}${pathname}`, { headers: { ...(user ? { Cookie: `access_token=${signAccessToken(user)}` } : {}), 'X-Requested-With': 'butler-web' } });
  const clearSigungu = async (code) => {
    await prisma.marketDeal.deleteMany({ where: { sigunguCode: code } });
    await prisma.marketCollection.deleteMany({ where: { sigunguCode: code } });
  };
  const dealsIn = (where = {}) => prisma.marketDeal.findMany({ where: { sigunguCode: SGG, ...where } });

  before(async () => {
    server = await new Promise((resolve) => {
      const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
    });
    origin = `http://127.0.0.1:${server.address().port}`;
    landlord = await fixture.createUser('LANDLORD');
    tenant = await fixture.createUser('TENANT');
    userIds.push(landlord.id, tenant.id);
    await clearSigungu(SGG);
    complexes = {
      road: await fixture.createComplex({ name: '시세 테스트 트리지움', sourceKey: roadKeyOf(TRIZIUM.road) }),
      helio: await fixture.createComplex({ name: '시세 테스트 헬리오', sourceKey: roadKeyOf(HELIO.road) }),
      lot: await fixture.createComplex({ name: '시세 테스트 주공5', mainLot: Number(JUGONG5.mainLotText), subLot: Number(JUGONG5.subLotText), isMountain: false }),
      rentLot: await fixture.createComplex({ name: '시세 테스트 현대1', mainLot: 413, subLot: 1, isMountain: false }),
    };
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    for (const code of sigungus) await clearSigungu(code);
    await prisma.job.deleteMany({ where: { requestedById: { in: userIds } } });
    for (const id of userIds) await prisma.rateLimit.deleteMany({ where: { id: { contains: id } } });
    await fixture.cleanup();
  });

  test('수집: 13개월 × 매매 · 전월세 26 묶음, 해제 빼고 저장, 도로명 · 지번 · aptSeq 로 잇기', async () => {
    const { fetchImpl, calls } = fakeFetch();
    const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => NOW });
    assert.equal(summary.planned, 26);
    assert.equal(summary.done, 26);
    assert.equal(summary.failed, 0);
    assert.equal(summary.calls, 26);
    assert.equal(calls.length, 26);
    assert.equal(summary.cancelled, 1); // 송파센텀레이크(해제)
    assert.equal(summary.saved, 3 + 7);

    const collections = await prisma.marketCollection.findMany({ where: { sigunguCode: SGG } });
    assert.equal(collections.length, 26);
    assert.ok(collections.every((row) => row.status === 'SUCCEEDED' && row.collectedAt));

    const deals = await dealsIn();
    assert.equal(deals.length, 10);
    assert.ok(!deals.some((row) => row.aptName === '송파센텀레이크'));
    assert.ok(deals.every((row) => row.legalDongCode === DONG && row.contractYearMonth === '2026-10'));
    const count = (type) => deals.filter((row) => row.dealType === type).length;
    assert.deepEqual([count('SALE'), count('JEONSE'), count('MONTHLY')], [3, 5, 2]);
    const byName = (name, type) => deals.find((row) => row.aptName === name && (!type || row.dealType === type));
    assert.equal(byName('트리지움').price, 3030000000n);
    assert.deepEqual([byName('트리지움').complexId, byName('트리지움').linkMethod], [complexes.road.id, 'ROAD']);
    assert.deepEqual([byName('주공아파트 5단지').complexId, byName('주공아파트 5단지').linkMethod], [complexes.lot.id, 'JIBUN']);
    assert.deepEqual([byName('현대1').complexId, byName('현대1').linkMethod], [complexes.rentLot.id, 'JIBUN']);
    const helioRents = deals.filter((row) => row.aptName === '헬리오시티' && row.dealType === 'JEONSE');
    assert.deepEqual(helioRents.map((row) => row.linkMethod).sort(), ['APT_SEQ', 'ROAD']); // 같은 동 · 다른 동(도로명 번호 다름)
    assert.ok(helioRents.every((row) => row.complexId === complexes.helio.id));
    assert.equal(byName('한강극동').complexId, null); // 우리 단지 아님 — 동 시세에만
    assert.equal(byName('한강극동').roadKey, roadKeyOf(HANGANG.road)); // 나중에 이을 키는 남긴다
    const monthly = deals.filter((row) => row.dealType === 'MONTHLY');
    assert.ok(monthly.every((row) => row.monthlyRent > 0n && row.deposit > 0n && row.price === null));
  });

  test('다시 모으기: 이번 달 + 지난달만(12/8), 묶음을 지우고 새로 넣어 뒤늦게 해제된 거래가 빠진다', async () => {
    const before = await dealsIn({ dealKind: 'TRADE' });
    const { fetchImpl, calls } = fakeFetch({ trade: wrapResponse([tradeItems[0], tradeItems[2]]) }); // 주공5단지가 나중에 해제됨
    const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => NOW + REFRESH_MIN_AGE_MS });
    assert.equal(summary.planned, 4);
    assert.deepEqual([...new Set(calls.map((call) => call.split(' ')[2]))].sort(), ['202610', '202611']); // 한국 시간 2026-11 기준 이번 달 + 지난달
    const after = await dealsIn({ dealKind: 'TRADE' });
    assert.equal(before.length, 3);
    assert.deepEqual(after.map((row) => row.aptName).sort(), ['트리지움', '헬리오시티']);
    assert.equal((await dealsIn({ dealKind: 'RENT' })).length, 7); // 전월세 묶음은 그대로 다시 들어옴
  });

  test('실패한 묶음은 지우지 않고 FAILED · 결과 코드만 남긴다', async () => {
    const { fetchImpl } = fakeFetch({ trade: KEY_ERROR_XML });
    const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => NOW + 2 * REFRESH_MIN_AGE_MS });
    assert.equal(summary.failed, 1);
    assert.match(summary.failures[0], /2026-10 TRADE 30$/);
    const row = await prisma.marketCollection.findUnique({ where: { sigunguCode_yearMonth_dealKind: { sigunguCode: SGG, yearMonth: '2026-10', dealKind: 'TRADE' } } });
    assert.equal(row.status, 'FAILED');
    assert.equal(row.lastErrorCode, '30');
    assert.ok(row.collectedAt); // 마지막 성공 시각은 그대로 — 화면은 계속 READY
    assert.equal((await dealsIn({ dealKind: 'TRADE' })).length, 2);
  });

  test('응답 모양은 규격 2장 시세와 같다(단지 · READY) — 금액은 원 숫자, 거래 있는 달만', async () => {
    const res = await api(landlord, `/api/v1/market-prices/complexes/${complexes.helio.id}?dealType=JEONSE&fromYearMonth=2025-12&toYearMonth=2026-11`);
    assert.equal(res.status, 200);
    const { data } = await res.json();
    assert.deepEqual(Object.keys(data).sort(), ['areaMax', 'areaMin', 'asOf', 'collectionStatus', 'complexId', 'coveredFromYearMonth', 'dealType', 'jobId', 'legalDongCode', 'monthly', 'recentDeals', 'scope', 'source'].sort());
    assert.equal(data.scope, 'COMPLEX');
    assert.equal(data.complexId, complexes.helio.id);
    assert.equal(data.legalDongCode, DONG);
    assert.equal(data.collectionStatus, 'READY');
    assert.equal(data.jobId, null);
    assert.equal(data.source, '국토교통부 실거래가');
    assert.match(data.asOf, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(data.coveredFromYearMonth, '2025-11');
    assert.deepEqual([data.areaMin, data.areaMax], [null, null]);
    assert.equal(data.monthly.length, 1); // 거래 있는 달(2026-10)만
    assert.deepEqual(Object.keys(data.monthly[0]).sort(), ['avgDeposit', 'avgMonthlyRent', 'avgPrice', 'dealCount', 'maxPrice', 'minPrice', 'yearMonth'].sort());
    assert.deepEqual(data.monthly[0], { yearMonth: '2026-10', dealCount: 2, avgPrice: null, minPrice: null, maxPrice: null, avgDeposit: 500000000, avgMonthlyRent: null });
    assert.equal(data.recentDeals.length, 2);
    assert.deepEqual(Object.keys(data.recentDeals[0]).sort(), ['complexName', 'contractDate', 'deposit', 'dealType', 'exclusiveArea', 'floor', 'monthlyRent', 'price'].sort());
    assert.ok(data.recentDeals.every((row) => row.complexName === '시세 테스트 헬리오' && typeof row.deposit === 'number' && row.price === null));
  });

  test('동 시세: 그 법정동 거래 전부(이어진 · 못 이은 것), 못 이은 거래의 단지 이름은 원천 이름', async () => {
    const res = await api(tenant, `/api/v1/market-prices/regions/${DONG}?dealType=JEONSE&fromYearMonth=2025-12&toYearMonth=2026-11`);
    const { data } = await res.json();
    assert.equal(data.scope, 'REGION');
    assert.equal(data.complexId, null);
    assert.equal(data.monthly[0].dealCount, 5);
    const names = data.recentDeals.map((row) => row.complexName);
    assert.ok(names.includes('한강극동') && names.includes('시세 테스트 현대1'));
  });

  test('일부 모음(COLLECTING): 모은 달의 데이터 — monthly 는 요청 기간의 모든 달 + collected(못 모은 달은 null), 거래는 모은 달의 것만, asOf 는 모은 달 기준 (#267 2차)', async () => {
    // 전월세 2026-10 에는 거래가 5건 있다(앞 테스트). 모은 기록만 잠깐 바꿨다가 그대로 되돌린다
    const saved = await prisma.marketCollection.findMany({ where: { sigunguCode: SGG, dealKind: 'RENT' } });
    const uncollect = (yearMonth) =>
      prisma.marketCollection.update({
        where: { sigunguCode_yearMonth_dealKind: { sigunguCode: SGG, yearMonth, dealKind: 'RENT' } },
        data: { collectedAt: null, status: 'FAILED', lastErrorCode: 'TIMEOUT' },
      });
    const restore = async () => {
      for (const row of saved) await prisma.marketCollection.update({ where: { id: row.id }, data: { collectedAt: row.collectedAt, status: row.status, attemptedAt: row.attemptedAt, lastErrorCode: row.lastErrorCode } });
    };
    // 응답은 모은 시계(NOW)와 같은 시계로 — 실제 시계로 부르면 달이 바뀐 뒤(12월부터) 보관 기간이 한 달 밀려 기대가 틀어졌다(12/8 바로잡음)
    const regionJeonse = () =>
      findRegionMarketPrices(tenant, DONG, { dealType: 'JEONSE', fromYearMonth: '2025-12', toYearMonth: '2026-11' }, { now: new Date(NOW) });
    const expectedAsOf = (excluded) => {
      const latest = saved.filter((row) => row.yearMonth !== excluded && row.collectedAt).reduce((max, row) => (row.collectedAt > max ? row.collectedAt : max), new Date(0));
      return new Date(latest.getTime() + 9 * HOUR).toISOString().slice(0, 10);
    };
    try {
      // ① 거래가 있는 달(2026-10)을 못 모음 → 그 달은 collected false · null, 그 달 거래는 저장돼 있어도 내보내지 않는다
      await uncollect('2026-10');
      const missingDealMonth = await regionJeonse();
      assert.equal(missingDealMonth.collectionStatus, 'COLLECTING');
      assert.deepEqual(Object.keys(missingDealMonth).sort(), ['areaMax', 'areaMin', 'asOf', 'collectionProgress', 'collectionStatus', 'complexId', 'coveredFromYearMonth', 'dealType', 'jobId', 'legalDongCode', 'monthly', 'recentDeals', 'scope', 'source'].sort());
      assert.equal(missingDealMonth.monthly.length, 12); // 요청 기간 2025-12 ~ 2026-11 의 모든 달
      assert.deepEqual(missingDealMonth.monthly.map((row) => row.yearMonth), retentionMonths(new Date(NOW)).slice(1));
      const october = missingDealMonth.monthly.find((row) => row.yearMonth === '2026-10');
      assert.deepEqual(october, { yearMonth: '2026-10', dealCount: null, avgPrice: null, minPrice: null, maxPrice: null, avgDeposit: null, avgMonthlyRent: null, collected: false });
      assert.ok(missingDealMonth.monthly.filter((row) => row.yearMonth !== '2026-10').every((row) => row.collected === true && row.dealCount === 0));
      assert.deepEqual(missingDealMonth.recentDeals, []);
      assert.equal(missingDealMonth.asOf, expectedAsOf('2026-10'));
      assert.equal(missingDealMonth.coveredFromYearMonth, null);
      assert.deepEqual([missingDealMonth.collectionProgress.collectedMonths, missingDealMonth.collectionProgress.failedMonths], [12, 1]);

      // ② 거래 없는 달(2026-09)을 못 모음 → 2026-10 의 거래 · 평균은 그대로 보인다
      await restore();
      await uncollect('2026-09');
      const missingQuietMonth = await regionJeonse();
      assert.equal(missingQuietMonth.collectionStatus, 'COLLECTING');
      const byMonth = new Map(missingQuietMonth.monthly.map((row) => [row.yearMonth, row]));
      assert.deepEqual([byMonth.get('2026-09').collected, byMonth.get('2026-09').dealCount], [false, null]);
      assert.deepEqual([byMonth.get('2026-10').collected, byMonth.get('2026-10').dealCount, typeof byMonth.get('2026-10').avgDeposit], [true, 5, 'number']);
      assert.deepEqual([byMonth.get('2026-08').collected, byMonth.get('2026-08').dealCount], [true, 0]);
      assert.equal(missingQuietMonth.recentDeals.length, 5);
      assert.ok(missingQuietMonth.recentDeals.every((deal) => deal.contractDate.startsWith('2026-10')));
    } finally {
      await restore();
    }
    // 되돌리면 READY 그대로(collected 칸 없음, 거래 있는 달만)
    const ready = await regionJeonse();
    assert.equal(ready.collectionStatus, 'READY');
    assert.deepEqual(ready.monthly.map((row) => [row.yearMonth, row.dealCount, 'collected' in row]), [['2026-10', 5, false]]);
  });

  test('면적 경계: areaMin < 전용면적 ≤ areaMax — 정확히 60 · 85 · 105㎡ 거래는 한 칩에만', async () => {
    const boundary = [60, 85, 105].map((exclusiveArea) => ({
      dealKind: 'TRADE', dealType: 'SALE', sigunguCode: SGG, contractYearMonth: '2026-10', legalDongCode: DONG, aptName: `경계 ${exclusiveArea}`,
      exclusiveArea, floor: 1, contractDate: new Date('2026-10-15T00:00:00Z'), price: 100000000n, collectedAt: new Date(),
    }));
    await prisma.marketDeal.createMany({ data: boundary });
    try {
      const bands = [['', '60'], ['60', '85'], ['85', '105'], ['105', '']];
      const seen = [];
      for (const [areaMin, areaMax] of bands) {
        const query = new URLSearchParams({ dealType: 'SALE', fromYearMonth: '2025-12', toYearMonth: '2026-11', ...(areaMin ? { areaMin } : {}), ...(areaMax ? { areaMax } : {}) });
        const { data } = await (await api(tenant, `/api/v1/market-prices/regions/${DONG}?${query}`)).json();
        assert.deepEqual([data.areaMin, data.areaMax], [areaMin ? Number(areaMin) : null, areaMax ? Number(areaMax) : null]);
        seen.push(data.recentDeals.filter((row) => row.complexName.startsWith('경계')).map((row) => row.exclusiveArea).sort((a, b) => a - b));
      }
      assert.deepEqual(seen, [[60], [85], [105], []]);
    } finally {
      await prisma.marketDeal.deleteMany({ where: { sigunguCode: SGG, aptName: { startsWith: '경계 ' } } });
    }
  });

  test('권한 · 에러: 로그인 필요, 없는 단지 · 법정동 404, dealType 없으면 400', async () => {
    assert.equal((await api(null, `/api/v1/market-prices/complexes/${complexes.road.id}?dealType=SALE`)).status, 401);
    const notFound = await api(landlord, '/api/v1/market-prices/complexes/00000000-0000-4000-8000-00000000abcd?dealType=SALE');
    assert.equal(notFound.status, 404);
    assert.equal((await notFound.json()).error.code, 'COMPLEX_NOT_FOUND');
    assert.equal((await (await api(landlord, '/api/v1/market-prices/complexes/abc?dealType=SALE')).json()).error.code, 'COMPLEX_NOT_FOUND');
    for (const code of ['0000000000', 'abc']) {
      const res = await api(landlord, `/api/v1/market-prices/regions/${code}?dealType=SALE`);
      assert.equal(res.status, 404);
      assert.equal((await res.json()).error.code, 'REGION_NOT_FOUND');
    }
    const bad = await api(landlord, `/api/v1/market-prices/complexes/${complexes.road.id}`);
    assert.equal(bad.status, 400);
    const body = await bad.json();
    assert.equal(body.error.code, 'MARKET_PRICE_INVALID_QUERY');
    assert.equal(body.error.details[0].field, 'dealType');
  });

  test('처음 보는 시군구: COLLECTING + 요청한 사람 이름의 작업(같은 사람 재사용), 정기 실행이 채우면 작업 끝 · READY', async () => {
    const collected = new Set((await prisma.marketCollection.findMany({ distinct: ['sigunguCode'], select: { sigunguCode: true } })).map((row) => row.sigunguCode));
    const regions = await prisma.region.findMany({ where: { id: { startsWith: '5' } }, select: { id: true }, take: 200 });
    const region = regions.find((row) => !collected.has(row.id.slice(0, 5)));
    const sgg = region.id.slice(0, 5);
    sigungus.add(sgg);
    const complex = await fixture.createComplex({ name: '시세 테스트 처음 보는 단지', regionId: region.id });
    const path = `/api/v1/market-prices/complexes/${complex.id}?dealType=SALE`;

    const first = (await (await api(landlord, path)).json()).data;
    assert.equal(first.collectionStatus, 'COLLECTING');
    assert.deepEqual([first.monthly, first.recentDeals, first.asOf, first.coveredFromYearMonth], [[], [], null, null]);
    assert.ok(first.jobId);
    const job = await prisma.job.findUnique({ where: { id: first.jobId } });
    assert.deepEqual([job.type, job.status, job.requestedById, job.payload], [BACKFILL_JOB_TYPE, 'PENDING', landlord.id, { sigunguCode: sgg }]);
    assert.equal((await (await api(landlord, path)).json()).data.jobId, first.jobId); // 같은 사람 → 같은 작업
    const otherJobId = (await (await api(tenant, path)).json()).data.jobId;
    assert.notEqual(otherJobId, first.jobId); // 다른 사람 → 그 사람 작업(GET /jobs 는 본인만 보므로)
    assert.equal((await api(landlord, `/api/v1/jobs/${first.jobId}`)).status, 200);
    assert.equal((await api(tenant, `/api/v1/jobs/${first.jobId}`)).status, 404);

    const { fetchImpl } = fakeFetch({ month: 'none' });
    const summary = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: () => Date.now() + 1000 });
    assert.equal(summary.done, 26);
    assert.ok(summary.jobsCompleted >= 2);
    assert.equal((await prisma.job.findUnique({ where: { id: first.jobId } })).status, 'SUCCEEDED');
    const ready = (await (await api(landlord, path)).json()).data;
    assert.equal(ready.collectionStatus, 'READY');
    assert.deepEqual([ready.monthly, ready.recentDeals], [[], []]); // 거래 없는 달은 monthly 에 넣지 않는다
  });

  test('나중에 등록된 단지: 원천을 다시 부르지 않고 저장된 거래를 잇는다(정기 실행 · 첫 조회 때 — DB 만)', async () => {
    // 앞 테스트들의 마지막 수집(가짜 시계 NOW + 40시간) 뒤에 등록된 단지 — 같은 가짜 시계로 등록 시각을 맞춘다
    const late = await fixture.createComplex({ name: '시세 테스트 한강극동', sourceKey: roadKeyOf(HANGANG.road), createdAt: new Date(NOW + 2.5 * REFRESH_MIN_AGE_MS) });
    assert.equal((await dealsIn({ aptName: '한강극동' }))[0].complexId, null);
    // 정기 실행의 잇기 단계(DB 만) — 2026-10 은 이미 저장돼 있고 다시 받지 않아도 이어진다
    assert.equal(await relinkSigungu(SGG, await loadLinkIndex(SGG)), 1);
    const row = (await dealsIn({ aptName: '한강극동' }))[0];
    assert.deepEqual([row.complexId, row.linkMethod], [late.id, 'ROAD']);
    // 정기 실행 전에 조회해도: 마지막 수집 뒤 등록된 단지는 조회 때 잇고 바로 READY(COLLECTING 아님 — 시군구는 이미 모아져 있다)
    await prisma.marketDeal.updateMany({ where: { id: row.id }, data: { complexId: null, linkMethod: null } });
    const query = { dealType: 'JEONSE', fromYearMonth: '2025-12', toYearMonth: '2026-11' };
    const prices = await findComplexMarketPrices(landlord, late.id, query, { now: new Date() });
    assert.equal(prices.collectionStatus, 'READY');
    assert.deepEqual(prices.recentDeals.map((deal) => deal.complexName), ['시세 테스트 한강극동']);
  });

  test('같은 도로명주소의 다른 단지: 저장된 거래를 다시 이으면(원천 호출 없이) 지번이 다른 거래는 풀린다', async () => {
    const road = 'ROAD:113509999999-0-435-0';
    const xi1 = await fixture.createComplex({ name: '시세 테스트 자이1', sourceKey: road, mainLot: 1527, subLot: 0, isMountain: false });
    // 옛 규칙(도로명만)으로 이어 둔 모양 — 1단지 지번 · 2단지 지번 거래가 모두 1단지에 이어져 있다
    const base = { dealKind: 'TRADE', dealType: 'SALE', sigunguCode: SGG, contractYearMonth: '2026-10', legalDongCode: DONG, roadKey: road, exclusiveArea: 84.5, contractDate: new Date('2026-10-20T00:00:00Z'), price: 900000000n, collectedAt: new Date(), complexId: xi1.id, linkMethod: 'ROAD' };
    await prisma.marketDeal.createMany({
      data: [
        { ...base, aptName: '자이1단지', aptSeq: '11350-1', lotKey: `${DONG}|0|1527|0` },
        { ...base, aptName: '자이2단지', aptSeq: '11350-2', lotKey: `${DONG}|0|1529|0` },
      ],
    });
    const before = await dealsIn({ complexId: { not: null } });
    const result = await rebuildSigunguLinks(SGG);
    assert.equal(result.unlinked, before.length);
    assert.equal(result.relinked, before.length - 1); // 2단지 한 건만 빠진다
    const rows = await dealsIn({ aptName: { in: ['자이1단지', '자이2단지'] } });
    const byName = Object.fromEntries(rows.map((row) => [row.aptName, [row.complexId, row.linkMethod]]));
    assert.deepEqual(byName, { 자이1단지: [xi1.id, 'ROAD'], 자이2단지: [null, null] });
    // 다른 거래의 잇기는 그대로(도로명 · 지번 · aptSeq)
    const after = await dealsIn({ complexId: { not: null } });
    const key = (row) => `${row.id}|${row.complexId}|${row.linkMethod}`;
    assert.deepEqual(after.map(key).sort(), before.filter((row) => row.aptName !== '자이2단지').map(key).sort());
  });

  test('시간 한도: 남은 시간이 요청 하나 몫보다 적으면 새 묶음을 시작하지 않고, 남은 것은 다음 실행에 앞에서부터', async () => {
    const sgg = '11350';
    await clearSigungu(sgg);
    let clock = NOW;
    const now = () => {
      clock += 500;
      return clock;
    };
    const { fetchImpl } = fakeFetch({ month: 'none' });
    const first = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now, budgetMs: REQUEST_TIMEOUT_MS + 3000 });
    assert.ok(first.done >= 1 && first.skipped >= 1, JSON.stringify(first));
    assert.equal(first.done + first.skipped, 26);
    const firstDone = await prisma.marketCollection.findMany({ where: { sigunguCode: sgg }, select: { yearMonth: true, dealKind: true } });
    assert.ok(firstDone.some((row) => row.yearMonth === '2026-11' && row.dealKind === 'TRADE')); // 최근 달 · 매매부터
    const second = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: () => NOW + HOUR });
    assert.equal(second.planned, first.skipped);
    assert.equal(second.done, first.skipped);
  });

  test('동시 요청은 1개 — 앞 요청이 끝나야 다음 요청(매매 · 전월세 모두)', async () => {
    await clearSigungu(SGG);
    const { fetchImpl: base } = fakeFetch();
    let inFlight = 0;
    let maxInFlight = 0;
    const kinds = new Set();
    const fetchImpl = async (url, init) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      kinds.add(url.includes('RTMSDataSvcAptTradeDev') ? 'TRADE' : 'RENT');
      await new Promise((resolve) => setTimeout(resolve, 5)); // 겹친다면 이 사이에 다음 요청이 들어온다
      inFlight -= 1;
      return base(url, init);
    };
    const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => NOW });
    assert.equal(summary.done, 26);
    assert.equal(summary.calls, 26);
    assert.equal(maxInFlight, 1);
    assert.deepEqual([...kinds].sort(), ['RENT', 'TRADE']);
  });

  test('다시 시도해도 시간 초과면 그 묶음만 FAILED(TIMEOUT) — 예전 데이터는 지우지 않고, 부른 횟수에 다시 시도가 들어간다', async () => {
    const before = await dealsIn({ dealKind: 'TRADE', contractYearMonth: '2026-10' });
    const { fetchImpl: base } = fakeFetch();
    const fetchImpl = async (url, init) => {
      const params = new URL(url).searchParams;
      if (url.includes('RTMSDataSvcAptTradeDev') && params.get('DEAL_YMD') === '202610') throw new DOMException('timeout', 'TimeoutError');
      return base(url, init);
    };
    const slept = [];
    const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => NOW + REFRESH_MIN_AGE_MS, sleep: async (ms) => slept.push(ms) });
    assert.equal(summary.planned, 4); // 이번 달 + 지난달 × 2(12/8)
    assert.equal(summary.done, 3);
    assert.equal(summary.failed, 1);
    assert.match(summary.failures[0], /2026-10 TRADE TIMEOUT$/);
    assert.equal(summary.calls, 5); // 3 + 실패한 묶음 2번
    assert.equal(slept.length, 1);
    const row = await prisma.marketCollection.findUnique({ where: { sigunguCode_yearMonth_dealKind: { sigunguCode: SGG, yearMonth: '2026-10', dealKind: 'TRADE' } } });
    assert.equal(row.status, 'FAILED');
    assert.equal(row.lastErrorCode, 'TIMEOUT');
    assert.ok(row.collectedAt);
    const after = await dealsIn({ dealKind: 'TRADE', contractYearMonth: '2026-10' });
    assert.equal(before.length, 3);
    assert.deepEqual(after.map((r) => r.id).sort(), before.map((r) => r.id).sort()); // 같은 행 그대로
  });

  test('수집 순서: 대기 작업 구의 채우기가 먼저 — 그 구가 시간 초과로 계속 실패해도 시간 한도의 절반이 지나면 다른 구 채우기가 같은 실행 안에서 시작된다 (#267)', async () => {
    // 실제 단지 · 법정동이 없는 시군구 둘(이 테스트만 쓴다). 대기 작업이 없으면 시군구 순이라 OTHER 가 먼저다
    const OTHER = '99001';
    const WAITING = '99002';
    for (const code of [OTHER, WAITING]) {
      sigungus.add(code);
      await clearSigungu(code);
    }
    const pendingOther = await prisma.job.count({ where: { type: BACKFILL_JOB_TYPE, status: 'PENDING', payload: { path: ['sigunguCode'], equals: OTHER } } });
    assert.equal(pendingOther, 0);
    // 사용자가 WAITING 의 시세 화면을 열었다(COLLECTING → 대기 작업)
    await prisma.job.create({ data: { type: BACKFILL_JOB_TYPE, status: 'PENDING', payload: { sigunguCode: WAITING }, requestedById: landlord.id } });
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key'; // 가짜 fetch 만 부른다
    // 시계는 가짜: WAITING 은 부를 때마다 8초 걸려 시간 초과, OTHER 는 0.3초에 0건 정상. 다시 시도 전 쉬기도 시계만 민다
    let clock = NOW;
    const calls = [];
    const fetchImpl = async (url) => {
      const code = new URL(url).searchParams.get('LAWD_CD');
      calls.push({ code, at: clock - NOW });
      if (code === WAITING) {
        clock += REQUEST_TIMEOUT_MS;
        throw new DOMException('timeout', 'TimeoutError');
      }
      clock += 300;
      return { ok: true, status: 200, headers: new Headers(), text: async () => EMPTY_XML };
    };
    try {
      const summary = await collectMarketPrices({ sigunguCodes: [OTHER, WAITING], fetchImpl, now: () => clock, sleep: async (ms) => { clock += ms; } });
      // 절반(22.5초) 전에 시작한 묶음은 모두 WAITING — 0초 · 17.5초(8 + 1.5 + 8)에 둘, 둘 다 다시 시도까지 시간 초과
      const firstOther = calls.findIndex((call) => call.code === OTHER);
      assert.ok(firstOther > 0, JSON.stringify(calls));
      assert.ok(calls.slice(0, firstOther).every((call) => call.code === WAITING));
      assert.equal(firstOther, 4);
      // 35초에 남은 묶음이 지금 순서로 섞여 OTHER 채우기가 같은 실행 안에서 시작된다(안전장치가 없으면 35초에도 WAITING — OTHER 는 0)
      assert.equal(calls[firstOther].at, 2 * (REQUEST_TIMEOUT_MS + RETRY_DELAY_MS + REQUEST_TIMEOUT_MS));
      assert.equal(summary.failed, 2);
      assert.ok(summary.failures.every((line) => line.startsWith(`${WAITING} `) && line.endsWith(' TIMEOUT')), summary.failures.join(' / '));
      assert.ok(summary.done >= 1, JSON.stringify(summary));
      const otherDone = await prisma.marketCollection.count({ where: { sigunguCode: OTHER, status: 'SUCCEEDED' } });
      assert.equal(otherDone, summary.done);
      // 대기 작업은 그대로(WAITING 을 다 채우지 못했다)
      assert.equal(summary.jobsCompleted, 0);
    } finally {
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    }
  });

  test('다시 잇기(정기 실행 끝): 도로명 키가 건물 번호까지 같고 이름이 맞으면 지번이 달라도 잇고, 배운 일련번호로 나머지 도로명 거래도 잇는다 — 중계그린 (#270)', async () => {
    // 저장된 거래(못 이음) = 국토부 실제 8건 중 해제 1건을 뺀 7건. 우리 단지 = 주소 검색의 17 번지 줄(503)
    const green = parseRtmsXml(JUNGGYE_GREEN_XML).items.map((item) => normalizeItem('TRADE', item)).filter((item) => !item.cancelled);
    const rows = green.map((item) => ({
      dealKind: 'TRADE', dealType: 'SALE', sigunguCode: SGG, contractYearMonth: item.contractDate.slice(0, 7), legalDongCode: DONG,
      roadKey: roadKeyOf(item.road), lotKey: `${DONG}|0|502|1`, aptSeq: item.aptSeq, aptName: item.aptName, jibun: item.jibun,
      exclusiveArea: item.exclusiveArea, contractDate: new Date(`${item.contractDate}T00:00:00Z`), price: BigInt(item.price), collectedAt: new Date(),
    }));
    await prisma.marketDeal.createMany({ data: rows });
    try {
      const complex = await fixture.createComplex({ name: '중계그린아파트', buildingName: '중계그린아파트', isMountain: false, ...JUNGGYE_GREEN_LINES.road17 });
      const relinked = await relinkSigungu(SGG, await loadLinkIndex(SGG));
      assert.ok(relinked >= 7, String(relinked));
      const linked = await prisma.marketDeal.findMany({ where: { sigunguCode: SGG, aptSeq: '11350-120' }, select: { roadKey: true, complexId: true, linkMethod: true } });
      assert.equal(linked.length, 7);
      assert.ok(linked.every((row) => row.complexId === complex.id), JSON.stringify(linked));
      // 동일로207길 17 거래(2건)는 이름 확인으로 도로명, 18 · 섬밭로 285(5건)는 일련번호로
      const byMethod = (method) => linked.filter((row) => row.linkMethod === method).map((row) => row.roadKey).sort();
      assert.deepEqual(byMethod('ROAD'), [JUNGGYE_GREEN_LINES.road17.sourceKey, JUNGGYE_GREEN_LINES.road17.sourceKey]);
      assert.equal(byMethod('APT_SEQ').length, 5);
      // 단지 시세에도 나온다(모은 달인지와 상관없이 잇기만 본다 — complexId 로 고른 행 수)
      assert.equal(await prisma.marketDeal.count({ where: { complexId: complex.id } }), 7);
    } finally {
      await prisma.marketDeal.deleteMany({ where: { sigunguCode: SGG, aptSeq: '11350-120' } });
    }
  });

  describe('다시 잇기 먼저 — 정기 실행을 시작하자마자 저장된 거래를 다시 잇는다 (#270)', () => {
    // 수집 시계는 2028-01 — 보관 기간이 2027-01 ~ 2028-01 이라 저장해 둔 2026-11 중계그린 거래를 수집이 지우지 않는다
    const START = Date.parse('2028-01-15T03:00:00Z');
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    const greenRows = () =>
      parseRtmsXml(JUNGGYE_GREEN_XML)
        .items.map((item) => normalizeItem('TRADE', item))
        .filter((item) => !item.cancelled)
        .map((item) => ({
          dealKind: 'TRADE', dealType: 'SALE', sigunguCode: SGG, contractYearMonth: item.contractDate.slice(0, 7), legalDongCode: DONG,
          roadKey: roadKeyOf(item.road), lotKey: `${DONG}|0|502|1`, aptSeq: item.aptSeq, aptName: item.aptName, jibun: item.jibun,
          exclusiveArea: item.exclusiveArea, contractDate: new Date(`${item.contractDate}T00:00:00Z`), price: BigInt(item.price), collectedAt: new Date(),
        }));
    // 17 번지 줄로 등록한 단지 — 앞 테스트가 같은 sourceKey(유일)로 이미 만들었으면 그것을 쓴다(지우는 것은 fixture.cleanup)
    const road17Complex = async () =>
      (await prisma.complex.findUnique({ where: { sourceKey: JUNGGYE_GREEN_LINES.road17.sourceKey } })) ??
      (await fixture.createComplex({ name: '중계그린아파트', buildingName: '중계그린아파트', isMountain: false, ...JUNGGYE_GREEN_LINES.road17 }));
    const cleanUp = async () => {
      await prisma.marketDeal.deleteMany({ where: { sigunguCode: SGG, OR: [{ aptSeq: '11350-120' }, { contractYearMonth: { gte: '2027-01' } }] } });
      await prisma.marketCollection.deleteMany({ where: { sigunguCode: SGG, yearMonth: { gte: '2027-01' } } });
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    };

    test('수집이 시간 한도를 다 써도(느린 공급자 · 여러 쪽) 먼저 한 다시 잇기로 중계그린 거래가 이어진다 — 끝의 다시 잇기는 건너뛰어져도', async () => {
      await prisma.marketDeal.createMany({ data: greenRows() });
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key'; // 가짜 fetch 만 부른다
      try {
        const complex = await road17Complex();
        // 느린 공급자: 한 번 부르는 데 30초(가짜라 8초에 끊기지 않는다), 한 묶음이 두 쪽(30초에는 요청 하나 몫이 남아 둘째 쪽도 부른다 — #272)
        // → 첫 묶음만으로 60초 — 53초(45 + 8)를 넘긴다
        let clock = START;
        const fetchImpl = async () => {
          clock += 30 * 1000;
          return { ok: true, status: 200, headers: new Headers(), text: async () => wrapResponse([tradeItems[0]], { totalCount: 2 }) };
        };
        const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => clock, sleep: async (ms) => { clock += ms; } });
        assert.ok(summary.elapsedMs >= 60 * 1000, String(summary.elapsedMs));
        assert.equal(summary.relinked, 0); // 끝의 다시 잇기는 시간 한도에 밀려 건너뛰었다
        assert.equal(summary.relinkFirst.capped, false);
        assert.ok(summary.relinkFirst.relinked >= 7, JSON.stringify(summary.relinkFirst));
        const rows = await prisma.marketDeal.findMany({ where: { sigunguCode: SGG, aptSeq: '11350-120', contractYearMonth: '2026-11' }, select: { complexId: true } });
        assert.equal(rows.length, 7);
        assert.ok(rows.every((row) => row.complexId === complex.id));
      } finally {
        await cleanUp();
      }
    });

    test('다시 잇기 상한에 걸리면 멈추고(남은 시군구는 다음 실행), 수집은 남은 시간으로 진행된다', async () => {
      await prisma.marketDeal.createMany({ data: greenRows() }); // 안 이어진 거래가 있는 시군구
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      try {
        const { fetchImpl } = fakeFetch({ month: 'none' });
        const summary = await collectMarketPrices({ sigunguCodes: [SGG], fetchImpl, now: () => START, relinkBudgetMs: 0 });
        assert.deepEqual(summary.relinkFirst, { sigungus: 0, relinked: 0, elapsedMs: 0, capped: true });
        assert.equal(summary.done, 26); // 수집은 그대로(2027-01 ~ 2028-01 × 매매 · 전월세)
      } finally {
        await cleanUp();
      }
    });

    test('안 이어진 거래가 없는 시군구면 다시 잇기는 바로 끝난다', async () => {
      const empty = '99003';
      sigungus.add(empty);
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      try {
        const { fetchImpl } = fakeFetch({ month: 'none' });
        const summary = await collectMarketPrices({ sigunguCodes: [empty], fetchImpl, now: () => START });
        assert.deepEqual(summary.relinkFirst, { sigungus: 0, relinked: 0, elapsedMs: 0, capped: false });
      } finally {
        await clearSigungu(empty);
        await cleanUp();
      }
    });
  });

  describe('시간이 모자란 묶음은 미룬다(기록 없음) · 대기 작업은 다 채운 자리에서 끝낸다 (#272)', () => {
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    const restoreKey = () => {
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    };
    // 마감 9초 — 첫 묶음은 0초에 시작(요청 하나 몫 8초가 남음), 한 쪽에 2초라 둘째 쪽 앞에서는 7초만 남는다
    const TIGHT = REQUEST_TIMEOUT_MS + 1000;
    const collectionKey = (sigunguCode, yearMonth, dealKind) => ({ sigunguCode_yearMonth_dealKind: { sigunguCode, yearMonth, dealKind } });
    const rowState = async (sigunguCode, yearMonth, dealKind) =>
      prisma.marketCollection.findUnique({
        where: collectionKey(sigunguCode, yearMonth, dealKind),
        select: { status: true, lastErrorCode: true, attemptedAt: true, collectedAt: true, dealCount: true },
      });
    // 모은 기록 26행(13개월 × 매매 · 전월세) — rowOf(달, 종류) 가 상태를 정한다
    const seedCollections = (sigunguCode, months, rowOf) =>
      prisma.marketCollection.createMany({ data: months.flatMap((yearMonth) => ['TRADE', 'RENT'].map((dealKind) => ({ sigunguCode, yearMonth, dealKind, ...rowOf(yearMonth, dealKind) }))) });
    // 가짜 공급자: 한 번에 시계 2초, 묶음마다 totalCount 건(한 쪽 1건 — 2 면 두 쪽). 부른 것을 "종류 시군구 달 p쪽" 으로 센다
    const pagedFetch = ({ clock, totalCount }) => {
      const asked = [];
      const fetchImpl = async (url) => {
        const params = new URL(url).searchParams;
        const kind = url.includes('RTMSDataSvcAptTradeDev') ? 'TRADE' : 'RENT';
        asked.push(`${kind} ${params.get('LAWD_CD')} ${params.get('DEAL_YMD')} p${params.get('pageNo')}`);
        clock.at += 2000;
        const xml = kind === 'TRADE' ? wrapResponse([tradeItems[0]], { totalCount }) : wrapResponse([rentItems[2]], { totalCount });
        return { ok: true, status: 200, headers: new Headers(), text: async () => xml };
      };
      return { fetchImpl, asked };
    };

    test('마감 직전에 시작한 두 쪽 묶음: 둘째 쪽을 부르지 않고 미룬다 — 실패 기록 · 시도 시각 · 예전 데이터 그대로, 다음 실행에서 맨 앞 · 한 쪽 묶음은 그대로 저장', async () => {
      const sgg = '99004';
      sigungus.add(sgg);
      await clearSigungu(sgg);
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key'; // 가짜 fetch 만 부른다
      try {
        const months = retentionMonths(new Date(NOW)); // 2025-11 ~ 2026-11
        const recent = new Set(months.slice(-REFRESH_MONTHS));
        // 이번 달 + 지난달은 이틀 전에 모아 다시 모으기 대상(4묶음), 나머지는 한 시간 전에 모음. 2026-10 매매는 사흘 전에 모았고 그 뒤 다시 모으기가 TIMEOUT —
        // 가장 오래 안 시도한 묶음이라 맨 앞이다
        const at = (ms) => new Date(NOW - ms);
        await seedCollections(sgg, months, (yearMonth, dealKind) => {
          if (yearMonth === '2026-10' && dealKind === 'TRADE') return { status: 'FAILED', lastErrorCode: 'TIMEOUT', dealCount: 1, collectedAt: at(72 * HOUR), attemptedAt: at(72 * HOUR) };
          const age = recent.has(yearMonth) ? 48 * HOUR : HOUR;
          return { status: 'SUCCEEDED', dealCount: 0, collectedAt: at(age), attemptedAt: at(age) };
        });
        // 사흘 전에 모은 2026-10 매매 한 건(예전 데이터)
        await prisma.marketDeal.create({
          data: {
            dealKind: 'TRADE', dealType: 'SALE', sigunguCode: sgg, contractYearMonth: '2026-10', aptName: '미룸 테스트 예전 거래',
            exclusiveArea: 84.9, contractDate: new Date('2026-10-05T00:00:00Z'), price: 1_000_000_000n, collectedAt: at(72 * HOUR),
          },
        });
        const oldDeals = await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, select: { id: true } });
        const before = await rowState(sgg, '2026-10', 'TRADE');

        const clock = { at: NOW };
        const twoPages = pagedFetch({ clock, totalCount: 2 });
        const summary = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl: twoPages.fetchImpl, now: () => clock.at, budgetMs: TIGHT });
        assert.deepEqual(twoPages.asked, [`TRADE ${sgg} 202610 p1`]); // 둘째 쪽은 부르지 않았다
        assert.deepEqual(
          [summary.planned, summary.done, summary.failed, summary.deferred, summary.skipped, summary.calls, summary.failures],
          [4, 0, 0, 1, 3, 1, []],
        );
        assert.deepEqual(await rowState(sgg, '2026-10', 'TRADE'), before); // 상태 FAILED · 코드 TIMEOUT · 시도 시각 · 모은 시각 · 건수 그대로
        assert.deepEqual(await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, select: { id: true } }), oldDeals); // 예전 거래 그대로

        // 다음 실행: 같은 묶음이 맨 앞(시도 시각이 그대로라). 이번엔 한 쪽 묶음 — 마감이 같아도 지금처럼 끝까지 저장한다
        clock.at = NOW + HOUR;
        const onePage = pagedFetch({ clock, totalCount: 1 });
        const next = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl: onePage.fetchImpl, now: () => clock.at, budgetMs: TIGHT });
        assert.equal(onePage.asked[0], `TRADE ${sgg} 202610 p1`);
        assert.deepEqual([next.done, next.deferred, next.failed], [1, 0, 0]);
        const saved = await rowState(sgg, '2026-10', 'TRADE');
        assert.deepEqual([saved.status, saved.lastErrorCode, saved.dealCount], ['SUCCEEDED', null, 1]);
        const newDeals = await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, select: { id: true } });
        assert.equal(newDeals.length, 1);
        assert.notEqual(newDeals[0].id, oldDeals[0].id); // 지우고 새로 넣었다
      } finally {
        await clearSigungu(sgg);
        restoreKey();
      }
    });

    test('미룬 묶음은 collectionProgress(failedMonths · lastErrorCode · lastFailedAt)를 바꾸지 않는다 — 응답 그대로', async () => {
      // 아직 아무도 모으지 않은 시군구의 법정동 하나(다른 테스트는 1 · 4 · 5 로 시작하는 곳을 쓴다)
      const collected = new Set((await prisma.marketCollection.findMany({ distinct: ['sigunguCode'], select: { sigunguCode: true } })).map((row) => row.sigunguCode));
      const regions = await prisma.region.findMany({ where: { id: { startsWith: '3' } }, select: { id: true }, orderBy: { id: 'asc' }, take: 300 });
      const dong = regions.find((row) => !collected.has(row.id.slice(0, 5)) && !sigungus.has(row.id.slice(0, 5))).id;
      const sgg = dong.slice(0, 5);
      sigungus.add(sgg);
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      try {
        const start = Date.now() + 1000; // 응답은 지금 시각 기준 — 같은 보관 기간
        const months = retentionMonths(new Date(start));
        // 매매는 가장 오래된 달만 한 번도 못 모음(어제 코드 30 으로 실패) — 그 묶음 하나만 할 일. 전월세는 다 모음
        await seedCollections(sgg, months, (yearMonth, dealKind) =>
          yearMonth === months[0] && dealKind === 'TRADE'
            ? { status: 'FAILED', lastErrorCode: '30', attemptedAt: new Date(start - 24 * HOUR) }
            : { status: 'SUCCEEDED', dealCount: 0, collectedAt: new Date(start - HOUR), attemptedAt: new Date(start - HOUR) },
        );
        const progressOf = async () => {
          const res = await api(landlord, `/api/v1/market-prices/regions/${dong}?dealType=SALE`);
          assert.equal(res.status, 200);
          const { data } = await res.json();
          assert.equal(data.collectionStatus, 'COLLECTING');
          return withoutNext(data.collectionProgress);
        };
        const before = await progressOf();
        assert.deepEqual([before.failedMonths, before.lastErrorCode], [1, '30']);

        const clock = { at: start };
        const { fetchImpl, asked } = pagedFetch({ clock, totalCount: 2 });
        const summary = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: () => clock.at, budgetMs: TIGHT });
        assert.deepEqual(asked, [`TRADE ${sgg} ${months[0].replace('-', '')} p1`]);
        assert.deepEqual([summary.deferred, summary.failed, summary.done], [1, 0, 0]);
        assert.deepEqual(await progressOf(), before); // BUDGET 같은 코드로 덮이지 않고, 실패한 달 수 · 마지막 실패 시각 그대로
      } finally {
        await prisma.job.deleteMany({ where: { type: BACKFILL_JOB_TYPE, payload: { path: ['sigunguCode'], equals: sgg } } }); // 조회가 만든 대기 작업
        await clearSigungu(sgg);
        restoreKey();
      }
    });

    test('시군구 A 를 다 채운 뒤 B 를 모으는 도중에 실행이 끊겨도 A 의 대기 작업은 이미 끝나 있다', async () => {
      const A = '99005';
      const B = '99006';
      for (const code of [A, B]) {
        sigungus.add(code);
        await clearSigungu(code);
      }
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      // 둘 다 사용자가 연 시군구(대기 작업). 같은 순번이면 시군구 순이라 A 의 26묶음을 먼저 한다
      const jobA = await prisma.job.create({ data: { type: BACKFILL_JOB_TYPE, status: 'PENDING', payload: { sigunguCode: A }, requestedById: landlord.id } });
      const jobB = await prisma.job.create({ data: { type: BACKFILL_JOB_TYPE, status: 'PENDING', payload: { sigunguCode: B }, requestedById: landlord.id } });
      // B 의 첫 요청에서 멈춘다(함수 한도에 끊기는 것과 같다 — 그 뒤 코드는 돌지 않는다). 확인한 뒤 풀어 실행을 끝낸다
      let reachedB;
      const atB = new Promise((resolve) => { reachedB = resolve; });
      let release;
      const gate = new Promise((resolve) => { release = resolve; });
      const fetchImpl = async (url) => {
        if (new URL(url).searchParams.get('LAWD_CD') === B) {
          reachedB();
          await gate;
        }
        return { ok: true, status: 200, headers: new Headers(), text: async () => EMPTY_XML };
      };
      const start = Date.now() + 1000; // 작업이 실행 시작 전에 만들어졌다
      const run = collectMarketPrices({ sigunguCodes: [A, B], fetchImpl, now: () => start });
      try {
        await atB;
        assert.equal(await prisma.marketCollection.count({ where: { sigunguCode: A, status: 'SUCCEEDED' } }), 26);
        assert.equal((await prisma.job.findUnique({ where: { id: jobA.id } })).status, 'SUCCEEDED'); // 맨 끝까지 가지 않아도 끝나 있다
        assert.equal((await prisma.job.findUnique({ where: { id: jobB.id } })).status, 'PENDING');
      } finally {
        release();
        const summary = await run;
        assert.equal(summary.jobsCompleted, 2); // B 도 다 채운 자리에서 — 맨 끝 끝내기는 덤(이미 끝낸 작업은 다시 세지 않는다)
        assert.equal((await prisma.job.findUnique({ where: { id: jobB.id } })).status, 'SUCCEEDED');
        await prisma.job.deleteMany({ where: { id: { in: [jobA.id, jobB.id] } } });
        for (const code of [A, B]) await clearSigungu(code);
        restoreKey();
      }
    });
  });

  describe('COLLECTING 의 모으기 진행(collectionProgress) — 시군구 · 종류마다, 보관 기간의 달 기준', () => {
    // 가짜 키 — 요청 주소에만 들어가고 응답 · 요약 · 로그에는 없어야 한다. 끝나면 원래 값(.env)으로 되돌린다
    const FAKE_KEY = 'TEST-ONLY+fake/key==';
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    after(() => {
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    });
    const LEAK_WORDS = ['serviceKey', 'apis.data.go.kr', 'http', 'RTMSDataSvc', FAKE_KEY, encodeURIComponent(FAKE_KEY)];
    const assertNoLeak = (text, label) => {
      for (const word of LEAK_WORDS) assert.ok(!text.includes(word), `${label}: ${word}`);
    };
    // 아직 아무도 모으지 않은 시군구의 법정동 하나(다른 테스트 · 로컬 수집과 겹치지 않게)
    const pickFreshDong = async () => {
      const collected = new Set((await prisma.marketCollection.findMany({ distinct: ['sigunguCode'], select: { sigunguCode: true } })).map((row) => row.sigunguCode));
      const regions = await prisma.region.findMany({ where: { id: { startsWith: '4' } }, select: { id: true }, orderBy: { id: 'asc' }, take: 1000 });
      const region = regions.find((row) => !collected.has(row.id.slice(0, 5)) && !sigungus.has(row.id.slice(0, 5)));
      sigungus.add(region.id.slice(0, 5));
      return region.id;
    };
    const regionPrices = async (dong, dealType) => {
      const res = await api(landlord, `/api/v1/market-prices/regions/${dong}?dealType=${dealType}`);
      assert.equal(res.status, 200);
      const text = await res.text();
      return { text, data: JSON.parse(text).data };
    };
    const lastAttemptOf = async (sigunguCode, dealKind) =>
      (await prisma.marketCollection.findFirst({ where: { sigunguCode, dealKind }, orderBy: { attemptedAt: 'desc' } })).attemptedAt.toISOString();
    const lastFailureOf = async (sigunguCode, dealKind) =>
      (await prisma.marketCollection.findFirst({ where: { sigunguCode, dealKind, collectedAt: null }, orderBy: { attemptedAt: 'desc' } })).attemptedAt.toISOString();

    test('한 번도 안 시도함 → 모두 성공 전(일부만 모음) → 일부 FAILED(코드 30), 매매 · 전월세는 따로 — 응답 · 요약 · 로그에 키 · 요청 주소 없음', async () => {
      const dong = await pickFreshDong();
      const sgg = dong.slice(0, 5);
      const months = retentionMonths(new Date()); // 응답도 지금 시각 기준
      process.env.DATA_GO_KR_SERVICE_KEY = FAKE_KEY;
      const urls = [];
      // 가장 오래된 달의 매매만 "등록되지 않은 키"(30), 나머지는 0건 정상
      const fetchImpl = async (url) => {
        urls.push(url);
        const params = new URL(url).searchParams;
        const failing = url.includes('RTMSDataSvcAptTradeDev') && params.get('DEAL_YMD') === months[0].replace('-', '');
        return { ok: true, status: 200, headers: new Headers(), text: async () => (failing ? KEY_ERROR_XML : EMPTY_XML) };
      };
      let clock = Date.now();
      const tick = () => {
        clock += 500;
        return clock;
      };

      // 1) 한 번도 안 시도함
      const untried = await regionPrices(dong, 'SALE');
      assert.equal(untried.data.collectionStatus, 'COLLECTING');
      assert.deepEqual(withoutNext(untried.data.collectionProgress), { requiredMonths: 13, collectedMonths: 0, failedMonths: 0, notTriedMonths: 13, lastAttemptedAt: null, lastFailedAt: null, lastErrorCode: null });

      // 2) 모두 성공 전 — 시간 한도로 최근 몇 묶음만(실패 없음)
      const partial = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: tick, budgetMs: REQUEST_TIMEOUT_MS + 3000 });
      assert.equal(partial.failed, 0);
      const tradeDone = await prisma.marketCollection.count({ where: { sigunguCode: sgg, dealKind: 'TRADE', collectedAt: { not: null } } });
      assert.ok(tradeDone >= 1 && tradeDone < 13, String(tradeDone));
      const inProgress = await regionPrices(dong, 'SALE');
      assert.equal(inProgress.data.collectionStatus, 'COLLECTING');
      assert.deepEqual(withoutNext(inProgress.data.collectionProgress), {
        requiredMonths: 13, collectedMonths: tradeDone, failedMonths: 0, notTriedMonths: 13 - tradeDone, lastAttemptedAt: await lastAttemptOf(sgg, 'TRADE'), lastFailedAt: null, lastErrorCode: null,
      });

      // 3) 나머지를 모으다 가장 오래된 달의 매매만 30 으로 실패
      const full = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: tick });
      assert.equal(full.failed, 1);
      assert.deepEqual(full.failures, [`${sgg} ${months[0]} TRADE 30`]);
      const failed = await regionPrices(dong, 'SALE');
      assert.equal(failed.data.collectionStatus, 'COLLECTING');
      // 키 오류(30)라 키 모양이 붙는다(#233) — FAKE_KEY 그대로(20자, 공백 · 따옴표 · % 없음, 16진수 아님)
      const noMark = { hadWhitespace: false, hadQuotes: false, hadPercent: false };
      assert.deepEqual(withoutNext(failed.data.collectionProgress), {
        requiredMonths: 13, collectedMonths: 12, failedMonths: 1, notTriedMonths: 0, lastAttemptedAt: await lastAttemptOf(sgg, 'TRADE'), lastFailedAt: await lastFailureOf(sgg, 'TRADE'), lastErrorCode: '30',
        keyShape: { rawLength: FAKE_KEY.length, cleanedLength: FAKE_KEY.length, ...noMark, cleanedIsHex: false },
      });
      // 환경 변수를 바꾸면 다시 모으지 않아도 다음 응답의 키 모양이 바로 바뀐다(표에 적지 않음) — 따옴표 + 줄바꿈이 붙은 값
      process.env.DATA_GO_KR_SERVICE_KEY = `"${FAKE_KEY}"\n`;
      const reshaped = await regionPrices(dong, 'SALE');
      assert.deepEqual(reshaped.data.collectionProgress.keyShape, {
        rawLength: FAKE_KEY.length + 3, cleanedLength: FAKE_KEY.length, hadWhitespace: true, hadQuotes: true, hadPercent: false, cleanedIsHex: false,
      });
      assertNoLeak(reshaped.text, '키 모양');
      process.env.DATA_GO_KR_SERVICE_KEY = FAKE_KEY;
      // 로그 한 줄에도 같은 키 모양(30 실패가 있어서)
      assert.deepEqual(JSON.parse(formatCollectionLog(full).slice('[market-prices] cron '.length)).keyShape, failed.data.collectionProgress.keyShape);
      // 전월세는 13개월 다 모았다 — READY 응답은 그대로(collectionProgress 칸 없음)
      const jeonse = await regionPrices(dong, 'JEONSE');
      assert.equal(jeonse.data.collectionStatus, 'READY');
      assert.ok(!('collectionProgress' in jeonse.data));

      // 키는 요청 주소에만 — 응답 · 수집 요약 · 로그 한 줄 어디에도 없다
      assert.ok(urls.length > 0 && urls.every((url) => new URL(url).searchParams.get('serviceKey') === FAKE_KEY));
      for (const [label, text] of [['안 해 봄', untried.text], ['모으는 중', inProgress.text], ['실패', failed.text], ['READY', jeonse.text]]) assertNoLeak(text, label);
      for (const summary of [partial, full]) {
        assertNoLeak(JSON.stringify(summary), '요약');
        assertNoLeak(formatCollectionLog(summary), '로그');
      }
      const stored = await prisma.marketCollection.findMany({ where: { sigunguCode: sgg }, select: { lastErrorCode: true } });
      assertNoLeak(JSON.stringify(stored), 'market_collections');
    });

    test('NO_KEY: 키 없이 수집하면 원천을 부르지 않고 모든 달이 FAILED NO_KEY — 응답의 lastErrorCode 가 NO_KEY', async () => {
      const dong = await pickFreshDong();
      const sgg = dong.slice(0, 5);
      delete process.env.DATA_GO_KR_SERVICE_KEY;
      const calls = [];
      const fetchImpl = async (url) => {
        calls.push(url);
        throw new Error('키가 없으면 부르지 않아야 한다');
      };
      const summary = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl, now: () => Date.now() });
      assert.equal(calls.length, 0);
      assert.deepEqual([summary.planned, summary.done, summary.failed, summary.calls], [26, 0, 26, 0]);
      assert.equal(summary.failures.length, 10);
      assert.ok(summary.failures.every((line) => new RegExp(`^${sgg} \\d{4}-\\d{2} (TRADE|RENT) NO_KEY$`).test(line)), summary.failures.join(' / '));
      for (const dealType of ['SALE', 'JEONSE', 'MONTHLY']) {
        const { data, text } = await regionPrices(dong, dealType);
        assert.equal(data.collectionStatus, 'COLLECTING');
        const { lastAttemptedAt, lastFailedAt, ...counts } = withoutNext(data.collectionProgress);
        // NO_KEY 라 키 모양이 붙는다 — 키가 없으니 길이 0 · 모두 false(#233)
        assert.deepEqual(counts, {
          requiredMonths: 13, collectedMonths: 0, failedMonths: 13, notTriedMonths: 0, lastErrorCode: 'NO_KEY',
          keyShape: { rawLength: 0, cleanedLength: 0, hadWhitespace: false, hadQuotes: false, hadPercent: false, cleanedIsHex: false },
        });
        assert.equal(lastAttemptedAt, await lastAttemptOf(sgg, dealType === 'SALE' ? 'TRADE' : 'RENT'));
        assert.equal(lastFailedAt, lastAttemptedAt); // 모든 달이 실패만 — 마지막 실패 = 마지막 시도
        assertNoLeak(text, dealType);
      }
    });
  });

  describe('내용 비교로 다시 쓰기 생략(12/8 C) — 다시 받은 묶음이 저장된 내용과 같으면 지우고 넣지 않는다', () => {
    // 원천은 모두 가짜(fakeFetch — 2026-10 에 고정 응답, 나머지 달 0건). 다음 날 다시 모으기 = 이번 달(2026-11) + 지난달(2026-10) × 매매 · 전월세 4묶음
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    before(() => {
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
    });
    after(() => {
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    });
    const LATER = NOW + REFRESH_MIN_AGE_MS;
    // 요청마다 쪽 크기(numOfRows)도 적는다 — 건수 먼저 보기(numOfRows=1) 같은 덧붙은 호출이 없는지
    const watched = (source) => {
      const rows = [];
      const fetchImpl = (url) => {
        rows.push(new URL(url).searchParams.get('numOfRows'));
        return source.fetchImpl(url);
      };
      return { fetchImpl, calls: source.calls, rows };
    };
    // 처음 모으기(13개월 26묶음 — 견줄 것이 없어 비교 없이 넣는다)
    const firstCollect = async (code, source = fakeFetch()) => {
      sigungus.add(code);
      await clearSigungu(code);
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => NOW });
      assert.deepEqual([summary.done, summary.unchanged], [summary.planned, 0]);
      return summary;
    };
    const octoberDeals = (code, dealKind) =>
      prisma.marketDeal.findMany({ where: { sigunguCode: code, contractYearMonth: '2026-10', ...(dealKind ? { dealKind } : {}) }, orderBy: { id: 'asc' }, select: { id: true, collectedAt: true, aptName: true, price: true, floor: true } });
    const refreshCollections = (code) => prisma.marketCollection.findMany({ where: { sigunguCode: code, yearMonth: { in: ['2026-10', '2026-11'] } }, orderBy: [{ yearMonth: 'asc' }, { dealKind: 'asc' }] });
    const tradeWith = (index, from, to) => tradeItems.map((xml, i) => (i === index ? xml.replace(from, to) : xml));

    test('같은 내용이면 지우고 넣지 않는다 — 거래 행(id · 수집 시각) 그대로, 모은 기록만 "시도함 · 변경 없음"(성공 · 수집 시각 새로), 국토부는 그대로 모든 쪽', async () => {
      const code = '99011';
      await firstCollect(code);
      const before = await octoberDeals(code);
      assert.equal(before.length, 3 + 7);
      const source = watched(fakeFetch());
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => LATER });
      assert.deepEqual([summary.planned, summary.done, summary.unchanged, summary.saved, summary.failed], [4, 4, 4, 0, 0]);
      assert.equal(summary.calls, 4); // 묶음마다 한 쪽 — 내용 비교 전과 같다(아래 "다시 쓰는 날" 도 4)
      assert.deepEqual(source.rows, ['1000', '1000', '1000', '1000']);
      assert.deepEqual(await octoberDeals(code), before); // 지우고 넣지 않았다
      for (const row of await refreshCollections(code)) {
        assert.deepEqual([row.status, row.collectedAt.getTime(), row.attemptedAt.getTime(), row.lastErrorCode], ['SUCCEEDED', LATER, LATER, null]);
      }
      assert.deepEqual((await refreshCollections(code)).map((row) => row.dealCount), [3, 7, 0, 0]); // 달마다 TRADE · RENT 순(enum 순서) — 건수 그대로
    });

    test('해제 표시만 바뀌어도(받은 건수 그대로) 다시 쓴다 — 새로 해제된 거래가 빠진다, 바뀐 묶음만', async () => {
      const code = '99012';
      await firstCollect(code);
      const rentBefore = await octoberDeals(code, 'RENT');
      const source = watched(fakeFetch({ trade: wrapResponse(tradeWith(0, '<cdealDay> </cdealDay><cdealType> </cdealType>', '<cdealDay>26.11.20</cdealDay><cdealType>O</cdealType>')) }));
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => LATER });
      assert.deepEqual([summary.done, summary.unchanged, summary.saved, summary.calls, summary.cancelled], [4, 3, 2, 4, 2]); // 매매 묶음만 다시 씀
      const trades = await octoberDeals(code, 'TRADE');
      assert.deepEqual(trades.map((row) => row.aptName).sort(), ['주공아파트 5단지', '헬리오시티']); // 트리지움(새로 해제) 빠짐
      assert.ok(trades.every((row) => row.collectedAt.getTime() === LATER));
      assert.deepEqual(await octoberDeals(code, 'RENT'), rentBefore); // 전월세는 그대로
    });

    test('금액만 바뀌어도 다시 쓴다(금액 정정)', async () => {
      const code = '99013';
      await firstCollect(code);
      const source = watched(fakeFetch({ trade: wrapResponse(tradeWith(0, '<dealAmount>303,000</dealAmount>', '<dealAmount>305,500</dealAmount>')) }));
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => LATER });
      assert.deepEqual([summary.unchanged, summary.saved, summary.calls], [3, 3, 4]);
      assert.equal((await octoberDeals(code, 'TRADE')).find((row) => row.aptName === '트리지움').price, 3055000000n);
    });

    test('건수가 늘면 다시 쓴다(새 신고)', async () => {
      const code = '99014';
      await firstCollect(code);
      const newReport = rentItems[0].replace('<floor>3</floor>', '<floor>7</floor>').replace('<dealDay>24</dealDay>', '<dealDay>27</dealDay>');
      const source = watched(fakeFetch({ rent: wrapResponse([...rentItems, newReport]) }));
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => LATER });
      assert.deepEqual([summary.unchanged, summary.saved, summary.calls], [3, 8, 4]);
      assert.equal((await octoberDeals(code, 'RENT')).length, 8);
    });

    test('지난 내용이 없으면(첫 받기가 실패해 한 번도 못 모은 묶음) 비교 없이 넣는다 — 같은 실행의 나머지는 비교', async () => {
      const code = '99015';
      sigungus.add(code);
      await clearSigungu(code);
      const good = fakeFetch();
      // 첫 실행: 2026-10 매매만 키 오류(30)로 실패 — 그 묶음은 기록만(모은 적 없음)
      const failingTrade = async (url) => (url.includes('RTMSDataSvcAptTradeDev') && new URL(url).searchParams.get('DEAL_YMD') === '202610'
        ? { ok: true, status: 200, headers: new Headers(), text: async () => KEY_ERROR_XML }
        : good.fetchImpl(url));
      const first = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: failingTrade, now: () => NOW });
      assert.deepEqual([first.done, first.failed], [25, 1]);
      const failedRow = await prisma.marketCollection.findUnique({ where: { sigunguCode_yearMonth_dealKind: { sigunguCode: code, yearMonth: '2026-10', dealKind: 'TRADE' } } });
      assert.equal(failedRow.collectedAt, null);

      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: fakeFetch().fetchImpl, now: () => LATER });
      assert.deepEqual([summary.planned, summary.backfill, summary.done, summary.unchanged, summary.saved], [4, 1, 4, 3, 3]); // 매매 2026-10 은 처음 넣음
      assert.equal((await octoberDeals(code, 'TRADE')).length, 3);
    });

    test('여러 쪽 묶음(큰 달)은 내용이 같아도 나머지 쪽까지 다 받는다 — 둘째 쪽 이후의 새 신고 · 해제를 놓치지 않게(호출 그대로)', async () => {
      const code = '99016';
      // 2026-10 은 두 쪽 — 첫 쪽에 3건만 주고 totalCount 는 전체 건수라, 받기가 totalCount 를 채울 때까지 둘째 쪽을 부른다(실제로는 1,000건씩). 쪽마다 다른 거래
      const twoPages = () => {
        const asked = [];
        const fetchImpl = async (url) => {
          const params = new URL(url).searchParams;
          const kind = url.includes('RTMSDataSvcAptTradeDev') ? 'TRADE' : 'RENT';
          asked.push(`${kind} ${params.get('DEAL_YMD')} p${params.get('pageNo')}`);
          const items = kind === 'TRADE' ? tradeItems : rentItems;
          const page = Number(params.get('pageNo'));
          const xml = params.get('DEAL_YMD') !== '202610' ? EMPTY_XML : wrapResponse(page === 1 ? items.slice(0, 3) : items.slice(3), { totalCount: items.length, pageNo: page });
          return { ok: true, status: 200, headers: new Headers(), text: async () => xml };
        };
        return { fetchImpl, calls: asked };
      };
      await firstCollect(code, twoPages());
      const source = twoPages();
      const summary = await collectMarketPrices({ sigunguCodes: [code], fetchImpl: source.fetchImpl, now: () => LATER });
      assert.deepEqual([summary.unchanged, summary.saved, summary.calls], [4, 0, 6]); // 2026-10 매매 · 전월세 2쪽씩 + 2026-11 1쪽씩
      assert.deepEqual(source.calls.filter((line) => line.includes('202610')).sort(), ['RENT 202610 p1', 'RENT 202610 p2', 'TRADE 202610 p1', 'TRADE 202610 p2']);
    });
  });

  describe('새 지역 바로 모으기 — POST …/complexes/:complexId/collect (12/8)', () => {
    // 원천은 모두 가짜(fetchImpl). HTTP 로 부르는 경우(자격 · 건너뜀)는 원천까지 가지 않아야 하므로 키를 비워 둔다 — 잘못 가더라도 NO_KEY 로 부르지 않는다
    const originalKey = process.env.DATA_GO_KR_SERVICE_KEY;
    const restoreKey = () => {
      if (originalKey === undefined) delete process.env.DATA_GO_KR_SERVICE_KEY;
      else process.env.DATA_GO_KR_SERVICE_KEY = originalKey;
    };
    after(restoreKey);
    const MINUTE = 60 * 1000;
    const post = (user, complexId) =>
      fetch(`${origin}/api/v1/market-prices/complexes/${complexId}/collect`, {
        method: 'POST',
        headers: { ...(user ? { Cookie: `access_token=${signAccessToken(user)}` } : {}), 'X-Requested-With': 'butler-web' },
      });
    // 아직 아무도 모으지 않은 시군구의 법정동(다른 테스트는 1 · 3 · 4 · 5 로 시작하는 곳을 쓴다)
    const pickFreshDong = async () => {
      const collected = new Set((await prisma.marketCollection.findMany({ distinct: ['sigunguCode'], select: { sigunguCode: true } })).map((row) => row.sigunguCode));
      const regions = await prisma.region.findMany({ where: { id: { startsWith: '2' } }, select: { id: true }, orderBy: { id: 'asc' }, take: 2000 });
      const region = regions.find((row) => !collected.has(row.id.slice(0, 5)) && !sigungus.has(row.id.slice(0, 5)));
      sigungus.add(region.id.slice(0, 5));
      return region.id;
    };
    // 호실 하나를 가진 임대인(활성 소유 — 인증 전) — ownership 은 fixture.cleanup 이 단지와 함께 지운다
    const ownerOf = async (complex, { unitNo = '1001', ...ownership } = {}) => {
      const user = await fixture.createUser('LANDLORD');
      userIds.push(user.id);
      const property = await prisma.property.create({ data: { complexId: complex.id, buildingNo: '101', unitNo } });
      await prisma.ownership.create({ data: { propertyId: property.id, userId: user.id, ...ownership } });
      return user;
    };
    const freshRegion = async () => {
      const dong = await pickFreshDong();
      const complex = await fixture.createComplex({ name: '시세 테스트 바로 모으기', regionId: dong });
      return { dong, sgg: dong.slice(0, 5), complex, owner: await ownerOf(complex) };
    };
    // 가짜 원천: 부른 것을 "종류 달(YYYYMM)" 로 센다. 2026-10 에 고정 응답(매매 4건 중 해제 1 · 전월세 8건), 나머지 달은 0건.
    // fail: 그 "종류 달" 이면 키 오류(30) 또는 시간 초과(TIMEOUT). hold: 그 "종류 달" 은 두 번째 요청이 올 때까지 기다린다(동시 저장 만들기)
    const sourceFor = (sgg, { fail = {}, hold } = {}) => {
      const asked = [];
      const toSgg = (xml) => xml.replaceAll(SGG, sgg);
      let arrivals = 0;
      let releaseHold;
      const held = new Promise((resolve) => {
        releaseHold = resolve;
      });
      let markFirstCall;
      const firstCall = new Promise((resolve) => {
        markFirstCall = resolve;
      });
      const fetchImpl = async (url) => {
        const params = new URL(url).searchParams;
        const kind = url.includes('RTMSDataSvcAptTradeDev') ? 'TRADE' : 'RENT';
        const key = `${kind} ${params.get('DEAL_YMD')}`;
        asked.push(key);
        markFirstCall();
        if (fail[key] === 'TIMEOUT') throw new DOMException('timeout', 'TimeoutError');
        if (fail[key] === '30') return { ok: true, status: 200, headers: new Headers(), text: async () => KEY_ERROR_XML };
        if (key === hold) {
          arrivals += 1;
          if (arrivals >= 2) releaseHold();
          await Promise.race([held, new Promise((resolve) => setTimeout(resolve, 5000))]);
        }
        const xml = params.get('DEAL_YMD') === '202610' ? wrapResponse((kind === 'TRADE' ? tradeItems : rentItems).map(toSgg)) : EMPTY_XML;
        return { ok: true, status: 200, headers: new Headers(), text: async () => xml };
      };
      return { fetchImpl, asked, firstCall };
    };
    const jobsOf = (sgg) => prisma.job.findMany({ where: { type: COLLECT_NOW_JOB_TYPE, payload: { path: ['sigunguCode'], equals: sgg } }, orderBy: { createdAt: 'asc' } });

    test('처음 보는 시군구: 조회가 COLLECTING(모은 달 0 · 다음 수집 시각) → 그 자리에서 13개월 × 매매 · 전월세(이번 달 · 매매부터) → 대기 작업 끝 · 조회 READY', async () => {
      const { sgg, complex, owner } = await freshRegion();
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      const before = await findComplexMarketPrices(owner, complex.id, { dealType: 'SALE' });
      assert.equal(before.collectionStatus, 'COLLECTING');
      assert.equal(before.collectionProgress.collectedMonths, 0);
      const nextAt = Date.parse(before.collectionProgress.nextCollectionAt);
      assert.ok(nextAt > Date.now() && nextAt - Date.now() <= 24 * HOUR && new Date(nextAt).getUTCHours() === 17); // 다음 한국 시간 02:00

      const { fetchImpl, asked } = sourceFor(sgg);
      const start = Date.now() + 1000; // 조회가 만든 대기 작업보다 뒤
      const result = await collectComplexNow(owner, complex.id, { fetchImpl, now: () => start });
      const months = retentionMonths(new Date(start));
      assert.deepEqual(
        [result.sigunguCode, result.status, result.reason, result.planned, result.done, result.calls, result.failedCode],
        [sgg, 'COLLECTED', null, 26, 26, 26, null],
      );
      assert.equal(result.nextCollectionAt, nextScheduledRunAt(new Date(start)).toISOString());
      const ymd = (month) => month.replace('-', '');
      assert.deepEqual(asked.slice(0, 3), [`TRADE ${ymd(months[12])}`, `RENT ${ymd(months[12])}`, `TRADE ${ymd(months[11])}`]);
      assert.equal(await prisma.marketCollection.count({ where: { sigunguCode: sgg, collectedAt: { not: null } } }), 26);
      assert.equal(await prisma.marketDeal.count({ where: { sigunguCode: sgg } }), 3 + 7); // 매매 4건 중 해제 1건 빼고 + 전월세 7건
      const [job] = await jobsOf(sgg);
      assert.deepEqual([job.status, job.requestedById, job.payload, job.lockedAt], ['SUCCEEDED', owner.id, { sigunguCode: sgg, complexId: complex.id }, null]);
      assert.equal((await prisma.job.findUnique({ where: { id: before.jobId } })).status, 'SUCCEEDED'); // 조회가 만든 대기 작업
      const after = await findComplexMarketPrices(owner, complex.id, { dealType: 'SALE' });
      assert.equal(after.collectionStatus, 'READY');
      restoreKey();
    });

    test('바로 모으기로 처음 넣은 묶음도 다음 다시 모으기의 비교 기준이 된다 — 같은 내용이면 다음 날 다시 쓰지 않음(C)', async () => {
      const { sgg, complex, owner } = await freshRegion();
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      const first = await collectComplexNow(owner, complex.id, { fetchImpl: sourceFor(sgg).fetchImpl, now: () => NOW });
      assert.deepEqual([first.status, first.done], ['COLLECTED', 26]);
      const before = await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, orderBy: { id: 'asc' }, select: { id: true, collectedAt: true } });
      const refresh = sourceFor(sgg);
      const summary = await collectMarketPrices({ sigunguCodes: [sgg], fetchImpl: refresh.fetchImpl, now: () => NOW + REFRESH_MIN_AGE_MS });
      assert.deepEqual([summary.planned, summary.unchanged, summary.saved, summary.calls], [4, 4, 0, 4]);
      assert.deepEqual(await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, orderBy: { id: 'asc' }, select: { id: true, collectedAt: true } }), before);
      restoreKey();
    });

    test('이미 모으는 중인 시군구(보관 기간에 모은 달이 있다): 받지 않는다 — 200 SKIPPED ALREADY_COLLECTING, 원천 · 기록 그대로', async () => {
      delete process.env.DATA_GO_KR_SERVICE_KEY;
      const owner = await ownerOf(complexes.road, { unitNo: '2001' }); // 노원구(앞 테스트들이 모아 둠)
      const before = await prisma.marketCollection.findMany({ where: { sigunguCode: SGG }, orderBy: { id: 'asc' } });
      const res = await post(owner, complexes.road.id);
      assert.equal(res.status, 200);
      const { data } = await res.json();
      assert.deepEqual([data.sigunguCode, data.status, data.reason, data.planned, data.done, data.calls], [SGG, 'SKIPPED', 'ALREADY_COLLECTING', 0, 0, 0]);
      assert.match(data.nextCollectionAt, /T17:00:00\.000Z$/);
      assert.deepEqual(await prisma.marketCollection.findMany({ where: { sigunguCode: SGG }, orderBy: { id: 'asc' } }), before);
      assert.equal((await jobsOf(SGG)).length, 0); // 시도 기록도 남기지 않는다
      restoreKey();
    });

    test('자격: 로그인 필요(401), 없는 단지 404, 그 시군구에 활성 소유가 없으면 403(임차인 · 다른 구 임대인 · 끝난 소유 · 인증 취소)', async () => {
      delete process.env.DATA_GO_KR_SERVICE_KEY;
      const { sgg, complex } = await freshRegion();
      assert.equal((await post(null, complex.id)).status, 401);
      const notFound = await post(landlord, '00000000-0000-4000-8000-00000000abcd');
      assert.deepEqual([notFound.status, (await notFound.json()).error.code], [404, 'COMPLEX_NOT_FOUND']);
      const otherSigunguOwner = await ownerOf(complexes.road, { unitNo: '2002' }); // 노원구에만 호실
      const ended = await ownerOf(complex, { unitNo: '1002', endedAt: new Date() });
      const revoked = await ownerOf(complex, { unitNo: '1003', verificationStatus: 'REVOKED' });
      for (const [label, user] of [['임차인', tenant], ['호실 없는 임대인', landlord], ['다른 구 임대인', otherSigunguOwner], ['끝난 소유', ended], ['인증 취소', revoked]]) {
        const res = await post(user, complex.id);
        assert.equal(res.status, 403, label);
        assert.equal((await res.json()).error.code, 'MARKET_PRICE_COLLECT_FORBIDDEN', label);
      }
      assert.equal(await prisma.marketCollection.count({ where: { sigunguCode: sgg } }), 0);
      assert.equal((await jobsOf(sgg)).length, 0);
      restoreKey();
    });

    test('10분 안 재시도 막기: 첫 실패에서 멈추고(원천 1번), 10분 안에는 누가 불러도 건너뜀(원천 0번) · 정기 실행이 10분 안에 시도했어도 건너뜀 · 10분이 지나면 다시 받는다', async () => {
      const { sgg, complex, owner } = await freshRegion();
      const neighbor = await ownerOf(complex, { unitNo: '1004' }); // 같은 단지의 다른 임대인
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      const start = Date.now();
      const currentMonth = retentionMonths(new Date(start))[12].replace('-', '');
      const failing = sourceFor(sgg, { fail: { [`TRADE ${currentMonth}`]: '30' } });
      const first = await collectComplexNow(owner, complex.id, { fetchImpl: failing.fetchImpl, now: () => start });
      assert.deepEqual([first.status, first.done, first.calls, first.failedCode], ['FAILED', 0, 1, '30']);
      assert.deepEqual(failing.asked, [`TRADE ${currentMonth}`]); // 26묶음을 다 두드리지 않는다
      const [failedJob] = await jobsOf(sgg);
      assert.deepEqual([failedJob.status, failedJob.error], ['FAILED', { code: '30' }]);

      const healthy = sourceFor(sgg);
      for (const [user, at] of [[owner, start + MINUTE], [neighbor, start + COLLECT_NOW_RETRY_AFTER_MS - 1000]]) {
        const skipped = await collectComplexNow(user, complex.id, { fetchImpl: healthy.fetchImpl, now: () => at });
        assert.deepEqual([skipped.status, skipped.reason, skipped.calls], ['SKIPPED', 'RECENTLY_TRIED', 0]);
      }
      assert.equal(healthy.asked.length, 0);
      assert.equal((await jobsOf(sgg)).length, 1); // 건너뛴 시도는 기록하지 않는다

      // 10분이 지나면 다시 받는다 — 단, 그사이 정기 실행이 그 시군구 묶음을 시도했으면(attemptedAt) 그로부터 10분 안은 건너뜀
      const retryAt = start + COLLECT_NOW_RETRY_AFTER_MS;
      await prisma.marketCollection.create({ data: { sigunguCode: sgg, yearMonth: '2026-01', dealKind: 'RENT', status: 'FAILED', lastErrorCode: '04', attemptedAt: new Date(retryAt - 5 * MINUTE) } });
      const byCron = await collectComplexNow(owner, complex.id, { fetchImpl: healthy.fetchImpl, now: () => retryAt });
      assert.deepEqual([byCron.status, byCron.reason], ['SKIPPED', 'RECENTLY_TRIED']);
      const later = await collectComplexNow(owner, complex.id, { fetchImpl: healthy.fetchImpl, now: () => retryAt + 5 * MINUTE });
      assert.deepEqual([later.status, later.done, later.calls], ['COLLECTED', 26, 26]);
      restoreKey();
    });

    test('동시에 두 번 불러도 한 번만 받고(나머지 RECENTLY_TRIED), 정기 실행과 같은 묶음을 동시에 저장해도 두 벌이 남지 않는다(묶음 잠금)', async () => {
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      // ① 바로 모으기 둘이 동시에 — 시군구 잠금 안의 시도 기록으로 하나만
      const one = await freshRegion();
      const neighbor = await ownerOf(one.complex, { unitNo: '1005' });
      const source = sourceFor(one.sgg);
      const start = Date.now();
      const both = await Promise.all([one.owner, neighbor].map((user) => collectComplexNow(user, one.complex.id, { fetchImpl: source.fetchImpl, now: () => start })));
      assert.deepEqual(both.map((r) => `${r.status} ${r.reason}`).sort(), ['COLLECTED null', 'SKIPPED RECENTLY_TRIED']);
      assert.equal(source.asked.length, 26);
      assert.equal(await prisma.marketDeal.count({ where: { sigunguCode: one.sgg } }), 3 + 7);
      assert.equal((await jobsOf(one.sgg)).length, 1);

      // ② 바로 모으기와 정기 실행이 같은 묶음(2026-10 매매 — 거래 3건)을 받아 둘 다 받은 뒤 동시에 저장 — 뒤에 온 쪽이 앞쪽 커밋을 기다렸다가 지우고 넣는다
      const two = await freshRegion();
      const racing = sourceFor(two.sgg, { hold: 'TRADE 202610' });
      const at = Date.now();
      // 정기 실행은 바로 모으기가 시도 기록을 쓰고 받기 시작한 뒤에 시작한다 — 정기 실행이 먼저 한 묶음을 시도하면 바로 모으기는 10분 규칙으로 건너뛴다(그것도 맞는 동작)
      const userRun = collectComplexNow(two.owner, two.complex.id, { fetchImpl: racing.fetchImpl, now: () => at });
      await racing.firstCall;
      const [byUser, cron] = await Promise.all([userRun, collectMarketPrices({ sigunguCodes: [two.sgg], fetchImpl: racing.fetchImpl, now: () => at })]);
      assert.equal(racing.asked.filter((key) => key === 'TRADE 202610').length, 2); // 둘 다 받았다
      assert.deepEqual([byUser.status, cron.failed], ['COLLECTED', 0]); // 정기 실행은 바로 모으기가 먼저 저장한 달을 건너뛸 수 있다(그 달은 이미 모음)
      assert.equal(await prisma.marketDeal.count({ where: { sigunguCode: two.sgg, dealKind: 'TRADE', contractYearMonth: '2026-10' } }), 3); // 6 이 아니다
      assert.equal(await prisma.marketDeal.count({ where: { sigunguCode: two.sgg } }), 3 + 7);
      assert.equal(await prisma.marketCollection.count({ where: { sigunguCode: two.sgg } }), 26);
      restoreKey();
    });

    test('받다가 실패하면 멈추고 이미 받은 달은 남긴다 — 실패한 묶음의 예전 거래는 지우지 않는다, 조회는 모은 달만큼(COLLECTING · 일부)', async () => {
      const { sgg, complex, owner } = await freshRegion();
      process.env.DATA_GO_KR_SERVICE_KEY = 'TEST-ONLY-fake-key';
      const start = Date.now() + 1000;
      const months = retentionMonths(new Date(start));
      const failMonth = months[11]; // 지난달 — 이번 달 매매 · 전월세, 지난달 매매까지 받고 지난달 전월세에서 시간 초과
      // 지난달 전월세에 기록 없이 남은 예전 거래 한 건
      const old = await prisma.marketDeal.create({
        data: {
          dealKind: 'RENT', dealType: 'JEONSE', sigunguCode: sgg, contractYearMonth: failMonth, aptName: '바로 모으기 예전 거래',
          exclusiveArea: 59.9, contractDate: new Date(`${failMonth}-05T00:00:00Z`), deposit: 300_000_000n, collectedAt: new Date(start - 30 * 24 * HOUR),
        },
      });
      const slept = [];
      const source = sourceFor(sgg, { fail: { [`RENT ${failMonth.replace('-', '')}`]: 'TIMEOUT' } });
      const result = await collectComplexNow(owner, complex.id, { fetchImpl: source.fetchImpl, now: () => start, sleep: async (ms) => slept.push(ms) });
      assert.deepEqual([result.status, result.done, result.calls, result.failedCode], ['FAILED', 3, 5, 'TIMEOUT']); // 3 + 실패 묶음 2번(다시 시도 한 번)
      assert.equal(slept.length, 1);
      const failedRow = await prisma.marketCollection.findUnique({ where: { sigunguCode_yearMonth_dealKind: { sigunguCode: sgg, yearMonth: failMonth, dealKind: 'RENT' } } });
      assert.deepEqual([failedRow.status, failedRow.lastErrorCode, failedRow.collectedAt], ['FAILED', 'TIMEOUT', null]);
      assert.deepEqual((await prisma.marketDeal.findMany({ where: { sigunguCode: sgg }, select: { id: true } })).map((row) => row.id), [old.id]); // 예전 거래 그대로
      assert.equal(await prisma.marketCollection.count({ where: { sigunguCode: sgg, collectedAt: { not: null } } }), 3);
      const prices = await findComplexMarketPrices(owner, complex.id, { dealType: 'SALE' }, { now: new Date(start) });
      assert.equal(prices.collectionStatus, 'COLLECTING');
      assert.deepEqual([prices.collectionProgress.collectedMonths, prices.collectionProgress.failedMonths], [2, 0]); // 매매: 이번 달 · 지난달 받음
      restoreKey();
    });
  });

  test('cron 경로: CRON_SECRET 이 없으면 숨기고(404), 있으면 Bearer 가 틀릴 때 401', async () => {
    const res = await fetch(`${origin}/api/cron/market-prices`, { headers: { Authorization: 'Bearer wrong' } });
    assert.equal(res.status, process.env.CRON_SECRET ? 401 : 404);
  });
});
