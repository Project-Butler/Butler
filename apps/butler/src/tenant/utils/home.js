import { daysBetween, getTodayKST, isEndedByOwnership } from '../../shared/contractFormat';

// 임차인 홈 계약 카드 순서: 진행 중 → 만료 임박 → 시작 전 → 끝난 계약. 같은 묶음은 끝나는 날이 가까운 순.
// 매도 등으로 소유 관계가 끝난 계약은 날짜와 상관없이 끝난 계약 묶음이다(#295).
const STATUS_ORDER = { EXPIRING_SOON: 0, ACTIVE: 0, UPCOMING: 1, EXPIRED: 2, TERMINATED: 2 };
const ENDED_ORDER = 2;
const orderOf = (contract) => (isEndedByOwnership(contract) ? ENDED_ORDER : (STATUS_ORDER[contract.status] ?? 3));

export const sortTenantContracts = (contracts = []) =>
  [...contracts].sort((a, b) => orderOf(a) - orderOf(b) || String(a.endDate).localeCompare(String(b.endDate)));

// 다음 월세 날짜까지 남은 날. 서버가 계산한 nextRentPaymentDate 가 없으면 null(전세·입금일 없음·끝난 계약).
export const getNextRentDays = (contract, today = getTodayKST()) =>
  contract?.nextRentPaymentDate ? daysBetween(today, contract.nextRentPaymentDate) : null;

// 계약 응답(GET /contracts/:id) → 계약 조건 카드(shared/ContractTerms) 값
export const toContractTerms = (contract) => ({
  propertyDisplayName: contract.property?.displayName ?? '',
  leaseType: contract.leaseType,
  deposit: contract.deposit,
  monthlyRent: contract.monthlyRent,
  rentPaymentDay: contract.rentPaymentDay ?? null,
  startDate: contract.startDate,
  endDate: contract.endDate,
  landlordName: contract.landlord?.name ?? null,
});
