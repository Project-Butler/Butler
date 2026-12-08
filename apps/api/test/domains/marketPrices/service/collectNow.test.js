// 새 지역 바로 모으기(12/8) — 순수 함수 · 로그 한 줄. DB 가 필요한 동작(자격 · 10분 · 동시 요청 · 실패 시 데이터 유지)은 marketPrices.db.test.js
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { formatCollectNowLog } from '../../../../src/domains/marketPrices/controller.js';
import { retentionMonths } from '../../../../src/domains/marketPrices/months.js';
import { planCollectNowTasks } from '../../../../src/domains/marketPrices/service/collectNow.js';

describe('새 지역 바로 모으기 — 할 일 · 로그', () => {
  test('보관 기간 13개월 × 매매 · 전월세 = 26 묶음, 이번 달부터 거꾸로 · 달마다 매매 먼저, 모두 처음 받는 묶음(BACKFILL)', () => {
    const months = retentionMonths(new Date('2026-12-08T05:00:00Z'));
    const tasks = planCollectNowTasks('11350', months);
    assert.equal(tasks.length, 26);
    assert.deepEqual(tasks.slice(0, 4).map((t) => `${t.yearMonth} ${t.kind}`), ['2026-12 TRADE', '2026-12 RENT', '2026-11 TRADE', '2026-11 RENT']);
    assert.deepEqual(tasks.slice(-2).map((t) => `${t.yearMonth} ${t.kind}`), ['2025-12 TRADE', '2025-12 RENT']);
    assert.ok(tasks.every((t) => t.sigunguCode === '11350' && t.reason === 'BACKFILL'));
    assert.deepEqual(months, retentionMonths(new Date('2026-12-08T05:00:00Z'))); // 받은 달 목록을 바꾸지 않는다
  });

  test('로그 한 줄: 시군구 · 상태 · 건수 · 시간 · 코드만(사용자 · 시각 · 그 밖의 칸 없음)', () => {
    const line = formatCollectNowLog({
      sigunguCode: '11350', status: 'PARTIAL', reason: null, planned: 26, done: 20, calls: 31, failedCode: null, nextCollectionAt: '2026-12-08T17:00:00.000Z', elapsedMs: 24100, userId: 'x',
    });
    assert.equal(line, '[market-prices] collect-now {"sigunguCode":"11350","status":"PARTIAL","planned":26,"done":20,"calls":31,"failedCode":null,"elapsedMs":24100}');
  });
});
