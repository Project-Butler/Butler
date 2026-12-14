// 시연용 주소(demoAddresses.js): 시연용 낱말이 있는 검색어만 시연 주소로 답하고, juso는 부르지 않는다.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';

process.env.JUSO_API_KEY = process.env.JUSO_API_KEY ?? 'test-key';

const { prisma } = await import('../../../../src/platform/prismaClient.js');
const { publicProvider } = await import('../../../../src/domains/complexes/provider/publicProvider.js');
const { DEMO_REGIONS, findDemoJusoRows } = await import('../../../../src/domains/complexes/provider/demoAddresses.js');
const { searchComplexes } = await import('../../../../src/domains/complexes/service.js');

let jusoCalls;

beforeEach(() => {
  jusoCalls = 0;
  delete process.env.ADDRESS_DEMO;
  publicProvider.searchComplexes = async () => {
    jusoCalls += 1;
    return [];
  };
  Object.assign(prisma, {
    complex: { findMany: async () => [] },
    $executeRaw: async () => 0,
    $queryRaw: async () => [],
  });
});

afterEach(() => {
  delete process.env.ADDRESS_DEMO;
});

test('시연 주소: 건축물대장의 소유자 주소로 검색하면 랜드로드아파트가 나온다', async () => {
  const results = await searchComplexes({ query: '서울특별시 테스트구 소유로 78', size: 20 });

  assert.equal(jusoCalls, 0);
  assert.equal(results.length, 1);
  assert.equal(results[0].name, '랜드로드아파트');
  assert.equal(results[0].roadAddress, '서울특별시 테스트구 소유로 78');
  assert.equal(results[0].legalDongCode, '1199010100');
  assert.deepEqual(results[0].detailBuildingNames, ['113동', '114동', '115동']);
  assert.match(results[0].sourceKey, /^ROAD:119904000001-0-78-0$/);
});

test('시연 주소: 대지위치(지번)·도로명·건물명으로 오드레몬아파트를 찾는다', async () => {
  for (const query of ['인천광역시 테스트구 데모동 1234', '테스트구 시연로 56', '오드레몬아파트']) {
    const results = await searchComplexes({ query, size: 20 });
    assert.deepEqual(results.map((row) => row.name), ['오드레몬아파트'], query);
    assert.deepEqual(results[0].detailBuildingNames, ['301동', '302동', '303동']);
  }
  assert.equal(jusoCalls, 0);
});

test('시연 주소: 시연용 낱말이 없는 흔한 검색어는 juso로 간다', async () => {
  assert.deepEqual(findDemoJusoRows('서울특별시'), []);
  assert.deepEqual(findDemoJusoRows('아파트'), []);
  assert.deepEqual(findDemoJusoRows('테스트구 송파'), []);

  await searchComplexes({ query: '서울특별시 소유', size: 20 });
  assert.equal(jusoCalls, 1);
});

test('시연 주소: ADDRESS_DEMO=off면 끈다', async () => {
  process.env.ADDRESS_DEMO = 'off';
  assert.deepEqual(findDemoJusoRows('테스트구'), []);

  await searchComplexes({ query: '테스트구', size: 20 });
  assert.equal(jusoCalls, 1);
});

test('시연 법정동: 시연 주소의 admCd마다 regions 행이 있다', () => {
  const regionIds = new Set(DEMO_REGIONS.map((region) => region.id));
  for (const row of findDemoJusoRows('테스트구')) {
    assert.ok(regionIds.has(row.admCd), row.admCd);
  }
  assert.equal(findDemoJusoRows('테스트구').length, 2);
});
