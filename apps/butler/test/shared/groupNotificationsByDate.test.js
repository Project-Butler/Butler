import { describe, expect, it } from 'vitest';
import { groupNotificationsByDate } from '../../src/shared/notifications/groupNotificationsByDate';

const notification = (id, createdAt) => ({ id, createdAt });
const summarize = (groups) => groups.map((group) => [group.label, group.items.map((item) => item.id)]);

describe('groupNotificationsByDate', () => {
  it('최신순 목록을 순서 그대로 날짜마다 묶고, 오늘은 "오늘"로 쓴다', () => {
    const items = [
      notification('n1', '2026-12-02T03:00:00Z'),
      notification('n2', '2026-12-01T16:30:00Z'), // 한국 시간 12월 2일 01:30 → 오늘
      notification('n3', '2026-12-01T14:00:00Z'), // 한국 시간 12월 1일 23:00
      notification('n4', '2026-11-26T01:00:00Z'),
      notification('n5', '2026-11-26T00:00:00Z'),
    ];
    expect(summarize(groupNotificationsByDate(items, '2026-12-02'))).toEqual([
      ['오늘', ['n1', 'n2']],
      ['12월 1일', ['n3']],
      ['11월 26일', ['n4', 'n5']],
    ]);
  });

  it('알림이 없으면 빈 배열', () => {
    expect(groupNotificationsByDate([], '2026-12-02')).toEqual([]);
  });
});
