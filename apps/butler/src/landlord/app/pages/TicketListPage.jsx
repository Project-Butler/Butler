import { useState } from 'react';
import { ChevronRight, Plus } from 'lucide-react';
import { Button, PageSkeleton, TicketPictogram } from '@butler/ui';
import { TICKET_TABS } from '../../../shared/ticketLabels';
import { TicketStatusText } from '../../../shared/TicketStatusText';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetTicketList } from '../../web/hooks/useGetTicketList';
import { formatTicketDateTime } from '../../web/utils/ticketView';
import { formatUnitLabel } from '../../web/utils/unitAddress';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { useGoBack, useGoTo } from '../utils/navigation';
import { getTicketCategoryLabel } from '../../../shared/ticketLabels';

const PAGE_SIZE = 20;

// 'YYYY-MM-DD HH:mm' → { month: '2026년 11월', day: '11.24' }
const toMonthDay = (isoString) => {
  const text = formatTicketDateTime(isoString) ?? '';
  return { month: `${text.slice(0, 4)}년 ${Number(text.slice(5, 7))}월`, day: text.slice(5, 10).replace('-', '.') };
};

// 받은 순서(최근 요청 순)를 지키며 접수 달마다 묶는다.
const groupByMonth = (tickets) =>
  tickets.reduce((groups, ticket) => {
    const { month } = toMonthDay(ticket.createdAt);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(ticket);
    else groups.push({ month, items: [ticket] });
    return groups;
  }, []);

// 요청 한 줄(design.md §7-3 앱 줄): 그림 · 제목 / ● 상태 · 분류 · 호실 · 접수일 · 꺾쇠. 버튼은 상세 하단에 있다(docs/24 R2).
const TicketRow = ({ ticket, onOpen }) => (
  <li>
    <button type="button" onClick={onOpen} className="grid w-full grid-cols-[40px_minmax(0,1fr)_16px] items-center gap-3 py-2 text-left">
      <TicketPictogram category={ticket.category} done={ticket.status === 'DONE'} />
      <span className="min-w-0">
        <span className="block truncate text-card-sm font-medium text-ink">{ticket.title}</span>
        <span className="flex min-w-0 items-center gap-1 text-m-label text-ink-3">
          <TicketStatusText status={ticket.status} size="sm" />
          <span className="truncate font-num tabular-nums">
            · {getTicketCategoryLabel(ticket.category)} · {formatUnitLabel(ticket.property.buildingNo, ticket.property.unitNo)} · {toMonthDay(ticket.createdAt).day} 접수
          </span>
        </span>
      </span>
      <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
    </button>
  </li>
);

// 한 탭(상태 묶음)의 목록: 흰 카드 하나에 접수 달마다 묶음(A-목록). 탭·호실이 바뀌면 key 로 새로 시작해 page 가 1로 돌아간다.
const TicketListSection = ({ propertyId, tab, onUnauthorized }) => {
  const goTo = useGoTo();
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetTicketList({ propertyId, status: tab.status, page, size: PAGE_SIZE }, { onUnauthorized });

  if (error && !data) return <NoticeBox>{error.message}</NoticeBox>;
  if (!data) return <PageSkeleton variant="list" rows={4} className="rounded-panel bg-surface px-4 py-3" />;
  if (data.items.length === 0) {
    return <p className="rounded-panel bg-surface py-10 text-center text-body text-ink-3">{tab.key === 'active' ? '진행 중인 요청이 없어요' : '완료된 요청이 없어요'}</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-panel bg-surface px-4 py-3">
        {groupByMonth(data.items).map((group) => (
          <section key={group.month} aria-label={group.month}>
            <h2 className="pb-0.5 pt-1.5 font-num text-body font-semibold tabular-nums text-ink-2">{group.month}</h2>
            <ul>
              {group.items.map((ticket) => (
                <TicketRow key={ticket.id} ticket={ticket} onOpen={() => goTo('ticketDetail', { ticketId: ticket.id })} />
              ))}
            </ul>
          </section>
        ))}
      </div>
      {error && <NoticeBox>{error.message}</NoticeBox>}
      {data.meta.hasNext && (
        <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
          {error ? '다시 시도' : '더 보기'}
        </Button>
      )}
    </div>
  );
};

// 다른 탭의 건수만 센다(size 1).
const useTabCount = (propertyId, tab, onUnauthorized) => {
  const { data } = useGetTicketList({ propertyId, status: tab.status, size: 1 }, { onUnauthorized });
  return data?.meta.total ?? null;
};

// 임대인 앱 수리·점검(docs/24 시안 A-목록). 진행 중(접수·처리 중) / 완료(완료·취소)는 칩 모양 탭, 목록은 흰 카드 하나.
// 대화하기·처리 시작·완료 처리는 요청 상세 하단 고정 버튼에서 한다. propertyId 가 있으면 그 호실 요청만(부동산 상세 ⋯ 메뉴에서).
export const TicketListPage = ({ propertyId, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('buildingList');
  const [tabKey, setTabKey] = useState(TICKET_TABS[0].key);
  const tab = TICKET_TABS.find((item) => item.key === tabKey);

  const counts = {
    active: useTabCount(propertyId, TICKET_TABS[0], onUnauthorized),
    closed: useTabCount(propertyId, TICKET_TABS[1], onUnauthorized),
  };

  // 상단 오른쪽 회색 알약 [+ 등록](design.md §7-7).
  const addButton = (
    <button
      type="button"
      aria-label="수리·점검 요청 등록"
      onClick={() => goTo('ticketRegister', { propertyId })}
      className="flex min-h-11 items-center gap-1 rounded-full bg-surface px-3.5 text-label font-semibold text-ink"
    >
      <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
      등록
    </button>
  );

  return (
    <AppTabShell backBar={{ title: '수리·점검', onBack: goBack, action: addButton }}>
      <div className="flex flex-col gap-3">
        <div role="tablist" aria-label="요청 상태" className="flex gap-1.5">
          {TICKET_TABS.map((item) => {
            const selected = item.key === tabKey;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                id={`tickets-tab-${item.key}`}
                aria-selected={selected}
                aria-controls="tickets-panel"
                onClick={() => setTabKey(item.key)}
                className={`min-h-9 rounded-full px-3 text-m-label font-medium ${selected ? 'bg-accent text-white' : 'bg-surface text-ink-2'}`}
              >
                {item.label}
                {counts[item.key] != null && <b className="ml-1 font-num font-bold tabular-nums">{counts[item.key]}</b>}
              </button>
            );
          })}
        </div>
        <div role="tabpanel" id="tickets-panel" aria-labelledby={`tickets-tab-${tabKey}`}>
          <TicketListSection key={`${propertyId}-${tabKey}`} propertyId={propertyId} tab={tab} onUnauthorized={onUnauthorized} />
        </div>
      </div>
    </AppTabShell>
  );
};
