// Created: 2026-12-02 17:07
// 앱 내 자산(M05) 줄 계산. 화면 밖에서 테스트할 수 있게 순수 함수로 둔다.
// 호실 목록 응답에는 계약 정보가 없어, 시작 전·진행 중 계약 목록(종료일 오름차순)을 한 번 받아 호실에 붙인다.
// 새 디자인(앱 C안): 흰 요약 카드 → 거르기 칩 → 단지별 흰 카드(단지 머리 + 호실 줄). 인증은 부동산 상세에서 한다.
import { daysBetween, formatContractAmount } from '../../web/utils/contract';
import { getVerificationAction } from '../../web/utils/ownershipVerification';
import { formatUnitLabel } from '../../web/utils/unitAddress';
import { getUnitTypeLabel } from '../../web/utils/unitListing';

export const SEGMENTS = { ALL: 'all', LEASED: 'leased', VACANT: 'vacant' };

// 계약 끝이 이 날수 안으로 들어오면 남은 기간 막대·글자를 주황으로(웹 내 부동산 호실 줄과 같은 기준).
export const SOON_DAYS = 90;

// 공실(VACANT)이 아니면 계약 중으로 센다(시작 전 계약이 있는 CONTRACT_PENDING 포함).
const isVacant = (property) => property.status === 'VACANT';

// '원룸 · 전용 84.92m²'. 값이 없는 칸은 뺀다. 부동산 상세 요약(utils/propertyView)도 쓴다.
export const formatAssetSpec = ({ myListing, exclusiveArea }) =>
  [getUnitTypeLabel(myListing?.unitType), exclusiveArea != null ? `전용 ${exclusiveArea}m²` : null].filter(Boolean).join(' · ');

// 호실 줄의 "● 인증 필요" 글자. 호실 목록의 myRelation 에는 isActive·만료일이 없으므로 내 자산(소유 중) 기준으로 상태만 본다.
// 첫 인증 → 인증 필요, 만료 → 재인증 필요, 인증 취소 → 인증 취소. 인증 완료면 null(표시하지 않는다).
const VERIFY_NEED_LABEL = { VERIFY: '인증 필요', RENEW: '재인증 필요', INQUIRY: '인증 취소' };
export const getVerifyNeedLabel = (verificationStatus) =>
  VERIFY_NEED_LABEL[getVerificationAction({ isActive: true, verificationStatus })] ?? null;

// 계약 남은 기간: 진행 중 계약만 막대를 그린다(시작 전 계약은 막대 없이 시작일만). elapsed 는 지난 비율(0~100).
export const getContractRemain = (contract, today) => {
  if (!contract?.endDate) return null;
  if (contract.status === 'UPCOMING') return { upcoming: true, startDate: contract.startDate };
  const daysLeft = daysBetween(today, contract.endDate);
  const total = contract.startDate ? Math.max(1, daysBetween(contract.startDate, contract.endDate)) : null;
  const elapsed = total ? Math.min(100, Math.max(0, (daysBetween(contract.startDate, today) / total) * 100)) : null;
  return { upcoming: false, endDate: contract.endDate, daysLeft, elapsed, isSoon: daysLeft < SOON_DAYS };
};

// properties: 호실 목록 items, contracts: 계약 목록 items(종료일 오름차순). 호실마다 종료일이 가장 가까운 계약 하나를 붙인다.
// today: 'YYYY-MM-DD'(한국 시간). 남은 기간 계산에 쓴다.
export const toAssetCards = (properties, contracts = [], today) => {
  const contractByProperty = new Map();
  contracts.forEach((contract) => {
    if (!contractByProperty.has(contract.property.id)) contractByProperty.set(contract.property.id, contract);
  });

  return properties.map((property) => {
    const vacant = isVacant(property);
    const contract = vacant ? null : (contractByProperty.get(property.id) ?? null);
    return {
      id: property.id,
      property,
      complexId: property.complex?.id ?? null,
      complexName: property.complex?.name ?? '',
      // 단지 카드 안에서는 단지 이름을 빼고 동·호만 쓴다. 동·호가 없으면 호실 이름 그대로.
      unitLabel: property.unitNo ? formatUnitLabel(property.buildingNo, property.unitNo) : property.displayName,
      verifyNeedLabel: getVerifyNeedLabel(property.myRelation?.verificationStatus),
      vacant,
      // 오른쪽 글: 임차인 · 보증금/월세. 공실이면 보증금 없이.
      tenantLine: vacant ? '공실 · 임차인 없음' : contract ? `${contract.tenantName} · ${formatContractAmount(contract)}` : '계약 중',
      remain: vacant ? null : getContractRemain(contract, today),
    };
  });
};

// 단지별 묶음. 단지 순서와 건물 그림 색(index)은 거르기 전 목록에서 단지가 처음 나온 순서(홈 초록 카드와 같은 규칙).
// cards: 화면에 보일 줄(거른 뒤), allCards: 거르기 전 전체. 단지 머리의 n곳·공실 n은 전체 기준이다.
export const groupByComplex = (cards, allCards = cards) => {
  const groups = [];
  allCards.forEach((card) => {
    let group = groups.find((item) => item.id === card.complexId);
    if (!group) {
      group = { id: card.complexId, name: card.complexName, index: groups.length, total: 0, vacant: 0, cards: [] };
      groups.push(group);
    }
    group.total += 1;
    if (card.vacant) group.vacant += 1;
  });
  const visibleIds = new Set(cards.map((card) => card.id));
  groups.forEach((group) => {
    group.cards = allCards.filter((card) => card.complexId === group.id && visibleIds.has(card.id));
  });
  return groups.filter((group) => group.cards.length > 0);
};

export const countSegments = (cards) => ({
  [SEGMENTS.ALL]: cards.length,
  [SEGMENTS.LEASED]: cards.filter((card) => !card.vacant).length,
  [SEGMENTS.VACANT]: cards.filter((card) => card.vacant).length,
});

const normalize = (value) => (value ?? '').replace(/\s+/g, '').toLowerCase();

// 검색어는 호실 이름(단지명 동 호)·단지명·도로명주소에서 띄어쓰기 없이 찾는다.
export const filterAssets = (cards, { query = '', segment = SEGMENTS.ALL } = {}) => {
  const keyword = normalize(query);
  return cards.filter((card) => {
    if (segment === SEGMENTS.LEASED && card.vacant) return false;
    if (segment === SEGMENTS.VACANT && !card.vacant) return false;
    if (!keyword) return true;
    const { property } = card;
    return [property.displayName, property.complex?.name, property.complex?.roadAddress].some((value) => normalize(value).includes(keyword));
  });
};
