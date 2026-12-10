// 뉴스 화면의 목록과 뉴스 수집. 수집은 cronRouter.js 의 /api/cron/community-news 가 부른다.
// 일정 · 검색어 · 기간 · 거르는 규칙 · 한도 · 채움 기준은 newsRules.js(이 파일은 읽기만 한다).
import { createHash } from 'node:crypto';
import { AppError } from '../../../platform/AppError.js';
import { prisma } from '../../../platform/prismaClient.js';
import { dedupeNewsItems, displayPublisher, isBlogNews, newsTitleKey } from '../newsDedupe.js';
import { fetchNews } from '../newsProvider.js';
import {
  buildNameIndex,
  buildRegionTerms,
  complexNameForms,
  getSido,
  makeComplexTitleFilter,
  makeTitleFilter,
  toComplexQueryNames,
  toQueryName,
  toSidoCode,
} from '../newsRelevance.js';
import {
  COMPLEX_MAX_PER_RUN,
  LOCAL_COMPLEX_TOP,
  RECENT_DAYS,
  REQUEST_TIMEOUT_MS,
  RUN_BUDGET_MS,
  SIDO_FALLBACK_SIZE,
  SIDO_FALLBACK_THRESHOLD,
} from '../newsRules.js';
import { listAllOwnedComplexIds, listAllOwnedLegalDongCodes } from '../platformBridge.js';

const toUrlHash = (url) => createHash('sha256').update(url).digest('hex');
const toSigunguCode = (legalDongCode) => legalDongCode.slice(0, 5);

// 예전처럼 이 파일에서도 가져갈 수 있게 다시 내보낸다(값은 newsRules.js)
export { SIDO_FALLBACK_SIZE, SIDO_FALLBACK_THRESHOLD };

// ===== 수집 대상과 걸러내기 =====

// 수집 대상: 전국 + 호실을 등록한 임대인이 있는 시·도 + 같은 시·군·구. 각 대상에 제목 검사 함수를 붙인다.
// "호실을 등록한 임대인" = 커뮤니티 뉴스를 볼 수 있는 사람(활성 소유 관계, 인증 전 · 만료 포함, 인증 취소 제외 — platformBridge).
// 시·군·구의 지역 이름 = 그 시·군·구 이름 + 그 시·군·구의 모든 법정동 이름(newsRelevance.js 규칙).
// 이름표(nameIndex)는 여기서 한 번만 만든다 — 기사마다 DB 를 다시 읽지 않는다.
export const buildNewsTargets = async () => {
  const ownedCodes = new Set(await listAllOwnedLegalDongCodes());
  const regions = (
    await prisma.region.findMany({
      where: { isActive: true },
      select: { id: true, sigunguName: true, dongName: true },
    })
  ).map(({ id, ...rest }) => ({ legalDongCode: id, ...rest }));
  const nameIndex = buildNameIndex(regions);

  // 수집 대상은 호실을 등록한 임대인이 있는 시·군·구, 인정하는 동 이름은 그 시·군·구의 모든 법정동
  const targetCodes = new Set([...ownedCodes].map(toSigunguCode));
  const sigungus = new Map();
  for (const region of regions) {
    const code = toSigunguCode(region.legalDongCode);
    if (!targetCodes.has(code)) continue;
    if (!sigungus.has(code)) sigungus.set(code, { sigunguName: region.sigunguName, dongNames: [], ownedDongNames: [] });
    sigungus.get(code).dongNames.push(region.dongName);
    if (ownedCodes.has(region.legalDongCode)) sigungus.get(code).ownedDongNames.push(region.dongName);
  }
  const sidoCodes = [...new Set([...sigungus.keys()].map(toSidoCode))].filter((code) => getSido(code)).sort();

  return [
    { scope: 'NATIONWIDE', scopeCode: null, filter: makeTitleFilter({ scope: 'NATIONWIDE' }) },
    ...sidoCodes.map((code) => ({
      scope: 'SIDO',
      scopeCode: code,
      sidoNames: getSido(code).label.split('·'),
      filter: makeTitleFilter({ scope: 'SIDO', sidoCode: code }),
    })),
    ...[...sigungus].sort(([a], [b]) => a.localeCompare(b)).map(([code, sigungu]) => ({
      scope: 'SIGUNGU',
      scopeCode: code,
      sigunguName: sigungu.sigunguName,
      // 검색어: intitle:{구 약칭} … + 호실을 등록한 임대인이 있는 동(법정동코드순 최대 2곳) "{동} 아파트"
      sigunguQueryName: toQueryName(sigungu.sigunguName, 'SIGUNGU', nameIndex),
      dongQueryNames: sigungu.ownedDongNames.map((dong) => toQueryName(dong, 'DONG', nameIndex)),
      filter: makeTitleFilter({ scope: 'SIGUNGU', terms: buildRegionTerms(sigungu, nameIndex), sidoCode: toSidoCode(code) }),
    })),
  ];
};

// 걸러낸 기사를 저장한다(제목·링크·출처·발행 시각만). 같은 범위 안 같은 URL 은 DB 유니크(scope_code+url_hash,
// 전국은 부분 유니크)가 막으므로 ON CONFLICT DO NOTHING(createMany skipDuplicates) — 두 번 돌려도 건수가 같다.
// 구글 뉴스 링크는 검색어 · 회차마다 달라 URL 로는 같은 기사가 다시 들어온다 — 같은 범위에 다듬은 제목이 같은 기사가
// 이미 있으면(newsDedupe newsTitleKey) 넣지 않는다. 이번에 받은 것끼리도 같은 제목은 처음 것 하나만.
// 블로그 글(newsDedupe isBlogNews — 이름 · 링크 · 출처 주소)은 넣지 않는다. 이미 저장된 블로그 글은 같은 제목 비교에서도 빼서,
// 같은 기사의 언론사 판이 나중에 와도 들어갈 수 있게 한다.
const saveArticles = async (articles, { scope, scopeCode }) => {
  if (articles.length === 0) return 0;
  const existing = await prisma.communityNewsItem.findMany({ where: { scope, scopeCode }, select: { title: true, url: true, publisher: true } });
  const seenTitles = new Set(existing.filter((item) => !isBlogNews(item)).map((item) => newsTitleKey(item.title, item.publisher)));
  const fresh = articles.filter((article) => {
    if (isBlogNews({ publisher: article.source, url: article.url, sourceUrl: article.sourceUrl })) return false;
    const key = newsTitleKey(article.title, article.source);
    if (seenTitles.has(key)) return false;
    seenTitles.add(key);
    return true;
  });
  if (fresh.length === 0) return 0;
  const { count } = await prisma.communityNewsItem.createMany({
    data: fresh.map((article) => ({
      // 지역·전국 모두 뉴스 검색 결과다(구글 뉴스 RSS). MOLIT_PRESS 는 국토부 보도자료를 직접 받을 때 쓴다
      source: 'NEWS_SEARCH',
      scope,
      scopeCode,
      title: article.title,
      url: article.url,
      urlHash: toUrlHash(article.url),
      publisher: article.source ?? null,
      publishedAt: article.publishedAt,
    })),
    skipDuplicates: true,
  });
  return count;
};

// ===== 단지 뉴스(우리 단지) =====

// 이번 실행에 돌 단지 순서: 한 번도 안 모은 단지 → 모은 지 오래된 단지 → 최근에 모은 단지, 같으면 id 순. limit 곳까지.
// lastCollectedById: Map(단지 id → 마지막으로 모은 시각 Date). DB 없는 순수 함수(테스트용으로 내보낸다).
export const orderComplexesForRun = (complexes, lastCollectedById, limit = COMPLEX_MAX_PER_RUN) => {
  const at = (complex) => lastCollectedById.get(complex.id)?.getTime() ?? -1;
  return [...complexes].sort((a, b) => at(a) - at(b) || a.id.localeCompare(b.id)).slice(0, limit);
};

// 단지 수집 대상: 호실을 등록한 임대인(활성 소유, 인증 취소 제외)이 있는 단지. 오래 안 모은 단지부터(한 번도 안 모은 단지가 맨 앞),
// 같으면 id 순, 한 번에 COMPLEX_MAX_PER_RUN 까지. 각 대상에 검색어 이름과 제목 검사 함수를 붙인다.
// 흔한 이름 판정: 전국 단지(Complex) 중 "아파트" 를 뗀 이름(띄어쓰기 무시)이 같은 단지 수.
// complexIds(테스트용 — cron 은 넘기지 않는다): 후보를 이 단지들로 좁힌다. 소유 규칙 · 순서 규칙 · 한도는 그대로라
// 테스트가 같은 DB 를 쓰는 다른 테스트의 단지 수와 상관없이 늘 같은 결과를 본다.
export const buildComplexNewsTargets = async ({ complexIds } = {}) => {
  const owned = await listAllOwnedComplexIds();
  const ids = complexIds ? owned.filter((id) => complexIds.includes(id)) : owned;
  if (ids.length === 0) return [];
  const [complexes, allNames, cursors] = await Promise.all([
    prisma.complex.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, region: { select: { sigunguName: true, dongName: true } } },
    }),
    prisma.complex.findMany({ select: { name: true } }),
    prisma.communityNewsCursor.findMany({ where: { scope: 'COMPLEX', scopeCode: { in: ids } } }),
  ]);
  const baseCounts = new Map();
  for (const { name } of allNames) {
    const { base } = complexNameForms(name);
    baseCounts.set(base, (baseCounts.get(base) ?? 0) + 1);
  }
  const lastCollected = new Map(cursors.map((cursor) => [cursor.scopeCode, cursor.lastCollectedAt]));
  return orderComplexesForRun(complexes, lastCollected).map((complex) => ({
    scope: 'COMPLEX',
    scopeCode: complex.id,
    complexName: complex.name,
    complexQueryNames: toComplexQueryNames(complex.name),
    filter: makeComplexTitleFilter({
      name: complex.name,
      sameNameCount: baseCounts.get(complexNameForms(complex.name).base) ?? 1,
      dongName: complex.region.dongName,
      sigunguName: complex.region.sigunguName,
    }),
  }));
};

// 시도한 단지는 저장 건수와 관계없이 시각을 적는다 — 다음 번에는 뒤로 가서 다른 단지 차례가 온다
const markCollected = (scope, scopeCode, at) =>
  prisma.communityNewsCursor.upsert({
    where: { scope_scopeCode: { scope, scopeCode } },
    create: { scope, scopeCode, lastCollectedAt: at },
    update: { lastCollectedAt: at },
  });

const collectTarget = async (target, fetchOptions) => {
  const { articles, skippedQueries } = await fetchNews(target, fetchOptions);
  const passed = articles.filter((article) => target.filter(article.title));
  return {
    scope: target.scope,
    scopeCode: target.scopeCode,
    ...(target.complexName ? { complexName: target.complexName } : {}),
    fetched: articles.length,
    filtered: articles.length - passed.length,
    inserted: await saveArticles(passed, target),
    skippedQueries,
  };
};

// 지역 · 전국 수집 — 전국 → 시·도 → 시·군·구 순서. 받은 수·걸러진 수·저장 수를 대상마다 기록한다(단지 뉴스 전과 같은 동작).
// 예산을 넘겨 건너뛴 검색어는 결과에 남기고 다음 실행 때 다시 받는다. options 는 테스트가 공급자에 넘긴다.
export const collectNews = async ({ budgetMs = RUN_BUDGET_MS, ...providerOptions } = {}) => {
  const now = providerOptions.now ?? Date.now;
  const fetchOptions = { ...providerOptions, now, deadline: now() + budgetMs };
  const results = [];
  for (const target of await buildNewsTargets()) results.push(await collectTarget(target, fetchOptions));
  const summary = { inserted: results.reduce((sum, result) => sum + result.inserted, 0), results };
  console.info(
    `[community-news] ${results.map((r) => `${r.scopeCode ?? '전국'} 받음 ${r.fetched}·거름 ${r.filtered}·저장 ${r.inserted}`).join(' / ')}`,
  );
  return summary;
};

// 우리 단지 수집 — 주어진 시간 안에서 오래 안 모은 단지부터. 시간이 모자라면 남은 단지는 시도하지 않고(순번 그대로) 다음 번으로.
// 시도한 단지는 시각이 적혀 다음 번에 뒤로 가므로, 한 번에 COMPLEX_MAX_PER_RUN 을 넘는 단지도 다음 실행들에서 차례가 온다.
// complexIds 는 테스트용(buildComplexNewsTargets 참고).
export const collectComplexNews = async ({ budgetMs = RUN_BUDGET_MS, complexIds, ...providerOptions } = {}) => {
  const now = providerOptions.now ?? Date.now;
  const fetchOptions = { ...providerOptions, now, deadline: now() + budgetMs };
  const targets = await buildComplexNewsTargets({ complexIds });
  const results = [];
  let complexesLeft = 0;
  for (const [index, target] of targets.entries()) {
    if (now() + REQUEST_TIMEOUT_MS > fetchOptions.deadline) {
      complexesLeft = targets.length - index;
      break;
    }
    const result = await collectTarget(target, fetchOptions);
    results.push(result);
    // 검색어를 하나라도 불렀으면 시도한 것으로 본다(전부 건너뛰었으면 순번을 그대로 둔다)
    if (result.skippedQueries.length < target.complexQueryNames.length) await markCollected('COMPLEX', target.scopeCode, new Date(now()));
  }
  const summary = { inserted: results.reduce((sum, result) => sum + result.inserted, 0), results, complexesLeft };
  console.info(
    `[community-news] 단지 ${results.map((r) => `${r.complexName} 받음 ${r.fetched}·거름 ${r.filtered}·저장 ${r.inserted}`).join(' / ') || '없음'}${
      complexesLeft ? ` / ${complexesLeft}곳 다음 번으로` : ''
    }`,
  );
  return summary;
};

// GET /api/cron/community-news — 지역 · 전국을 먼저, 남은 시간에 우리 단지. 한 실행의 시간 예산(RUN_BUDGET_MS)을 둘이 나눠 쓴다.
// 지역 · 전국(collectNews)과 단지(collectComplexNews)를 나눠 둔 것은 지역 · 전국 수집의 동작을 단지 뉴스 전과 똑같이 두려고.
export const collectAllNews = async ({ budgetMs = RUN_BUDGET_MS, complexIds, ...providerOptions } = {}) => {
  const now = providerOptions.now ?? Date.now;
  const startedAt = now();
  const regional = await collectNews({ ...providerOptions, budgetMs });
  const complex = await collectComplexNews({ ...providerOptions, complexIds, budgetMs: Math.max(0, budgetMs - (now() - startedAt)) });
  return {
    inserted: regional.inserted + complex.inserted,
    results: [...regional.results, ...complex.results],
    complexesLeft: complex.complexesLeft,
  };
};

// ===== 읽기 =====

const toNewsItem = (item) => ({
  id: item.id,
  scope: item.scope,
  title: item.title,
  url: item.url,
  // 언론사 이름 대신 주소로 저장된 것은 도메인만(DB 값은 그대로)
  publisher: displayPublisher(item.publisher),
  publishedAt: item.publishedAt.toISOString(),
});

// 범위의 기사를 최신순으로 모두 읽어 블로그 글을 빼고(저장된 행은 그대로) 같은 제목을 하나로 줄인다(newsDedupe).
const NEWS_FIELDS = { id: true, scope: true, title: true, url: true, publisher: true, publishedAt: true };
const findUniqueNews = async (where) => {
  const rows = await prisma.communityNewsItem.findMany({ where, orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }], select: NEWS_FIELDS });
  return dedupeNewsItems(rows.filter((row) => !isBlogNews(row)));
};

// 줄인 목록에서 페이지를 자른다 — 페이지마다 size 건이 차고, 다음 페이지에 같은 기사가 다시 나오지 않는다. total 도 줄인 건수.
const toPage = (all, { page, size }) => ({ items: { all, page: all.slice((page - 1) * size, page * size) }, total: all.length });

// "우리 지역" 맨 위의 우리 단지 기사(단지 뉴스 첫 LOCAL_COMPLEX_TOP 건, 화면과 같은 것)와 같은 기사인지 —
// 원문 주소가 같거나, 다듬은 제목이 같으면(구글 뉴스 링크는 검색어마다 달라 같은 기사도 주소가 다르다) 같은 기사.
// 그 단지가 이 시 · 군 · 구에 없으면 null(빼지 않는다)
const findLocalComplexTop = async (complexId, sigunguCode) => {
  if (!complexId) return null;
  const complex = await prisma.complex.findUnique({ where: { id: complexId }, select: { id: true, regionId: true } });
  if (!complex || toSigunguCode(complex.regionId) !== sigunguCode) return null;
  const top = (await findUniqueNews({ scope: 'COMPLEX', scopeCode: complex.id })).slice(0, LOCAL_COMPLEX_TOP);
  const urls = new Set(top.map((item) => item.url));
  const keys = new Set(top.map((item) => newsTitleKey(item.title, item.publisher)));
  return { count: top.length, isOnTop: (item) => urls.has(item.url) || keys.has(newsTitleKey(item.title, item.publisher)) };
};

// GET /community/regions/:legalDongCode/news?scope=SIGUNGU|SIDO|NATIONWIDE&complexId= — 최신순.
// scope 를 안 주면 시·군·구 + 전국(시·도는 빼고). SIGUNGU 응답의 meta.sidoFallback 은 시·군·구 기사가
// 최근 30일 5건 미만이라 화면이 시·도 묶음(scope=SIDO, 최대 10건)을 함께 보여야 하는지다.
// SIGUNGU 에 complexId(그 시·군·구 안 단지)를 주면 "우리 지역" 칸 모양으로 내려준다: 맨 위 우리 단지 기사와 같은 기사는
// 목록에서 빼고(total · hasNext 도 뺀 기준), meta.localTotal = 우리 단지 기사 수 + 뺀 뒤 시·군·구 기사 수(머리 줄 n건).
export const findNews = async (legalDongCode, { scope, page, size, complexId }, now = new Date()) => {
  const row = await prisma.region.findUnique({
    where: { id: legalDongCode },
    select: { id: true, sigunguName: true, dongName: true, fullName: true },
  });
  if (!row) throw new AppError('COMMUNITY_REGION_NOT_FOUND', 404, '지역을 찾을 수 없습니다.');
  const region = {
    legalDongCode: row.id,
    sigunguName: row.sigunguName,
    dongName: row.dongName,
    fullName: row.fullName,
    sidoLabel: getSido(toSidoCode(legalDongCode))?.label ?? null,
  };

  const sigungu = { scope: 'SIGUNGU', scopeCode: toSigunguCode(legalDongCode) };
  const sido = { scope: 'SIDO', scopeCode: toSidoCode(legalDongCode) };
  const nationwide = { scope: 'NATIONWIDE', scopeCode: null };
  const where = { SIGUNGU: sigungu, SIDO: sido, NATIONWIDE: nationwide }[scope] ?? { OR: [sigungu, nationwide] };

  const recentSince = new Date(now.getTime() - RECENT_DAYS * 24 * 60 * 60 * 1000);
  const all = await findUniqueNews(where);
  const localTop = scope === 'SIGUNGU' ? await findLocalComplexTop(complexId, sigungu.scopeCode) : null;
  const { items, total } = toPage(localTop ? all.filter((item) => !localTop.isOnTop(item)) : all, { page, size });
  // 시·도 채움 판단은 시·군·구 기사만(같은 제목은 한 번) — 우리 단지 기사와 겹쳐 뺀 것도 센다(단지를 주든 안 주든 같은 판단)
  const recentSigungu = scope === 'SIGUNGU' ? all.filter((item) => item.publishedAt >= recentSince).length : null;
  return {
    items: items.page.map(toNewsItem),
    meta: {
      page,
      size,
      total,
      hasNext: page * size < total,
      region,
      ...(scope === 'SIGUNGU' ? { sidoFallback: recentSigungu < SIDO_FALLBACK_THRESHOLD } : {}),
      ...(localTop ? { localTotal: localTop.count + total } : {}),
    },
  };
};

// 단지 뉴스 읽기 전에 그 단지를 찾는다(읽기 자격은 그 단지 법정동으로 — router 의 requireRegionOwner).
export const findNewsComplex = async (complexId) => {
  const complex = await prisma.complex.findUnique({ where: { id: complexId }, select: { id: true, name: true, regionId: true } });
  if (!complex) throw new AppError('COMMUNITY_COMPLEX_NOT_FOUND', 404, '단지를 찾을 수 없습니다.');
  return complex;
};

// GET /community/complexes/:complexId/news — 우리 단지 기사(단지 이름이 제목에 들어간 기사), 최신순.
export const findComplexNews = async (complex, { page, size }) => {
  const { items, total } = toPage(await findUniqueNews({ scope: 'COMPLEX', scopeCode: complex.id }), { page, size });
  return {
    items: items.page.map(toNewsItem),
    meta: { page, size, total, hasNext: page * size < total, complex: { id: complex.id, name: complex.name, legalDongCode: complex.regionId } },
  };
};
