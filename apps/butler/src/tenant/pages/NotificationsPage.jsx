import { useLocation, useNavigate } from 'react-router-dom';
import { Button, MobileShell, PageSkeleton, TicketPictogram } from '@butler/ui';
import { Bell } from 'lucide-react';
import { formatMonthDayKST, getTodayKST } from '../../shared/contractFormat';
import { formatNotificationTime } from '../../shared/notifications/formatNotificationTime';
import { useNotificationList } from '../../shared/notifications/useNotificationList';
import { useNotificationUnreadCount } from '../../shared/notifications/useNotificationUnreadCount';
import { useTenantTabs } from '../hooks/useTenantTabs';
import { HOME_PATH, toTenantPath } from '../routes';

// 한국 날짜 'YYYY-MM-DD'
const toKstDate = (isoString) => new Date(new Date(isoString).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// 받은 순서(최신순)를 지키며 날짜마다 묶는다. 오늘은 '오늘', 그 밖은 'M월 D일'.
const groupByDate = (items, today) =>
  items.reduce((groups, notification) => {
    const label = toKstDate(notification.createdAt) === today ? '오늘' : formatMonthDayKST(notification.createdAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(notification);
    else groups.push({ label, items: [notification] });
    return groups;
  }, []);

// 알림 종류별 그림 타일: 수리 완료 = 완료 그림, 처리 시작 = 수리 그림, 그 밖 = 종. 서버가 상태를 따로 주지 않아 제목 글자로 가른다.
const NotificationTile = ({ notification }) => {
  const isStatusChange = notification.type === 'TICKET_STATUS_CHANGED';
  const done = isStatusChange && notification.title.includes('완료');
  const started = isStatusChange && notification.title.includes('처리가 시작');
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-ground text-ink-3">
      {done || started ? <TicketPictogram category="REPAIR" done={done} /> : <Bell size={18} strokeWidth={1.8} aria-hidden="true" />}
    </span>
  );
};

// 임차인 알림 목록(docs/25 시안 A-목록, docs/10 D15). 위 막대 종으로 들어온다. 누르면 읽음 처리하고 그 화면(수리 요청 상세 등)으로 간다.
// 알림 받기 설정(끄기)은 이번 범위 밖이다.
export const NotificationsPage = ({ onUnauthorized }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const tabs = useTenantTabs();
  const initialUnreadCount = useNotificationUnreadCount({ onUnauthorized });
  const { items, error, isLoading, hasNext, unreadCount, actionError, loadMore, markRead, markAllRead } = useNotificationList({
    initialUnreadCount,
    onUnauthorized,
  });
  const goBack = () => (location.key === 'default' ? navigate(HOME_PATH, { replace: true }) : navigate(-1));

  const open = (notification) => {
    markRead(notification.id);
    const path = toTenantPath(notification.link);
    if (path) navigate(path);
  };

  const readAll = (
    <button type="button" disabled={unreadCount === 0} onClick={markAllRead} className="min-h-11 px-1 text-label font-semibold text-ink-2 disabled:opacity-50">
      모두 읽음
    </button>
  );

  return (
    <MobileShell shell="tenant" backBar={{ title: '알림', onBack: goBack, action: readAll }} tabs={tabs}>
      <section aria-label="알림" className="flex flex-col rounded-panel bg-surface px-4 py-3">
        {actionError && (
          <p role="alert" className="mb-3 text-m-sub text-crit-ink">
            {actionError.message}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 text-m-sub text-crit-ink">
            {error.message}
          </p>
        )}
        {!items && !error && isLoading && <PageSkeleton variant="list" rows={3} className="pb-3 pt-3" />}
        {items && items.length === 0 && <p className="py-3 text-body text-ink-3">아직 받은 알림이 없어요.</p>}
        {items &&
          groupByDate(items, getTodayKST()).map((group) => (
            <section key={group.label} aria-label={group.label}>
              <h2 className="pb-0.5 pt-1.5 font-num text-body font-semibold tabular-nums text-ink-2">{group.label}</h2>
              <ul>
                {group.items.map((notification) => (
                  <li key={notification.id}>
                    <button type="button" onClick={() => open(notification)} className="grid w-full grid-cols-[40px_minmax(0,1fr)_8px] items-start gap-3 py-2.5 text-left">
                      <NotificationTile notification={notification} />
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
          <Button variant="secondary" size="h44" disabled={isLoading} onClick={loadMore} className="my-3">
            더 보기
          </Button>
        )}
      </section>
    </MobileShell>
  );
};
