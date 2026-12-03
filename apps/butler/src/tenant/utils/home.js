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

const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

// '2026-12-02' → '12월 2일 수요일'
export const formatHomeDate = (date) =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 ${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}`;

// 홈 초록 카드의 큰 줄. 진행 중이면 남은 일수, 시작 전이면 시작까지 일수. 끝난 계약이거나 계약이 없으면 null.
export const getHeroHeadline = (contract, today = getTodayKST()) => {
  if (!contract || isEndedContract(contract)) return null;
  if (contract.status === 'UPCOMING') return `계약이 ${Math.max(daysBetween(today, contract.startDate), 0).toLocaleString('ko-KR')}일 뒤 시작돼요`;
  return `계약이 ${Math.max(daysBetween(today, contract.endDate), 0).toLocaleString('ko-KR')}일 남았어요`;
};

// 계약 기간 중 지나간 비율(0~100). 남은 기간 막대 길이에 쓴다.
export const getElapsedPercent = (contract, today = getTodayKST()) => {
  const total = daysBetween(contract.startDate, contract.endDate);
  if (!(total > 0)) return 0;
  return Math.min(100, Math.max(0, Math.round((daysBetween(contract.startDate, today) / total) * 100)));
};

// 끝난 계약: 소유 관계가 끝났거나 날짜가 지난 계약(만료·해지).
export const isEndedContract = (contract) => orderOf(contract) === ENDED_ORDER;

// 끝난 계약 한 줄에 붙이는 끝난 날. 해지는 해지일, 만료는 종료일,
// 매도·집주인 변경 등으로 소유 관계가 끝난 계약은 소유 관계가 끝난 날(서버 ownershipEndedOn).
export const getEndedOn = (contract) => {
  if (isEndedByOwnership(contract)) return contract.ownershipEndedOn ?? null;
  if (contract.status === 'TERMINATED') return contract.terminatedOn ?? null;
  if (contract.status === 'EXPIRED') return contract.endDate ?? null;
  return null;
};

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
