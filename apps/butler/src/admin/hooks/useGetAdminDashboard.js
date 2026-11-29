import { getAdminDashboard, queryKey } from '@butler/api-client';
import { useApiQuery } from '../../shared/useApiQuery';

// 관리자 대시보드 요약 카운트(GET /admin/dashboard).
// 401이면 오류 대신 onUnauthorized(로그인 화면으로)를 부른다.
export const useGetAdminDashboard = ({ onUnauthorized } = {}) =>
  useApiQuery({
    queryKey: [queryKey.ADMIN_DASHBOARD],
    queryFn: () => getAdminDashboard(),
    onUnauthorized,
  });
