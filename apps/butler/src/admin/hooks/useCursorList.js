import { useCallback, useMemo } from 'react';
import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { toApiError } from '../../shared/apiError';
import { useUnauthorizedEffect } from '../../shared/useApiQuery';

// 커서 방식 목록(api-contract.md 1장 "목록 조회") 공용 hook. data = { items, meta: { nextCursor, hasNext } }.
// listKey는 목록 종류(queryKey.ADMIN_JOBS 등)이고, params(필터·size)와 함께 캐시 키가 된다. 조건마다 캐시가 따로 남는다.
// fetchPage(params)는 { data, meta }를 돌려주는 api-client 함수. loadMore()는 nextCursor로 다음 쪽을 읽어 뒤에 이어 붙인다.
// - 한 번 본 목록은 다시 열 때 이어 붙인 쪽까지 캐시로 바로 보이고, 뒤에서 새로 받는다.
// - 필터가 바뀌면 새 결과가 올 때까지 이전 목록을 둔다(isPlaceholderData).
// - 401이면 오류 대신 onUnauthorized(로그인 화면으로)를 부른다. 더 보기가 실패해도 이미 받은 목록은 그대로 둔다.
export const useCursorList = (listKey, fetchPage, params, { onUnauthorized } = {}) => {
  const queryClient = useQueryClient();
  // params 객체가 렌더마다 새로 만들어져도 값이 같으면 같은 목록이다(undefined 필드는 뺀다).
  const paramsKey = JSON.stringify(params);
  const queryKey = useMemo(() => [listKey, JSON.parse(paramsKey)], [listKey, paramsKey]);

  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) => {
      const { data: items, meta } = await fetchPage(pageParam ? { ...queryKey[1], cursor: pageParam } : queryKey[1]);
      return { items, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });

  const isUnauthorized = useUnauthorizedEffect(query.error, onUnauthorized);
  const error = useMemo(() => (query.error && !isUnauthorized ? toApiError(query.error) : null), [query.error, isUnauthorized]);

  const pages = query.data?.pages;
  const data = useMemo(() => (pages ? { items: pages.flatMap((page) => page.items), meta: pages[pages.length - 1].meta } : null), [pages]);

  const { fetchNextPage, hasNextPage, isFetchingNextPage, isPlaceholderData, refetch: queryRefetch } = query;
  const loadMore = useCallback(async () => {
    if (!hasNextPage || isFetchingNextPage) return;
    await fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const refetch = useCallback(() => {
    queryRefetch();
  }, [queryRefetch]);

  // 목록 한 줄을 바꿔 끼운다(재시도 후 상태 표시 등). 다시 읽지 않아도 화면이 맞게, 받아 둔 값(캐시)도 같이 바뀐다.
  const updateItem = useCallback(
    (id, changes) => {
      queryClient.setQueryData(
        queryKey,
        (previous) =>
          previous && {
            ...previous,
            pages: previous.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) })),
          },
      );
    },
    [queryClient, queryKey],
  );

  return {
    data,
    error,
    isLoading: query.data === undefined && !query.isError,
    isLoadingMore: isFetchingNextPage,
    isPlaceholderData,
    loadMore,
    refetch,
    updateItem,
  };
};
