// 임대인 홈(웹 B안 + 월세 오른쪽 · 앱 C안, docs/design/design.md §6-1·§6-3) 숫자 계산. 웹·앱이 같은 API 응답으로 같은 값을 쓴다.
// 화면 밖에서 테스트할 수 있게 순수 함수로 둔다. 입력이 아직 없으면(불러오는 중·오류) 그 칸은 null 이다 — 0 과 구분한다.
import { daysBetween } from './contract';
import { filterActionableTickets, toActivePropertyIds } from './ticketView';

// 단지 칸(앱 초록 카드)에 보여 줄 수
export const HOME_COMPLEX_SLOTS = 4;

const pad = (value) => String(value).padStart(2, '0');
const isInProgress = (contract) => contract.status === 'ACTIVE' || contract.status === 'EXPIRING_SOON';

// 갱신 거절 통지를 지금 챙겨야 하는 계약: 통지 구간 안(OPEN·CLOSING_SOON)이고 기한 안에 도달한 기록이 없음.
// 판단 값(renewalNotice)은 서버가 계약 응답마다 오늘 기준으로 계산해 준다(#157).
const needsNotice = (contract) =>
  isInProgress(contract) &&
  ['OPEN', 'CLOSING_SOON'].includes(contract.renewalNotice?.phase) &&
  !contract.renewalNotice.hasDeliveredInTime;

const toNotice = (contract, today) => {
  const { windowStart, safeDeadline } = contract.renewalNotice;
  const span = daysBetween(windowStart, safeDeadline);
  const todayPercent = span > 0 ? Math.max(0, Math.min(100, (daysBetween(windowStart, today) / span) * 100)) : 100;
  return { contract, windowStart, safeDeadline, todayPercent };
};

// 이번 달 월세 입금. 입금일(rentPaymentDay, 31 = 말일)이 이번 달에 없으면 말일로 본다. 계약 기간 밖의 입금일은 뺀다.
const toRent = (contracts, today) => {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const items = contracts
    .filter((contract) => contract.monthlyRent > 0 && contract.rentPaymentDay)
    .map((contract) => {
      const day = Math.min(contract.rentPaymentDay, lastDay);
      return { contract, day, date: `${year}-${pad(month)}-${pad(day)}`, amount: contract.monthlyRent };
    })
    .filter(({ contract, date }) => date >= contract.startDate && date <= contract.endDate)
    .sort((a, b) => a.day - b.day);
  return {
    month,
    lastDay,
    items,
    count: items.length,
    total: items.reduce((sum, item) => sum + item.amount, 0),
    max: items.reduce((largest, item) => Math.max(largest, item.amount), 0),
  };
};

// 단지(complex) 칸: 내 호실 목록에 처음 나온 순서가 단지 색(index, @butler/ui getBuildingTone)이고, 할 일이 많은 순으로 4칸.
const toComplexes = (properties, taskProperties) => {
  const complexes = [];
  for (const property of properties) {
    if (property.complex && !complexes.some((complex) => complex.id === property.complex.id)) {
      complexes.push({ id: property.complex.id, name: property.complex.name, index: complexes.length, count: 0 });
    }
  }
  for (const property of taskProperties) {
    const complex = complexes.find((item) => item.id === property?.complex?.id);
    if (complex) complex.count += 1;
  }
  return [...complexes].sort((a, b) => b.count - a.count || a.index - b.index).slice(0, HOME_COMPLEX_SLOTS);
};

// contracts: 시작 전·진행 중 계약 목록({ items }). properties: 내 소유 호실 목록({ items, meta }). openTickets: 확인 필요(접수) 수리 요청 배열.
export const toHomeBoard = ({ contracts = null, properties = null, openTickets = [], today }) => {
  const inProgress = contracts ? contracts.items.filter(isInProgress) : null;
  // 처리할 수 있는 요청만(읽기 전용·지금 소유하지 않은 호실은 뺀다), 새로 들어온 것부터.
  const tickets = filterActionableTickets(openTickets, toActivePropertyIds(properties?.items)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const noticeContracts = inProgress
    ? inProgress.filter(needsNotice).sort((a, b) => a.renewalNotice.daysUntilDeadline - b.renewalNotice.daysUntilDeadline)
    : [];

  return {
    tickets,
    notice: noticeContracts.length > 0 ? toNotice(noticeContracts[0], today) : null,
    noticeCount: noticeContracts.length,
    taskCount: inProgress ? tickets.length + noticeContracts.length : null,
    rent: inProgress ? toRent(inProgress, today) : null,
    occupancy:
      inProgress && properties
        ? {
            contracted: new Set(inProgress.map((contract) => contract.property.id)).size,
            total: properties.meta.total,
            vacant: properties.items.filter((property) => property.status === 'VACANT').map((property) => property.displayName),
          }
        : null,
    complexes: properties
      ? toComplexes(properties.items, [...tickets.map((ticket) => ticket.property), ...noticeContracts.map((contract) => contract.property)])
      : [],
  };
};
