import { useNavigate } from 'react-router-dom';
import { BuildingArt, Button, Card, PageSkeleton } from '@butler/ui';
import { getContractList, getTicketList } from '@butler/api-client';
import { ChevronRight, FileText, Plus } from 'lucide-react';
import { ContractStatusText } from '../../shared/ContractStatusText';
import { formatDday, formatDotDate, formatMonthDay, formatPeriod, getTenantEndedNotice, getTodayKST, isEndedByOwnership } from '../../shared/contractFormat';
import { TicketRow } from '../components/TicketRow/TicketRow';
import { useLoad } from '../hooks/useLoad';
import { contractPath, TICKET_NEW_PATH, ticketPath } from '../routes';
import { formatHomeDate, getElapsedPercent, getEndedOn, getHeroHeadline, getNextRentDays, isEndedContract, sortTenantContracts } from '../utils/home';
import { toRequestableHomes } from '../utils/tickets';

// 임차인에게 보이는 계약은 서버가 정한다(연결된 계약만). 한 사람이 가진 계약은 몇 건뿐이라 한 번에 받는다.
const LIST_PARAMS = { sort: 'endDate:asc', size: 50 };
// 홈에는 진행 중(접수·처리 중) 요청만 최근 순으로 몇 줄 보인다. 개수는 서버 total 로 센다.
const TICKET_PARAMS = { status: 'OPEN,IN_PROGRESS', size: 5, sort: 'createdAt:desc' };

// 초록 요약 카드(design.md §7-1 앱): 날짜 → 큰 줄 → 구분선 아래 칸 셋(내 집 · 진행 중 수리 · 다음 월세).
const HeroCard = ({ today, user, headline, homeCount, ticketCount, nextRent }) => (
  <section aria-label="내 계약 요약" className="rounded-panel bg-hero px-5 pb-3 pt-4 text-white">
    <p className="font-num text-m-label tabular-nums text-hero-sub">
      {formatHomeDate(today)} · {user.name} 님
    </p>
    <h1 className="mt-1 text-page-sm font-extrabold tracking-hero">{headline ?? `${user.name} 님, 안녕하세요`}</h1>
    <dl className="mt-3 grid grid-cols-3 border-t border-white/20 pt-3">
      {[
        ['내 집', homeCount == null ? '—' : `${homeCount}곳`],
        ['진행 중 수리', ticketCount == null ? '—' : `${ticketCount}건`],
        ['다음 월세', nextRent ?? '—'],
      ].map(([label, value], index) => (
        <div key={label} className={`grid gap-0.5 ${index > 0 ? 'border-l border-white/20 pl-3' : ''}`}>
          <dt className="text-m-chip text-hero-sub">{label}</dt>
          <dd className="font-num text-section font-extrabold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  </section>
);

const BuildingTile = ({ index }) => (
  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-ground">
    <BuildingArt index={index} size={32} />
  </span>
);

// 끝난 계약은 흐린 한 줄 카드로 맨 아래. 누르면 계약서 화면.
// 해지·만료는 끝난 날(해지일·종료일)을, 소유 관계가 끝난 계약은 끝난 사유를 상태 옆에 붙인다.
const EndedContractCard = ({ contract, index, onOpen }) => {
  const endedNotice = isEndedByOwnership(contract) ? getTenantEndedNotice(contract.endReason) : null;
  const endedOn = getEndedOn(contract);
  return (
    <section aria-label={contract.property?.displayName} className="rounded-panel bg-surface px-4 py-3 opacity-75">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 text-left">
        <BuildingTile index={index} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-m-card font-bold text-ink">{contract.property?.displayName}</span>
          <span className="block text-m-label text-ink-3">
            <ContractStatusText contract={contract} className="text-m-label" />
            {endedOn && (
              <>
                {' · '}
                <span className="font-num tabular-nums">{formatDotDate(endedOn)}</span>
              </>
            )}
            {endedNotice && (
              <>
                {' · '}
                <span>{endedNotice}</span>
              </>
            )}
          </span>
        </span>
        <ChevronRight size={16} strokeWidth={1.8} className="shrink-0 text-slot" aria-hidden="true" />
      </button>
    </section>
  );
};

const ContractCard = ({ contract, index, onOpen }) => {
  const rentDays = getNextRentDays(contract);
  const showBar = contract.status === 'ACTIVE' || contract.status === 'EXPIRING_SOON';
  return (
    <section aria-label={contract.property?.displayName} className="rounded-panel bg-surface px-4 py-3">
      <div className="flex items-center gap-3 py-1">
        <BuildingTile index={index} />
        <div className="min-w-0">
          <p className="truncate text-m-card font-bold text-ink">{contract.property?.displayName}</p>
          <p className="text-m-label text-ink-3">
            <ContractStatusText contract={contract} className="text-m-label" /> ·{' '}
            <span className="font-num tabular-nums">{formatPeriod(contract.startDate, contract.endDate)}</span>
          </p>
        </div>
      </div>
      {showBar && (
        <div aria-hidden="true" className="my-2 h-1 overflow-hidden rounded-full bg-surface-2">
          <i className={`block h-full ${contract.status === 'EXPIRING_SOON' ? 'bg-warn' : 'bg-slot'}`} style={{ width: `${getElapsedPercent(contract)}%` }} />
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 pb-1 pt-2">
        <dt className="text-m-chip text-ink-3">다음 월세</dt>
        <dt className="text-m-chip text-ink-3">임대인</dt>
        <dd className="font-num text-card-sm font-bold tabular-nums text-ink">
          {contract.nextRentPaymentDate ? (
            <>
              {formatMonthDay(contract.nextRentPaymentDate)} <span className="text-m-label font-semibold text-ink-3">{formatDday(rentDays)}</span>
            </>
          ) : (
            '—'
          )}
        </dd>
        <dd className="text-card-sm font-bold text-ink">{contract.landlord?.name ?? '—'}</dd>
      </dl>
      <button type="button" onClick={onOpen} className="mt-2 flex w-full items-center gap-2.5 border-t border-line pb-1 pt-3 text-left text-card-sm font-semibold text-ink">
        <FileText size={18} strokeWidth={1.8} aria-hidden="true" />
        계약서 보기
        <ChevronRight size={16} strokeWidth={1.8} className="ml-auto text-slot" aria-hidden="true" />
      </button>
    </section>
  );
};

// 수리 요청 카드: 제목 + 오른쪽 회색 알약 [+ 요청하기](요청할 집이 없으면 숨김), 진행 중 요청 줄(없으면 한 줄 안내).
const TicketCard = ({ tickets, canRequest, onRequest, onOpenTicket }) => (
  <section aria-label="수리 요청" className="rounded-panel bg-surface px-4 py-3">
    <div className="flex min-h-11 items-center justify-between gap-2">
      <h2 className="text-section font-bold text-ink">수리 요청</h2>
      {canRequest && (
        <button type="button" onClick={onRequest} className="flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-surface-2 px-3.5 text-label font-semibold text-ink">
          <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
          요청하기
        </button>
      )}
    </div>
    {tickets.isLoading && <PageSkeleton variant="list" rows={1} className="pb-2" />}
    {tickets.error && (
      <p role="alert" className="pb-2 text-body text-crit-ink">
        {tickets.error.message}
      </p>
    )}
    {tickets.data && tickets.data.length === 0 && <p className="pb-2 text-body text-ink-3">진행 중인 수리 요청이 없어요</p>}
    {tickets.data && tickets.data.length > 0 && (
      <ul>
        {tickets.data.map((ticket) => (
          <TicketRow key={ticket.id} ticket={ticket} onOpen={() => onOpenTicket(ticket.id)} />
        ))}
      </ul>
    )}
  </section>
);

// 임차인 홈(docs/25 시안): 초록 요약 카드 · 내 계약 카드(끝난 계약은 맨 아래 한 줄) · 수리 요청 카드.
export const HomePage = ({ user, onUnauthorized }) => {
  const navigate = useNavigate();
  const contracts = useLoad('tenant-contracts', () => getContractList(LIST_PARAMS).then((body) => body.data ?? []), { onUnauthorized });
  const tickets = useLoad(
    'tenant-home-tickets',
    () => getTicketList(TICKET_PARAMS).then((body) => ({ items: body.data ?? [], total: body.meta?.total ?? body.data?.length ?? 0 })),
    { onUnauthorized },
  );
  const list = sortTenantContracts(contracts.data ?? []);
  const current = list.filter((contract) => !isEndedContract(contract));
  const ended = list.filter(isEndedContract);
  // 요청할 집(시작 전·진행 중이고 소유 관계가 살아 있는 계약)이 없으면 [+ 요청하기]를 숨긴다(#295, 전에는 보내면 404).
  const canRequest = toRequestableHomes(list).length > 0;
  const today = getTodayKST();
  const nextRentDate = current.map((contract) => contract.nextRentPaymentDate).filter(Boolean).sort()[0];
  const hasTickets = (tickets.data?.total ?? 0) > 0;
  // 요청할 수도, 보낸 요청도 없으면 카드를 그리지 않는다. 불러오는 중·오류는 보여 준다.
  const showTicketCard = canRequest || hasTickets || tickets.isLoading || tickets.error;

  return (
    <div className="space-y-3">
      <HeroCard
        today={today}
        user={user}
        headline={getHeroHeadline(current[0], today)}
        homeCount={contracts.data ? new Set(current.map((contract) => contract.property?.id ?? contract.id)).size : null}
        ticketCount={tickets.data ? tickets.data.total : null}
        nextRent={nextRentDate ? formatMonthDay(nextRentDate) : null}
      />

      {contracts.isLoading && <PageSkeleton variant="list" rows={2} />}
      {contracts.error && (
        <Card tone="app">
          <p role="alert" className="text-body text-crit-ink">
            {contracts.error.message}
          </p>
          <Button variant="secondary" size="h44" className="mt-3 w-full" onClick={contracts.refetch}>
            다시 불러오기
          </Button>
        </Card>
      )}
      {!contracts.isLoading && !contracts.error && list.length === 0 && (
        <Card tone="app">
          <p className="text-m-card font-semibold text-ink">아직 연결된 계약이 없어요</p>
          <p className="mt-1 text-body text-ink-2">임대인이 보낸 초대 링크를 열면 계약이 여기에 추가돼요.</p>
        </Card>
      )}
      {current.map((contract, index) => (
        <ContractCard key={contract.id} contract={contract} index={index} onOpen={() => navigate(contractPath(contract.id))} />
      ))}

      {showTicketCard && (
        <TicketCard
          tickets={{ ...tickets, data: tickets.data?.items }}
          canRequest={canRequest}
          onRequest={() => navigate(TICKET_NEW_PATH)}
          onOpenTicket={(ticketId) => navigate(ticketPath(ticketId))}
        />
      )}

      {ended.map((contract, index) => (
        <EndedContractCard key={contract.id} contract={contract} index={current.length + index} onOpen={() => navigate(contractPath(contract.id))} />
      ))}
    </div>
  );
};
