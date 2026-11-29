import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAdminUser, queryKey } from '@butler/api-client';
import { useApiQuery } from '../../shared/useApiQuery';

// 회원 상세(GET /admin/users/:userId). 소유 관계 요약(ownerships)이 같이 온다.
// userId가 없으면 호출하지 않는다. 401이면 오류 대신 onUnauthorized(로그인 화면으로)를 부른다.
// setData()는 상태 변경 응답으로 화면을 바로 고칠 때 쓴다(소유 관계는 그대로 둔다). 받아 둔 값(캐시)을 고치므로, 다른 화면에 갔다 와도 바뀐 값이 보인다.
export const useGetAdminUser = (userId, { onUnauthorized } = {}) => {
  const queryClient = useQueryClient();
  const result = useApiQuery({
    queryKey: [queryKey.ADMIN_USER_DETAIL, userId],
    queryFn: () => getAdminUser(userId),
    enabled: Boolean(userId),
    onUnauthorized,
  });
  const setData = useCallback(
    (patch) => queryClient.setQueryData([queryKey.ADMIN_USER_DETAIL, userId], (previous) => previous && { ...previous, ...patch }),
    [queryClient, userId],
  );

  return { ...result, setData };
};
