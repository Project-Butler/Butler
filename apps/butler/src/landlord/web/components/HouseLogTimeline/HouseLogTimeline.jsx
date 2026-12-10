import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Badge } from '@butler/ui';
import { AlertTriangle, ArrowRight, CalendarRange, Check } from 'lucide-react';
import { PastContractSegments, VACANCY_STYLE } from '../PastContractSegments/PastContractSegments';
import { TimelinePopover } from '../TimelinePopover/TimelinePopover';
import { daysBetween, formatDday } from '../../utils/contract';
import { slashDate } from '../../../../shared/displayDate';
import { getLogTypeLabel } from '../../utils/managementLog';
import {
  buildPastSegments,
  computeTicks,
  formatYearMonth,
  getContractYears,
  getElapsedPercent,
  getPopoverPlacement,
  getTimelineStatus,
  isInAxis,
  toPercent,
} from '../../utils/houseLogTimeline';

// 점 색(시안): 수리·수리 요청 완료 초록, 점검 회색, 메모 주황, 계약·통지 남색.
// 점 색은 그림 색을 쓰지 않는다(docs/24 시안 R4): 수리 초록 · 점검 진회색 · 메모 연회색 · 계약·통지 진한 글자색(남색은 인증 전용).
export const DOT_COLOR_CLASS = { REPAIR: 'bg-accent', TICKET_SUMMARY: 'bg-accent', INSPECTION: 'bg-ink-2', NOTE: 'bg-slot', CONTRACT: 'bg-ink' };
export const dotColorOf = (item) => DOT_COLOR_CLASS[item.kind === 'CONTRACT' ? 'CONTRACT' : item.logType] ?? 'bg-ink-2';

// 통지 기간 빗금(warn 토큰, 다크 모드도 같은 변수).
const WINDOW_STYLE = {
  background: 'repeating-linear-gradient(135deg, rgb(var(--color-warn-soft)) 0 6px, rgb(var(--color-warn) / 0.28) 6px 12px)',
};
const BAND_STYLE = {
  background: 'repeating-linear-gradient(90deg, rgb(var(--color-ink-3) / 0.22) 0 10px, rgb(var(--color-ink-3) / 0.3) 10px 12px)',
};

const LegendDot = ({ className, children }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className={`h-3 w-3 rounded-full ${className}`} aria-hidden="true" />
    {children}
  </span>
);

const LegendBar = ({ className, style, children }) => (
  <span className="inline-flex items-center gap-1.5">
    <span className={`h-3 w-5 rounded-[3px] ${className ?? ''}`} style={style} aria-hidden="true" />
    {children}
  </span>
);

const dotLabel = (group) => {
  if (group.items.length > 1) return `${slashDate(group.label ?? group.date)} 기록 ${group.items.length}건`;
  const [item] = group.items;
  return item.kind === 'CONTRACT' ? `${slashDate(group.date)} 계약·통지 ${item.title}` : `${slashDate(group.date)} ${getLogTypeLabel(item.logType)} ${item.log.title}`;
};

// 축 위·아래 이름표. align: 'center'(기본) · 'start'(왼쪽 끝에서 오른쪽으로) · 'end'(오른쪽 끝에서 왼쪽으로)
const ALIGN_CLASS = { center: '-translate-x-1/2 text-center', start: 'text-left', end: '-translate-x-full text-right' };
const Flag = ({ percent, align = 'center', className = '', top, style, children, ...rest }) => (
  <div className={`absolute whitespace-nowrap text-sub leading-tight ${ALIGN_CLASS[align]} ${className}`} style={{ left: `${percent}%`, top, ...style }} {...rest}>
    {children}
  </div>
);
// 글자 겹침 정리(#426). 규칙은 축의 실제 폭(px)으로 정한다. 창이 좁아도 글자 폭은 그대로라 %로 정하면 다시 붙는다.
// 값은 1440 화면(축 약 648px)에서 맞춘 거리다. 축 폭을 아직 모르면(첫 그리기·테스트) 그 폭으로 본다.
export const DEFAULT_AXIS_WIDTH = 648;
const GAP_PX = {
  edge: 39, // 축 끝에서 이만큼 안의 글자는 끝 맞춤
  noticeMerge: 97, // 통지 기간 시작·마감이 이만큼 안이면 이름표 하나로 묶는다
  todayLabel: 84, // 축 아래 계약 시작·만료 글자가 '오늘'과 이만큼 안이면 '오늘' 반대쪽으로 붙인다
  tickLabel: 58, // 연도 눈금 글자와 다른 글자(가운데 맞춤) 사이
  tickEdgeLabel: 97, // 끝 맞춤 글자가 뻗는 쪽
  todayEdgeLabel: 104, // '오늘'이 계약 시작·만료 글자와 이만큼 안이면 반대쪽으로 뻗는다(양쪽이면 '오늘'만)
  topFlagToday: 58, // 위쪽 이름표가 오늘과 이만큼 안이면 '오늘'을 축 아래로
  noticeEnd: 65, // 통지 마감이 오른쪽 끝에서 이만큼 안이면 왼쪽으로 뻗는다
};
// 연도 눈금 사이 최소 거리(글자 약 47px + 여백).
export const TICK_MIN_GAP_PX = 60;
// 화면에서 잰 글자끼리 최소 거리. 이보다 가까우면 눈금 글자를 숨기고, '오늘'은 한 줄 아래로 내린다.
const LABEL_MIN_GAP_PX = 8;
const makeRules = (axisWidth) => {
  const gap = (key) => (GAP_PX[key] / axisWidth) * 100;
  const edgeAlign = (percent) => (percent < gap('edge') ? 'start' : percent > 100 - gap('edge') ? 'end' : 'center');
  // 연도 눈금 글자는 지난 계약 시작 글자와 겹치면 뺀다(끝 맞춤이면 글자가 뻗는 쪽을 더 넓게).
  const isTickNearLabel = (tickPercent, labelPercent) => {
    const align = edgeAlign(labelPercent);
    if (align === 'start') return tickPercent > labelPercent - gap('tickLabel') && tickPercent - labelPercent < gap('tickEdgeLabel');
    if (align === 'end') return tickPercent < labelPercent + gap('tickLabel') && labelPercent - tickPercent < gap('tickEdgeLabel');
    return Math.abs(tickPercent - labelPercent) < gap('tickLabel');
  };
  // 오늘 이름표가 축 아래에 있고 가까우면 오늘의 반대쪽으로 붙인다. 양 끝은 끝 맞춤을 지킨다.
  const alignAwayFromToday = (percent, todayPercent, isTodayBelow) => {
    const edge = edgeAlign(percent);
    if (edge !== 'center' || !isTodayBelow || Math.abs(percent - todayPercent) >= gap('todayLabel')) return edge;
    return todayPercent > percent ? 'end' : 'start';
  };
  return { gap, edgeAlign, isTickNearLabel, alignAwayFromToday };
};
const rectsTouch = (a, b) => a.left < b.right + LABEL_MIN_GAP_PX && b.left < a.right + LABEL_MIN_GAP_PX && a.top < b.bottom && b.top < a.bottom;
const rectsTouchX = (a, b) => a.left < b.right + LABEL_MIN_GAP_PX && b.left < a.right + LABEL_MIN_GAP_PX;

// 한 호실 계약 타임라인 카드(U-15, H-25~H-27·H-30·H-34·H-39).
// - 계약 막대(지난 부분 채움)·오늘 세로선·통지 기간 빗금·마감 빨간 선·기록·계약 점.
// - 지난 계약은 한 칸 = 계약 한 건(PastContractSegments), 계약이 없으면 회색 빈 상태 + [계약 등록], 갱신 계약은 초록 점선(통지 흐림), 새 임차인 계약은 파랑 점선 + 경계선.
// - 이전 소유 띠(band): 내 소유 시작 앞 회색 띠 "이전 소유 기간 · 집 이력 n건".
// - 점(같은 날은 묶음)을 누르면 작은 카드. 점은 Tab으로 닿는 버튼이다.
// props: axis, groups(groupDotsByDate 결과), current·next·nextKind·past(classifyContracts), band, today, endedOn·isSold(소유가 끝난 호실),
//        hiddenPastCount, propertyName, onShowLog(logId), onShowContract(contractId), onRegisterContract()
export const HouseLogTimeline = ({
  axis,
  groups = [],
  current,
  next,
  nextKind,
  past = [],
  band = null,
  today,
  endedOn = null,
  isSold = false,
  hiddenPastCount = 0,
  propertyName,
  onShowLog,
  onShowContract,
  onRegisterContract,
  // 인증 전 호실은 계약을 등록할 수 없어 '권리자 인증하기'로 보낸다(C7).
  canRegisterContract = true,
  // 해지 없이 만료됐고 통지 기록이 없는 계약(B3). 있으면 빈 상태를 '같은 조건 2년 갱신으로 봐요' + [갱신 계약 등록]으로.
  lapsedContract = null,
  onRenewLapsed,
  // 인증이 끊겨 서버가 계약을 숨긴 호실(docs/23 규칙 B). 빈 상태를 '다시 인증하면 계약이 보여요'로.
  isVerificationLost = false,
}) => {
  const [openKey, setOpenKey] = useState(null);
  const dotRefs = useRef(new Map());
  const anchorRef = useRef(null);
  // 축 폭을 재 둔다(창 크기가 바뀌면 다시). 글자 겹침 규칙이 이 폭으로 정해진다.
  const axisRef = useRef(null);
  const [axisWidth, setAxisWidth] = useState(0);
  // 빈 상태 안내(가운데 큰 알약)와 가로로 겹치면 '오늘' 이름표를 축 아래로 내린다. 가로만 보니 내려도 답이 같다.
  const [isTodayUnderPill, setIsTodayUnderPill] = useState(false);
  useLayoutEffect(() => {
    const node = axisRef.current;
    if (!node) return undefined;
    const update = () => setAxisWidth(Math.round(node.getBoundingClientRect().width));
    update();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const width = axisWidth > 0 ? axisWidth : DEFAULT_AXIS_WIDTH;
  const { gap, edgeAlign, isTickNearLabel, alignAwayFromToday } = makeRules(width);

  const pct = (date) => toPercent(date, axis);
  // 지난 계약 칸(지금 계약이 있으면 그 시작 앞까지).
  const pastLayout = useMemo(() => buildPastSegments(past, axis, { followingStart: current?.startDate ?? null }), [past, axis, current?.startDate]);
  // 축 앞에 숨은 지난 계약 수는 칸 계산(규칙 A)과 같은 기준으로 센다.
  const shownHiddenPastCount = pastLayout.hiddenPastCount;
  const terminatedPercents = pastLayout.segments.filter((segment) => segment.isTerminated && !segment.isTrimmed).map((segment) => pct(segment.end));
  const notice = current?.renewalNotice ?? null;
  const isRenewal = nextKind === 'RENEWAL';
  const status = endedOn ? null : lapsedContract ? { tone: 'warning', label: '만료 · 갱신 확인' } : getTimelineStatus({ current, nextKind, renewalNotice: notice });
  const daysToEnd = current ? formatDday(daysBetween(today, current.endDate)) : null;
  const ticks = computeTicks(axis, { minStepPercent: (TICK_MIN_GAP_PX / width) * 100 });
  const showEmpty = !current && !endedOn;
  // 통지 기간은 계약 응답의 renewalNotice가 있을 때만(진행 중·시작 전 계약, 소유가 살아 있을 때).
  const noticeWindow = current && notice ? notice : null;

  const closePopover = ({ returnFocus }) => {
    const key = openKey;
    setOpenKey(null);
    if (returnFocus) dotRefs.current.get(key)?.focus();
  };
  const toggle = (key) => {
    anchorRef.current = dotRefs.current.get(key) ?? null;
    setOpenKey((prev) => (prev === key ? null : key));
  };
  const openGroup = groups.find((group) => group.key === openKey);

  let subtitle;
  if (endedOn) {
    subtitle = `${slashDate(endedOn)} ${isSold ? '매도' : '소유 끝남'} · 읽기 전용${past.length > 0 ? ` · 지난 계약 ${past.length}건` : ''}`;
  } else if (!current) {
    subtitle = lapsedContract
      ? `${propertyName ? `${propertyName} · ` : ''}계약 만료 ${slashDate(lapsedContract.endDate)}${past.length > 0 ? ` · 지난 계약 ${past.length}건` : ''}`
      : `${propertyName ? `${propertyName} · ` : ''}진행 중인 계약 없음${past.length > 0 ? ` · 지난 계약 ${past.length}건` : ''}`;
  } else {
    const parts = [];
    if (band) parts.push(`${slashDate(band.end)} 소유 시작`);
    parts.push(`${past.length > 0 || band ? '지금 계약 ' : ''}${slashDate(current.startDate)} ~ ${slashDate(current.endDate)}${current.isEndingEarly ? ' 중도 해지' : ''}`);
    if (current.startDate <= today)
      parts.push(current.isEndingEarly ? `해지일까지 ${getElapsedPercent(current, today)}% 지남` : `${getContractYears(current)}년 중 ${getElapsedPercent(current, today)}% 지남`);
    else parts.push('시작 전');
    if (current.tenantName) parts.push(`임차인 ${current.tenantName}`);
    if (past.length > 0) parts.push(`지난 계약 ${past.length}건`);
    subtitle = parts.join(' · ');
  }

  const currentStart = current ? pct(current.startDate) : 0;
  const currentEnd = current ? pct(current.endDate) : 0;
  const todayPercent = pct(today);
  // 오늘이 축 밖이면(매도한 호실·시작 전 계약) 세로선 대신 끝에 방향 표시만 둔다.
  const isTodayInAxis = isInAxis(today, axis);
  const flagTop = '-46px';
  // 위쪽 이름표(통지 기간·마감·내 소유 시작)가 오늘과 가까우면 '오늘' 이름표를 축 아래로 내린다(B6).
  const topFlagPercents = [
    ...(noticeWindow && !isRenewal ? [pct(noticeWindow.windowStart), pct(noticeWindow.deadline)] : []),
    ...(band ? [pct(band.end)] : []),
  ];
  const isTodayLabelBelow = (showEmpty && isTodayUnderPill) || topFlagPercents.some((percent) => Math.abs(percent - todayPercent) < gap('topFlagToday'));
  const isNoticeMerged = Boolean(noticeWindow) && pct(noticeWindow.deadline) - pct(noticeWindow.windowStart) < gap('noticeMerge');
  // 숫자 묶음(기록 2건 이상) 점 자리. 지난 계약 이름표가 숫자 오른쪽에서 시작하게 넘긴다.
  const countDotPercents = groups.filter((group) => group.items.length > 1).map((group) => pct(group.date));
  const pastStartPercent = past.length > 0 ? pct(past[0].startDate) : null;
  // 축 아래 '오늘' 이름표가 뻗는 쪽: 'end'(왼쪽으로) · 'start'(오른쪽으로) · 'center'.
  let todayLabelAlign = edgeAlign(todayPercent);
  let isTodayLabelShort = false;
  if (todayLabelAlign === 'center' && isTodayLabelBelow && current) {
    const isNearStart = currentStart < todayPercent && todayPercent - currentStart < gap('todayEdgeLabel');
    const isNearEnd = currentEnd > todayPercent && currentEnd - todayPercent < gap('todayEdgeLabel');
    if (isNearStart && isNearEnd) isTodayLabelShort = true;
    else if (isNearEnd && edgeAlign(currentEnd) === 'end') todayLabelAlign = 'end';
    else if (isNearStart && edgeAlign(currentStart) === 'start') todayLabelAlign = 'start';
  }

  // 그린 뒤 화면에서 글자 자리를 재서 마지막으로 정리한다(규칙으로 못 거른 겹침).
  // - 축 아래 다른 글자와 8px 안으로 붙는 연도 눈금은 글자를 숨긴다(자리는 남겨 다시 재도 같은 답).
  // - 축 아래로 내려간 '오늘'이 계약 시작·만료 글자와 붙으면 한 줄 더 아래로 내린다(세로선이 이어진다).
  const [hiddenTickDates, setHiddenTickDates] = useState('');
  const [isTodayLow, setIsTodayLow] = useState(false);
  useLayoutEffect(() => {
    const node = axisRef.current;
    if (!node) return;
    const measured = [...node.querySelectorAll('[data-axis-label]')]
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width > 0);
    const tickLabels = measured.filter(({ element }) => element.dataset.axisLabel === 'tick');
    const otherLabels = measured.filter(({ element }) => element.dataset.axisLabel !== 'tick');
    const todayRect = node.querySelector('[data-today-label]')?.getBoundingClientRect();
    const hasToday = Boolean(todayRect && todayRect.width > 0);
    const nextHidden = tickLabels
      .filter(({ rect }) => otherLabels.some((other) => rectsTouch(rect, other.rect)) || (hasToday && rectsTouch(rect, todayRect)))
      .map(({ element }) => element.dataset.date)
      .join(',');
    const nextLow = hasToday && isTodayLabelBelow && otherLabels.some((other) => rectsTouchX(todayRect, other.rect));
    const pillRect = node.querySelector('[data-empty-pill]')?.getBoundingClientRect();
    const nextUnderPill = hasToday && Boolean(pillRect) && rectsTouchX(todayRect, pillRect);
    if (nextUnderPill !== isTodayUnderPill) setIsTodayUnderPill(nextUnderPill);
    if (nextHidden !== hiddenTickDates) setHiddenTickDates(nextHidden);
    if (nextLow !== isTodayLow) setIsTodayLow(nextLow);
  }, [width, axis, today, past, current, groups, isTodayLabelBelow, hiddenTickDates, isTodayLow, isTodayUnderPill]);
  const hiddenTickSet = new Set(hiddenTickDates ? hiddenTickDates.split(',') : []);

  return (
    <section className="rounded-card bg-surface-2 p-6" aria-label="계약 타임라인">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-section font-semibold text-ink">
            <CalendarRange size={18} className="text-accent" aria-hidden="true" />
            계약 타임라인
          </h2>
          <p className="mt-1 text-body text-ink-2">{subtitle}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {status && (
            <Badge tone={status.tone} className="inline-flex items-center gap-1">
              {status.tone === 'warning' && <AlertTriangle size={13} aria-hidden="true" />}
              {status.tone === 'success' && <Check size={13} aria-hidden="true" />}
              {status.label}
            </Badge>
          )}
          {daysToEnd && (
            <Badge className="font-num tabular-nums">
              {next ? '지금 계약 ' : ''}{current.isEndingEarly ? '해지' : '만료'} {daysToEnd}
            </Badge>
          )}
        </div>
      </div>

      <div ref={axisRef} className="relative mx-2 mb-16 mt-16" data-testid="timeline-axis">
        {/* 축 위 이름표: 통지 기간 시작·마감, 내 소유 시작, 이전 소유 기간 */}
        {noticeWindow && !isRenewal && isNoticeMerged && (
          <Flag percent={pct(noticeWindow.deadline)} top={flagTop} align={pct(noticeWindow.deadline) > 100 - gap('noticeEnd') ? 'end' : 'center'} className="text-warn-ink">
            통지 기간
            <br />
            <b className="font-num">
              {slashDate(noticeWindow.windowStart.slice(5))} ~ {slashDate(noticeWindow.deadline.slice(5))}
            </b>
          </Flag>
        )}
        {noticeWindow && !isRenewal && !isNoticeMerged && (
          <>
            <Flag percent={pct(noticeWindow.windowStart)} top={flagTop} className="text-warn-ink">
              통지 기간 시작
              <br />
              <b className="font-num">{slashDate(noticeWindow.windowStart.slice(5))}</b>
            </Flag>
            <Flag percent={pct(noticeWindow.deadline)} top={flagTop} align={pct(noticeWindow.deadline) > 100 - gap('noticeEnd') ? 'end' : 'start'} className="pl-2 text-crit-ink">
              통지 마감
              <br />
              <b className="font-num">{slashDate(noticeWindow.deadline.slice(5))}</b>
            </Flag>
          </>
        )}
        {band && (
          <>
            <Flag percent={pct(band.start) + (pct(band.end) - pct(band.start)) / 2} top={flagTop} className="text-ink-2">
              이전 소유 기간
              <br />
              <b>
                집 이력 <span className="font-num">{band.count}</span>건
              </b>
            </Flag>
            <Flag percent={pct(band.end)} top={flagTop} align="end" className="pr-2 text-ink">
              내 소유 시작
              <br />
              <b className="font-num">{slashDate(band.end)}</b>
            </Flag>
          </>
        )}

        <div className="relative h-3.5 rounded-full bg-line">
          {/* 이전 소유 띠 */}
          {band && (
            <div
              className="absolute -bottom-1 -top-1 rounded-l-full"
              style={{ ...BAND_STYLE, left: `${pct(band.start)}%`, width: `${pct(band.end) - pct(band.start)}%` }}
              data-testid="owner-band"
            />
          )}
          {/* 공실 기간: 내 소유 시작 ~ 첫 계약 전(B2) */}
          {axis.vacancy && (
            <div
              className="absolute inset-y-0 bg-surface-2"
              style={{ ...VACANCY_STYLE, left: `${pct(axis.vacancy.start)}%`, width: `${pct(axis.vacancy.end) - pct(axis.vacancy.start)}%` }}
              data-testid="vacancy-bar"
            />
          )}
          {/* 지난 계약: 한 칸 = 계약 한 건, 누르면 그 계약으로 */}
          {/* 계약 없음: 회색 빈 상태 */}
          {showEmpty && <div className="pointer-events-none absolute inset-0 rounded-full bg-ink-3/20" data-testid="empty-track" />}
          {/* 빈 상태 막대 위에 그려 칸을 올리고 누를 수 있게 한다. */}
          <PastContractSegments layout={pastLayout} axis={axis} variant="single" onSelect={onShowContract} countDotPercents={countDotPercents} />
          {/* 지금 계약: 바탕 + 지난 부분 채움 */}
          {current && (
            <div className="absolute inset-y-0 bg-accent-soft" style={{ left: `${currentStart}%`, width: `${currentEnd - currentStart}%` }} data-testid="current-contract-bar">
              {current.startDate < today && (
                <div className="absolute inset-y-0 left-0 bg-accent/35" style={{ width: `${Math.min(100, ((todayPercent - currentStart) / Math.max(0.01, currentEnd - currentStart)) * 100)}%` }} />
              )}
            </div>
          )}
          {/* 다음 계약: 갱신 초록 점선 / 새 임차인 파랑 점선 */}
          {next && (
            <div
              className={`absolute inset-y-0 right-0 rounded-r-full border-2 border-l-0 border-dashed ${isRenewal ? 'border-accent bg-ok-soft' : 'border-ink-2 bg-surface'}`}
              style={{ left: `${pct(next.startDate)}%` }}
              data-testid={isRenewal ? 'renewal-contract-bar' : 'new-tenant-contract-bar'}
            />
          )}
          {/* 계약이 바뀌는 곳(지난 계약 → 지금, 지금 → 새 임차인)의 세로선 */}
          {current && (past.length > 0 || band) && <div className="absolute -bottom-2 -top-2 -ml-px w-[3px] bg-ink" style={{ left: `${currentStart}%` }} />}
          {band && !current && <div className="absolute -bottom-3 -top-3 -ml-px w-[3px] bg-ink" style={{ left: `${pct(band.end)}%` }} />}
          {next && <div className="absolute -bottom-2 -top-2 -ml-px w-[3px] bg-ink" style={{ left: `${currentEnd}%` }} data-testid="contract-boundary" />}
          {endedOn && <div className="absolute -bottom-3 -top-3 -ml-px w-[3px] bg-ink" style={{ left: `${pct(endedOn)}%` }} />}
          {/* 통지 기간·마감(갱신 확정이면 흐리게) */}
          {noticeWindow && (
            <>
              <div
                className={`absolute -bottom-[3px] -top-[3px] rounded-md border-[1.5px] border-warn ${isRenewal ? 'opacity-30' : ''}`}
                style={{ ...WINDOW_STYLE, left: `${pct(noticeWindow.windowStart)}%`, width: `${pct(noticeWindow.deadline) - pct(noticeWindow.windowStart)}%` }}
                data-testid="notice-window"
              />
              <div className={`absolute -bottom-2.5 -top-2.5 w-[3px] rounded-sm bg-crit ${isRenewal ? 'opacity-30' : ''}`} style={{ left: `${pct(noticeWindow.deadline)}%` }} data-testid="notice-deadline" />
            </>
          )}

          {/* 점(같은 날은 묶음). 누르는 영역 40px, 보이는 점 16px. 오늘 세로선 위에 그려 숫자가 선에 가리지 않게 한다(#426). */}
          {groups.map((group) => {
            const isOpen = group.key === openKey;
            const [first] = group.items;
            const isFaded = (current && group.date < current.startDate) || first.isPast;
            return (
              <button
                key={group.key}
                type="button"
                ref={(node) => {
                  if (node) dotRefs.current.set(group.key, node);
                  else dotRefs.current.delete(group.key);
                }}
                aria-label={dotLabel(group)}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                onClick={() => toggle(group.key)}
                className="group absolute top-1/2 z-[25] -ml-5 -mt-5 flex h-10 w-10 items-center justify-center rounded-full outline-none"
                style={{ left: `${pct(group.date)}%` }}
              >
                <span
                  className={`relative block h-4 w-4 rounded-full border-[2.5px] border-surface shadow-[0_0_0_1px_rgb(var(--color-ink-3)/0.45)] transition-transform group-hover:scale-125 group-focus-visible:outline group-focus-visible:outline-[3px] group-focus-visible:outline-offset-2 group-focus-visible:outline-accent ${dotColorOf(first)} ${
                    isOpen ? 'scale-[1.35] shadow-[0_0_0_2px_rgb(var(--color-ink))]' : ''
                  } ${isFaded && !isOpen ? 'opacity-60' : ''} ${first.kind === 'CONTRACT' && first.isPast ? 'shadow-[0_0_0_2px_rgb(var(--color-ink-3))]' : ''}`}
                />
                {group.items.length > 1 && (
                  <span className="absolute -right-0.5 -top-0.5 rounded-full bg-ink px-1 font-num text-[11px] font-bold leading-4 text-surface" aria-hidden="true">
                    {group.items.length}
                  </span>
                )}
              </button>
            );
          })}

          {/* 오늘 */}
          {isTodayInAxis ? (
            <div
              className={`pointer-events-none absolute -top-3 z-20 w-0.5 bg-ink ${isTodayLow ? '-bottom-[38px]' : '-bottom-3'}`}
              style={{ left: `${todayPercent}%` }}
              data-testid="today-line"
              data-low={isTodayLow || undefined}
            >
              <span
                data-today-label
                className={`absolute ${isTodayLabelBelow ? '-bottom-6' : '-top-6'} whitespace-nowrap rounded-md bg-ink px-2 text-chip font-bold text-surface ${
                  todayLabelAlign === 'end' ? 'right-0' : todayLabelAlign === 'start' ? 'left-0' : 'left-1/2 -translate-x-1/2'
                }`}
              >
                {isTodayLabelShort ? '오늘' : `오늘 ${slashDate(today.slice(5))}`}
              </span>
            </div>
          ) : (
            <span
              // 지난 계약 이름표와 같은 줄에 놓이지 않게 위쪽 이름표 줄에 둔다(소유가 끝난 호실은 그 줄이 비어 있다, #426).
              className={`pointer-events-none absolute whitespace-nowrap rounded-md border border-dash bg-surface px-2 text-chip font-semibold text-ink-2 ${
                today > axis.end ? 'right-0' : 'left-0'
              }`}
              style={{ top: flagTop }}
              data-testid="today-outside"
            >
              {today > axis.end ? `오늘 ${slashDate(today.slice(5))} →` : `← 오늘 ${slashDate(today.slice(5))}`}
            </span>
          )}
        </div>

        {/* 계약 없음 안내 */}
        {showEmpty && lapsedContract && (
          <div data-empty-pill className="absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-warn/40 bg-surface py-1 pl-4 pr-1 text-body text-warn-ink">
            계약 만료일({slashDate(lapsedContract.endDate)})이 지났어요 · 통지 기록이 없으면 같은 조건 2년 갱신으로 봐요
            <button type="button" onClick={onRenewLapsed} className="inline-flex h-10 items-center gap-1 rounded-full px-3 font-semibold text-accent-strong hover:bg-accent-soft">
              갱신 계약 등록
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}
        {showEmpty && !lapsedContract && (
          <div data-empty-pill className="absolute -top-12 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-dash bg-surface py-1 pl-4 pr-1 text-body text-ink-2">
            {isVerificationLost
              ? '다시 인증하면 계약이 보여요'
              : canRegisterContract
                ? '진행 중인 계약이 없어요'
                : '진행 중인 계약이 없어요 · 계약은 권리자 인증 뒤에 등록해요'}
            <button type="button" onClick={onRegisterContract} className="inline-flex h-10 items-center gap-1 rounded-full px-3 font-semibold text-accent-strong hover:bg-accent-soft">
              {canRegisterContract && !isVerificationLost ? '계약 등록' : '권리자 인증하기'}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 축 아래 눈금·계약 시작·만료 이름표 */}
        {ticks
          .filter((tick) => !current || (Math.abs(tick.percent - currentStart) > gap('edge') && Math.abs(tick.percent - currentEnd) > gap('edge')))
          .filter((tick) => !isTodayLabelBelow || Math.abs(tick.percent - todayPercent) > gap('edge'))
          .filter((tick) => terminatedPercents.every((percent) => Math.abs(tick.percent - percent) >= gap('tickLabel')))
          .filter((tick) => pastStartPercent === null || !isTickNearLabel(tick.percent, pastStartPercent))
          .map((tick) => (
            <Flag
              key={tick.date}
              percent={tick.percent}
              top="26px"
              className="font-num text-chip text-ink-3"
              style={hiddenTickSet.has(tick.date) ? { visibility: 'hidden' } : undefined}
              data-axis-label="tick"
              data-date={tick.date}
            >
              {tick.label}
            </Flag>
          ))}
        {past.length > 0 && (
          <Flag percent={pct(past[0].startDate)} top="26px" align={edgeAlign(pct(past[0].startDate))} className="font-num text-chip text-ink-3" data-axis-label="label">
            {shownHiddenPastCount > 0 ? `그 전 계약 ${shownHiddenPastCount}건` : '지난 계약'}
            <br />
            {formatYearMonth(past[0].startDate)}
          </Flag>
        )}
        {band?.olderCount > 0 && (
          <Flag percent={0} top="26px" align="start" className="text-chip text-ink-3" data-axis-label="label">
            그 전 기록 <span className="font-num">{band.olderCount}</span>건
          </Flag>
        )}
        {current && (
          <>
            <Flag percent={currentStart} top="26px" align={alignAwayFromToday(currentStart, todayPercent, isTodayInAxis && isTodayLabelBelow)} className="font-num text-chip text-ink-3" data-axis-label="label">
              {past.length > 0 || band ? '지금 계약' : '계약 시작'}
              <br />
              {formatYearMonth(current.startDate)}
            </Flag>
            <Flag percent={currentEnd} top="26px" align={alignAwayFromToday(currentEnd, todayPercent, isTodayInAxis && isTodayLabelBelow)} className="font-num text-chip text-ink-3" data-axis-label="label">
              {current.isEndingEarly ? '해지' : '만료'}
              <br />
              {formatYearMonth(current.endDate)}
            </Flag>
          </>
        )}

        {openGroup && (
          <TimelinePopover
            group={openGroup}
            percent={pct(openGroup.date)}
            placement={getPopoverPlacement(pct(openGroup.date))}
            anchorRef={anchorRef}
            onClose={closePopover}
            onShowLog={(logId) => {
              setOpenKey(null);
              onShowLog(logId);
            }}
            onShowContract={onShowContract}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line pt-3 text-sub text-ink-2">
        {band && <LegendBar style={BAND_STYLE}>이전 소유 기간: 넘겨받은 집 이력만(계약·임차인 정보 없음)</LegendBar>}
        {(axis.vacancy || pastLayout.vacancies.length > 0) && (
          <LegendBar className="bg-surface-2" style={VACANCY_STYLE}>
            공실 기간: 계약이 없던 때
          </LegendBar>
        )}
        <LegendDot className="bg-accent">수리</LegendDot>
        <LegendDot className="bg-ink-2">점검</LegendDot>
        <LegendDot className="bg-slot">메모</LegendDot>
        <LegendDot className="bg-ink">계약·통지</LegendDot>
        {pastLayout.segments.length > 0 && <LegendBar className="bg-ink-3/30">지난 계약(한 칸 = 계약 한 건)</LegendBar>}
        {terminatedPercents.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-[3px] bg-crit" aria-hidden="true" />
            중도 해지한 날
          </span>
        )}
        {noticeWindow && (
          <>
            <LegendBar className="border border-warn" style={WINDOW_STYLE}>
              갱신 거절 통지 기간(만료 6~2개월 전)
            </LegendBar>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-[3px] bg-crit" aria-hidden="true" />
              통지 마감
            </span>
          </>
        )}
        <span className="ml-auto text-ink-3">점을 누르면 그 기록이 작은 카드로 보여요</span>
      </div>
    </section>
  );
};
