import { BuildingArt, Button, Card, PageSkeleton, TicketPictogram } from '@butler/ui';
import { ChevronRight } from 'lucide-react';
import { formatSlashDate, formatHomeDate, formatMonthDay, NoticeProgress, RentChart } from '../components/HomeBoard/HomeBoard';
import { useGetContractList } from '../hooks/useGetContractList';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import { useGetTicketList } from '../hooks/useGetTicketList';
import { formatManwon, getTodayKST } from '../utils/contract';
import { formatDateKST } from '../utils/format';
import { toHomeBoard } from '../utils/homeBoard';
import { getRequesterLabel } from '../utils/ticketView';

// 임대인 웹 홈 (docs/design/design.md §6-1, 시안 웹 B안 + 월세를 C안처럼 오른쪽 열로).
// 초록 배너(오늘 확인할 일) → 왼쪽: 수리·점검 목록(카드 없이) / 오른쪽: 회색 카드 통지 → 계약 중 → 월세.
// 초기 세팅 안내는 시안에 없어 홈에 두지 않는다(초기 세팅 화면은 /landlord/setup 그대로).
// 1280px 미만에서는 오른쪽 열이 좁아 글이 잘리므로 회색 카드를 목록 아래로 내린다(통지 · 계약 중 두 칸, 월세 한 줄 전체).
// 숫자는 앱 홈과 같은 계산(utils/homeBoard)을 쓴다. 목록 API 최대 크기(100건)로 받아 화면에서 센다(서버 집계는 후속).
const LIST_SIZE = 100;
// 왼쪽 목록에 보여 줄 수리·점검 수(나머지는 [모두 보기] → 유지보수 요청)
const TICKET_ROWS = 5;
// 계약 중 칸 막대는 호실이 이 수 이하일 때만 칸으로 나눈다(넘으면 한 줄 막대).
const SEGMENT_LIMIT = 20;
// 공실 이름은 앞 3곳까지(나머지는 '외 N곳')
const VACANT_NAMES = 3;
// 월세 카드 아래 목록은 입금일이 늦은 것부터(최신순) 이 수만큼. 나머지는 [모두 보기] → 계약 목록.
const RENT_ROWS = 4;

const getHeadline = (taskCount) => (taskCount === 0 ? '오늘 확인할 일이 없어요' : `오늘 확인할 일 ${taskCount}건이 있어요`);

// 초록 배너: 날짜 → 한 줄 → 수치 3개(이름 · 숫자). 오른쪽 아래 건물 4개는 장식이다.
// 수리·점검 수는 목록을 받은 뒤에야 안다(받기 전에 0 으로 보이지 않게 ticketsReady 로 가른다).
const HeroBanner = ({ today, board, ticketsReady }) => {
  const stats = [
    ['수리·점검', ticketsReady ? board.tickets.length : null],
    ['통지 기한', board.noticeCount],
    [`${Number(today.slice(5, 7))}월 월세`, board.rent?.count],
  ];
  return (
    <section aria-label="오늘 확인할 일" className="relative overflow-hidden rounded-panel bg-hero px-7 py-4 text-white">
      <p className="text-label text-hero-sub">{formatHomeDate(today)}</p>
      <h1 className="mb-2 mt-1 text-page font-bold">
        {board.taskCount == null ? (
          <>
            <span aria-hidden="true" className="inline-block h-7 w-72 max-w-full animate-pulse rounded-btn bg-white/20 align-middle motion-reduce:animate-none" />
            <span className="sr-only">오늘 확인할 일을 불러오는 중입니다</span>
          </>
        ) : (
          getHeadline(board.taskCount)
        )}
      </h1>
      <dl className="flex items-baseline">
        {stats.map(([label, value]) => (
          <div key={label} className="flex items-baseline gap-2 border-l border-white/25 px-4 first:border-l-0 first:pl-0">
            <dt className="text-body text-hero-sub">{label}</dt>
            <dd className="font-num text-section font-bold tabular-nums">{value ?? '-'}</dd>
          </div>
        ))}
      </dl>
      <div aria-hidden="true" className="absolute bottom-0 right-9 hidden items-end px-6 xl:flex">
        <span className="absolute inset-x-0 bottom-0 h-2.5 rounded-t-lg bg-white/15" />
        <BuildingArt index={3} size={58} className="relative -mx-1.5" />
        <BuildingArt index={0} size={78} className="relative z-10 -mx-1.5" />
        <BuildingArt index={2} size={78} className="relative -mx-1.5" />
        <BuildingArt index={1} size={66} className="relative -mx-1.5" />
      </div>
    </section>
  );
};

// 섹션 머리 오른쪽 [모두 보기 >]
const AllLink = ({ onClick }) => (
  <button type="button" onClick={onClick} className="ml-auto flex items-center gap-0.5 text-body font-bold text-accent hover:text-accent-strong">
    모두 보기
    <ChevronRight size={16} strokeWidth={2.4} aria-hidden="true" />
  </button>
);

const SectionHead = ({ title, note, action }) => (
  <div className="flex items-baseline gap-2 pb-2">
    <h2 className="text-section font-bold text-ink">{title}</h2>
    {note && <span className="font-num text-body tabular-nums text-ink-3">{note}</span>}
    {action}
  </div>
);

// 왼쪽: 확인 필요 수리·점검 줄(그림 · 제목/설명 · 호실/요청자 · 접수일 · 상태 · 꺾쇠). 줄 전체가 상세로 가는 버튼이다.
const TicketRows = ({ board, ticketList, onNavigate }) => {
  if (ticketList.error) return <p className="py-4 text-body text-crit-ink">{ticketList.error.message}</p>;
  if (!ticketList.data) return <PageSkeleton variant="text" rows={4} label="수리·점검 요청을 불러오는 중입니다" className="py-4" />;
  if (board.tickets.length === 0) return <p className="border-t border-line py-8 text-center text-body text-ink-3">확인할 수리·점검 요청이 없어요</p>;

  return (
    <ul>
      {board.tickets.slice(0, TICKET_ROWS).map((ticket) => (
        <li key={ticket.id} className="border-t border-line">
          <button
            type="button"
            onClick={() => onNavigate('ticketDetail', { ticketId: ticket.id })}
            className="grid w-full grid-cols-home-ticket items-center gap-4 py-3 text-left transition-colors hover:bg-surface-2"
          >
            <TicketPictogram category={ticket.category} />
            <span className="min-w-0">
              <span className="block truncate text-card-sm font-semibold text-ink">{ticket.title}</span>
              <span className="block truncate text-label text-ink-3">{ticket.description}</span>
            </span>
            <span className="min-w-0">
              <span className="block truncate text-body text-ink-2">{ticket.property?.displayName}</span>
              <span className="block truncate text-label text-ink-3">{getRequesterLabel(ticket)}</span>
            </span>
            <span className="text-right font-num text-label tabular-nums text-ink-3">{formatSlashDate(formatDateKST(ticket.createdAt))} 접수</span>
            <span className="flex items-center gap-2 whitespace-nowrap text-label font-semibold text-ink">
              <i aria-hidden="true" className="h-2 w-2 rounded-full bg-warn" />
              확인 필요
            </span>
            <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
          </button>
        </li>
      ))}
    </ul>
  );
};

// 오른쪽 ① 갱신 거절 통지: 마감이 가장 가까운 계약 하나.
const NoticePanel = ({ board, isLoading, error, onNavigate }) => {
  const { notice } = board;
  return (
    <Card tone="panel">
      {notice ? (
        <>
          <p className="truncate text-label text-ink-3">갱신 거절 통지 기한 · {notice.contract.property.displayName}</p>
          <p className="mt-0.5 font-num text-num-lg font-bold tabular-nums text-accent">{formatMonthDay(notice.safeDeadline)}</p>
          <NoticeProgress notice={notice} />
          <Button className="mt-3 h-10 w-full" onClick={() => onNavigate('contractDetail', { contractId: notice.contract.id })}>
            통지 기록하기
          </Button>
        </>
      ) : (
        <>
          <h2 className="text-section font-bold text-ink">갱신 거절 통지</h2>
          {isLoading && !error ? (
            <PageSkeleton variant="text" rows={2} className="mt-2" />
          ) : (
            <p className={`mt-2 text-body ${error ? 'text-crit-ink' : 'text-ink-3'}`}>{error?.message ?? '지금 챙길 통지가 없어요'}</p>
          )}
        </>
      )}
    </Card>
  );
};

const formatVacant = (names) =>
  names.length === 0
    ? '공실 없음'
    : `공실 · ${names.slice(0, VACANT_NAMES).join(', ')}${names.length > VACANT_NAMES ? ` 외 ${names.length - VACANT_NAMES}곳` : ''}`;

// 오른쪽 ② 계약 중: 진행 중 계약이 있는 호실 수 / 내 호실 수
const OccupancyPanel = ({ occupancy, error }) => (
  <Card tone="panel">
    <h2 className="text-section font-bold text-ink">계약 중</h2>
    {occupancy ? (
      <>
        <p className="mt-0.5 font-num text-kpi font-bold tabular-nums text-accent">
          {occupancy.contracted}
          <span className="ml-1 text-card-sm font-medium text-ink-2">/ {occupancy.total}곳</span>
        </p>
        {occupancy.total > 0 && occupancy.total <= SEGMENT_LIMIT ? (
          <div aria-hidden="true" className="mb-2 mt-2.5 flex gap-1.5">
            {Array.from({ length: occupancy.total }, (_, index) => (
              <i
                key={index}
                className={`h-2.5 flex-1 rounded border ${index < occupancy.contracted ? 'border-accent bg-accent' : 'border-dash bg-surface'}`}
              />
            ))}
          </div>
        ) : (
          <div aria-hidden="true" className="mb-2 mt-2.5 h-2.5 overflow-hidden rounded bg-dash">
            <i className="block h-full bg-accent" style={{ width: `${occupancy.total ? (occupancy.contracted / occupancy.total) * 100 : 0}%` }} />
          </div>
        )}
        <p className="truncate text-label text-ink-3">{formatVacant(occupancy.vacant)}</p>
      </>
    ) : (
      <>{error ? <p className="mt-2 text-body text-crit-ink">{error.message}</p> : <PageSkeleton variant="text" rows={3} className="mt-2" />}</>
    )}
  </Card>
);

// 오른쪽 ③ 이번 달 월세 입금 예정: 막대 그래프(이번 달 전부) + 입금일이 늦은 것부터 4건. 나머지는 [모두 보기] → 계약 목록.
const RentPanel = ({ rent, today, error, onNavigate, className = '' }) => (
  <Card tone="panel" className={className}>
    <SectionHead
      title={`${Number(today.slice(5, 7))}월 월세 입금 예정`}
      note={rent && rent.count > 0 ? `${rent.count}건 · ${formatManwon(rent.total)}` : null}
      action={<AllLink onClick={() => onNavigate('contracts')} />}
    />
    {!rent && (error ? <p className="text-body text-crit-ink">{error.message}</p> : <PageSkeleton variant="text" rows={4} />)}
    {rent && rent.count === 0 && <p className="text-body text-ink-3">이번 달 월세 입금이 없어요</p>}
    {rent && rent.count > 0 && (
      <>
        <RentChart rent={rent} />
        <ul className="mt-3 space-y-1">
          {[...rent.items].sort((a, b) => b.date.localeCompare(a.date)).slice(0, RENT_ROWS).map((item) => (
            <li key={item.contract.id} className="flex gap-3 text-label text-ink-2">
              <b className="w-11 shrink-0 font-num font-bold tabular-nums text-ink">{formatSlashDate(item.date)}</b>
              <span className="truncate">{item.contract.property.displayName}</span>
            </li>
          ))}
        </ul>
      </>
    )}
  </Card>
);

export const LandlordDashboard = ({ onNavigate, onUnauthorized }) => {
  const today = getTodayKST();
  // 시작 전·진행 중 계약(소유가 끝난 호실 제외). 통지·월세·계약 중은 진행 중(ACTIVE·EXPIRING_SOON)만 쓴다.
  const contracts = useGetContractList(
    { status: 'UPCOMING,ACTIVE,EXPIRING_SOON', sort: 'endDate:asc', size: LIST_SIZE, activeOwnership: 'true' },
    { onUnauthorized },
  );
  // 지금 소유 중인 호실: 처리할 수 있는 수리 요청 판단 · 공실 · 계약 중 전체 수
  const properties = useGetPropertyList({ relation: 'OWNER', size: LIST_SIZE }, { onUnauthorized });
  // 확인 필요(접수) 수리 요청. 사이드바 개수와 같은 크기(최대 100건)로 받는다.
  const ticketList = useGetTicketList({ status: 'OPEN', size: LIST_SIZE }, { onUnauthorized });
  const board = toHomeBoard({ contracts: contracts.data, properties: properties.data, openTickets: ticketList.data?.items ?? [], today });

  return (
    <div className="space-y-5">
      <HeroBanner today={today} board={board} ticketsReady={Boolean(ticketList.data)} />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-home xl:gap-x-6">
        <section aria-label="수리·점검">
          <SectionHead
            title="수리·점검"
            note={ticketList.data ? `확인 필요 ${board.tickets.length}` : null}
            action={<AllLink onClick={() => onNavigate('tickets')} />}
          />
          <TicketRows board={board} ticketList={ticketList} onNavigate={onNavigate} />
        </section>

        <div className="grid grid-cols-2 items-start gap-4 xl:flex xl:flex-col xl:items-stretch">
          <NoticePanel board={board} isLoading={contracts.isLoading} error={contracts.error} onNavigate={onNavigate} />
          <OccupancyPanel occupancy={board.occupancy} error={contracts.error ?? properties.error} />
          <RentPanel rent={board.rent} today={today} error={contracts.error} onNavigate={onNavigate} className="col-span-2" />
        </div>
      </div>
    </div>
  );
};
