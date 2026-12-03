import { describe, expect, it } from 'vitest';
import { unreadCountOf } from '../api/mappers';

describe('o‘qilmagan bildirishnomalar soni (N1)', () => {
  it('meta.unread_count — 50 tadan ko‘p bo‘lsa ham', () => {
    expect(unreadCountOf({ data: [], meta: { page: 1, limit: 50, total: 52, total_pages: 2, unread_count: 52 } })).toBe(52);
  });
  it('/notifications/unread-count javobi', () => {
    expect(unreadCountOf({ data: { unread_count: 7 } })).toBe(7);
    expect(unreadCountOf({ data: { unread_count: 0 } })).toBe(0);
  });
  it('eski server (maydon yo‘q yoki noto‘g‘ri) — null, sahifadan sanaladi', () => {
    expect(unreadCountOf({ data: [], meta: { page: 1 } })).toBeNull();
    expect(unreadCountOf([])).toBeNull();
    expect(unreadCountOf({ meta: { unread_count: 'x' } })).toBeNull();
  });
});
