import { useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteCommunityPost, queryKey } from '@butler/api-client';

// 지운 글의 상세 캐시는 이 훅을 쓰는 상세(웹 오른쪽 패널 · 앱 글 상세 화면)가 사라질 때 — 상세를 떠난 뒤 — 버린다.
// 떠나기 전에 버리면 패널이 닫히거나 앱이 목록으로 돌아가기 전에 상세가 한 번 더 그려지며 지운 글을 다시 불러 404 가 난다.
export const useDeleteCommunityPost = () => {
  const queryClient = useQueryClient();
  const deletedIds = useRef([]);

  useEffect(
    () => () => {
      for (const postId of deletedIds.current) queryClient.removeQueries({ queryKey: [queryKey.COMMUNITY_POST_DETAIL, postId] });
    },
    [queryClient],
  );

  return useMutation({
    mutationFn: deleteCommunityPost,
    onSuccess: (_data, postId) => {
      deletedIds.current.push(postId);
      queryClient.invalidateQueries({ queryKey: [queryKey.COMMUNITY_POSTS] });
    },
  });
};
