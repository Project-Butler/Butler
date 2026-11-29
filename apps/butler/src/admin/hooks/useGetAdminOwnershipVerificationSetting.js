import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAdminOwnershipVerificationSetting, queryKey } from '@butler/api-client';
import { useApiQuery } from '../../shared/useApiQuery';

// 권리자 인증 유효기간(GET /admin/settings/ownership-verification). data = { validityYears, updatedAt }.
// 401이면 오류 대신 onUnauthorized(로그인 화면으로)를 부른다.
// setData()는 저장 응답으로 받아 둔 값(캐시)을 바꾼다. 다른 화면에 갔다 와도 저장 전 값이 보이지 않게.
export const useGetAdminOwnershipVerificationSetting = ({ onUnauthorized } = {}) => {
  const queryClient = useQueryClient();
  const result = useApiQuery({
    queryKey: [queryKey.ADMIN_OWNERSHIP_VERIFICATION_SETTING],
    queryFn: () => getAdminOwnershipVerificationSetting(),
    onUnauthorized,
  });
  const setData = useCallback(
    (next) => queryClient.setQueryData([queryKey.ADMIN_OWNERSHIP_VERIFICATION_SETTING], next),
    [queryClient],
  );

  return { ...result, setData };
};
