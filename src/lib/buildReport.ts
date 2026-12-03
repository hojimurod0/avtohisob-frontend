// "Ma'lumotlarni saqlash" hisobotining ma'lumotini tayyorlash (sof funksiya — ekran, PDF va Word uchun bitta manba).
import type { Car, Expense, Overhead, Payment, Sale } from '../api/types';
import { sum, type Entry, type ExpenseRow, type Report } from '../components/reportParts';
import { isPurchase, type CarCost, type SaleProfit } from './costs';
import { effectiveAmount, type SaleSummary } from './installment';
import type { Period } from './reportPeriod';

export interface ReportInput {
  period: Period;
  cars: Car[];
  sales: Sale[];
  payments: Payment[];
  overheads: Overhead[];
  expensesOf: (carId: string) => Expense[] | undefined;
  costOf: (car: Car | undefined) => CarCost;
  summaryOf: (s: Sale) => SaleSummary;
  profitOf: (s: Sale) => SaleProfit;
}

export function buildReport({ period: p, cars, sales, payments, overheads, expensesOf, costOf, summaryOf, profitOf }: ReportInput): Report {
  const inR = (d: string | null | undefined) => !!d && d.slice(0, 10) >= p.from && d.slice(0, 10) <= p.to;
  const saleById = new Map(sales.map((s) => [s.id, s]));
  const legacyCars = new Set(sales.filter((s) => s.legacy).map((s) => s.carId));
  const bought = cars.filter((c) => !legacyCars.has(c.id) && inR(c.createdAt)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const sold = sales.filter((s) => s.status !== 'cancelled' && inR(s.saleDate)).sort((a, b) => a.saleDate.localeCompare(b.saleDate));
  const pays = payments
    .filter((x) => !x.isVoided && inR(x.date) && saleById.has(x.saleId))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((x) => ({ payment: x, sale: saleById.get(x.saleId)! }));
  const carMap = new Map(cars.map((c) => [c.id, c]));
  const saleOfCar = new Map(sales.filter((s) => s.status !== 'cancelled').map((s) => [s.carId, s]));
  const paysBySale = new Map<string, Payment[]>();
  for (const x of payments) if (!x.isVoided) paysBySale.set(x.saleId, [...(paysBySale.get(x.saleId) ?? []), x]);

  const entries: Entry[] = [...new Set([...bought.map((c) => c.id), ...sold.map((s) => s.carId)])]
    .map((id) => {
      const car = carMap.get(id);
      const sale = saleOfCar.get(id);
      const cost = costOf(car);
      const pr = sale ? profitOf(sale) : null;
      return {
        key: id,
        date: sale?.legacy ? sale.saleDate : car?.createdAt ?? sale?.saleDate ?? '',
        model: car?.model ?? sale?.car?.model ?? 'Mashina',
        year: car?.year ?? sale?.car?.year ?? null,
        plate: car?.plate ?? sale?.car?.plate ?? '',
        car,
        sale,
        summary: sale ? summaryOf(sale) : undefined,
        payments: sale ? (paysBySale.get(sale.id) ?? []).sort((a, b) => a.date.localeCompare(b.date)) : [],
        expenses: (expensesOf(id) ?? []).filter((x) => !isPurchase(x)).sort((a, b) => a.date.localeCompare(b.date)),
        purchase: cost.purchase,
        extra: cost.extra,
        profit: pr ? pr.profit : null,
      } satisfies Entry;
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.model.localeCompare(b.model));

  const name = (c: Car) => `${c.model} ${c.plate}`.trim();
  const expenses: ExpenseRow[] = [
    ...cars.flatMap((c) => (expensesOf(c.id) ?? []).filter((e) => !isPurchase(e)).map((e) => ({ id: e.id, date: e.date, car: name(c), title: e.title, note: '', amount: e.amount }))),
    ...overheads.map((o) => ({ id: o.id, date: o.date, car: 'Umumiy xarajat', title: o.category, note: o.note, amount: o.amount })),
  ]
    .filter((e) => inR(e.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    title: p.title,
    period: p.label,
    fileName: `${p.title} ${p.label}`,
    bought,
    sold,
    entries,
    payments: pays,
    expenses,
    totals: {
      boughtSum: sum(bought, (c) => costOf(c).purchase),
      soldSum: sum(sold, (s) => s.price),
      cashCount: sold.filter((s) => s.type === 'cash').length,
      planCount: sold.filter((s) => s.type === 'plan').length,
      received: sum(pays, (x) => effectiveAmount(x.payment)),
      spent: sum(expenses, (e) => e.amount),
    },
  };
}
