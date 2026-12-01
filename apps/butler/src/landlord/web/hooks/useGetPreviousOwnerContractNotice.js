// Created: 2026-11-30 03:48
import { getPreviousOwnerContractNotice, queryKey } from '@butler/api-client';
import { useApiQuery } from '../../../shared/useApiQuery';

// 이전 소유자 계약 안내(GET /contracts/previous-owner-notice?propertyId=, #301). data = { endDate: 'YYYY-MM-DD' | null }.
// 계약 목록과 함께 새로 읽히도록 계약 키 아래에 둔다. enabled가 false거나 propertyId가 없으면 호출하지 않는다.
export const useGetPreviousOwnerContractNotice = (propertyId, { enabled = true, onUnauthorized } = {}) =>
  useApiQuery({
    queryKey: [queryKey.CONTRACTS, 'previous-owner-notice', propertyId],
    queryFn: () => getPreviousOwnerContractNotice(propertyId),
    enabled: Boolean(enabled && propertyId),
    onUnauthorized,
  });

// 안내 문구. 종료일이 없으면 null(보여 주지 않는다).
export const getPreviousOwnerContractMessage = (notice) =>
  notice?.endDate
    ? `이 호실에 이전 소유자가 등록한 진행 중 계약이 있어요(${notice.endDate} 종료). 임차인과 새 계약을 등록하고 초대해 주세요.`
    : null;
