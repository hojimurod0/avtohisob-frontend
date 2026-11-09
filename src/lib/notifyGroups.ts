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
