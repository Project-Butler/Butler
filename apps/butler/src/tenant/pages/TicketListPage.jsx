import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, PageSkeleton } from '@butler/ui';
import { getContractList, getTicketList } from '@butler/api-client';
import { Plus } from 'lucide-react';
import { TICKET_TABS } from '../../shared/ticketLabels';
import { TicketRow, toMonthDay } from '../components/TicketRow/TicketRow';
import { useLoad } from '../hooks/useLoad';
import { TICKET_NEW_PATH, ticketPath } from '../routes';
import { toRequestableHomes } from '../utils/tickets';

// 한 사람의 계약·요청은 몇 건뿐이라 한 번에 받는다(서버 최대 100).
const CONTRACT_PARAMS = { sort: 'endDate:asc', size: 50 };
const LIST_SIZE = 100;

// 받은 순서(최근 요청 순)를 지키며 보낸 달마다 묶는다.
const groupByMonth = (tickets) =>
  tickets.reduce((groups, ticket) => {
    const { month } = toMonthDay(ticket.createdAt);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(ticket);
    else groups.push({ month, items: [ticket] });
    return groups;
  }, []);

// 임차인 수리 요청 탭(docs/24 시안 A-목록): 진행 중 / 완료(취소 포함) 칩과 개수, 흰 카드 하나에 보낸 달마다 묶은 요청 줄.
// 상단 오른쪽 회색 알약 [+ 요청하기](design.md §7-7). 요청할 수 있는 집(시작 전·진행 중 계약)이 없으면 알약 대신 안내를 보여 준다(이미 보낸 요청은 그대로 보인다).
export const TicketListPage = ({ onUnauthorized }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TICKET_TABS.find((item) => item.key === searchParams.get('tab')) ?? TICKET_TABS[0];

  const contracts = useLoad('tenant-contracts', () => getContractList(CONTRACT_PARAMS).then((body) => body.data ?? []), { onUnauthorized });
  const counts = useLoad(
    'tenant-ticket-counts',
    () => Promise.all(TICKET_TABS.map((item) => getTicketList({ status: item.status, size: 1 }).then((body) => body.meta?.total ?? 0))),
    { onUnauthorized },
  );
  const tickets = useLoad(
    `tenant-tickets:${tab.key}`,
    () => getTicketList({ status: tab.status, size: LIST_SIZE, sort: 'createdAt:desc' }).then((body) => body.data ?? []),
    { onUnauthorized },
  );

  const homes = toRequestableHomes(contracts.data ?? []);
  const canRequest = homes.length > 0;
  const totalCount = counts.data ? counts.data[0] + counts.data[1] : null;
  const showList = canRequest || totalCount > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h1 className="pl-1 text-m-h1 font-bold text-ink">수리 요청</h1>
        {canRequest && (
          <button
            type="button"
            onClick={() => navigate(TICKET_NEW_PATH)}
            className="flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-surface px-3.5 text-label font-semibold text-ink"
          >
            <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
            요청하기
          </button>
        )}
      </div>

      {contracts.data && !canRequest && (
        <section className="rounded-panel bg-surface p-4">
          <p className="text-m-card font-semibold text-ink">수리 요청을 보낼 집이 없어요</p>
          <p className="mt-1 text-body text-ink-2">시작 전이거나 진행 중인 계약이 연결돼야 요청할 수 있어요. 임대인이 보낸 초대 링크를 열면 계약이 추가돼요.</p>
        </section>
      )}

      {showList && (
        <div role="tablist" aria-label="요청 상태" className="flex gap-1.5">
          {TICKET_TABS.map((item, index) => {
            const selected = item.key === tab.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setSearchParams(index === 0 ? {} : { tab: item.key }, { replace: true })}
                className={`min-h-9 rounded-full px-3 text-m-label font-medium ${selected ? 'bg-accent text-white' : 'bg-surface text-ink-2'}`}
              >
                {item.label}
                {counts.data && <b className="ml-1 font-num font-bold tabular-nums">{counts.data[index]}</b>}
              </button>
            );
          })}
        </div>
      )}

      {tickets.isLoading && <PageSkeleton variant="list" rows={3} className="rounded-panel bg-surface px-4 py-3" />}
      {tickets.error && (
        <section className="rounded-panel bg-surface p-4">
          <p role="alert" className="text-body text-crit-ink">
            {tickets.error.message}
          </p>
          <Button variant="secondary" size="h44" className="mt-3 w-full" onClick={tickets.refetch}>
            다시 불러오기
          </Button>
        </section>
      )}
      {/* 탭을 바꾸는 동안에는 앞 탭 목록을 보이지 않는다(useLoad 는 새 값을 받기 전까지 앞 값을 들고 있다). */}
      {!tickets.isLoading && tickets.data && tickets.data.length === 0 && showList && (
        <p className="rounded-panel bg-surface py-10 text-center text-body text-ink-3">{tab.key === 'active' ? '진행 중인 요청이 없어요' : '완료된 요청이 없어요'}</p>
      )}
      {!tickets.isLoading && tickets.data && tickets.data.length > 0 && (
        <>
          <div className="rounded-panel bg-surface px-4 py-3">
            {groupByMonth(tickets.data).map((group) => (
              <section key={group.month} aria-label={group.month}>
                <h2 className="pb-0.5 pt-1.5 font-num text-body font-semibold tabular-nums text-ink-2">{group.month}</h2>
                <ul>
                  {group.items.map((ticket) => (
                    <TicketRow key={ticket.id} ticket={ticket} onOpen={() => navigate(ticketPath(ticket.id))} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {tab.key === 'active' && <p className="mx-1 text-m-sub text-ink-3">임대인이 확인하면 상태가 바뀌어요.</p>}
        </>
      )}
    </div>
  );
};
