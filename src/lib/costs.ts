// Tannarx, xarajatlar va foyda hisobi.
// Mashina olingan narxi serverda mashinaning xarajati sifatida saqlanadi (sarlavha: PURCHASE_TITLE),
// qolgan xarajatlar (ta'mir, bo'yoq, hujjat...) — oddiy xarajat. Tannarx = olingan narx + xarajatlar.
import type { Car, Expense, Overhead, Sale } from '../api/types';
import { monthKey } from './dates';

export const PURCHASE_TITLE = 'Mashina olingan narxi';

export const isPurchase = (e: Pick<Expense, 'title'>) => e.title.trim().toLowerCase() === PURCHASE_TITLE.toLowerCase();

/** Mashina xarajatlari uchun tez tanlanadigan nomlar. */
export const EXPENSE_PRESETS = [
  'Ta’mir',
  'Ehtiyot qism',
  'Bo‘yoq ishlari',
  'Polirovka va tonirovka',
  'Hujjat rasmiylashtirish',
  'Vositachi haqi',
  'Transport',
  'Yoqilg‘i',
  'Yuvish',
];

/** Umumiy (biznes) xarajat turlari. */
export const OVERHEAD_CATEGORIES = ['Ijara', 'Xodimlar oyligi', 'Reklama', 'Kommunal to‘lovlar', 'Soliq', 'Aloqa va internet', 'Boshqa'];

export interface CarCost {
  /** Mashina olingan narxi. */
  purchase: number;
  /** Qo'shimcha xarajatlar (ta'mir, hujjat va h.k.). */
  extra: number;
  /** To'liq tannarx. */
  total: number;
  /** Olingan narxi kiritilganmi — usiz foyda hisoblanmaydi (mobil ilovadagi qoida bilan bir xil). */
  known: boolean;
  /** Xarajatlar ro'yxati serverdan yuklanganmi (aks holda — mashina ro'yxatidagi jami summa). */
  loaded: boolean;
}

export function carCost(car: Car | undefined, expenses?: Expense[]): CarCost {
  if (!car) return { purchase: 0, extra: 0, total: 0, known: false, loaded: false };
  if (expenses) {
    const bought = expenses.filter(isPurchase).reduce((a, e) => a + e.amount, 0);
    const extra = expenses.filter((e) => !isPurchase(e)).reduce((a, e) => a + e.amount, 0);
    const purchase = bought || car.purchasePrice;
    return { purchase, extra, total: purchase + extra, known: purchase > 0, loaded: true };
  }
  // Xarajatlar yuklanmagan: serverdagi v3 maydonlari. `total_expenses` olingan narxni ham o'z ichiga oladi —
  // `purchasePrice + totalExpenses` ikki marta hisoblardi, shuning uchun tannarx = `costTotal`.
  // Foyda faqat olingan narxi kiritilganda (server `profit` qoidasi va yuklangan shox bilan bir xil).
  // Eski versiyadan qolgan offline nusxada `costTotal` bo'lmasligi mumkin — u holda `totalExpenses` (u ham olingan narx bilan).
  const purchase = car.purchasePrice || 0;
  const total = Number.isFinite(car.costTotal) ? car.costTotal : car.totalExpenses || 0;
  return { purchase, extra: Math.max(0, total - purchase), total, known: purchase > 0, loaded: false };
}

export interface SaleProfit {
  sale: Sale;
  car: Car | undefined;
  revenue: number;
  cost: CarCost;
  /** null — tannarx kiritilmagan, foyda hisoblanmaydi. */
  profit: number | null;
  /** Foyda / sotuv narxi. */
  margin: number | null;
}

export function saleProfit(sale: Sale, car: Car | undefined, expenses?: Expense[]): SaleProfit {
  const cost = carCost(car, expenses);
  const profit = cost.known ? sale.price - cost.total : null;
  return { sale, car, revenue: sale.price, cost, profit, margin: profit !== null && sale.price > 0 ? profit / sale.price : null };
}

export interface ProfitTotals {
  count: number;
  revenue: number;
  /** Tannarxi ma'lum sotuvlar bo'yicha. */
  cost: number;
  purchase: number;
  extra: number;
  gross: number;
  knownCount: number;
  unknownCount: number;
  knownRevenue: number;
}

export function totalsOf(rows: SaleProfit[]): ProfitTotals {
  const t: ProfitTotals = { count: rows.length, revenue: 0, cost: 0, purchase: 0, extra: 0, gross: 0, knownCount: 0, unknownCount: 0, knownRevenue: 0 };
  for (const r of rows) {
    t.revenue += r.revenue;
    if (r.profit === null) {
      t.unknownCount++;
      continue;
    }
    t.knownCount++;
    t.knownRevenue += r.revenue;
    t.cost += r.cost.total;
    t.purchase += r.cost.purchase;
    t.extra += r.cost.extra;
    t.gross += r.profit;
  }
  return t;
}

/** Davr: "2026-11" (oy), "2026" (yil) yoki "all". */
export type Period = string;

export function inPeriod(date: string, period: Period): boolean {
  if (period === 'all') return true;
  if (period.length === 4) return date.startsWith(period);
  return monthKey(date) === period;
}

export const overheadTotal = (list: Overhead[], period: Period) => list.filter((o) => inPeriod(o.date, period)).reduce((a, o) => a + o.amount, 0);

/** Foiz: 0.1834 → "18,3%" */
export function pct(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${(Math.round(v * 1000) / 10).toString().replace('.', ',')}%`;
}
