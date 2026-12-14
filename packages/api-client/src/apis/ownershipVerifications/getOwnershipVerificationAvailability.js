// Created: 2026-11-30 00:12
import axiosInstance from '../../axios/axiosInstance';

// 권리자 인증을 지금 시작할 수 있는지(#292 부동산별 하루 2번). 본인인증 창을 열기 전에 부른다.
// { available, retryAt(ISO|null), identityVerificationRequired }
// identityVerificationRequired(#477): false면 시연 주소 호실이라 본인인증 없이(identityVerificationId 없이) 요청한다.
export const getOwnershipVerificationAvailability = async (ownershipId) => {
  const { data } = await axiosInstance.get('/ownership-verifications/availability', { params: { ownershipId } });
  return data.data;
};
