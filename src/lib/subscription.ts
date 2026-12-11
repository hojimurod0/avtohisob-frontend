// Obuna tugashi haqida ogohlantirish: faqat salon egasiga, tugashiga 7 kun va undan kam qolganda.
import type { AppUser } from '../api/types';

/** Shu kundan boshlab ogohlantirish chiqadi. */
export const SUBSCRIPTION_WARN_DAYS = 7;

export interface SubscriptionNotice {
  text: string;
  /** `bad` — 1 kun va kam (qizil), aks holda `warn`. */
  tone: 'warn' | 'bad';
  daysLeft: number;
}

/** `YYYY-MM-DD` → `KUN.OY.YIL`. */
export function formatPaidUntil(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}.${m}.${y}`;
}

/** Egasi uchun ogohlantirish; xodim, muddatsiz obuna yoki 7 kundan ko'p qolgan bo'lsa — `null`. */
export function subscriptionNotice(user: Pick<AppUser, 'role' | 'subscription'> | null | undefined): SubscriptionNotice | null {
  if (!user || user.role === 'staff') return null;
  const sub = user.subscription;
  if (!sub || sub.daysLeft > SUBSCRIPTION_WARN_DAYS) return null;
  const date = formatPaidUntil(sub.paidUntil);
  const when = sub.daysLeft <= 0 ? 'bugun tugaydi' : `${date} kuni tugaydi (${sub.daysLeft} kun qoldi)`;
  const text = sub.daysLeft <= 0 ? `Obuna ${when} (${date}). Uzaytirish uchun administrator bilan bog‘laning.` : `Obuna ${when}. Uzaytirish uchun administrator bilan bog‘laning.`;
  return { text, tone: sub.daysLeft <= 1 ? 'bad' : 'warn', daysLeft: sub.daysLeft };
}
