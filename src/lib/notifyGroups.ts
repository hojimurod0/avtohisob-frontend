// Bir mijoz bir kunda bir nechta to'lov qilsa — bildirishnomalar bitta kartaga yig'iladi (mobil ilova bilan bir xil).
import type { AppNotification } from '../api/types';

export interface NotificationGroup {
  /** Eng yangisi birinchi. */
  items: AppNotification[];
}

export const isPaymentNotification = (n: AppNotification) => {
  const t = n.type.toLowerCase();
  return t.includes('payment') && !t.includes('void');
};

function localDay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** [items] eng yangisidan boshlab tartiblangan; guruh eng yangi to'lov turgan joyda chiqadi. */
export function groupNotifications(items: AppNotification[]): NotificationGroup[] {
  const result: NotificationGroup[] = [];
  const open = new Map<string, NotificationGroup>();
  for (const n of items) {
    const day = localDay(n.createdAt);
    if (!isPaymentNotification(n) || !n.saleId || !day) {
      result.push({ items: [n] });
      continue;
    }
    const key = `${n.saleId}|${day}`;
    const g = open.get(key);
    if (g) g.items.push(n);
    else {
      const fresh = { items: [n] };
      open.set(key, fresh);
      result.push(fresh);
    }
  }
  return result;
}

/** Ikki ro'yxat ko'rinish jihatidan bir xilmi (so'rov natijasi o'zgarmagan bo'lsa — qayta render qilinmaydi). */
export function sameNotifications(a: AppNotification[] | null, b: AppNotification[]): boolean {
  if (!a || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (x.id !== y.id || x.isRead !== y.isRead || x.title !== y.title || x.body !== y.body || x.createdAt !== y.createdAt) return false;
  }
  return true;
}

export interface DaySection<T> {
  title: string;
  items: T[];
}

/** Guruhlarni kun sarlavhalari bo'yicha bo'ladi; faqat birinchi [limit] ta guruh olinadi ("Yana ko'rsatish"). */
export function sectionsByDay(groups: NotificationGroup[], dayTitle: (iso: string | null) => string, limit = Infinity): DaySection<NotificationGroup>[] {
  const out: DaySection<NotificationGroup>[] = [];
  const n = Math.min(limit, groups.length);
  for (let i = 0; i < n; i++) {
    const g = groups[i];
    const title = dayTitle(g.items[0].createdAt);
    if (out[out.length - 1]?.title !== title) out.push({ title, items: [] });
    out[out.length - 1].items.push(g);
  }
  return out;
}
