import { useState } from 'react';
import { Bell, CalendarCheck, ChevronLeft, ChevronRight, FileWarning, Wallet } from 'lucide-react';
import { Button, MobileFormLayout, PageSkeleton } from '@butler/ui';
import { useNavigate } from 'react-router-dom';
import { NoticeBox } from '../../web/components/NoticeBox/NoticeBox';
import { addDays, formatDday, formatManwon, getTodayKST } from '../../web/utils/contract';
import { useGetScheduleList } from '../hooks/useGetScheduleList';
import { useNotificationList } from '../../../shared/notifications/useNotificationList';
import { useNotificationUnreadCount } from '../../../shared/notifications/useNotificationUnreadCount';
import { useGoBack, useGoTo } from '../utils/navigation';
import { formatNotificationTime } from '../../../shared/notifications/formatNotificationTime';
import { groupNotificationsByDate } from '../../../shared/notifications/groupNotificationsByDate';
import {
  formatScheduleDate,
  formatWeekMonthLabel,
  getDayOfMonth,
  getDaysUntil,
  getDdayTextClass,
  getWeekDates,
  groupSchedulesByMonth,
  toLandlordPath,
  UPCOMING_DAYS,
  WEEKDAY_LABELS,
} from '../utils/scheduleView';

const CARD_CLASS = 'flex flex-col rounded-panel bg-surface px-4 py-3';
const GROUP_TITLE = 'pb-0.5 pt-1.5 font-num text-body font-semibold tabular-nums text-ink-2';

// 일정 종류·알림 종류 → 줄 앞 회색 타일 아이콘. 일정용 색 픽토그램은 시안에 없어 한 가지 회색 타일로 맞춘다.
const KIND_ICONS = {
  CONTRACT_END: CalendarCheck,
  RENT_PAYMENT: Wallet,
  RENEWAL_NOTICE_DEADLINE: FileWarning,
};
const NOTIFICATION_ICONS = {
  CONTRACT_EXPIRING_SOON: CalendarCheck,
  RENT_PAYMENT_DUE: Wallet,
  RENEWAL_NOTICE_WINDOW_OPEN: FileWarning,
  RENEWAL_NOTICE_DEADLINE_SOON: FileWarning,
};

const IconTile = ({ Icon }) => (
  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-ground text-ink-2">
    <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
  </span>
);

// 일정 · 알림 탭. 필터 칩 모양(design.md §7-8)이지만 화면 내용을 바꾸므로 tab 역할로 읽힌다.
const ChipTabs = ({ options, value, onChange, action }) => (
  <div className="flex items-center justify-between gap-2">
    <div role="tablist" aria-label="일정·알림" className="flex gap-1.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            id={`schedules-tab-${option.value}`}
            aria-selected={selected}
            aria-controls="schedules-panel"
            onClick={() => onChange(option.value)}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-full px-3.5 text-label font-medium transition-colors ${
              selected ? 'bg-accent text-white' : 'bg-surface text-ink-2 hover:text-ink'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
    {action}
  </div>
);

// 주 띠: 월 이름 · 지난 주/다음 주 · 7일. 일정이 있는 날은 점을 찍고, 누르면 그날 일정만 본다(다시 누르면 전체).
const WeekStrip = ({ today, weekDates, datesWithItems, selectedDate, onSelect, onMove, onToday }) => {
  const isThisWeek = weekDates.includes(today);
  return (
    <section aria-label="주간 달력" className="flex flex-col gap-2 rounded-panel bg-surface px-3 pb-3 pt-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" aria-label="지난 주" onClick={() => onMove(-7)} className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2">
          <ChevronLeft size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <div className="flex items-center gap-2">
          <h2 className="font-num text-section font-bold tabular-nums text-ink">{formatWeekMonthLabel(weekDates)}</h2>
          {!isThisWeek && (
            <button type="button" onClick={onToday} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-m-chip font-semibold text-ink-2">
              오늘
            </button>
          )}
        </div>
        <button type="button" aria-label="다음 주" onClick={() => onMove(7)} className="flex h-11 w-11 items-center justify-center rounded-full text-ink-2">
          <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {weekDates.map((date, index) => {
          const count = datesWithItems.get(date) ?? 0;
          const isSelected = date === selectedDate;
          const isToday = date === today;
          return (
            <li key={date} className="flex flex-col items-center gap-1">
              <span aria-hidden="true" className="text-m-chip text-ink-3">
                {WEEKDAY_LABELS[index]}
              </span>
              <button
                type="button"
                aria-pressed={isSelected}
                aria-label={`${formatScheduleDate(date)}${isToday ? ', 오늘' : ''}${count ? `, 일정 ${count}개` : ''}`}
                onClick={() => onSelect(isSelected ? null : date)}
                className={`flex h-10 w-10 items-center justify-center rounded-full font-num text-body tabular-nums ${
                  isSelected ? 'bg-accent font-semibold text-white' : isToday ? 'font-bold text-accent' : 'text-ink'
                }`}
              >
                {getDayOfMonth(date)}
              </button>
              <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${count ? 'bg-accent' : 'bg-transparent'}`} />
            </li>
          );
        })}
      </ol>
    </section>
  );
};

// 일정 한 줄: [타일] 제목 · 금액 / 호실(호수까지 보이게 자르지 않고 줄을 바꾼다) | D-day / 날짜
const ScheduleRow = ({ item, today, onOpen }) => {
  const days = getDaysUntil(today, item.date);
  const amount = item.amount != null ? formatManwon(item.amount) : null;
  return (
    <li>
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 py-2 text-left">
        <IconTile Icon={KIND_ICONS[item.kind] ?? CalendarCheck} />
        <span className="min-w-0">
          <span className="block text-card-sm font-medium text-ink">
            {item.title}
            {amount && <span className="font-num tabular-nums text-ink-2"> · {amount}</span>}
          </span>
          {item.property?.displayName && <span className="block break-keep text-m-label text-ink-3">{item.property.displayName}</span>}
        </span>
        <span className="flex flex-col items-end">
          <span className={`font-num text-m-label tabular-nums ${getDdayTextClass(days)}`}>{formatDday(days)}</span>
          <span className="whitespace-nowrap font-num text-tab tabular-nums text-ink-3">{formatScheduleDate(item.date)}</span>
        </span>
      </button>
    </li>
  );
};

const ScheduleList = ({ title, action, items, grouped, error, isLoading, today, emptyText, onOpen }) => {
  const rows = (list) => (
    <ul>
      {list.map((item) => (
        <ScheduleRow key={item.id} item={item} today={today} onOpen={() => onOpen(item)} />
      ))}
    </ul>
  );
  const ready = !error && !isLoading;
  return (
    <section aria-label={title} className={CARD_CLASS}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-section font-bold text-ink">{title}</h2>
        {action}
      </div>
      {error && <NoticeBox className="my-2">{error.message}</NoticeBox>}
      {!error && isLoading && <PageSkeleton variant="list" rows={3} className="py-2" />}
      {ready && items.length === 0 && <p className="py-3 text-body text-ink-3">{emptyText}</p>}
      {ready &&
        items.length > 0 &&
        (grouped
          ? groupSchedulesByMonth(items).map((group) => (
              <section key={group.label} aria-label={group.label}>
                <h3 className={GROUP_TITLE}>{group.label}</h3>
                {rows(group.items)}
              </section>
            ))
          : rows(items))}
    </section>
  );
};

const SchedulePanel = ({ onUnauthorized }) => {
  const goTo = useGoTo();
  const [today] = useState(getTodayKST);
  const [weekAnchor, setWeekAnchor] = useState(today);
  const [selectedDate, setSelectedDate] = useState(null);
  const weekDates = getWeekDates(weekAnchor);

  const week = useGetScheduleList({ fromDate: weekDates[0], toDate: weekDates[6] }, { onUnauthorized });
  const upcoming = useGetScheduleList({ fromDate: today, toDate: addDays(today, UPCOMING_DAYS - 1) }, { onUnauthorized });

  const datesWithItems = new Map();
  for (const item of week.data ?? []) datesWithItems.set(item.date, (datesWithItems.get(item.date) ?? 0) + 1);

  const moveWeek = (days) => {
    setWeekAnchor((anchor) => addDays(anchor, days));
    setSelectedDate(null);
  };
  const openSchedule = (item) => {
    if (item.related?.resourceType === 'CONTRACT') goTo('contractDetail', { contractId: item.related.resourceId });
  };

  const list = selectedDate
    ? {
        title: `${formatScheduleDate(selectedDate)} 일정`,
        items: (week.data ?? []).filter((item) => item.date === selectedDate),
        grouped: false,
        error: week.error,
        isLoading: week.isLoading,
        emptyText: '이날은 일정이 없어요.',
      }
    : {
        title: '예정 일정',
        items: upcoming.data ?? [],
        grouped: true,
        error: upcoming.error,
        isLoading: upcoming.isLoading,
        emptyText: `앞으로 ${UPCOMING_DAYS}일 동안 일정이 없어요.`,
      };

  return (
    <>
      <WeekStrip
        today={today}
        weekDates={weekDates}
        datesWithItems={datesWithItems}
        selectedDate={selectedDate}
        onSelect={setSelectedDate}
        onMove={moveWeek}
        onToday={() => {
          setWeekAnchor(today);
          setSelectedDate(null);
        }}
      />
      <ScheduleList
        {...list}
        today={today}
        onOpen={openSchedule}
        action={
          selectedDate ? (
            <button type="button" onClick={() => setSelectedDate(null)} className="min-h-11 text-body font-bold text-accent">
              전체 보기
            </button>
          ) : (
            <span className="text-body text-ink-3">앞으로 {UPCOMING_DAYS}일</span>
          )
        }
      />
    </>
  );
};

const NotificationPanel = ({ notifications }) => {
  const navigate = useNavigate();
  const { items, error, isLoading, hasNext, actionError, loadMore, markRead } = notifications;

  const open = (notification) => {
    markRead(notification.id);
    const path = toLandlordPath(notification.link);
    if (path) navigate(path);
  };

  return (
    <section aria-label="알림" className={CARD_CLASS}>
      {actionError && <NoticeBox className="my-2">{actionError.message}</NoticeBox>}
      {error && <NoticeBox className="my-2">{error.message}</NoticeBox>}
      {!items && !error && isLoading && <PageSkeleton variant="list" rows={3} className="py-2" />}
      {items && items.length === 0 && <p className="py-3 text-body text-ink-3">아직 받은 알림이 없어요.</p>}
      {items &&
        groupNotificationsByDate(items).map((group) => (
          <section key={group.label} aria-label={group.label}>
            <h2 className={GROUP_TITLE}>{group.label}</h2>
            <ul>
              {group.items.map((notification) => (
                <li key={notification.id}>
                  <button type="button" onClick={() => open(notification)} className="grid w-full grid-cols-[40px_minmax(0,1fr)_8px] items-start gap-3 py-2.5 text-left">
                    <IconTile Icon={NOTIFICATION_ICONS[notification.type] ?? Bell} />
                    <span className="min-w-0">
                      <span className={`block text-card-sm ${notification.readAt ? 'font-medium text-ink-2' : 'font-semibold text-ink'}`}>
                        {!notification.readAt && <span className="sr-only">안 읽음, </span>}
                        {notification.title}
                      </span>
                      {notification.body && <span className="block text-m-label text-ink-3">{notification.body}</span>}
                      <span className="block text-m-label text-ink-3">{formatNotificationTime(notification.createdAt)}</span>
                    </span>
                    {!notification.readAt && <span aria-hidden="true" className="mt-2 h-2 w-2 rounded-full bg-accent" />}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {hasNext && (
        <Button variant="secondary" size="h44" disabled={isLoading} onClick={loadMore} className="my-2">
          더 보기
        </Button>
      )}
    </section>
  );
};

// 임대인 앱 일정·알림(#163, A-목록). 칩 탭: 일정(주 띠 · 예정 일정 월별) / 알림 N(안 읽은 수, 날짜별).
// 일정은 계약에서 계산한 SYSTEM 일정(만기·월세 입금일·갱신 거절 통지 마감)이고, 누르면 그 계약으로 간다.
// 탭은 주소(?tab=notifications)에 남긴다. 하단 탭 없이 뒤로 가기 상단 바를 쓴다. 알림 받기 설정은 내 정보 화면에 있다.
export const SchedulePage = ({ tab, onUnauthorized }) => {
  const goTo = useGoTo();
  const goBack = useGoBack('home');
  const initialUnreadCount = useNotificationUnreadCount({ onUnauthorized });
  const notifications = useNotificationList({ initialUnreadCount, onUnauthorized });
  const { unreadCount, markAllRead } = notifications;

  const options = [
    { value: 'schedules', label: '일정' },
    { value: 'notifications', label: unreadCount > 0 ? `알림 ${unreadCount}` : '알림' },
  ];

  return (
    <MobileFormLayout shell="landlord-app-detail" topBar={{ title: '일정·알림', onBack: goBack }}>
      <ChipTabs
        options={options}
        value={tab}
        onChange={(next) => goTo('schedules', { tab: next }, { replace: true })}
        action={
          tab === 'notifications' && (
            <button type="button" disabled={unreadCount === 0} onClick={markAllRead} className="min-h-11 px-1 text-label font-semibold text-ink-2 disabled:opacity-50">
              모두 읽음
            </button>
          )
        }
      />
      <div id="schedules-panel" role="tabpanel" aria-labelledby={`schedules-tab-${tab}`} className="-mt-1 flex flex-col gap-3">
        {tab === 'notifications' ? <NotificationPanel notifications={notifications} /> : <SchedulePanel onUnauthorized={onUnauthorized} />}
      </div>
    </MobileFormLayout>
  );
};
