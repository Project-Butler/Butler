import { formatMonthDayKST, getTodayKST } from '../contractFormat';

// 한국 날짜 'YYYY-MM-DD'
const toKstDate = (isoString) => new Date(new Date(isoString).getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

// 알림 목록(임대인 앱·임차인)을 받은 순서(최신순) 그대로 날짜마다 묶는다. 오늘은 '오늘', 그 밖은 'M월 D일'.
export const groupNotificationsByDate = (items, today = getTodayKST()) =>
  items.reduce((groups, notification) => {
    const label = toKstDate(notification.createdAt) === today ? '오늘' : formatMonthDayKST(notification.createdAt);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(notification);
    else groups.push({ label, items: [notification] });
    return groups;
  }, []);
