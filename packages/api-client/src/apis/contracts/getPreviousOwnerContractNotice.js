// Created: 2026-11-30 03:48
import axiosInstance from '../../axios/axiosInstance';

// 이전 소유자 계약 안내(#301). 이 호실에 인증을 잃었거나 소유가 끝난 이전 소유자의 시작 전·진행 중 계약이 있으면
// 가장 늦은 종료일을 준다. { endDate: 'YYYY-MM-DD' | null }
export const getPreviousOwnerContractNotice = async (propertyId) => {
  const { data } = await axiosInstance.get('/contracts/previous-owner-notice', { params: { propertyId } });
  return data.data;
};
