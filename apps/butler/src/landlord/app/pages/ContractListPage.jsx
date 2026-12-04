import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { BuildingArt, Button, FilterChip, PageSkeleton } from '@butler/ui';
import { isEndedByOwnership } from '../../../shared/contractFormat';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetContractList } from '../../web/hooks/useGetContractList';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import {
  CONTRACT_FILTERS,
  CONTRACT_LEGAL_NOTICE,
  daysBetween,
  formatManwon,
  formatRentPaymentDay,
  getContractDdayBadge,
  getLeaseTypeLabel,
  getTodayKST,
  isContractInProgress,
} from '../../web/utils/contract';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { useGoBack, useGoTo } from '../utils/navigation';

const PAGE_SIZE = 20;
// 요약 숫자는 진행 중 계약을 한 번에 받아 센다(목록 API 최대 크기, 웹과 같음).
const SUMMARY_SIZE = 100;
const SOON_DAYS = 180;
const MAX_CELLS = 10;
const CHIP_ROW_CLASS = '-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

// 칩 옆 개수: 필터마다 1건만 받아 meta.total 을 읽는다.
const useFilterCount = (filter, hookOptions) => useGetContractList({ ...filter.query, size: 1 }, hookOptions).data?.meta.total;

// 단지 건물 그림 색: 목록에서 단지가 처음 나온 순서(design.md §7-10)
const toComplexIndex = (contracts) => {
  const order = new Map();
  contracts.forEach((contract) => {
    const key = contract.property.complex?.id ?? contract.property.id;
    if (!order.has(key)) order.set(key, order.size);
  });
  return order;
};

// 끝난 계약 줄: 날짜가 지났거나 해지·소유가 끝난 계약. 사유는 관리자 화면과 같은 말(매도로 종료 등).
const ENDED_REASON_LABEL = { SOLD: '매도로 종료', SUPERSEDED: '소유자 변경으로 종료' };
const isEndedContract = (contract) => contract.status === 'EXPIRED' || contract.status === 'TERMINATED' || isEndedByOwnership(contract);
const getEndedReason = (contract) => {
  if (isEndedByOwnership(contract)) return ENDED_REASON_LABEL[contract.endReason] ?? '소유 종료';
  return contract.status === 'TERMINATED' ? '해지' : '만료';
};

// 진행 중·시작 전 카드: 건물 그림 · 호실 · 단지·임차인·유형 / 보증금·월세·입금일 / D-day · 종료일 + 남은 기간 막대(임박이면 warn)
const ContractCard = ({ contract, complexIndex, today, onOpen }) => {
  const isMonthly = contract.leaseType === 'MONTHLY';
  const dday = getContractDdayBadge(contract);
  const isSoon = dday?.tone === 'warning' || dday?.tone === 'danger';
  const inProgress = isContractInProgress(contract.status) && contract.startDate && contract.endDate;
  const elapsed = inProgress
    ? Math.min(100, Math.max(0, (daysBetween(contract.startDate, today) / Math.max(1, daysBetween(contract.startDate, contract.endDate))) * 100))
    : 0;
  const sub = [contract.property.complex?.name, contract.tenantName, getLeaseTypeLabel(contract.leaseType)].filter(Boolean).join(' · ');
  return (
    <li>
      <button
        type="button"
        aria-label={`${contract.property.displayName} 계약`}
        onClick={onOpen}
        className="block w-full rounded-panel bg-surface px-4 py-3.5 text-left"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-surface-2">
            <BuildingArt index={complexIndex.get(contract.property.complex?.id ?? contract.property.id)} size={28} />
          </span>
          <span className="min-w-0 flex-1">
            <b className="block truncate text-card-sm font-bold text-ink">{contract.property.displayName}</b>
            <small className="block truncate text-m-label text-ink-3">{sub}</small>
          </span>
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
        </span>
        <span className="grid grid-cols-3 gap-x-3 gap-y-0.5 pb-2 pt-2.5 font-num tabular-nums">
          <span className="text-m-label text-ink-3">보증금</span>
          <span className="text-m-label text-ink-3">월세</span>
          <span className="text-m-label text-ink-3">입금일</span>
          <b className="text-card-sm font-bold text-ink">{formatManwon(contract.deposit)}</b>
          <b className="text-card-sm font-bold text-ink">{isMonthly ? formatManwon(contract.monthlyRent) : '-'}</b>
          {!isMonthly ? (
            <b className="text-card-sm font-bold text-ink-3">-</b>
          ) : contract.rentPaymentDay != null ? (
            <b className="text-card-sm font-bold text-ink">{formatRentPaymentDay(contract.rentPaymentDay)}</b>
          ) : (
            <b className="font-sans text-body font-semibold text-warn-ink">입력 필요</b>
          )}
        </span>
        <span className="flex items-center gap-2.5 border-t border-line pt-2 font-num text-label tabular-nums text-ink-3">
          <span className="shrink-0">
            {dday && <b className={`font-semibold ${isSoon ? 'text-warn-ink' : 'text-ink-2'}`}>{dday.label} · </b>}
            {contract.endDate.replaceAll('-', '.')}
          </span>
          {inProgress && (
            <span aria-hidden="true" className="block h-1 flex-1 overflow-hidden rounded-full bg-surface-2">
              <span className={`block h-full ${isSoon ? 'bg-warn' : 'bg-slot'}`} style={{ width: `${elapsed}%` }} />
            </span>
          )}
        </span>
      </button>
    </li>
  );
};

// 끝난 계약 한 줄: 그림 · 호실 / 임차인 · ● 사유 · 날짜
const EndedRow = ({ contract, complexIndex, onOpen }) => (
  <li>
    <button type="button" aria-label={`${contract.property.displayName} 계약`} onClick={onOpen} className="flex w-full items-center gap-3 py-2 text-left">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-surface-2">
        <BuildingArt index={complexIndex.get(contract.property.complex?.id ?? contract.property.id)} size={28} />
      </span>
      <span className="min-w-0 flex-1">
        <b className="block truncate text-card-sm font-medium text-ink">{contract.property.displayName}</b>
        <small className="flex min-w-0 items-center gap-1 font-num text-m-label tabular-nums text-ink-3">
          <span className="truncate">{contract.tenantName} ·</span>
          <i aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-slot" />
          <span className="shrink-0 font-sans font-semibold text-ink-2">{getEndedReason(contract)}</span>
          <span className="shrink-0">· {(contract.terminatedOn ?? contract.endDate).replaceAll('-', '.')}</span>
        </small>
      </span>
      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
    </button>
  </li>
);

// 한 필터의 목록. 필터가 바뀌면 key 로 새로 시작해 page 가 1로 돌아간다. 정렬은 종료일 오름차순(웹과 같음).
const ContractRows = ({ filter, onOpen, onRegister, onUnauthorized }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetContractList({ ...filter.query, sort: 'endDate:asc', page, size: PAGE_SIZE }, { onUnauthorized });
  const items = data?.items ?? [];
  const today = getTodayKST();

  if (error && !data) return <NoticeBox>{error.message}</NoticeBox>;
  if (isLoading && !data) return <PageSkeleton variant="list" rows={4} className="rounded-panel bg-surface px-4 py-3" />;
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-panel bg-surface px-4 py-10 text-center">
        <p className="text-body font-semibold text-ink">{filter.key === 'all' ? '등록한 계약이 없어요' : `${filter.label} 계약이 없어요`}</p>
        <p className="text-body text-ink-3">계약을 등록하면 금액·기간·입금일을 여기서 한눈에 봐요.</p>
        {filter.key === 'all' && (
          <Button size="h44" onClick={onRegister}>
            계약 등록
          </Button>
        )}
      </div>
    );
  }

  const complexIndex = toComplexIndex(items);
  // 끝난 계약은 흰 카드 하나에 한 줄씩 모은다(전체 칩에서는 진행 중 카드 뒤에).
  const live = items.filter((contract) => !isEndedContract(contract));
  const ended = items.filter(isEndedContract);

  return (
    <div className="flex flex-col gap-3">
      {live.length > 0 && (
        <ul aria-label="계약" className="flex flex-col gap-3">
          {live.map((contract) => (
            <ContractCard key={contract.id} contract={contract} complexIndex={complexIndex} today={today} onOpen={() => onOpen(contract)} />
          ))}
        </ul>
      )}
      {ended.length > 0 && (
        <ul aria-label="끝난 계약" className="rounded-panel bg-surface px-4 py-2">
          {ended.map((contract) => (
            <EndedRow key={contract.id} contract={contract} complexIndex={complexIndex} onOpen={() => onOpen(contract)} />
          ))}
        </ul>
      )}
      {error && <NoticeBox>{error.message}</NoticeBox>}
      {data.meta.hasNext && (
        // 다음 페이지 로드가 실패했으면 page 는 이미 N이므로 N+1로 건너뛰지 않고 같은 페이지를 다시 불러온다.
        <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
          {error ? '다시 시도' : '더 보기'}
        </Button>
      )}
    </div>
  );
};

// 요약 카드(진행 중 칩에서만): 계약 중 호실 n / 내 호실 m 칸 막대 + 6개월 안 만료 · 입금일 입력 필요 · 시작 전. 웹 요약과 같은 계산.
const ContractSummaryCard = ({ hookOptions, upcomingCount }) => {
  const active = useGetContractList({ ...CONTRACT_FILTERS[0].query, size: SUMMARY_SIZE }, hookOptions).data;
  const total = useGetPropertyList({ relation: 'OWNER', size: 1 }, hookOptions).data?.meta.total;
  if (!active || total == null) return <PageSkeleton variant="text" rows={3} className="rounded-panel bg-surface px-4 py-3.5" />;
  const today = getTodayKST();
  const items = active.items;
  const leasedCount = new Set(items.map((contract) => contract.property.id)).size;
  const soonCount = items.filter((contract) => daysBetween(today, contract.endDate) <= SOON_DAYS).length;
  const needPayDay = items.filter((contract) => contract.leaseType === 'MONTHLY' && contract.rentPaymentDay == null).length;
  const cells = Math.min(Math.max(total, leasedCount), MAX_CELLS);

  return (
    <section aria-label="계약 요약" className="rounded-panel bg-surface px-4 py-3.5">
      <div className="flex items-baseline gap-2">
        <h2 className="mr-auto text-section font-bold text-ink">계약 중</h2>
        <strong className="font-num text-kpi font-extrabold tabular-nums text-accent">{leasedCount}</strong>
        <em className="font-num text-body not-italic tabular-nums text-ink-3">/ {total}곳</em>
      </div>
      {cells > 0 && (
        <div className="mt-2 flex gap-1" aria-hidden="true">
          {Array.from({ length: cells }, (_, index) => (
            <i key={index} className={`h-2 flex-1 rounded-full ${index < Math.min(leasedCount, cells) ? 'bg-accent' : 'bg-surface-2'}`} />
          ))}
        </div>
      )}
      <dl className="mt-3 grid grid-cols-3 border-t border-line pt-2.5">
        <div className="grid gap-0.5">
          <dt className="text-m-label text-ink-3">6개월 안 만료</dt>
          <dd className={`font-num text-card font-extrabold tabular-nums ${soonCount > 0 ? 'text-warn-ink' : 'text-ink'}`}>{soonCount}</dd>
        </div>
        <div className="grid gap-0.5 border-l border-line pl-2.5">
          <dt className="text-m-label text-ink-3">입금일 입력 필요</dt>
          <dd className={`font-num text-card font-extrabold tabular-nums ${needPayDay > 0 ? 'text-warn-ink' : 'text-ink'}`}>{needPayDay}</dd>
        </div>
        <div className="grid gap-0.5 border-l border-line pl-2.5">
          <dt className="text-m-label text-ink-3">시작 전</dt>
          <dd className="font-num text-card font-extrabold tabular-nums text-ink">{upcomingCount ?? '-'}</dd>
        </div>
      </dl>
    </section>
  );
};

// 임대인 앱 계약 목록(docs/28 시안 A, 웹 /contracts 와 같은 API·필터·정렬).
// 위: 상태 칩(개수) → (진행 중 칩만) 요약 카드 → 계약 카드. 끝남 칩은 금액 없는 한 줄 목록. 카드를 누르면 계약 상세.
export const ContractListPage = ({ onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('home');
  const hookOptions = { onUnauthorized };
  const [filterKey, setFilterKey] = useState(CONTRACT_FILTERS[0].key);
  const filter = CONTRACT_FILTERS.find((item) => item.key === filterKey);
  const counts = [
    useFilterCount(CONTRACT_FILTERS[0], hookOptions),
    useFilterCount(CONTRACT_FILTERS[1], hookOptions),
    useFilterCount(CONTRACT_FILTERS[2], hookOptions),
    useFilterCount(CONTRACT_FILTERS[3], hookOptions),
  ];

  const registerButton = (
    <button
      type="button"
      onClick={() => goTo('contractRegister')}
      className="flex h-9 items-center gap-1 rounded-full bg-surface px-3 text-body font-semibold text-ink"
    >
      <Plus size={15} aria-hidden="true" />
      계약 등록
    </button>
  );

  return (
    <AppTabShell backBar={{ title: '계약', onBack: goBack, action: registerButton }}>
      <div className="flex flex-col gap-3">
        <div role="group" aria-label="계약 상태" className={CHIP_ROW_CLASS}>
          {CONTRACT_FILTERS.map((item, index) => (
            <FilterChip key={item.key} onGround selected={item.key === filterKey} onClick={() => setFilterKey(item.key)}>
              {item.label}
              {counts[index] != null && <b className="ml-1 font-num font-bold tabular-nums">{counts[index]}</b>}
            </FilterChip>
          ))}
        </div>
        {filterKey === CONTRACT_FILTERS[0].key && <ContractSummaryCard hookOptions={hookOptions} upcomingCount={counts[1]} />}
        <p className="mx-1 text-label text-ink-3">종료일 가까운 순</p>
        <ContractRows
          key={filterKey}
          filter={filter}
          onOpen={(contract) => goTo('contractDetail', { contractId: contract.id })}
          onRegister={() => goTo('contractRegister')}
          onUnauthorized={onUnauthorized}
        />
        <p className="mx-1 text-label text-ink-3">{CONTRACT_LEGAL_NOTICE}.</p>
      </div>
    </AppTabShell>
  );
};
