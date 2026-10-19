// Foyda (mobil ilovadagi profit.dart bilan bir xil).
// Tannarx = mashinaning barcha xarajatlari (olingan narxi + ta'mir, hujjat...).
// Foyda = shartnoma summasi − tannarx. Qo'lga tushgan = tushgan pul − tannarx.
import type { Sale } from '../api/types';
import { contractTotal } from './installment';

/** Mashinaning olingan narxi shu nom bilan xarajat sifatida yoziladi (server alohida maydonni qabul qilmaydi). */
export const PURCHASE_EXPENSE_TITLE = 'Mashina olingan narxi';

export interface SaleProfit {
  sale: Sale;
  cost: number;
  paid: number;
  revenue: number;
  profit: number;
  realized: number;
  hasCost: boolean;
}

export function saleProfit(sale: Sale, cost: number, paid: number): SaleProfit {
  const revenue = contractTotal(sale);
  return { sale, cost, paid, revenue, profit: revenue - cost, realized: paid - cost, hasCost: cost > 0 };
}

export interface ProfitSummary {
  items: SaleProfit[];
  counted: SaleProfit[];
  missingCost: SaleProfit[];
  revenue: number;
  cost: number;
  profit: number;
  realized: number;
  pending: number;
  margin: number;
}

export function profitForMonth(sales: Sale[], month: string, costOf: (carId: string) => number, paidOf: (s: Sale) => number): ProfitSummary {
  const items = sales
    .filter((s) => s.saleDate.slice(0, 7) === month)
    .map((s) => saleProfit(s, costOf(s.carId), paidOf(s)))
    .sort((a, b) => b.sale.saleDate.localeCompare(a.sale.saleDate));
  const counted = items.filter((i) => i.hasCost);
  const sum = (f: (i: SaleProfit) => number) => counted.reduce((a, i) => a + f(i), 0);
  const revenue = sum((i) => i.revenue);
  const cost = sum((i) => i.cost);
  const profit = sum((i) => i.profit);
  const realized = sum((i) => Math.max(0, i.realized));
  return { items, counted, missingCost: items.filter((i) => !i.hasCost), revenue, cost, profit, realized, pending: profit - realized, margin: cost ? (profit / cost) * 100 : 0 };
}
