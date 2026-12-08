import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FINGERPRINT_FIELDS, FINGERPRINT_SELECT, dealsFingerprint } from '../../../src/domains/marketPrices/dealFingerprint.js';

// 12/8 C — "이번에 쓸 행"(collect.js 가 만든 값)과 "저장된 행"(DB 에서 읽은 값)이 같은 내용이면 같은 지문
const row = (values) => ({
  dealType: 'SALE',
  legalDongCode: '1135010600',
  complexId: null,
  linkMethod: null,
  roadKey: 'ROAD:1135010600:3123015:0:62:0',
  lotKey: null,
  aptSeq: '11350-6028',
  aptName: '트리지움',
  jibun: '35',
  exclusiveArea: 84.95,
  floor: 8,
  contractDate: new Date('2026-10-31T00:00:00Z'),
  price: 3030000000n,
  deposit: null,
  monthlyRent: null,
  contractType: null,
  ...values,
});

describe('묶음 지문(내용 비교로 다시 쓰기 생략, 12/8 C)', () => {
  test('같은 내용이면 순서 · 수집 시각 · id 와 무관하게 같은 지문(sha256 16진수 64자)', () => {
    const a = row();
    const b = row({ aptName: '헬리오시티', price: 2840000000n, floor: 29 });
    const fingerprint = dealsFingerprint([a, b]);
    assert.match(fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(dealsFingerprint([{ ...b, id: 'x', collectedAt: new Date() }, { ...a, id: 'y', collectedAt: new Date(0) }]), fingerprint);
    // 저장된 행: 날짜는 UTC 자정 Date, 금액 BigInt, 면적 float — 이번에 쓸 행과 같은 값
    assert.equal(dealsFingerprint([row({ contractDate: new Date(Date.UTC(2026, 9, 31)) }), b]), fingerprint);
  });

  test('저장 · 화면에 쓰이는 칸이 하나라도 다르면 다른 지문 — 금액 · 면적 · 층 · 계약일 · 잇기(단지) · 신규/갱신', () => {
    const base = dealsFingerprint([row()]);
    for (const changed of [
      { price: 3050000000n },
      { exclusiveArea: 84.96 },
      { floor: 9 },
      { contractDate: new Date('2026-10-30T00:00:00Z') },
      { complexId: '00000000-0000-4000-8000-000000000001', linkMethod: 'ROAD' },
      { contractType: '갱신' },
      { dealType: 'JEONSE', price: null, deposit: 500000000n },
    ]) {
      assert.notEqual(dealsFingerprint([row(changed)]), base, JSON.stringify(changed, (_, value) => (typeof value === 'bigint' ? value.toString() : value)));
    }
  });

  test('건수가 다르면 다른 지문 — 같은 거래가 두 줄(같은 날 같은 값 두 건)도 한 줄과 다르다, 빈 묶음끼리는 같다', () => {
    assert.notEqual(dealsFingerprint([row(), row()]), dealsFingerprint([row()]));
    assert.notEqual(dealsFingerprint([row()]), dealsFingerprint([]));
    assert.equal(dealsFingerprint([]), dealsFingerprint([]));
  });

  test('없음은 null 하나로 — undefined 와 null 이 같다(저장된 행은 null)', () => {
    assert.equal(dealsFingerprint([row({ lotKey: undefined })]), dealsFingerprint([row({ lotKey: null })]));
  });

  test('칸 목록 = market_deals 거래 칸(id · collectedAt · 묶음 키 빼고) — 저장된 행 select 와 같다', () => {
    assert.equal(FINGERPRINT_FIELDS.length, 16);
    assert.ok(!FINGERPRINT_FIELDS.some((field) => ['id', 'collectedAt', 'dealKind', 'sigunguCode', 'contractYearMonth'].includes(field)));
    assert.deepEqual(Object.keys(FINGERPRINT_SELECT), FINGERPRINT_FIELDS);
  });
});
