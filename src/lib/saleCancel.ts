// M-1: sotuvni bekor qilish — mijozga qaytarilgan va ushlab qolingan pul (server `sales-cancel.ts` bilan bir xil qoida).
import type { Sale, SaleCancel } from '../api/types';
import { formatMoney } from './format';

/** Qaytarilgan summa xatosi: 0 … to'langan (butun son). `null` — to'g'ri. */
export function refundError(paid: number, refund: number): string | null {
  if (!Number.isFinite(refund) || refund < 0 || !Number.isInteger(refund)) return 'Summa 0 dan kam bo‘lmasin';
  if (refund > paid) return `To‘langan summadan (${formatMoney(paid)}) oshmasin`;
  return null;
}

/** Ushlab qolingan = to'langan − qaytarilgan (manfiy emas). */
export const keptOf = (paid: number, refund: number) => Math.max(0, paid - refund);

/** "Bekor qilingan · qaytarildi $X · ushlab qolindi $Y"; eski bekor qilishda (summa yozilmagan) — faqat "Bekor qilingan". */
export function cancelLine(cancel: SaleCancel | null | undefined): string {
  if (!cancel || cancel.refundAmount === null) return 'Bekor qilingan';
  return `Bekor qilingan · qaytarildi ${formatMoney(cancel.refundAmount)} · ushlab qolindi ${formatMoney(cancel.keptAmount)}`;
}

/** Oy (`YYYY-MM`) bo'yicha mijozlarga qaytarilgan summa — bekor qilingan kuni kassadan chiqim. */
export function refundsByMonth(cancelled: Sale[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of cancelled) {
    const c = s.cancel;
    if (s.status !== 'cancelled' || !c || !c.refundAmount || !c.refundDate) continue;
    const k = c.refundDate.slice(0, 7);
    out.set(k, (out.get(k) ?? 0) + c.refundAmount);
  }
  return out;
}
