import { randomUUID } from 'node:crypto';
import { AppError } from '../../platform/AppError.js';
import { toDateOnlyString } from '../../platform/dateUtils.js';
import { prisma } from '../../platform/prismaClient.js';
import { parseDetailBuildingNames } from './detailBuildingNames.js';
import { toRoadNameKey } from './kaptAddress.js';
import { findKaptByRoadKeys, toRoadLinkKey } from './kaptLinks.js';
import { findDemoJusoRows } from './provider/demoAddresses.js';
import { callProvider } from './provider/index.js';
import { toSearchItems } from './provider/publicProvider.js';
import { rollUpLegalDongCode } from './provider/pnu.js';

const REGION_SELECT = {
  id: true,
  sidoName: true,
  sigunguName: true,
  dongName: true,
  fullName: true,
};

const COMPLEX_INCLUDE = { region: { select: REGION_SELECT } };

// resolve가 읽는 검색 저장본 기간(검색 뒤 이 시간 안에 고른 주소만 새 단지로 만든다)
const SEARCH_RESULT_TTL_MS = 24 * 60 * 60 * 1000;

const SOURCE_NOT_FOUND_MESSAGE = '단지 정보를 찾을 수 없습니다. 주소를 다시 검색해 주세요.';

const BUILDING_INFO_FIELDS = ['approvalDate', 'householdCount', 'buildingCount', 'maxFloor', 'parkingCount'];

const hasOwnBuildingInfo = (complex) => BUILDING_INFO_FIELDS.some((field) => complex[field] != null);

// buildingInfo: 단지 자체 칸이 채워져 있으면(관리자 등록) 그 값, 아니면 연결된 K-apt 단지의
// 사용승인일·세대수·동수(나머지 null). 다섯 값이 모두 null이면 buildingInfo 자체를 null(api-contract.md 2장).
const toBuildingInfo = (complex, kaptBasis) => {
  const source = hasOwnBuildingInfo(complex) ? complex : kaptBasis ?? {};
  const buildingInfo = {
    approvalDate: toDateOnlyString(source.approvalDate ?? null),
    householdCount: source.householdCount ?? null,
    buildingCount: source.buildingCount ?? null,
    maxFloor: source.maxFloor ?? null,
    parkingCount: source.parkingCount ?? null,
  };
  return Object.values(buildingInfo).every((value) => value === null) ? null : buildingInfo;
};

// 단지 자체 buildingInfo가 비어 있고 kaptCode가 있을 때만 K-apt 기본정보를 읽는다(쿼리 1번).
const loadKaptBasis = async (complex) => {
  if (hasOwnBuildingInfo(complex) || !complex.kaptCode) return null;
  return prisma.kaptComplex.findUnique({
    where: { kaptCode: complex.kaptCode },
    select: { approvalDate: true, householdCount: true, buildingCount: true },
  });
};

// resolve·상세 공통 응답. createdByAdmin·updatedAt은 내려주지 않는다.
// complex는 region을 include한 Prisma Complex여야 한다.
const toComplexResponse = (complex, kaptBasis = null) => ({
  id: complex.id,
  sourceKey: complex.sourceKey,
  name: complex.name,
  legalDongCode: complex.regionId,
  roadAddress: complex.roadAddress,
  jibunAddress: complex.jibunAddress,
  zipCode: complex.zipCode ?? null,
  kaptCode: complex.kaptCode ?? null,
  detailBuildingNames: complex.dongNames ?? [],
  region: {
    legalDongCode: complex.region.id,
    sidoName: complex.region.sidoName,
    sigunguName: complex.region.sigunguName,
    dongName: complex.region.dongName,
    fullName: complex.region.fullName,
  },
  buildingInfo: toBuildingInfo(complex, kaptBasis),
  createdAt: complex.createdAt.toISOString(),
});

const toComplexResponseWithBasis = async (complex) => toComplexResponse(complex, await loadKaptBasis(complex));

// 아직 단지가 없는 검색 결과만 저장한다. 같은 키는 1시간에 한 번만 덮어쓴다(같은 검색을 여러 번 해도 쓰기가 늘지 않음).
const saveSearchResults = async (items) => {
  if (items.length === 0) return;
  const keys = items.map((item) => item.sourceKey);
  const payloads = items.map((item) => JSON.stringify(item.payload));
  await prisma.$executeRaw`
    INSERT INTO address_caches (source_key, payload, fetched_at)
    SELECT key, payload::jsonb, now()
    FROM unnest(${keys}::text[], ${payloads}::text[]) AS t(key, payload)
    ON CONFLICT (source_key) DO UPDATE
      SET payload = EXCLUDED.payload, fetched_at = EXCLUDED.fetched_at
      WHERE address_caches.fetched_at < now() - interval '1 hour'`;
};

const isKaptEnrichmentOn = () => String(process.env.ADDRESS_KAPT_ENRICHMENT ?? 'on').toLowerCase() !== 'off';

// 검색 결과마다 K-apt 단지 정보(없으면 null). 꺼져 있거나 조회가 실패해도 검색은 성공으로 응답한다.
const findKaptForItems = async (items) => {
  if (!isKaptEnrichmentOn()) return items.map(() => null);
  try {
    return await findKaptByRoadKeys(prisma, items.map((item) => toRoadLinkKey(item.payload)));
  } catch (error) {
    console.error('[complexes] kapt enrichment failed', error.code ?? error.name);
    return items.map(() => null);
  }
};

// 이미 있는 단지 찾기(한 문장): ROAD 키가 같거나, 대표 건물관리번호가 같은 단지.
// ROAD 키로 못 찾은 결과만 건물관리번호로 맞춘다 — 도로명이 바뀌어 새 ROAD 키가 된 주소도 기존 단지로 이어진다.
const findExistingComplexes = async (items) => {
  const buildingMgtNos = [...new Set(items.map((item) => item.buildingMgtNo).filter(Boolean))];
  const complexes = await prisma.complex.findMany({
    where: {
      OR: [
        { sourceKey: { in: items.map((item) => item.sourceKey) } },
        ...(buildingMgtNos.length > 0 ? [{ buildingMgtNo: { in: buildingMgtNos } }] : []),
      ],
    },
    select: { id: true, sourceKey: true, buildingMgtNo: true },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

  const byKey = new Map(complexes.map((complex) => [complex.sourceKey, complex]));
  const byBuildingMgtNo = new Map();
  for (const complex of complexes) {
    if (complex.buildingMgtNo && !byBuildingMgtNo.has(complex.buildingMgtNo)) {
      byBuildingMgtNo.set(complex.buildingMgtNo, complex);
    }
  }
  return items.map((item) => byKey.get(item.sourceKey) ?? (item.buildingMgtNo ? byBuildingMgtNo.get(item.buildingMgtNo) : null) ?? null);
};

// 시연용 주소(demoAddresses.js)와 맞으면 juso를 부르지 않고 그 결과만 쓴다(juso에는 없는 주소다).
const searchProviderItems = async (query, size) => {
  const demoRows = findDemoJusoRows(query);
  if (demoRows.length > 0) return toSearchItems(demoRows, size);
  return callProvider((provider) => provider.searchComplexes(query, size));
};

export const searchComplexes = async ({ query, size }) => {
  const items = await searchProviderItems(query, size);
  if (items.length === 0) return [];

  const [existing, kapts] = await Promise.all([findExistingComplexes(items), findKaptForItems(items)]);

  // 건물관리번호로 맞춘 결과는 그 단지의 기존 sourceKey를 돌려준다(resolve가 바로 200).
  // 바꾼 뒤 같은 sourceKey가 두 번 나오면 첫 번째만.
  const seen = new Set();
  const results = [];
  items.forEach((item, index) => {
    const complex = existing[index];
    const sourceKey = complex?.sourceKey ?? item.sourceKey;
    if (seen.has(sourceKey)) return;
    seen.add(sourceKey);
    results.push({ item, complex, sourceKey, kapt: kapts[index] });
  });

  // 아직 단지가 없는 결과만 저장본에 쓴다. 실패해도 검색은 성공(resolve가 404 "다시 검색"을 낸다).
  try {
    await saveSearchResults(results.filter((row) => !row.complex).map((row) => row.item));
  } catch (error) {
    console.error('[complexes] search result save failed', error.code ?? error.name);
  }

  return results.map(({ item, complex, sourceKey, kapt }) => ({
    sourceKey,
    complexId: complex?.id ?? null,
    name: item.officialBuildingName ?? kapt?.name ?? item.roadAddress ?? item.name,
    jibunAddress: item.jibunAddress ?? null,
    roadAddress: item.roadAddress ?? null,
    legalDongCode: item.legalDongCode,
    zipCode: item.zipCode ?? null,
    officialBuildingName: item.officialBuildingName ?? null,
    detailBuildingNames: item.detailBuildingNames ?? [],
    isApartment: Boolean(item.isApartment),
    kapt,
  }));
};

const trimOrNull = (value) => {
  const text = typeof value === 'string' ? value.trim() : '';
  return text.length > 0 ? text : null;
};

const toIntOrNull = (value) => {
  const number = Number(value);
  return value !== null && value !== undefined && value !== '' && Number.isInteger(number) ? number : null;
};

// 검색 저장본(juso 칸) + 연결된 K-apt 단지(없으면 null) → complexes 행.
// 이름: juso 건물명 → K-apt 단지명 → 도로명주소.
const toComplexData = (sourceKey, payload, legalDongCode, kapt) => {
  const roadAddress = trimOrNull(payload.roadAddr);
  const roadName = trimOrNull(payload.rn);
  return {
    sourceKey,
    name: trimOrNull(payload.bdNm) ?? trimOrNull(kapt?.name) ?? roadAddress ?? sourceKey,
    jibunAddress: trimOrNull(payload.jibunAddr),
    roadAddress,
    regionId: legalDongCode,
    zipCode: trimOrNull(payload.zipNo),
    buildingName: trimOrNull(payload.bdNm),
    dongNames: parseDetailBuildingNames(payload.detBdNmList),
    roadCode: trimOrNull(payload.rnMgtSn),
    isUnderground: String(payload.udrtYn) === '1',
    buildingMainNo: toIntOrNull(payload.buldMnnm),
    buildingSubNo: toIntOrNull(payload.buldSlno),
    sigunguCode: String(payload.admCd ?? '').slice(0, 5) || null,
    roadName,
    roadNameKey: roadName ? toRoadNameKey(roadName) : null,
    isMountain: String(payload.mtYn) === '1',
    mainLot: toIntOrNull(payload.lnbrMnnm),
    subLot: toIntOrNull(payload.lnbrSlno),
    buildingMgtNo: trimOrNull(payload.bdMgtSn),
    kaptCode: kapt?.kaptCode ?? null,
  };
};

const findComplexBySourceKey = (sourceKey) =>
  prisma.complex.findUnique({ where: { sourceKey }, include: COMPLEX_INCLUDE });

const throwSourceNotFound = () => {
  throw new AppError('COMPLEX_SOURCE_NOT_FOUND', 404, SOURCE_NOT_FOUND_MESSAGE);
};

// 연결 표에서 이 주소의 K-apt 단지. 조회가 실패해도 단지는 만든다(kaptCode null).
const findKaptForPayload = async (payload) => {
  try {
    const [kapt] = await findKaptByRoadKeys(prisma, [toRoadLinkKey(payload)]);
    return kapt;
  } catch (error) {
    console.error('[complexes] kapt link lookup failed', error.code ?? error.name);
    return null;
  }
};

// 외부 호출 없음: 이미 있는 단지는 그대로, 없으면 24시간 안의 검색 저장본으로 만든다.
const resolveComplexOnce = async (sourceKey) => {
  const existing = await findComplexBySourceKey(sourceKey);
  if (existing) return existing;

  const saved = await prisma.addressCache.findUnique({ where: { sourceKey } });
  if (!saved || saved.fetchedAt.getTime() < Date.now() - SEARCH_RESULT_TTL_MS) throwSourceNotFound();

  // 만들기 전에 한 번 더: 같은 대표 건물관리번호의 단지가 있으면(도로명이 바뀐 주소) 그 단지를 돌려준다.
  const buildingMgtNo = trimOrNull(saved.payload.bdMgtSn);
  if (buildingMgtNo) {
    const sameBuilding = await prisma.complex.findFirst({
      where: { buildingMgtNo },
      include: COMPLEX_INCLUDE,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    if (sameBuilding) return sameBuilding;
  }

  // regions는 읍면동 단위만 있어서 리 단위 코드는 올려서 저장한다.
  const legalDongCode = rollUpLegalDongCode(saved.payload.admCd);
  const region = legalDongCode
    ? await prisma.region.findUnique({ where: { id: legalDongCode }, select: { id: true } })
    : null;
  if (!region) {
    console.error('[complexes] region missing', legalDongCode);
    throwSourceNotFound();
  }

  const kapt = await findKaptForPayload(saved.payload);
  return prisma.complex.create({
    data: toComplexData(sourceKey, saved.payload, legalDongCode, kapt),
    include: COMPLEX_INCLUDE,
  });
};

export const resolveComplex = async (sourceKey) => {
  let complex;
  try {
    complex = await resolveComplexOnce(sourceKey);
  } catch (error) {
    // 동시에 같은 키를 resolve해 경쟁에서 진 쪽: 이제 상대가 만든 단지가 보이므로 한 번 더 하면 그 단지를 돌려준다.
    if (error.code !== 'P2002') throw error;
    complex = await resolveComplexOnce(sourceKey);
  }
  return toComplexResponseWithBasis(complex);
};

export const findComplexById = async (complexId) => {
  const complex = await prisma.complex.findUnique({ where: { id: complexId }, include: COMPLEX_INCLUDE });
  return complex ? toComplexResponseWithBasis(complex) : null;
};

const throwComplexAlreadyExists = () => {
  throw new AppError('COMPLEX_ALREADY_EXISTS', 409, '같은 sourceKey의 단지가 이미 있습니다.');
};

// POST /admin/complexes(api-contract.md 8장): 검색되지 않는 단지를 운영자가 직접 만든다. 외부 호출 없음.
// sourceKey를 비우면 'ADMIN:<uuid>'를 만든다. 감사 로그와 묶으려면 client에 트랜잭션(tx)을 넘긴다.
export const createComplexByAdmin = async ({ name, jibunAddress, roadAddress, legalDongCode, sourceKey }, { client = prisma } = {}) => {
  const region = await client.region.findUnique({ where: { id: legalDongCode }, select: { id: true } });
  if (!region) throw new AppError('REGION_NOT_FOUND', 404, '법정동을 찾을 수 없습니다.');

  if (sourceKey) {
    const existing = await client.complex.findUnique({ where: { sourceKey }, select: { id: true } });
    if (existing) throwComplexAlreadyExists();
  }

  let complex;
  try {
    complex = await client.complex.create({
      data: {
        sourceKey: sourceKey ?? `ADMIN:${randomUUID()}`,
        name,
        jibunAddress,
        roadAddress,
        regionId: legalDongCode,
        createdByAdmin: true,
      },
      include: COMPLEX_INCLUDE,
    });
  } catch (error) {
    // 같은 sourceKey를 동시에 만든 경쟁에서 진 쪽
    if (error.code === 'P2002') throwComplexAlreadyExists();
    throw error;
  }
  // 관리자 단지는 kaptCode가 없어 K-apt 조회 없이 buildingInfo: null이다.
  return toComplexResponse(complex);
};
