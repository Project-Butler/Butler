import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { BuildingArt, PageSkeleton } from '@butler/ui';
import { DOT_COLOR_CLASS } from '../../../web/components/HouseLogTimeline/HouseLogTimeline';
import { NoticeBox } from '../../../web/components/NoticeBox/NoticeBox';
import { useAllHomesTimeline } from '../../../web/hooks/useAllHomesTimeline';
import { useHouseLogTimeline } from '../../../web/hooks/useHouseLogTimeline';
import { formatDday } from '../../../web/utils/contract';
import { buildTodoItems, getHomeRowSummary, matchesLogFilter, toPercent } from '../../../web/utils/houseLogTimeline';
import { formatUnitLabel } from '../../../web/utils/unitAddress';

// 앱 하우스 로그 위 타임라인 카드(docs/24 시안: 웹 계약 타임라인과 같은 색·같은 뜻, 390 폭에 맞춰 줄임).
// 계약 기간 연초록 · 지난 기간 초록 · 갱신 거절 통지 구간 주황 빗금 · 기록 점(수리 초록·점검 진회색·메모 연회색) · 오늘 세로선.
// 자세한 이름표·점 누르기는 웹(PC)에서 하고, 앱은 한눈에 보기만 한다.

const NOTICE_STRIPE = 'repeating-linear-gradient(135deg, rgb(var(--color-warn-soft)) 0 3px, rgb(var(--color-surface)) 3px 6px)';

// 막대 하나: current(계약)·notice(통지 구간)·dots(기록 점)·today 를 axis 위 %로.
const Bar = ({ axis, current, today, dots = [], compact = false }) => {
  const pct = (date) => toPercent(date, axis);
  const notice = current?.renewalNotice ?? null;
  const start = current ? pct(current.startDate) : 0;
  const end = current ? pct(current.endDate) : 0;
  const todayPercent = pct(today);
  const doneEnd = current ? Math.min(Math.max(todayPercent, start), end) : 0;
  return (
    <div className={`relative rounded-full h-2 ${current ? 'bg-surface ring-1 ring-inset ring-dash' : 'bg-surface-2'}`}>
      {current && <span className="absolute inset-y-0 rounded-full bg-accent-soft" style={{ left: `${start}%`, width: `${end - start}%` }} />}
      {current && doneEnd > start && <span className="absolute inset-y-0 rounded-full bg-accent" style={{ left: `${start}%`, width: `${doneEnd - start}%` }} />}
      {notice && (
        <span
          className="absolute inset-y-0 rounded-full ring-1 ring-inset ring-warn"
          style={{ left: `${pct(notice.windowStart)}%`, width: `${pct(notice.deadline) - pct(notice.windowStart)}%`, backgroundImage: NOTICE_STRIPE }}
        />
      )}
      {dots.map((dot) => (
        <span key={dot.id} className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface ${dot.color}`} style={{ left: `${dot.percent}%` }} />
      ))}
      <span className={`absolute w-0.5 -translate-x-1/2 bg-ink ${compact ? '-bottom-3 -top-3' : '-bottom-2 -top-2'}`} style={{ left: `${todayPercent}%` }} />
    </div>
  );
};

// 한 집: 머리(건물 그림 · 동·호 · 단지 · 임차인 · [바꾸기]) → 막대 → 시작·만료 → 다음 할 일 한 줄.
const SingleHome = ({ property, propertyIndex, filter, today, onChangeHome, onUnauthorized }) => {
  const timeline = useHouseLogTimeline({ propertyId: property.id, today, reloadKey: 0 }, { onUnauthorized });
  const { axis, current, next, nextKind, logs, lapsed, lapsedNotices } = timeline;
  const dots = useMemo(
    () =>
      logs
        .filter((log) => matchesLogFilter(log, filter) && log.occurredOn >= axis.start && log.occurredOn <= axis.end)
        .map((log) => ({ id: log.id, percent: toPercent(log.occurredOn, axis), color: DOT_COLOR_CLASS[log.type] ?? 'bg-ink-2' })),
    [logs, filter, axis],
  );
  const nextTodo = useMemo(() => buildTodoItems({ current, next, nextKind, today, lapsed, lapsedNotices })[0] ?? null, [current, next, nextKind, today, lapsed, lapsedNotices]);
  const tenant = current?.tenantName;
  return (
    <>
      <div className="flex items-center gap-2.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-btn bg-ground">
          <BuildingArt index={propertyIndex} size={34} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-card font-semibold text-ink">{formatUnitLabel(property.buildingNo, property.unitNo)}</span>
          <span className="block truncate text-m-sub text-ink-3">{[property.complex?.name, tenant ? `임차인 ${tenant}` : null].filter(Boolean).join(' · ')}</span>
        </span>
        <ChangeButton onClick={onChangeHome} />
      </div>
      {timeline.error && logs.length === 0 ? (
        <NoticeBox className="mt-3">{timeline.error.message}</NoticeBox>
      ) : timeline.isLoading && logs.length === 0 ? (
        <PageSkeleton variant="text" rows={2} className="pt-3" />
      ) : current ? (
        <>
          <div className="pb-1.5 pt-6">
            <Bar axis={axis} current={current} today={today} dots={dots} />
          </div>
          <p className="flex justify-between font-num text-chip tabular-nums text-ink-3">
            <span>{current.startDate.slice(0, 7).replace('-', '.')} 시작</span>
            <span>{current.endDate.slice(0, 7).replace('-', '.')} 만료</span>
          </p>
        </>
      ) : (
        <p className="pt-3 text-m-label text-ink-3">진행 중인 계약이 없어요</p>
      )}
      {nextTodo && (
        <p className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-m-label text-ink-2">
          <b className="truncate font-bold text-ink">{nextTodo.title}</b>
          {nextTodo.dday != null && <span className="shrink-0 font-num font-bold tabular-nums">{formatDday(nextTodo.dday)}</span>}
        </p>
      )}
    </>
  );
};

// 전체 호실: 호실마다 작은 막대 한 줄(같은 달력, 오늘 세로선 같은 자리).
const AllHomes = ({ homes, filter, today, onChangeHome, onOpenHome, onUnauthorized }) => {
  const { isLoading, error, axis, rows } = useAllHomesTimeline({ homes, filter, today, reloadKey: 0 }, { onUnauthorized });
  // 소유가 끝난(매도) 호실은 접어 두고, 지금 소유 호실만 먼저 보인다(목록이 길어 기록이 아래로 밀리지 않게).
  const [showEnded, setShowEnded] = useState(false);
  const endedCount = rows.filter((row) => row.endedOn).length;
  const shownRows = showEnded ? rows : rows.filter((row) => !row.endedOn);
  return (
    <>
      <div className="flex items-center gap-2 pb-1">
        <h2 className="min-w-0 flex-1 text-section font-bold text-ink">전체 호실</h2>
        <ChangeButton onClick={onChangeHome} />
      </div>
      {error && <NoticeBox>{error.message}</NoticeBox>}
      {!error && isLoading && rows.every((row) => row.logs.length === 0) ? (
        <PageSkeleton variant="text" rows={3} className="py-2" />
      ) : (
        <ul>
          {shownRows.map((row) => (
            <li key={row.property.id} className="border-t border-line first:border-t-0">
              <button type="button" onClick={() => onOpenHome(row.property.id)} className="grid w-full grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 py-2.5 text-left">
                <span className="min-w-0">
                  <span className="block truncate text-m-label font-semibold text-ink">{formatUnitLabel(row.property.buildingNo, row.property.unitNo)}</span>
                  <span className="block truncate text-chip text-ink-3">{getHomeRowSummary(row, today).badge}</span>
                </span>
                <Bar axis={axis} current={row.current} today={today} compact />
              </button>
            </li>
          ))}
          {endedCount > 0 && (
            <li className="border-t border-line">
              <button type="button" aria-expanded={showEnded} onClick={() => setShowEnded((prev) => !prev)} className="flex min-h-11 w-full items-center gap-1 text-m-label font-semibold text-ink-2">
                <ChevronDown size={14} aria-hidden="true" className={showEnded ? 'rotate-180' : ''} />
                {showEnded ? '예전 소유 호실 접기' : `예전 소유 호실 ${endedCount} · 읽기 전용`}
              </button>
            </li>
          )}
        </ul>
      )}
    </>
  );
};

const ChangeButton = ({ onClick }) => (
  <button type="button" onClick={onClick} className="flex min-h-11 shrink-0 items-center gap-0.5 px-1 text-m-label font-semibold text-ink-2">
    바꾸기
    <ChevronDown size={14} aria-hidden="true" />
  </button>
);

// propertyId 가 있으면 그 집, 없으면 전체 호실. homes: 지금 + 예전 소유 호실(건물 색 순서는 지금 소유 목록 순서).
export const HouseLogMiniTimeline = ({ propertyId, homes, ownedIds = [], filter, today, onChangeHome, onOpenHome, onUnauthorized }) => {
  const property = homes.find((home) => home.id === propertyId);
  const propertyIndex = Math.max(0, ownedIds.indexOf(propertyId));
  return (
    <section aria-label="계약 타임라인" className="rounded-panel bg-surface px-4 py-3.5">
      {propertyId ? (
        property ? (
          <SingleHome key={propertyId} property={property} propertyIndex={propertyIndex} filter={filter} today={today} onChangeHome={onChangeHome} onUnauthorized={onUnauthorized} />
        ) : (
          <PageSkeleton variant="text" rows={2} />
        )
      ) : (
        <AllHomes homes={homes} filter={filter} today={today} onChangeHome={onChangeHome} onOpenHome={onOpenHome} onUnauthorized={onUnauthorized} />
      )}
    </section>
  );
};
