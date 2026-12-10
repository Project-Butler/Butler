import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { BuildingArt, Button, Card, PageSkeleton, TicketPictogram } from '@butler/ui';
import { ChevronRight } from 'lucide-react';
import { getTicketCategoryLabel } from '../../../shared/ticketLabels';
import { formatSlashDate, formatHomeDate, formatMonthDay, NoticeProgress, RentChart } from '../../web/components/HomeBoard/HomeBoard';
import { useGetContractList } from '../../web/hooks/useGetContractList';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { useGetTicketList } from '../../web/hooks/useGetTicketList';
import { buildLocation } from '../../web/routes';
import { CONTRACT_FILTERS, formatManwon, getTodayKST } from '../../web/utils/contract';
import { formatDateKST } from '../../web/utils/format';
import { toHomeBoard } from '../../web/utils/homeBoard';

// 웹 홈과 같은 크기로 받는다(목록 API 최대 100건). 넘으면 앞 100건으로 센다(서버 집계는 후속).
const LIST_SIZE = 100;
// 수리·점검 카드에 보여 줄 줄 수(나머지는 [확인 필요 N >] → 수리·점검 목록)
const TICKET_ROWS = 4;

// 카드 머리: 제목 왼쪽, 보조 글·꺾쇠 오른쪽(onClick 을 주면 오른쪽이 버튼, actionLabel 은 그 버튼의 스크린리더 이름).
const CardHead = ({ title, aside, onClick, actionLabel }) => (
  <div className="flex items-center justify-between gap-2 pb-1">
    <h2 className="text-section font-bold text-ink">{title}</h2>
    {aside &&
      (onClick ? (
        <button type="button" onClick={onClick} aria-label={actionLabel} className="flex min-h-11 items-center font-num text-body tabular-nums text-ink-3">
          {aside}
          <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
        </button>
      ) : (
        <span className="min-w-0 truncate text-body text-ink-3">{aside}</span>
      ))}
  </div>
);

// 초록 카드: 날짜 → 오늘 확인할 일 N건 → 단지 4칸(건물 그림 · 단지 이름 · 할 일 수) → 진행 중 계약 줄.
const HeroCard = ({ today, board, contractCount, onOpenContracts }) => (
  <section aria-label="오늘 확인할 일" className="rounded-panel bg-hero px-5 pb-3 pt-4 text-white">
    <p className="text-m-label text-hero-sub">{formatHomeDate(today)}</p>
    <h1 className="mt-1 text-page-sm font-extrabold tracking-hero">
      오늘 확인할 일 {board.taskCount == null ? '-' : `${board.taskCount}건`}
    </h1>
    {board.complexes.length > 0 && (
      <ul className="mt-3 grid grid-cols-4 gap-1 border-t border-white/20 pt-3">
        {board.complexes.map((complex) => (
          <li key={complex.id} className="flex min-w-0 items-center gap-1.5">
            <BuildingArt index={complex.index} size={28} />
            <p className="flex min-w-0 flex-col leading-tight">
              <small className="truncate text-m-chip text-hero-sub">{complex.name}</small>
              <b className={`font-num text-section font-extrabold tabular-nums ${complex.count === 0 ? 'text-white/45' : 'text-white'}`}>
                {complex.count}건
              </b>
            </p>
          </li>
        ))}
      </ul>
    )}
    <button
      type="button"
      aria-label={`진행 중 계약 ${contractCount ?? '-'}건 보기`}
      onClick={onOpenContracts}
      className="mt-3 flex min-h-11 w-full items-center justify-between border-t border-white/20 pt-1 text-left text-body text-hero-sub"
    >
      <span>
        진행 중 계약 <b className="font-num font-extrabold tabular-nums text-white">{contractCount == null ? '-' : `${contractCount}건`}</b>
      </span>
      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" />
    </button>
  </section>
);

const TicketCard = ({ board, ticketList, goTo }) => (
  <Card tone="app">
    <CardHead title="수리·점검" aside={ticketList.data ? `확인 필요 ${board.tickets.length}` : null} onClick={() => goTo('tickets')} />
    {ticketList.error && <p className="py-3 text-body text-crit-ink">{ticketList.error.message}</p>}
    {ticketList.data && board.tickets.length === 0 && <p className="py-3 text-body text-ink-3">확인할 수리·점검 요청이 없어요</p>}
    {board.tickets.length > 0 && (
      <ul>
        {board.tickets.slice(0, TICKET_ROWS).map((ticket) => (
          <li key={ticket.id}>
            <button type="button" onClick={() => goTo('ticketDetail', { ticketId: ticket.id })} className="flex w-full items-center gap-3 py-1.5 text-left">
              <TicketPictogram category={ticket.category} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-card-sm font-medium text-ink">{ticket.title}</span>
                <span className="block truncate font-num text-m-label tabular-nums text-ink-3">
                  {getTicketCategoryLabel(ticket.category)} · {ticket.property?.displayName} · {formatSlashDate(formatDateKST(ticket.createdAt))} 접수
                </span>
              </span>
              <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-slot" />
            </button>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

// 갱신 거절 통지: 마감이 가장 가까운 계약 하나. 카드 안에 카드를 두지 않는다(시안 4차).
const NoticeCard = ({ notice, isLoading, error, goTo }) => (
  <Card tone="app">
    <CardHead title="갱신 거절 통지" aside={notice?.contract.property.displayName} />
    {notice ? (
      <>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-body text-ink-2">통지 기간</span>
          <b className="font-num text-card font-extrabold tabular-nums text-accent">{formatMonthDay(notice.safeDeadline)}까지 도달</b>
        </div>
        <NoticeProgress notice={notice} variant="app" />
        <Button size="h44" className="mt-3 w-full" onClick={() => goTo('contractDetail', { contractId: notice.contract.id })}>
          통지 기록하기
        </Button>
      </>
    ) : (
      <>
        {isLoading && !error ? (
          <PageSkeleton variant="text" rows={2} className="py-2" />
        ) : (
          <p className={`py-2 text-body ${error ? 'text-crit-ink' : 'text-ink-3'}`}>{error?.message ?? '지금 챙길 통지가 없어요'}</p>
        )}
      </>
    )}
  </Card>
);

// 머리 오른쪽(건수·합계 ›)을 누르면 계약 목록으로 간다. 웹 홈 월세 카드 [모두 보기] → 계약 목록과 같은 흐름.
const RentCard = ({ rent, today, error, onOpenContracts }) => (
  <Card tone="app">
    <CardHead
      title={`${Number(today.slice(5, 7))}월 월세 입금 예정`}
      aside={rent ? (rent.count > 0 ? `${rent.count}건 · ${formatManwon(rent.total)}` : '0건') : null}
      onClick={onOpenContracts}
      actionLabel="계약 목록 보기"
    />
    {!rent && (error ? <p className="py-2 text-body text-crit-ink">{error.message}</p> : <PageSkeleton variant="text" rows={3} className="py-2" />)}
    {rent && rent.count === 0 && <p className="py-2 text-body text-ink-3">이번 달 월세 입금이 없어요</p>}
    {rent && rent.count > 0 && (
      <>
        <RentChart rent={rent} variant="app" />
        <ul className="mb-1 mt-3 space-y-1">
          {rent.items.map((item) => (
            <li key={item.contract.id} className="grid grid-cols-home-rent items-baseline font-num text-m-sub tabular-nums text-ink-2">
              <b className="font-bold text-ink">{formatSlashDate(item.date)}</b>
              <b className="font-bold text-ink">{formatManwon(item.amount)}</b>
              <span className="truncate font-sans">{item.contract.property.displayName}</span>
            </li>
          ))}
        </ul>
      </>
    )}
  </Card>
);

// 임대인 앱 홈 (docs/design/design.md §6-3, 시안 앱 C안): 초록 요약 → 수리·점검 → 갱신 거절 통지 → 월세.
// 숫자는 웹 홈과 같은 계산(utils/homeBoard)을 쓴다. 시안에 없는 칸(등록 안내 등)은 두지 않는다 — 부동산 등록은 내 자산 탭에서.
// 부동산을 등록하고 오면 history state 의 notice 를 한 번 보여 주고 state 를 바로 비운다(새로고침·뒤로 가기에 다시 안 보임).
export const HomePage = ({ onUnauthorized }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [notice] = useState(() => location.state?.notice ?? null);
  useEffect(() => {
    if (location.state?.notice) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const today = getTodayKST();
  const contracts = useGetContractList(
    { status: 'UPCOMING,ACTIVE,EXPIRING_SOON', sort: 'endDate:asc', size: LIST_SIZE, activeOwnership: 'true' },
    { onUnauthorized },
  );
  // 초록 카드 맨 아래 줄: 진행 중 계약 수(계약 목록 칩과 같은 조건, 1건만 받아 meta.total)
  const activeCount = useGetContractList({ ...CONTRACT_FILTERS[0].query, size: 1 }, { onUnauthorized }).data?.meta.total;
  const properties = useGetPropertyList({ relation: 'OWNER', size: LIST_SIZE }, { onUnauthorized });
  const ticketList = useGetTicketList({ status: 'OPEN', size: LIST_SIZE }, { onUnauthorized });
  const board = toHomeBoard({ contracts: contracts.data, properties: properties.data, openTickets: ticketList.data?.items ?? [], today });

  const goTo = (key, params) => navigate(buildLocation(key, params));

  return (
    <div className="flex flex-col gap-3">
      {notice && (
        <p role="status" className="rounded-input bg-accent-soft px-4 py-3 text-body font-medium text-accent-strong">
          {notice}
        </p>
      )}
      <HeroCard today={today} board={board} contractCount={activeCount} onOpenContracts={() => goTo('contracts')} />
      <TicketCard board={board} ticketList={ticketList} goTo={goTo} />
      <NoticeCard notice={board.notice} isLoading={contracts.isLoading} error={contracts.error} goTo={goTo} />
      <RentCard rent={board.rent} today={today} error={contracts.error} onOpenContracts={() => goTo('contracts')} />
    </div>
  );
};
