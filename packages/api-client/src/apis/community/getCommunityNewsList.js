import axiosInstance from '../../axios/axiosInstance';

// params: { legalDongCode, scope?: 'SIGUNGU'|'SIDO'|'NATIONWIDE', complexId?, page, size } — scope 가 없으면 시·군·구 + 전국 정책(시·도 제외).
// complexId(SIGUNGU 일 때): 맨 위 우리 단지 기사와 같은 기사를 목록에서 빼고 meta.localTotal(합친 건수)을 더해 준다
export const getCommunityNewsList = async ({ legalDongCode, ...params }) => {
  const { data } = await axiosInstance.get(`/community/regions/${legalDongCode}/news`, { params });
  // { data: [{ id, scope, title, url, publisher, publishedAt }],
  //   meta: { page, size, total, hasNext, region: { legalDongCode, sigunguName, dongName, fullName, sidoLabel },
  //           sidoFallback?: SIGUNGU 일 때만 — 시·군·구 기사가 최근 30일 5건 미만이면 true,
//           localTotal?: SIGUNGU + complexId 일 때만 — 우리 단지 기사(최대 3건) + 겹치는 것을 뺀 시·군·구 기사 수 } }
  return data;
};
