import { useEffect } from 'react';
import { useIsMutating, useMutation, useQueryClient } from '@tanstack/react-query';
import { postComplexMarketPriceCollection, queryKey } from '@butler/api-client';
import { needsCollectNow } from '../utils/communityMarketCollecting';

// 새 지역 바로 모으기(12/8) — 시세 화면(웹 · 앱 시세 탭, 웹 · 앱 브리핑의 시세 · 최근 거래)을 열었는데 그 단지 시세를 하나도 못 모았으면
// (COLLECTING · 모은 달 0 — utils/communityMarketCollecting needsCollectNow) POST …/complexes/:complexId/collect 를 한 번 부른다.
// 서버가 그 자리에서 13개월을 받는 동안(최대 25초 남짓) collectingNow 가 true — 화면은 "지금 실거래를 모으는 중이에요" 를 보인다.
// 끝나면(성공 · 건너뜀 · 실패 모두) 그 단지 시세와 내 건물 목록(my-buildings)을 다시 조회한다 — 다 못 채웠으면 응답의 다음 수집 시각 문구로 바뀐다.
// 내 건물 목록도 다시 받는 이유: 면적대 칩(하나면 칩 대신 글자) · 섞인 평형 안내(#341)는 my-buildings 의 dealAreas(그 단지 실거래 면적)로 정한다
// (utils/communityMarketSummary "면적대 칩"). 시세만 다시 받으면 수집 전의 "거래 정보 없음 → 칩 4개 · 안내 없음" 이 새로고침 전까지 남는다(12/8 캡처)
//
// 한 번만: 같은 단지는 이 화면 세션에서 한 번만 부른다 — 시세 칸 · 최근 거래 칸처럼 한 화면에 여럿이 이 훅을 써도, 다시 조회한 뒤에도.
// 판단은 mutation 캐시(같은 키의 기록이 있으면 부르지 않음). 화면을 떠나 기록이 사라진 뒤(gcTime) 다시 열면 또 부를 수 있지만,
// 서버가 시군구마다 막는다(모은 달이 있거나 10분 안에 시도했으면 원천을 부르지 않고 SKIPPED).
// 키는 mutation 키라 packages/api-client queryKey 에 두지 않았다(조회 캐시 키가 아니다 — 12/8 작업 범위가 api-client 의 marketPrices 폴더 · export 한 줄)
const COLLECT_NOW_MUTATION_KEY = 'market_price_collect_now';
const mutationKeyOf = (complexId) => [COLLECT_NOW_MUTATION_KEY, complexId];

// prices: 그 단지의 시세 응답(useGetMarketPrices 의 data — 아직 없으면 undefined). 반환: 지금 바로 모으는 중인지
export const usePostMarketPriceCollection = ({ complexId, prices }) => {
  const queryClient = useQueryClient();
  const mutationKey = mutationKeyOf(complexId);
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: () => postComplexMarketPriceCollection({ complexId }),
    // 그 단지의 모든 시세 조회(유형 · 면적대)와 내 건물 목록을 다시 — 둘 다 끝나야 "모으는 중" 이 풀린다
    // (안내가 빈 화면 없이 데이터로, 칩 4개가 잠깐 보였다가 글자로 바뀌지 않게)
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [queryKey.MARKET_PRICES, complexId] }),
        queryClient.invalidateQueries({ queryKey: [queryKey.COMMUNITY_MY_BUILDINGS] }),
      ]),
  });
  const shouldCollect = Boolean(complexId) && needsCollectNow(prices);
  const isMutating = useIsMutating({ mutationKey, exact: true }) > 0;
  // 이미 불렀는지(진행 중 · 끝남) — 캐시가 바뀌면 useIsMutating 이 다시 그리게 한다
  const attempted = queryClient.getMutationCache().findAll({ mutationKey, exact: true }).length > 0;
  useEffect(() => {
    if (!shouldCollect) return;
    if (queryClient.getMutationCache().findAll({ mutationKey: mutationKeyOf(complexId), exact: true }).length > 0) return;
    mutate();
  }, [shouldCollect, complexId, mutate, queryClient]);
  // 부르기 직전(응답을 받은 첫 그림 — 효과가 돌기 전)도 "지금 모으는 중" — 시도 전 안내가 한 번 번쩍이지 않게
  return isMutating || (shouldCollect && !attempted);
};
