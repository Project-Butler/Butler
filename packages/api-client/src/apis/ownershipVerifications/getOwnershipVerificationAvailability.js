// Created: 2026-11-30 00:12
import axiosInstance from '../../axios/axiosInstance';

// 권리자 인증을 지금 시작할 수 있는지(#292 부동산별 하루 2번). 본인인증 창을 열기 전에 부른다.
// { available, retryAt(ISO|null) }
export const getOwnershipVerificationAvailability = async (ownershipId) => {
  const { data } = await axiosInstance.get('/ownership-verifications/availability', { params: { ownershipId } });
  return data.data;
};
