// Bildirishnomalar sahifasi: o'zgarmagan so'rov natijasi qayta render qilmaydi, "Yana ko'rsatish" chegarasi.
import { describe, expect, it } from 'vitest';
import type { AppNotification } from '../api/types';
import { groupNotifications, sameNotifications, sectionsByDay } from '../lib/notifyGroups';

const mk = (i: number, day: string, extra: Partial<AppNotification> = {}): AppNotification =>
  ({ id: `n${i}`, type: 'sale_created', title: `Xabar ${i}`, body: '', isRead: false, saleId: null, createdAt: `${day}T10:00:00`, ...extra }) as AppNotification;

describe('sameNotifications', () => {
  const a = [mk(1, '2026-12-03'), mk(2, '2026-12-02')];
  it('bir xil mazmun — true (setItems avvalgi massivni qoldiradi)', () => {
    expect(sameNotifications(a, a.map((x) => ({ ...x })))).toBe(true);
  });
  it('o‘qildi, yangi xabar yoki null — false', () => {
    expect(sameNotifications(a, [{ ...a[0], isRead: true }, a[1]])).toBe(false);
    expect(sameNotifications(a, [mk(3, '2026-12-03'), ...a])).toBe(false);
    expect(sameNotifications(null, a)).toBe(false);
  });
});

describe('sectionsByDay + limit', () => {
  const items = Array.from({ length: 50 }, (_, i) => mk(i, i < 25 ? '2026-12-03' : '2026-12-02'));
  const groups = groupNotifications(items);
  const title = (iso: string | null) => (iso ?? '').slice(0, 10);
  it('faqat birinchi 20 ta karta, kunlar tartibi saqlanadi', () => {
    const s = sectionsByDay(groups, title, 20);
    expect(s.map((x) => x.title)).toEqual(['2026-12-03']);
    expect(s.reduce((n, x) => n + x.items.length, 0)).toBe(20);
  });
  it('limitsiz — hammasi, ikki kun', () => {
    const s = sectionsByDay(groups, title);
    expect(s.map((x) => [x.title, x.items.length])).toEqual([['2026-12-03', 25], ['2026-12-02', 25]]);
  });
});
