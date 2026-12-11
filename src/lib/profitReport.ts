// BL-01: davr foydasi serverda (`GET /reports/profit`). Bu fayl — sahifalar uchun yordamchilar:
//  - davr chegaralari (oy / yil) va `by_month` dagi bo'sh oylarni 0 bilan to'ldirish;
//  - `localProfitReport` — FAQAT ZAXIRA: internet yo'q (offline nusxa), server xatosi va sinov (mock) rejimi uchun.
//    Qoidalar backend `profit-report.ts` bilan bir xil (bl-01-qoidalar.md). Onlayn rejimda raqamlar serverdan olinadi.
import type { DateStr, Overhead, Payment, ProfitCashBucket, ProfitFigures, ProfitMonth, ProfitReport, Sale } from '../api/types';
import type { SaleProfit } from './costs';
import { addMonthKey, monthKey } from './dates';
import { isCashLike } from './legacy';
import { effectiveAmount } from './installment';

/** Oyning oxirgi kuni: "2026-02" → "2026-02-28". */
export function monthEnd(key: string): DateStr {
  const [y, m] = key.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${key}-${String(last).padStart(2, '0')}`;
}

export const monthStart = (key: string): DateStr => `${key}-01`;

export interface DateRange {
  from?: DateStr;
  to?: DateStr;
}

export const monthRange = (key: string): DateRange => ({ from: monthStart(key), to: monthEnd(key) });
export const yearRange = (year: number): DateRange => ({ from: `${year}-01-01`, to: `${year}-12-31` });
/** `last` oyi bilan tugaydigan `count` oy (diagramma uchun). */
export const monthsRange = (last: string, count: number): DateRange => ({ from: monthStart(addMonthKey(last, 1 - count)), to: monthEnd(last) });

export const emptyFigures = (): ProfitFigures => ({
  salesCount: 0,
  knownCount: 0,
  unknownCount: 0,
  revenue: 0,
  knownRevenue: 0,
  purchase: 0,
  carExpenses: 0,
  cost: 0,
  grossProfit: 0,
  overheads: 0,
  overheadsCount: 0,
  expensesTotal: 0,
  cancelKept: 0,
  cancelCount: 0,
  netProfit: 0,
});

export const emptyMonth = (month: string): ProfitMonth => ({ month, ...emptyFigures(), cashReceived: 0, planReceived: 0, refunded: 0 });

/** Hisobotdagi bitta oy; u oyda faoliyat bo'lmagan bo'lsa — nollar. */
export const monthOf = (report: ProfitReport | null | undefined, key: string): ProfitMonth => report?.byMonth.find((m) => m.month === key) ?? emptyMonth(key);

/** `by_month` da bo'sh oylar yo'q — so'ralgan har oy uchun qator (yo'g'i 0 bilan). */
export function fillMonths(report: ProfitReport | null | undefined, keys: string[]): ProfitMonth[] {
  const map = new Map((report?.byMonth ?? []).map((m) => [m.month, m]));
  return keys.map((k) => map.get(k) ?? emptyMonth(k));
}

/** Hosila maydonlar (backend `finish` bilan bir xil). */
function finish<T extends ProfitFigures>(f: T): T {
  f.unknownCount = f.salesCount - f.knownCount;
  f.cost = f.purchase + f.carExpenses;
  f.grossProfit = f.knownRevenue - f.cost;
  f.expensesTotal = f.carExpenses + f.overheads;
  f.netProfit = f.grossProfit - f.overheads + f.cancelKept;
  return f;
}

const inRange = (d: DateStr, { from, to }: DateRange) => (!from || d >= from) && (!to || d <= to);

export interface LocalProfitInput {
  /**
   * Bekor qilinganlari sotuv/foydaga kirmaydi, lekin (M-1) ularning to'lovlari kassada, qaytarilgani bekor
   * qilingan kuni chiqim, ushlab qolingani daromad. Avvalgilar (`legacy`) — faqat sanaladi.
   */
  sales: Sale[];
  profitOf: (s: Sale) => SaleProfit;
  paymentsOf: (saleId: string) => Payment[];
  overheads: Overhead[];
  /** Ombordagi mashinalar xarajatlari (olingan narxsiz). */
  stockExpenses: { amount: number; carsCount: number };
}

/**
 * ZAXIRA hisob: server hisoboti olinmaganda (offline, xato) va sinov rejimida. Natija server javobi shaklida,
 * shuning uchun sahifa ikkala manbani bir xil ko'rsatadi.
 */
export function localProfitReport(input: LocalProfitInput, range: DateRange = {}): ProfitReport {
  const months = new Map<string, ProfitMonth>();
  const at = (key: string) => {
    let m = months.get(key);
    if (!m) months.set(key, (m = emptyMonth(key)));
    return m;
  };
  const bucket = (): ProfitCashBucket => ({ received: 0, refunded: 0, paymentsCount: 0, soldCount: 0 });
  const cash = { received: 0, paymentsCount: 0, refunded: 0, refundsCount: 0, cashSales: bucket(), planSales: bucket() };
  let legacyCount = 0;

  for (const s of input.sales) {
    const cancelled = s.status === 'cancelled';
    if (!cancelled && inRange(s.saleDate, range)) {
      (isCashLike(s) ? cash.cashSales : cash.planSales).soldCount++;
      if (s.legacy) legacyCount++;
      else {
        const p = input.profitOf(s);
        const m = at(monthKey(s.saleDate));
        m.salesCount++;
        m.revenue += s.price;
        if (p.profit !== null) {
          m.knownCount++;
          m.knownRevenue += p.revenue;
          m.purchase += p.cost.purchase;
          m.carExpenses += p.cost.extra;
        }
      }
    }
    // Kassa: to'lov sanasi bo'yicha, avvalgi va bekor qilingan sotuvlar ham (eski bekor qilishda to'lovlar void).
    for (const pay of input.paymentsOf(s.id)) {
      if (pay.isVoided || !inRange(pay.date, range)) continue;
      const a = effectiveAmount(pay);
      const b = isCashLike(s) ? cash.cashSales : cash.planSales;
      b.received += a;
      b.paymentsCount++;
      cash.received += a;
      cash.paymentsCount++;
      const m = at(monthKey(pay.date));
      if (isCashLike(s)) m.cashReceived += a;
      else m.planReceived += a;
    }
    // M-1: qaytarilgan — bekor qilingan kuni chiqim; ushlab qolingan — shu kuni daromad.
    const c = cancelled ? s.cancel : null;
    if (c && c.refundAmount !== null && c.refundDate && inRange(c.refundDate, range)) {
      const r = c.refundAmount;
      const b = isCashLike(s) ? cash.cashSales : cash.planSales;
      b.received -= r;
      b.refunded += r;
      cash.received -= r;
      cash.refunded += r;
      if (r > 0) cash.refundsCount++;
      const m = at(monthKey(c.refundDate));
      if (isCashLike(s)) m.cashReceived -= r;
      else m.planReceived -= r;
      m.refunded += r;
      m.cancelKept += c.keptAmount;
      m.cancelCount++;
    }
  }
  for (const o of input.overheads) {
    if (!inRange(o.date, range)) continue;
    const m = at(monthKey(o.date));
    m.overheads += o.amount;
    m.overheadsCount++;
  }

  const byMonth = [...months.values()].sort((a, b) => a.month.localeCompare(b.month)).map(finish);
  const total = emptyFigures();
  for (const m of byMonth) {
    total.salesCount += m.salesCount;
    total.knownCount += m.knownCount;
    total.revenue += m.revenue;
    total.knownRevenue += m.knownRevenue;
    total.purchase += m.purchase;
    total.carExpenses += m.carExpenses;
    total.overheads += m.overheads;
    total.overheadsCount += m.overheadsCount;
    total.cancelKept += m.cancelKept;
    total.cancelCount += m.cancelCount;
  }
  finish(total);
  return {
    from: range.from ?? null,
    to: range.to ?? null,
    currency: 'USD',
    ...total,
    legacyCount,
    cash,
    stockExpenses: { ...input.stockExpenses },
    byMonth,
  };
}
