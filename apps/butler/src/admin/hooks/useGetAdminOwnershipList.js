import { keepPreviousData } from '@tanstack/react-query';
import { getAdminOwnershipList, queryKey } from '@butler/api-client';
import { useApiQuery } from '../../shared/useApiQuery';

// 소유 관계 목록(GET /admin/property-ownerships). data = { items, meta: { page, size, total, hasNext } }.
// 쪽 번호로 넘기는 표라서 앞 쪽 결과에 이어 붙이지 않고 바꿔 끼운다. 다른 쪽·필터를 받는 동안 이전 결과를 그대로 보여 준다(isPlaceholderData).
// 401이면 오류 대신 onUnauthorized(로그인 화면으로)를 부른다.
export const useGetAdminOwnershipList = ({ verificationStatus, page = 1, size = 20 } = {}, { onUnauthorized } = {}) => {
  const params = { verificationStatus, page, size };
  return useApiQuery({
    queryKey: [queryKey.ADMIN_OWNERSHIPS, params],
    queryFn: async () => {
      const { data: items, meta } = await getAdminOwnershipList(params);
      return { items, meta };
    },
    placeholderData: keepPreviousData,
    onUnauthorized,
  });
};
