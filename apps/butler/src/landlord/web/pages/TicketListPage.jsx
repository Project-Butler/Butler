import { useCallback, useEffect, useState } from 'react';
import { Building2, ChevronDown, ChevronRight, Paperclip, Plus, SearchX, Wrench } from 'lucide-react';
import { Button, PageSkeleton, TicketPictogram } from '@butler/ui';
import { getRoomLabel } from '../../../shared/room';
import { getTicketCategoryLabel, TICKET_CATEGORY_OPTIONS } from '../../../shared/ticketLabels';
import { TicketStatusText } from '../../../shared/TicketStatusText';
import { EmptyState } from '../components/EmptyState/EmptyState';
import { NoticeBox } from '../components/NoticeBox/NoticeBox';
import { TicketCompleteModal } from '../components/TicketCompleteModal/TicketCompleteModal';
import { TicketFilterCard } from '../components/TicketFilterCard/TicketFilterCard';
import { TicketInspector } from '../components/TicketInspector/TicketInspector';
import { TicketRegisterModal } from '../components/TicketRegisterModal/TicketRegisterModal';
import { useBadgeRefresh } from '../hooks/useBadgeRefresh';
import { useGetPropertyList } from '../hooks/useGetPropertyList';
import { useGetTicketList } from '../hooks/useGetTicketList';
import { usePatchTicket } from '../hooks/usePatchTicket';
import { canProcessTicket, findTicketSegment, formatTicketDateTime, getRequesterLabel, TICKET_STATUS_SEGMENTS, toActivePropertyIds, toFilterParam } from '../utils/ticketView';
import { slashDate } from '../../../shared/displayDate';

const PAGE_SIZE = 20;
const PROPERTY_PICKER_SIZE = 100;
const EMPTY_TEXT = {
  todo: { title: '처리할 요청이 없어요', description: '임차인이 앱에서 요청을 보내면 여기에 쌓이고 알림으로 알려 드려요.' },
  all: { title: '아직 수리 요청이 없어요', description: '임차인 요청이나 내가 등록한 요청이 여기에 모여요.' },
  done: { title: '완료한 요청이 없어요', description: '완료하면 하우스 로그에도 남아요.' },
  canceled: { title: '취소된 요청이 없어요', description: '' },
};

// 상태별 개수(GET /tickets?status=…&size=1 의 meta.total). 호실·분류·방 거르기는 같이 건다.
const useGetTicketCounts = ({ propertyId, category, reloadKey }, { onUnauthorized }) => {
  const options = { onUnauthorized };
  const base = { propertyId, category, size: 1 };
  const lists = {
    todo: useGetTicketList({ ...base, status: TICKET_STATUS_SEGMENTS[0].status }, options),
    all: useGetTicketList({ ...base, status: undefined }, options),
    done: useGetTicketList({ ...base, status: TICKET_STATUS_SEGMENTS[2].status }, options),
    canceled: useGetTicketList({ ...base, status: TICKET_STATUS_SEGMENTS[3].status }, options),
  };
  const refetchAll = [lists.todo.refetch, lists.all.refetch, lists.done.refetch, lists.canceled.refetch];
  useEffect(() => {
    if (reloadKey > 0) refetchAll.forEach((refetch) => refetch());
    // refetch 함수는 바뀌지 않는다. reloadKey 가 바뀔 때만 다시 센다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);
  return Object.fromEntries(Object.entries(lists).map(([key, list]) => [key, list.data?.meta.total]));
};

// 'YYYY-MM-DD HH:mm' → 'MM.DD'
const toSlashDay = (isoString) => slashDate(formatTicketDateTime(isoString)?.slice(5, 10));

// 요청 줄과 표 머리가 같이 쓰는 칸(#426): 그림 · 제목 · 호실/요청자 · 접수일 · 상태 · 꺾쇠.
// 상태 칸은 폭을 정해 둬야 머리 글자와 줄이 맞는다(홈 줄의 home-ticket은 상태 칸이 auto).
const TICKET_GRID = 'grid-cols-[40px_minmax(0,1fr)_180px_56px_96px_16px]';

// 한 요청 줄(홈 수리·점검 줄과 같은 모양, design.md §7-3): 그림 · 제목/분류·방·내용 · 호실/요청자 · 접수일 · ● 상태 · 꺾쇠.
// 줄 전체가 버튼이다. 고른 줄은 회색 면(aria-current).
const TicketRow = ({ ticket, isSelected, onSelect }) => {
  const meta = [getTicketCategoryLabel(ticket.category), ticket.room ? getRoomLabel(ticket.room) : null, ticket.description].filter(Boolean).join(' · ');
  return (
    <li className="border-t border-line">
      <button
        type="button"
        aria-current={isSelected ? 'true' : undefined}
        onClick={() => onSelect(ticket.id)}
        className={`-mx-2 grid w-[calc(100%+1rem)] ${TICKET_GRID} items-center gap-4 rounded-btn px-2 py-3 text-left outline-none transition-colors focus-visible:bg-surface-2 ${
          isSelected ? 'bg-surface-2' : 'hover:bg-surface-2'
        }`}
      >
        <TicketPictogram category={ticket.category} done={ticket.status === 'DONE'} />
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-semibold text-ink">{ticket.title}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-label text-ink-3">
            <span className="truncate">{meta}</span>
            {ticket.attachments?.length > 0 && (
              <span className="flex shrink-0 items-center gap-0.5 font-num tabular-nums">
                <Paperclip size={12} aria-hidden="true" />
                첨부 {ticket.attachments.length}
              </span>
            )}
          </span>
        </span>
        <span className="min-w-0">
          <span className="block truncate text-body text-ink-2" title={ticket.property?.displayName}>
            {ticket.property?.displayName}
          </span>
          <span className="block truncate text-label text-ink-3">{getRequesterLabel(ticket)}</span>
        </span>
        <span className="text-right font-num text-label tabular-nums text-ink-3">{toSlashDay(ticket.createdAt)}</span>
        <TicketStatusText status={ticket.status} />
        <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className="text-slot" />
      </button>
    </li>
  );
};

const TicketList = ({ propertyId, status, category, selectedId, onSelect, emptyText, hasFilter, onUnauthorized }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetTicketList({ propertyId, status, category, page, size: PAGE_SIZE }, { onUnauthorized });
  const items = data?.items ?? [];

  if (error && !data) return <NoticeBox className="mt-2">{error.message}</NoticeBox>;
  if (isLoading && !data) return <PageSkeleton variant="list" rows={5} className="py-2" />;
  if (items.length === 0) {
    return hasFilter ? (
      <EmptyState icon={SearchX} title="조건에 맞는 요청이 없어요" description="분류·방을 바꿔 보세요." />
    ) : (
      <EmptyState icon={Wrench} title={emptyText.title} description={emptyText.description} />
    );
  }

  return (
    <>
      <ul>
        {items.map((ticket) => (
          <TicketRow key={ticket.id} ticket={ticket} isSelected={ticket.id === selectedId} onSelect={onSelect} />
        ))}
      </ul>
      {error && <NoticeBox className="mt-2">{error.message}</NoticeBox>}
      {data.meta.hasNext && (
        <div className="border-t border-line pt-4 text-center">
          <Button variant="secondary" size="h44" disabled={isLoading} onClick={() => (error ? refetch() : setPage((prev) => prev + 1))}>
            {error ? '다시 시도' : '더 보기'}
          </Button>
        </div>
      )}
    </>
  );
};

// PC 유지보수 요청(docs/24 시안 W-목록, 기능은 docs/10 D4·D17·HL U-10 그대로). 칩 거르기 줄 아래 왼쪽 목록(카드 없음) 1.95 : 오른쪽 회색 상세 카드 1.
// - propertyId: 주소의 ?propertyId=(호실 거르기). 상태·분류는 화면 안에서만(방 거르기는 두지 않는다, #388).
// - selectedTicketId: /tickets/:ticketId 로 들어온 요청(오른쪽 패널). navKey: 주소 이동마다 바뀌는 값(같은 주소 재진입 감지). completeOnOpen: 앱 목록처럼 완료 팝업을 바로 연다.
// - isRegisterOpen: /tickets/new(요청 등록 팝업). onOpenRegister·onCloseRegister 로 주소를 바꾼다.
export const TicketListPage = ({ propertyId, selectedTicketId, navKey, completeOnOpen = false, isRegisterOpen = false, onOpenRegister, onCloseRegister, onNavigate, onUnauthorized }) => {
  const owned = useGetPropertyList({ relation: 'OWNER', size: PROPERTY_PICKER_SIZE }, { onUnauthorized });
  const properties = owned.data?.items ?? [];
  const activePropertyIds = toActivePropertyIds(owned.data?.items);
  const [segmentKey, setSegmentKey] = useState('todo');
  const [categories, setCategories] = useState([]);
  const [selectedId, setSelectedId] = useState(selectedTicketId ?? null);
  const [completing, setCompleting] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { updateTicket } = usePatchTicket({ onUnauthorized });

  // 주소의 요청을 패널에 연다. 같은 주소로 다시 들어와도(종 알림 등, navKey 가 바뀜) 다시 연다 — 표에서 고르거나 닫은 것은 주소를 바꾸지 않는다.
  useEffect(() => {
    if (selectedTicketId) setSelectedId(selectedTicketId);
  }, [selectedTicketId, navKey]);

  const segment = findTicketSegment(segmentKey);
  const category = toFilterParam(TICKET_CATEGORY_OPTIONS, categories);
  const counts = useGetTicketCounts({ propertyId, category, reloadKey }, { onUnauthorized });
  // 표·개수를 다시 받고, 사이드바 숫자·종도 다시 세게 한다(주소가 그대로라 레이아웃이 모른다).
  const refreshBadges = useBadgeRefresh();
  const reload = useCallback(() => {
    setReloadKey((prev) => prev + 1);
    refreshBadges();
  }, [refreshBadges]);

  // 완료 팝업을 바로 열라는 주소(state.complete)로 들어오면, 그 요청과 소유 호실 목록을 둘 다 받은 뒤 한 번만 판단한다.
  const [pendingComplete, setPendingComplete] = useState(completeOnOpen);
  const [loadedTicket, setLoadedTicket] = useState(null);
  const isOwnedLoaded = Boolean(owned.data);
  useEffect(() => {
    if (!pendingComplete || !loadedTicket || !isOwnedLoaded) return;
    if (loadedTicket.status === 'IN_PROGRESS' && canProcessTicket(loadedTicket, toActivePropertyIds(owned.data?.items))) setCompleting(loadedTicket);
    setPendingComplete(false);
    // owned.data 는 isOwnedLoaded 로 대신 본다(목록이 다시 와도 한 번만 판단).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingComplete, loadedTicket, isOwnedLoaded]);
  const isVerified = (ticket) =>
    properties.find((property) => property.id === ticket?.propertyId)?.myRelation?.verificationStatus === 'VERIFIED';

  const propertyField = (
    <label className="relative flex h-10 w-72 max-w-full items-center gap-2 rounded-input border border-dash bg-surface px-3 focus-within:border-accent">
      <Building2 size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
      <select
        aria-label="호실"
        value={propertyId ?? ''}
        onChange={(event) => onNavigate('tickets', event.target.value ? { propertyId: event.target.value } : {}, { replace: true })}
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

  const total = counts[segment.key];
  const isEmpty = total === 0;
  const headHidden = isEmpty ? 'invisible' : '';
  const handleComplete = async (body) => {
    const result = await updateTicket(completing.id, body);
    if (result.data) {
      setCompleting(null);
      reload();
    }
    return result;
  };

  return (
    <div className="tickets-page w-full space-y-6 pb-10">
      {/* 화면 이름은 상단 바에 있다(§6-2). 주요 버튼은 거르기 첫 줄 오른쪽 끝(docs/30 #388). */}
      {owned.error && <NoticeBox>{owned.error.message}</NoticeBox>}
      <TicketFilterCard
        propertyField={propertyField}
        segment={segment.key}
        counts={counts}
        onSegmentChange={setSegmentKey}
        categoryOptions={TICKET_CATEGORY_OPTIONS}
        categories={categories}
        onCategoriesChange={setCategories}
        action={
          <Button size="h44" onClick={onOpenRegister}>
            <Plus size={16} strokeWidth={2.2} className="-ml-0.5 mr-1 inline-block" aria-hidden="true" />
            요청 등록
          </Button>
        }
      />
      <div className="grid grid-cols-home items-start gap-7">
        <section aria-label="요청 목록" className="tickets-page__table-wrap min-w-0">
          {/* 머리 줄은 표 머리(#426): 왼쪽 '상태 이름 n건', 오른쪽은 줄과 같은 칸에 칸 이름. */}
          <div className={`grid items-end gap-4 pb-2 ${TICKET_GRID}`} data-testid="ticket-list-head">
            <div className="col-span-2 flex items-baseline gap-2">
              <h2 className="text-section font-bold text-ink">{segment.label}</h2>
              {total !== undefined && <span className="font-num text-body tabular-nums text-ink-3">{total}건</span>}
            </div>
            {/* 0건이면 칸 이름만 숨긴다(#458). 자리는 남겨 목록이 생겨도 흔들리지 않게. */}
            <span className={`text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>호실 · 요청자</span>
            <span className={`text-right text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>접수일</span>
            <span className={`text-label text-ink-3 ${headHidden}`} aria-hidden={isEmpty || undefined}>상태</span>
          </div>
          <TicketList
            key={`${propertyId}-${segment.key}-${category}-${reloadKey}`}
            propertyId={propertyId}
            status={segment.status}
            category={category}
            selectedId={selectedId}
            onSelect={setSelectedId}
            emptyText={EMPTY_TEXT[segment.key]}
            hasFilter={Boolean(category)}
            onUnauthorized={onUnauthorized}
          />
        </section>
        <TicketInspector
          key={`${selectedId}-${reloadKey}`}
          ticketId={selectedId}
          canProcess={(ticket) => canProcessTicket(ticket, activePropertyIds)}
          onClose={() => setSelectedId(null)}
          onComplete={setCompleting}
          onChanged={reload}
          onLoaded={setLoadedTicket}
          onNavigate={onNavigate}
          onUnauthorized={onUnauthorized}
        />
      </div>

      {completing && <TicketCompleteModal ticket={completing} isVerified={isVerified(completing)} onSubmit={handleComplete} onClose={() => setCompleting(null)} onUnauthorized={onUnauthorized} />}
      {isRegisterOpen && (
        <TicketRegisterModal
          properties={properties}
          initialPropertyId={propertyId}
          onClose={onCloseRegister}
          onCreated={(ticket) => {
            onCloseRegister({ ticketId: ticket.id });
            setSelectedId(ticket.id);
            reload();
          }}
          onUnauthorized={onUnauthorized}
        />
      )}
    </div>
  );
};
