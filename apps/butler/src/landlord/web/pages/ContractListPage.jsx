import { useState } from 'react';
import { ChevronRight, FileText, Plus } from 'lucide-react';
import { BuildingArt, Button, FilterChip, PageSkeleton } from '@butler/ui';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { useGetContractList } from '../hooks/useGetContractList';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import {
  CONTRACT_FILTERS,
  CONTRACT_LEGAL_NOTICE,
  daysBetween,
  formatManwon,
  formatRentPaymentDay,
  getContractDdayBadge,
  getContractStatusBadge,
  getLeaseTypeLabel,
  getTodayKST,
  isContractInProgress,
} from '../utils/contract';

const PAGE_SIZE = 20;
// 요약 카드에 셀 진행 중 계약은 한 번에 받는다(목록 API 최대 크기). 임대인 호실은 평균 2~3, 많아야 5개다.
const SUMMARY_SIZE = 100;
const SOON_DAYS = 180;
const MAX_CELLS = 10;
const ROW_COLUMNS = 'grid-cols-[40px_minmax(0,1fr)_64px_52px_76px_140px_16px]';

// 칩 옆 개수: 필터마다 1건만 받아 meta.total을 읽는다.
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

const STATUS_DOT = { ACTIVE: 'bg-accent', EXPIRING_SOON: 'bg-warn', UPCOMING: 'bg-slot', EXPIRED: 'bg-slot', TERMINATED: 'bg-slot' };

// 종료일 칸: D-day 글자 + 남은 기간 얇은 막대(§7-5, 임박이면 warn). 진행 중이 아니면 날짜만.
const EndCell = ({ contract, today }) => {
  const dday = getContractDdayBadge(contract);
  const isSoon = dday?.tone === 'warning' || dday?.tone === 'danger';
  const inProgress = isContractInProgress(contract.status) && contract.startDate && contract.endDate;
  const elapsed = inProgress
    ? Math.min(100, Math.max(0, (daysBetween(contract.startDate, today) / Math.max(1, daysBetween(contract.startDate, contract.endDate))) * 100))
    : 0;
  return (
    <span className="flex min-w-0 flex-col gap-1.5">
      <span className="truncate whitespace-nowrap font-num text-label tabular-nums text-ink-3">
        {dday && <b className={`font-semibold ${isSoon ? 'text-warn-ink' : 'text-ink-2'}`}>{dday.label} · </b>}
        {contract.endDate.replaceAll('-', '.')}
      </span>
      {inProgress && (
        <span aria-hidden="true" className="block h-1 overflow-hidden rounded-full bg-surface-2">
          <span className={`block h-full ${isSoon ? 'bg-warn' : 'bg-slot'}`} style={{ width: `${elapsed}%` }} />
        </span>
      )}
    </span>
  );
};

// 한 필터의 줄 목록. 필터가 바뀌면 key로 새로 시작해 page가 1로 돌아간다. 정렬은 종료일 오름차순(D-17).
// 줄을 누르면 그 계약의 호실 상세(계약 영역)로 간다. 계약 상세 페이지는 호실 상세로 합쳤다.
const ContractRows = ({ filter, onNavigate, onUnauthorized }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetContractList(
    { ...filter.query, sort: 'endDate:asc', page, size: PAGE_SIZE },
    { onUnauthorized },
  );
  const items = data?.items ?? [];
  const today = getTodayKST();
  const goDetail = (contract) => onNavigate('propertyDetail', { propertyId: contract.property.id, contractId: contract.id });

  if (error && !data) return <NoticeBox>{error.message}</NoticeBox>;
  if (isLoading && !data) return <PageSkeleton variant="list" />;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={FileText}
        title={filter.key === 'all' ? '등록한 계약이 없어요' : `${filter.label} 계약이 없어요`}
        description="계약을 등록하면 금액·기간·입금일을 여기서 한눈에 봐요."
        action={
          filter.key === 'all' && (
            <Button size="h44" onClick={() => onNavigate('contractRegister')}>
              <Plus size={16} className="-ml-0.5 mr-1 inline-block" />
              계약 등록
            </Button>
          )
        }
      />
    );
  }

  const complexIndex = toComplexIndex(items);

  return (
    <>
      <div className={`grid ${ROW_COLUMNS} gap-3 pb-2 text-label text-ink-3`} aria-hidden="true">
        <span />
        <span>호실 · 임차인</span>
        <span className="text-right">보증금</span>
        <span className="text-right">월세</span>
        <span>입금일</span>
        <span>종료일</span>
      </div>
      <ul aria-label="계약">
        {items.map((contract) => {
          const status = getContractStatusBadge(contract);
          const isMonthly = contract.leaseType === 'MONTHLY';
          return (
            <li key={contract.id} className="border-t border-line first:border-t-0">
              <div
                role="link"
                tabIndex={0}
                aria-label={`${contract.property.displayName} 계약`}
                onClick={() => goDetail(contract)}
                onKeyDown={(event) => event.key === 'Enter' && goDetail(contract)}
                className={`-mx-2 grid cursor-pointer ${ROW_COLUMNS} items-center gap-3 rounded-btn px-2 py-3 outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-btn bg-surface-2">
                  <BuildingArt index={complexIndex.get(contract.property.complex?.id ?? contract.property.id)} size={28} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-card-sm font-semibold text-ink">{contract.property.displayName}</span>
                  <span className="flex min-w-0 items-center gap-1 truncate text-label text-ink-3">
                    {contract.tenantName} · {getLeaseTypeLabel(contract.leaseType)} ·
                    <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                      <i aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[contract.status] ?? 'bg-slot'}`} />
                      {status.label}
                    </span>
                  </span>
                </span>
                <span className="text-right font-num text-label font-semibold tabular-nums text-ink">{formatManwon(contract.deposit)}</span>
                <span className="text-right font-num text-label font-semibold tabular-nums text-ink">
                  {isMonthly ? formatManwon(contract.monthlyRent) : '-'}
                </span>
                <span className="text-label">
                  {!isMonthly ? (
                    <span className="text-ink-3">-</span>
                  ) : contract.rentPaymentDay != null ? (
                    <span className="font-num tabular-nums text-ink-2">{formatRentPaymentDay(contract.rentPaymentDay)}</span>
                  ) : (
                    <span className="font-semibold text-warn-ink">입력 필요</span>
                  )}
                </span>
                <EndCell contract={contract} today={today} />
                <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
              </div>
            </li>
          );
        })}
      </ul>
      {error && <NoticeBox className="mt-3">{error.message}</NoticeBox>}
      {data.meta.hasNext && (
        // 다음 페이지 로드가 실패했으면 page는 이미 N이므로 N+1로 건너뛰지 않고 같은 페이지를 다시 불러온다.
        <div className="border-t border-line pt-4 text-center">
          <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
            {error ? '다시 시도' : '더 보기'}
          </Button>
        </div>
      )}
    </>
  );
};

// 오른쪽 회색 요약 카드(docs/25 시안, 추천): 계약 중 호실 n / 내 호실 m 칸 막대 + 6개월 안 만료 · 입금일 입력 필요 · 시작 전.
// 모두 지금 목록 응답으로 센다(새 API 없음).
const ContractSummaryCard = ({ hookOptions, upcomingCount }) => {
  const active = useGetContractList({ ...CONTRACT_FILTERS[0].query, size: SUMMARY_SIZE }, hookOptions).data;
  const total = useGetPropertyList({ relation: 'OWNER', size: 1 }, hookOptions).data?.meta.total;
  if (!active || total == null) return <PageSkeleton variant="text" rows={3} className="rounded-card bg-surface-2 px-6 py-5" />;
  const today = getTodayKST();
  const items = active.items;
  const leasedCount = new Set(items.map((contract) => contract.property.id)).size;
  const soonCount = items.filter((contract) => daysBetween(today, contract.endDate) <= SOON_DAYS).length;
  const needPayDay = items.filter((contract) => contract.leaseType === 'MONTHLY' && contract.rentPaymentDay == null).length;
  const cells = Math.min(Math.max(total, leasedCount), MAX_CELLS);

  return (
    <section aria-label="계약 요약" className="rounded-card bg-surface-2 px-6 py-5">
      <h2 className="text-section font-bold text-ink">계약 중</h2>
      <p className="mt-1.5 font-num text-kpi font-bold tabular-nums text-accent">
        {leasedCount}
        <span className="ml-1.5 text-body font-medium text-ink-3">/ {total}곳</span>
      </p>
      {cells > 0 && (
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {Array.from({ length: cells }, (_, index) => (
            <i key={index} className={`h-2 flex-1 rounded-full ${index < Math.min(leasedCount, cells) ? 'bg-accent' : 'bg-surface'}`} />
          ))}
        </div>
      )}
      <dl className="mt-4 space-y-2 text-label">
        <div className="flex justify-between">
          <dt className="text-ink-2">6개월 안에 끝나는 계약</dt>
          <dd className={`font-num font-bold tabular-nums ${soonCount > 0 ? 'text-warn-ink' : 'text-ink'}`}>{soonCount}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-2">월세 입금일 입력 필요</dt>
          <dd className={`font-num font-bold tabular-nums ${needPayDay > 0 ? 'text-warn-ink' : 'text-ink'}`}>{needPayDay}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-ink-2">시작 전 계약</dt>
          <dd className="font-num font-bold tabular-nums text-ink">{upcomingCount ?? '-'}</dd>
        </div>
      </dl>
    </section>
  );
};

// 계약 목록(S-01, docs/25 시안 W-목록): 상태 칩(개수) 줄 오른쪽 끝 [계약 등록](docs/30 윗줄 규칙) →
// 왼쪽 계약 줄 1.95 : 오른쪽 요약 회색 카드 1.
// 법적 효력 안내는 화면 왼쪽 아래(#426). 오른쪽 아래는 대화 막대·대화 창 자리라 비워 둔다.
export const ContractListPage = ({ onNavigate, onUnauthorized }) => {
  const hookOptions = { onUnauthorized };
  const [filterKey, setFilterKey] = useState(CONTRACT_FILTERS[0].key);
  const filter = CONTRACT_FILTERS.find((item) => item.key === filterKey);
  const counts = [
    useFilterCount(CONTRACT_FILTERS[0], hookOptions),
    useFilterCount(CONTRACT_FILTERS[1], hookOptions),
    useFilterCount(CONTRACT_FILTERS[2], hookOptions),
    useFilterCount(CONTRACT_FILTERS[3], hookOptions),
  ];

  return (
    <div className="contracts-page flex min-h-full w-full flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="계약 상태">
          {CONTRACT_FILTERS.map((item, index) => (
            <FilterChip key={item.key} selected={item.key === filterKey} onClick={() => setFilterKey(item.key)}>
              {item.label}
              {counts[index] != null && <b className="ml-1 font-num font-bold tabular-nums">{counts[index]}</b>}
            </FilterChip>
          ))}
        </div>
        <Button size="h44" className="shrink-0" onClick={() => onNavigate('contractRegister')}>
          <Plus size={16} className="-ml-0.5 mr-1.5 inline-block" aria-hidden="true" />
          계약 등록
        </Button>
      </div>
      <div className="grid grid-cols-home items-start gap-7">
        <section aria-label="계약 목록">
          <ContractRows key={filterKey} filter={filter} onNavigate={onNavigate} onUnauthorized={onUnauthorized} />
          <p className="mt-4 text-label text-ink-3">줄을 누르면 호실 상세의 계약으로 가요.</p>
        </section>
        <aside>
          <ContractSummaryCard hookOptions={hookOptions} upcomingCount={counts[1]} />
        </aside>
      </div>
      <p className="mt-auto self-start pt-5 text-label text-ink-3">{CONTRACT_LEGAL_NOTICE}.</p>
    </div>
  );
};
