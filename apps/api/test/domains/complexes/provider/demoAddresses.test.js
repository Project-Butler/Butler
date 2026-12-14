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

test('시연 주소: 대지위치(지번)·도로명·건물명으로 인천 오드레몬아파트를 찾는다', async () => {
  for (const query of ['인천광역시 테스트구 데모동 1234', '인천 테스트구 시연로 56', '인천 오드레몬아파트']) {
    const results = await searchComplexes({ query, size: 20 });
    assert.deepEqual(results.map((row) => row.name), ['오드레몬아파트'], query);
    assert.deepEqual(results[0].detailBuildingNames, ['301동', '302동', '303동']);
  }
  assert.equal(jusoCalls, 0);
});

test('시연 주소: 시연로 56은 인천·서울·경기 고양 세 곳이고, 시도를 넣으면 그 한 곳만 나온다', async () => {
  const all = await searchComplexes({ query: '테스트구 시연로 56', size: 20 });
  assert.deepEqual(all.map((row) => row.roadAddress), [
    '인천광역시 테스트구 시연로 56',
    '서울특별시 테스트구 시연로 56',
    '경기도 고양시 테스트구 시연로 56',
  ]);
  assert.equal(new Set(all.map((row) => row.sourceKey)).size, 3);

  const cases = [
    ['서울특별시 테스트구 시연로 56 (데모동)', '서울특별시 테스트구 시연로 56', '1199010200'],
    ['경기도 고양시 테스트구 시연로 56 (데모동)', '경기도 고양시 테스트구 시연로 56', '4128910100'],
    ['인천광역시 테스트구 시연로 56 (데모동)', '인천광역시 테스트구 시연로 56', '2899010100'],
  ];
  for (const [query, roadAddress, legalDongCode] of cases) {
    const results = await searchComplexes({ query, size: 20 });
    assert.deepEqual(results.map((row) => [row.roadAddress, row.legalDongCode, row.name]), [[roadAddress, legalDongCode, '오드레몬아파트']], query);
  }
  assert.equal(jusoCalls, 0);
});

test('시연 주소: 이미 만들어진 단지의 키(인천 오드레몬·서울 랜드로드)는 그대로다', () => {
  const [incheon] = findDemoJusoRows('인천광역시 시연로');
  assert.equal(incheon.rnMgtSn, '289904000001');
  assert.equal(incheon.bdMgtSn, '2899010100112340000000001');
  const [landlord] = findDemoJusoRows('소유로 78');
  assert.equal(landlord.rnMgtSn, '119904000001');
  assert.equal(landlord.bdMgtSn, '1199010100100780000000001');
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
  assert.equal(findDemoJusoRows('테스트구').length, 4);
  assert.equal(regionIds.size, DEMO_REGIONS.length);
});
