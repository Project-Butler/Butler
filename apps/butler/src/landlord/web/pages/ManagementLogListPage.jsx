import { useEffect, useMemo, useState } from 'react';
import { Building2, ChevronDown, History, Image, Lock, Plus, SearchX } from 'lucide-react';
import { Button, PageSkeleton } from '@butler/ui';
import { AllHomesTimeline } from '../components/AllHomesTimeline/AllHomesTimeline';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { HouseLogTimeline } from '../components/HouseLogTimeline/HouseLogTimeline';
import { HouseLogTodo } from '../components/HouseLogTodo/HouseLogTodo';
import { LogFilterCard } from '../components/LogFilterCard/LogFilterCard';
import { LogSearchField, MAX_QUERY_LENGTH } from '../components/LogSearchField/LogSearchField';
import { LogFormModal } from '../components/LogFormModal/LogFormModal';
import { LogInspector } from '../components/LogInspector/LogInspector';
import { LogPictogram } from '../components/LogPictogram/LogPictogram';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { SoldHomeBanner } from '../components/SoldHomeBanner/SoldHomeBanner';
import { useAllHomesTimeline } from '../hooks/useAllHomesTimeline';
import { useGetManagementLogList } from '../hooks/useGetManagementLogList';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import { useGetTicketList } from '../hooks/useGetTicketList';
import { useHouseLogTimeline } from '../hooks/useHouseLogTimeline';
import { formatWon, getTodayKST } from '../utils/contract';
import { buildTodoItems, getHomeRowSummary, groupDotsByDate, isOwnershipVerified, isVerificationLost, toContractDots, toRecordDots } from '../utils/houseLogTimeline';
import { getLogTypeLabel, isFutureLog, TYPE_FILTER_OPTIONS } from '../utils/managementLog';
import { getRoomLabel } from '../../../shared/room';
import { slashDate } from '../../../shared/displayDate';

const PAGE_SIZE = 20;
// 호실 필터는 지금 소유한 호실과 소유가 끝난 호실 전부(목록 API 최대 크기)
const PROPERTY_PICKER_SIZE = 100;
// 검색어는 입력을 멈추고 잠깐 뒤에 보낸다.
export const SEARCH_DELAY_MS = 300;

// 고른 값을 보기 순서대로 쉼표로 잇는다. 아무것도 안 골랐으면 undefined(조건 없음).
const toCommaParam = (options, values) =>
  options
    .filter((option) => values.includes(option.value))
    .map((option) => option.value)
    .join(',') || undefined;

// 검색창 글자 → 보낼 q. 앞뒤 공백을 빼고 1~50자일 때만.
export const toSearchParam = (query) => {
  const trimmed = query.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_QUERY_LENGTH ? trimmed : undefined;
};

// 'YYYY-MM-DD' → { month: '2026년 11월', day: '11.24' }
const toMonthDay = (date) => ({ month: `${date.slice(0, 4)}년 ${Number(date.slice(5, 7))}월`, day: slashDate(date.slice(5, 10)) });

// 받은 순서(최근 날짜 순)를 지키며 달마다 묶는다.
const groupByMonth = (logs) =>
  logs.reduce((groups, log) => {
    const { month } = toMonthDay(log.occurredOn);
    const last = groups[groups.length - 1];
    if (last?.month === month) last.items.push(log);
    else groups.push({ month, items: [log] });
    return groups;
  }, []);

// 기록 한 줄(design.md §7-3 하우스 로그 줄: 꺾쇠 대신 오른쪽 금액). 그림 · 제목/구분·표시·내용 · (전체 호실이면 호실/방, 아니면 방) · 날짜 · 금액.
// 구분 칩·나만 보기·넘어간 이력·예정은 보조 줄 글자로(목록 줄 안에 칩을 늘어놓지 않는다 §7-4).
const LogRow = ({ log, showProperty, isSelected, onSelect }) => {
  const marks = [getLogTypeLabel(log.type), log.isHideOnly ? '넘어간 이력' : null, isFutureLog(log) ? '예정' : null, log.content].filter(Boolean).join(' · ');
  const roomLabel = getRoomLabel(log.room);
  return (
    <li className="border-t border-line">
      <button
        type="button"
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => onSelect(log.id)}
        className={`-mx-2 grid w-[calc(100%+1rem)] items-center gap-4 rounded-btn px-2 py-3 text-left outline-none transition-colors focus-visible:bg-surface-2 ${
          showProperty ? 'grid-cols-log-all' : 'grid-cols-log'
        } ${isSelected ? 'bg-surface-2' : 'hover:bg-surface-2'}`}
      >
        <LogPictogram type={log.type} />
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-card-sm font-semibold text-ink">{log.title}</span>
            {log.attachments?.length > 0 && (
              <span className="flex shrink-0 items-center gap-0.5 font-num text-label tabular-nums text-ink-3">
                <Image size={13} aria-label="사진" />
                {log.attachments.length}
              </span>
            )}
          </span>
          <span className="flex min-w-0 items-center gap-1.5 text-label text-ink-3">
            {log.scope === 'PRIVATE' && (
              <span className="flex shrink-0 items-center gap-0.5 font-semibold">
                <Lock size={12} aria-hidden="true" />
                나만 보기 ·
              </span>
            )}
            <span className="truncate">{marks}</span>
          </span>
        </span>
        {showProperty ? (
          <span className="min-w-0">
            <span className="block truncate text-body text-ink-2" title={log.property.displayName}>
              {log.property.displayName}
            </span>
            <span className="block truncate text-label text-ink-3">{roomLabel ?? '방 없음'}</span>
          </span>
        ) : (
          <span className="truncate text-label text-ink-3">{roomLabel ?? '-'}</span>
        )}
        <span className="text-right font-num text-label tabular-nums text-ink-3">{toMonthDay(log.occurredOn).day}</span>
        <span className="text-right font-num text-body font-semibold tabular-nums text-ink">{formatWon(log.cost) ?? ''}</span>
      </button>
    </li>
  );
};

// 한 필터 조합의 기록 목록(월별 묶음). 필터가 바뀌면 key로 새로 시작해 page가 1로 돌아간다. 건수는 머리로 올린다(onTotal).
// showProperty: '전체 호실'일 때만 호실 칸.
const ManagementLogTable = ({ propertyId, type, q, showProperty, selectedId, onSelect, onTotal, onUnauthorized }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetManagementLogList({ propertyId, type, q, page, size: PAGE_SIZE }, { onUnauthorized });
  const items = data?.items ?? [];
  const total = data?.meta.total;

  useEffect(() => {
    onTotal(total);
  }, [total, onTotal]);

  if (error && !data) return <NoticeBox className="mt-2">{error.message}</NoticeBox>;
  if (isLoading && !data) return <PageSkeleton variant="list" />;
  if (items.length === 0) {
    // 호실만 고른 것은 조건이 아니다(그 집에 기록이 아직 없는 것). 초기화 버튼은 두지 않는다(U-05).
    const hasFilter = Boolean(type || q);
    return hasFilter ? (
      <EmptyState icon={SearchX} title="조건에 맞는 기록이 없어요" description="검색어나 유형을 바꿔 보세요." />
    ) : (
      <EmptyState icon={History} title="아직 하우스 로그가 없어요" description="수리·점검·메모를 남기면 날짜 순서로 여기에 모여요." />
    );
  }

  return (
    <>
      {groupByMonth(items).map((group) => (
        <section key={group.month} aria-label={group.month}>
          <h3 className="pb-1.5 pt-4 font-num text-body font-semibold tabular-nums text-ink-2">{group.month}</h3>
          <ul>
            {group.items.map((log) => (
              <LogRow key={log.id} log={log} showProperty={showProperty} isSelected={log.id === selectedId} onSelect={onSelect} />
            ))}
          </ul>
        </section>
      ))}
      {error && <NoticeBox className="mt-2">{error.message}</NoticeBox>}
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

const TimelinePlaceholder = ({ error }) => (
  <section className="rounded-card bg-surface-2 p-6" aria-label="계약 타임라인">
    {error ? (
      <NoticeBox>{error.message}</NoticeBox>
    ) : (
      <PageSkeleton variant="text" rows={5} className="py-3" />
    )}
  </section>
);

// 한 호실: (소유가 끝났으면 안내 띠) → 계약 타임라인 → 앞으로 할 일(H-22). 유형·방 거르기는 기록 점만 줄인다.
// 계약·통지 쪽 일은 호실 상세 계약 칸으로 보낸다(H-23·H-38).
// 축 위에서 이만큼(%) 안에 있는 점은 한 묶음으로(점 16px이 겹치지 않게, B1).
const DOT_GROUP_GAP_PERCENT = 3;

const SingleHomeOverview = ({ propertyId, propertyName, types, reloadKey, today, onShowLog, onNavigate, onRemoved, onUnauthorized, renderColumns }) => {
  const timeline = useHouseLogTimeline({ propertyId, today, reloadKey }, { onUnauthorized });
  const { logs, axis, current, next, nextKind, past, notices, lapsed, lapsedNotices } = timeline;
  const groups = useMemo(
    () =>
      groupDotsByDate([...toRecordDots(logs, axis, { types }), ...toContractDots({ current, next, nextKind, past, notices }, axis)], {
        axis,
        minGapPercent: DOT_GROUP_GAP_PERCENT,
      }),
    [logs, axis, types, current, next, nextKind, past, notices],
  );
  // 진행 중 수리 요청은 앞으로 할 일 맨 위에(한 호실 화면만, 전체 호실 화면에서는 보이지 않는다).
  const openTickets = useGetTicketList({ propertyId, status: 'OPEN,IN_PROGRESS', size: 5 }, { onUnauthorized });
  const todo = useMemo(
    () => buildTodoItems({ current, next, nextKind, today, lapsed, lapsedNotices }),
    [current, next, nextKind, today, lapsed, lapsedNotices],
  );

  if (timeline.error && logs.length === 0) return renderColumns({ overview: <TimelinePlaceholder error={timeline.error} /> });
  if (timeline.isLoading && logs.length === 0) return renderColumns({ overview: <TimelinePlaceholder /> });

  const showContract = (contractId) => onNavigate('propertyDetail', { propertyId, contractId });
  const isVerifiedHome = isOwnershipVerified(timeline.ownership);
  const handleTodoAction = (action) => {
    if (action.kind === 'RENEW') onNavigate('contractRegister', { propertyId, renewFrom: action.contractId });
    else showContract(action.contractId);
  };

  return renderColumns({
    overview: (
    <>
      {timeline.endedOn && timeline.ownership && (
        <SoldHomeBanner
          ownershipId={timeline.ownership.id}
          endedOn={timeline.endedOn}
          isSold={timeline.isSold}
          onRemoved={onRemoved}
          onUnauthorized={onUnauthorized}
        />
      )}
      {timeline.error && <NoticeBox>{timeline.error.message}</NoticeBox>}
      <HouseLogTimeline
        axis={axis}
        groups={groups}
        current={current}
        next={next}
        nextKind={nextKind}
        past={past}
        band={timeline.band}
        today={today}
        endedOn={timeline.endedOn}
        isSold={timeline.isSold}
        hiddenPastCount={timeline.hiddenPastCount}
        propertyName={propertyName}
        onShowLog={onShowLog}
        onShowContract={showContract}
        canRegisterContract={isVerifiedHome}
        isVerificationLost={isVerificationLost(timeline.ownership)}
        lapsedContract={todo.some((item) => item.id === 'implicit-renewal-lapsed') ? lapsed : null}
        onRenewLapsed={() => onNavigate('contractRegister', { propertyId, renewFrom: lapsed?.id })}
        onRegisterContract={() => (isVerifiedHome ? onNavigate('contractRegister', { propertyId }) : onNavigate('propertyVerify', { propertyId }))}
      />
    </>
    ),
    todo: !timeline.endedOn && (
      <HouseLogTodo
        items={todo}
        tickets={openTickets.data?.items ?? []}
        onAction={handleTodoAction}
        onOpenTicket={(ticket) => onNavigate('ticketDetail', { ticketId: ticket.id })}
      />
    ),
  });
};

// 전체 호실: 같은 달력 위 호실별 줄(H-28). 지금 소유 + 예전 소유(매도) 호실.
const AllHomesOverview = ({ homes, isHomesLoading, types, reloadKey, today, onNavigate, onUnauthorized }) => {
  const filter = useMemo(() => ({ types }), [types]);
  const { isLoading, error, axis, rows } = useAllHomesTimeline({ homes, filter, today, reloadKey }, { onUnauthorized });
  if (error) return <TimelinePlaceholder error={error} />;
  // 호실 목록을 받기 전에는 "호실이 없어요" 대신 불러오는 중(C8).
  if (isHomesLoading || (isLoading && rows.every((row) => row.logs.length === 0))) return <TimelinePlaceholder />;
  return (
    <AllHomesTimeline
      axis={axis}
      rows={rows}
      today={today}
      summaryOf={(row) => getHomeRowSummary(row, today)}
      onOpenHome={(id) => onNavigate('logs', { propertyId: id })}
    />
  );
};

// 하우스 로그(S-04, docs/24 시안 W-목록).
// - 첫 화면: 주소에 propertyId·all이 없으면 활성 소유 호실이 1개일 때 그 집, 2개 이상이면 모든 집(?all=1)으로 바로 간다.
//   집 고르기 화면은 없앴다(docs/24 D-03) — 왼쪽 위 호실 선택의 '전체 호실'이 모든 집 기록이다.
//   기록 주소(/logs/:logId)·수정 팝업 주소는 늘 목록 + 상세 카드로 연다.
// - 화면: 거르기 줄(호실 · [기록 추가] / 유형 · 검색) 아래 왼쪽(타임라인 + 월별 기록 줄) 1.95 : 오른쪽 회색 카드(앞으로 할 일 · 기록 상세) 1.
//   호실은 주소(?propertyId=)에, '전체 호실'은 ?all=1로 남긴다. 유형·방·검색은 화면 안에서만.
// - selectedLogId: /logs/:logId 로 들어온 기록(오른쪽 패널에 연다). 표에서 고르면 화면 안에서만 바꾼다.
// - modal: 주소에 묶인 기록 팝업({ logId }는 수정, {}는 추가). onCloseModal로 닫고, 저장하면 표와 패널을 새로 고친다.
export const ManagementLogListPage = ({ propertyId, showAll = false, selectedLogId, modal, onOpenModal, onCloseModal, onNavigate, onUnauthorized }) => {
  const hookOptions = { onUnauthorized };
  const owned = useGetPropertyList({ relation: 'OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  const formerlyOwned = useGetPropertyList({ relation: 'FORMER_OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  // 팔았다가 다시 소유한 호실이 두 번 나오지 않게 id로 합친다.
  const properties = [
    ...new Map([...(owned.data?.items ?? []), ...(formerlyOwned.data?.items ?? [])].map((item) => [item.id, item])).values(),
  ];
  const [query, setQuery] = useState('');
  const [q, setQ] = useState();
  const [types, setTypes] = useState([]);
  const [selectedId, setSelectedId] = useState(selectedLogId ?? null);
  const [reloadKey, setReloadKey] = useState(0);
  const [total, setTotal] = useState();
  // 오늘(KST)은 화면을 여는 동안 한 번만 정한다(자정을 넘겨도 계산이 흔들리지 않게).
  const [today] = useState(getTodayKST);

  // 수정 팝업 주소(/logs/:logId/edit)로 바로 들어오면 그 기록을 패널에도 연다.
  const editingLogId = modal?.logId;
  useEffect(() => {
    if (editingLogId) setSelectedId(editingLogId);
  }, [editingLogId]);

  // 검색어는 멈추고 SEARCH_DELAY_MS 뒤에 보낸다. 지우면 바로.
  useEffect(() => {
    const next = toSearchParam(query);
    if (!next) {
      setQ(undefined);
      return undefined;
    }
    const timer = setTimeout(() => setQ(next), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  // 첫 주소(/logs, /logs/new)에서만 집 수로 갈 곳을 정한다. 기록·수정 주소는 목록으로 연다.
  const isEntry = !propertyId && !showAll && !selectedLogId && !editingLogId;
  const activeHomes = owned.data?.items ?? [];
  const entryTarget = isEntry && !modal && owned.data ? (activeHomes.length === 1 ? { propertyId: activeHomes[0].id } : activeHomes.length >= 2 ? { all: true } : null) : null;
  const entryKey = entryTarget ? JSON.stringify(entryTarget) : '';
  useEffect(() => {
    if (entryKey) onNavigate('logs', JSON.parse(entryKey), { replace: true });
  }, [entryKey, onNavigate]);
  // 집 수를 아직 모르면(첫 화면) 목록을 잠깐 보였다 바꾸지 않게 기다린다. 불러오지 못하면 목록으로.
  const isDecidingView = (isEntry && !owned.data && !owned.error) || Boolean(entryTarget);

  const type = toCommaParam(TYPE_FILTER_OPTIONS, types);
  const showProperty = !propertyId;

  const handleSaved = (log) => {
    setSelectedId(log.id);
    setReloadKey((prev) => prev + 1);
    onCloseModal();
  };
  const handleDeleted = () => {
    setSelectedId(null);
    setReloadKey((prev) => prev + 1);
  };
  // 목록에서 지우기(H-41) 뒤: 호실 목록을 다시 읽고 하우스 로그 첫 화면으로.
  const handleOwnershipRemoved = () => {
    owned.refetch();
    formerlyOwned.refetch();
    onNavigate('logs', {});
  };

  const addButton = (
    <Button size="h44" onClick={() => onOpenModal({})}>
      <Plus size={16} strokeWidth={2.2} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
      기록 추가
    </Button>
  );

  const propertyField = (
    <label className="relative flex h-10 w-72 max-w-full shrink-0 items-center gap-2 rounded-input border border-dash bg-surface px-3 focus-within:border-accent">
      <Building2 size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
      <select
        aria-label="호실"
        value={propertyId ?? ''}
        onChange={(event) =>
          onNavigate('logs', event.target.value ? { propertyId: event.target.value } : { all: true }, { replace: true })
        }
        className="min-w-0 flex-1 appearance-none truncate bg-transparent pr-6 text-body text-ink outline-none"
      >
        <option value="">전체 호실</option>
        {properties.map((property) => (
          <option key={property.id} value={property.id}>
            {property.displayName}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 text-ink-3" aria-hidden="true" />
    </label>
  );

  // 기록 목록(왼쪽 아래)과 기록 상세(오른쪽 아래)는 한 집·모든 집 화면이 같이 쓴다.
  // 머리 줄은 표 머리(#426): 왼쪽 '기록 n건', 오른쪽은 줄과 같은 칸에 칸 이름(호실·방 / 방 · 날짜 · 비용).
  const isEmpty = total === 0;
  const headHidden = isEmpty ? 'invisible' : '';
  const recordList = (
    <section aria-label="기록" className="logs-page__table-wrap min-w-0">
      <div className={`grid items-end gap-4 pb-2 ${showProperty ? 'grid-cols-log-all' : 'grid-cols-log'}`} data-testid="log-list-head">
        <div className="col-span-2 flex items-baseline gap-2">
          <h2 className="text-section font-bold text-ink">기록</h2>
          {total !== undefined && <span className="font-num text-body tabular-nums text-ink-3">{total}건</span>}
        </div>
        {/* 0건이면 칸 이름만 숨긴다(#458). 자리는 남겨 목록이 생겨도 흔들리지 않게. */}
        <span className={`text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>{showProperty ? '호실 · 방' : '방'}</span>
        <span className={`text-right text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>날짜</span>
        <span className={`text-right text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>비용</span>
      </div>
      <ManagementLogTable
        key={`${propertyId}-${type}-${q}-${reloadKey}`}
        propertyId={propertyId}
        type={type}
        q={q}
        showProperty={showProperty}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onTotal={setTotal}
        onUnauthorized={onUnauthorized}
      />
    </section>
  );
  const inspector = (
    <LogInspector
      key={`${selectedId}-${reloadKey}`}
      logId={selectedId ?? undefined}
      onClose={() => setSelectedId(null)}
      onEdit={(logId) => onOpenModal({ logId })}
      onDeleted={handleDeleted}
      onNavigate={onNavigate}
      onUnauthorized={onUnauthorized}
    />
  );
  // 왼쪽(타임라인 + 기록) 1.95 : 오른쪽(앞으로 할 일 + 기록 상세) 1. 위쪽 정렬.
  const renderColumns = ({ overview = null, todo = null }) => (
    <div className="grid grid-cols-home items-start gap-7">
      <div className="min-w-0 space-y-7">
        {overview}
        {recordList}
      </div>
      <div className="space-y-5">
        {todo}
        {inspector}
      </div>
    </div>
  );

  let body;
  if (isDecidingView) {
    body = <PageSkeleton variant="list" />;
  } else {
    body = (
      <>
        <LogFilterCard
          propertyField={propertyField}
          typeOptions={TYPE_FILTER_OPTIONS}
          types={types}
          onTypesChange={setTypes}
          action={addButton}
          search={<LogSearchField query={query} onQueryChange={setQuery} />}
        />
        {propertyId ? (
          <SingleHomeOverview
            key={propertyId}
            propertyId={propertyId}
            propertyName={properties.find((property) => property.id === propertyId)?.displayName}
            types={types}
            reloadKey={reloadKey}
            today={today}
            onShowLog={setSelectedId}
            onNavigate={onNavigate}
            onRemoved={handleOwnershipRemoved}
            onUnauthorized={onUnauthorized}
            renderColumns={renderColumns}
          />
        ) : (
          renderColumns({
            overview: showAll && (
              <AllHomesOverview
                homes={properties}
                isHomesLoading={(!owned.data && !owned.error) || (!formerlyOwned.data && !formerlyOwned.error)}
                types={types}
                reloadKey={reloadKey}
                today={today}
                onNavigate={onNavigate}
                onUnauthorized={onUnauthorized}
              />
            ),
          })
        )}
      </>
    );
  }

  return (
    <div className="logs-page w-full space-y-6 pb-10">
      {/* 화면 이름은 상단 바에 있다(§6-2). 주요 버튼은 거르기 첫 줄 오른쪽 끝(docs/30 #388). 집을 정하는 동안은 버튼만 보인다. */}
      {isDecidingView && <div className="flex justify-end">{addButton}</div>}

      {body}

      {modal && (
        <LogFormModal
          logId={modal.logId}
          initialPropertyId={propertyId}
          onClose={onCloseModal}
          onSaved={handleSaved}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  );
};
