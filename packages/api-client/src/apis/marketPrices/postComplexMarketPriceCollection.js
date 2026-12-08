import axiosInstance from '../../axios/axiosInstance';

// 새 지역 바로 모으기(12/8) — 그 단지의 시군구를 한 번도 모으지 못했으면 서버가 그 자리에서 국토교통부 실거래가 13개월을 받는다(최대 25초 남짓).
// 서버가 시군구마다 한 번만 받게 막는다(이미 모은 달이 있거나 10분 안에 시도했으면 SKIPPED). 그 시군구에 호실이 없으면 403 MARKET_PRICE_COLLECT_FORBIDDEN
export const postComplexMarketPriceCollection = async ({ complexId }) => {
  const { data } = await axiosInstance.post(`/market-prices/complexes/${complexId}/collect`);
  // { sigunguCode, status: 'COLLECTED'|'PARTIAL'|'FAILED'|'SKIPPED', reason: 'ALREADY_COLLECTING'|'RECENTLY_TRIED'|null,
  //   planned, done, calls, failedCode, nextCollectionAt(다음 정기 수집 시각 ISO), elapsedMs } — 끝나면 시세를 다시 조회한다
  return data.data;
};
