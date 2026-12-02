import { useState } from 'react';
import { Check, Lock, Plus, SlidersHorizontal } from 'lucide-react';
import { Button, FilterChip, PageSkeleton } from '@butler/ui';
import { LogPictogram } from '../../web/components/LogPictogram/LogPictogram';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { useGetManagementLogList } from '../../web/hooks/useGetManagementLogList';
import { useGetPropertyList } from '../../web/hooks/useGetPropertyList';
import { formatWon, getTodayKST } from '../../web/utils/contract';
import { getLogTypeLabel, TYPE_FILTER_OPTIONS } from '../../web/utils/managementLog';
import { getRoomLabel, ROOM_FILTER_OPTIONS } from '../../../shared/room';
import { formatUnitLabel } from '../../web/utils/unitAddress';
import { AppTabShell } from '../components/AppTabShell/AppTabShell';
import { HouseLogMiniTimeline } from '../components/HouseLogMiniTimeline/HouseLogMiniTimeline';
import { formatLogDay, getLogSourceLabel, groupLogsByMonth } from '../utils/logGroups';
import { useGoBack, useGoTo } from '../utils/navigation';

const PAGE_SIZE = 20;
// 호실 필터는 지금 소유한 호실과 소유가 끝난 호실 전부(목록 API 최대 크기, 웹과 같음)
const PROPERTY_PICKER_SIZE = 100;
const CHIP_ROW_CLASS = '-mx-5 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

// 기록 한 줄(docs/24 시안, design.md §7-3 하우스 로그 줄): 그림 · 제목 / 구분 · (전체면 호실) · 방 · 날짜 · 연결 대상 · 오른쪽 금액. 누르면 기록 상세.
const LogRow = ({ log, showProperty, onOpen }) => {
  const meta = [
    getLogTypeLabel(log.type),
    showProperty ? formatUnitLabel(log.property.buildingNo, log.property.unitNo) : null,
    getRoomLabel(log.room),
    formatLogDay(log.occurredOn),
    getLogSourceLabel(log),
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 py-2 text-left">
        <LogPictogram type={log.type} />
        <span className="min-w-0">
          <span className="block truncate text-card-sm font-medium text-ink">{log.title}</span>
          <span className="flex min-w-0 items-center gap-1 text-m-label text-ink-3">
            {log.scope === 'PRIVATE' && <Lock size={11} aria-label="나만 보기" className="shrink-0" />}
            <span className="truncate font-num tabular-nums">{meta}</span>
          </span>
        </span>
        <span className="font-num text-body font-semibold tabular-nums text-ink">{formatWon(log.cost) ?? ''}</span>
      </button>
    </li>
  );
};

// 한 필터 조합의 목록: 흰 카드 하나에 달마다 묶음(A-목록). 필터가 바뀌면 key 로 새로 시작해 page 가 1로 돌아간다.
const LogListSection = ({ propertyId, type, room, onOpen, onUnauthorized }) => {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, refetch } = useGetManagementLogList({ propertyId, type, room, page, size: PAGE_SIZE }, { onUnauthorized });

  if (error && !data) return <NoticeBox>{error.message}</NoticeBox>;
  if (!data) return <PageSkeleton variant="list" rows={4} className="rounded-panel bg-surface px-4 py-3" />;
  if (data.items.length === 0) {
    return (
      <p className="rounded-panel bg-surface py-10 text-center text-body text-ink-3">{propertyId || type || room ? '조건에 맞는 기록이 없어요' : '아직 하우스 로그가 없어요'}</p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-panel bg-surface px-4 py-3">
        {groupLogsByMonth(data.items).map((group) => (
          <section key={group.key} aria-label={group.label}>
            <h2 className="pb-0.5 pt-1.5 font-num text-body font-semibold tabular-nums text-ink-2">{group.label}</h2>
            <ul>
              {group.items.map((log) => (
                <LogRow key={log.id} log={log} showProperty={!propertyId} onOpen={() => onOpen(log.id)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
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

// 거르기 시트(상단 바 거르기 아이콘 · 타임라인 [바꾸기]): 호실(하나) + 방(여러 개). 호실을 고르면 주소(?propertyId=)를 바꾼다.
const FilterSheet = ({ properties, propertyId, rooms, onSelectProperty, onToggleRoom, onClearRooms, onClose }) => (
  <div role="dialog" aria-modal="true" aria-label="호실·방 거르기" className="fixed inset-0 z-30 flex items-end justify-center bg-ink/45" onClick={onClose}>
    <div className="max-h-[80vh] w-full max-w-[430px] overflow-y-auto rounded-t-panel bg-surface px-5 pb-7 pt-3" onClick={(event) => event.stopPropagation()}>
      <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-dash" />
      <h2 className="pb-1 text-section font-bold text-ink">호실</h2>
      <ul>
        {[{ id: '', displayName: '전체 호실' }, ...properties].map((property) => {
          const selected = (propertyId ?? '') === property.id;
          return (
            <li key={property.id || 'all'} className="border-t border-line first:border-t-0">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelectProperty(property.id || undefined)}
                className={`flex min-h-12 w-full items-center justify-between gap-2 text-left text-card-sm ${selected ? 'font-semibold text-ink' : 'text-ink-2'}`}
              >
                <span className="truncate">{property.displayName}</span>
                {selected && <Check size={18} className="shrink-0 text-accent" aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ul>
      <h2 className="pb-2 pt-4 text-section font-bold text-ink">방</h2>
      <div role="group" aria-label="방" className="flex flex-wrap gap-1.5">
        <FilterChip selected={rooms.length === 0} onClick={onClearRooms}>
          전체
        </FilterChip>
        {ROOM_FILTER_OPTIONS.map((option) => (
          <FilterChip key={option.value} selected={rooms.includes(option.value)} onClick={() => onToggleRoom(option.value)}>
            {option.label}
          </FilterChip>
        ))}
      </div>
      <Button size="h52" className="mt-5 w-full" onClick={onClose}>
        보기
      </Button>
    </div>
  </div>
);

// 임대인 앱 하우스 로그(docs/24 시안 A-목록 + 타임라인). 웹과 같은 API·같은 유형·방 거르기.
// 위: 유형 칩 → 타임라인 카드(한 집이면 그 집 막대 + 다음 할 일, 전체면 호실별 작은 막대) → 흰 카드 하나에 월별 기록.
// 호실·방은 상단 바 거르기 아이콘(또는 타임라인 [바꾸기])의 시트에서 고른다. 목록에는 수정·삭제 동작이 없다(기록 상세의 [⋯]에서 한다).
// 상단 바 오른쪽 [+]는 기록 추가(#378, 고른 호실이 있으면 미리 골라 둔다).
export const ManagementLogListPage = ({ propertyId, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('buildingList');
  const [type, setType] = useState(null);
  // 방은 여러 개 함께 고른다(빈 배열 = 전체). 보낼 때는 보기 순서대로 쉼표로.
  const [rooms, setRooms] = useState([]);
  const room =
    ROOM_FILTER_OPTIONS.filter((option) => rooms.includes(option.value))
      .map((option) => option.value)
      .join(',') || undefined;
  const toggleRoom = (value) => setRooms((prev) => (prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]));
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  // 오늘(KST)은 화면을 여는 동안 한 번만 정한다.
  const [today] = useState(getTodayKST);

  const hookOptions = { onUnauthorized };
  const owned = useGetPropertyList({ relation: 'OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  const formerlyOwned = useGetPropertyList({ relation: 'FORMER_OWNER', size: PROPERTY_PICKER_SIZE }, hookOptions);
  // 팔았다가 다시 소유한 호실이 두 번 나오지 않게 id 로 합친다.
  const properties = [
    ...new Map([...(owned.data?.items ?? []), ...(formerlyOwned.data?.items ?? [])].map((item) => [item.id, item])).values(),
  ];
  const isHomesReady = Boolean(owned.data || owned.error) && Boolean(formerlyOwned.data || formerlyOwned.error);
  const timelineFilter = { types: type ? [type] : [], rooms };

  const filterButton = (
    <button
      type="button"
      aria-label="호실·방 거르기"
      onClick={() => setIsSheetOpen(true)}
      className={`flex h-11 w-11 items-center justify-center ${propertyId || rooms.length > 0 ? 'text-accent' : 'text-ink-2'}`}
    >
      <SlidersHorizontal size={20} aria-hidden="true" />
    </button>
  );
  const actions = (
    <div className="flex items-center gap-1">
      {filterButton}
      <button
        type="button"
        aria-label="기록 추가"
        onClick={() => goTo('logRegister', { propertyId })}
        className="flex h-11 w-11 items-center justify-center"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white">
          <Plus size={20} aria-hidden="true" />
        </span>
      </button>
    </div>
  );

  return (
    <AppTabShell backBar={{ title: '하우스 로그', onBack: goBack, action: actions }}>
      <div className="flex flex-col gap-3">
        <div role="group" aria-label="유형" className={CHIP_ROW_CLASS}>
          {[{ value: null, label: '전체' }, ...TYPE_FILTER_OPTIONS].map((option) => (
            <FilterChip key={option.value ?? 'all'} onGround selected={option.value === type} onClick={() => setType(option.value)}>
              {option.label}
            </FilterChip>
          ))}
        </div>

        {isHomesReady ? (
          <HouseLogMiniTimeline
            propertyId={propertyId}
            homes={properties}
            ownedIds={(owned.data?.items ?? []).map((item) => item.id)}
            filter={timelineFilter}
            today={today}
            onChangeHome={() => setIsSheetOpen(true)}
            onOpenHome={(id) => goTo('logs', { propertyId: id })}
            onUnauthorized={onUnauthorized}
          />
        ) : (
          <PageSkeleton variant="text" rows={3} className="rounded-panel bg-surface px-4 py-3" />
        )}

        <LogListSection
          key={`${propertyId}-${type}-${room}`}
          propertyId={propertyId}
          type={type ?? undefined}
          room={room}
          onOpen={(logId) => goTo('logDetail', { logId })}
          onUnauthorized={onUnauthorized}
        />
      </div>

      {isSheetOpen && (
        <FilterSheet
          properties={properties}
          propertyId={propertyId}
          rooms={rooms}
          onToggleRoom={toggleRoom}
          onClearRooms={() => setRooms([])}
          onClose={() => setIsSheetOpen(false)}
          onSelectProperty={(id) => goTo('logs', { propertyId: id }, { replace: true })}
        />
      )}
    </AppTabShell>
  );
};
