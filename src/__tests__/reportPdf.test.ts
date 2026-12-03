import { describe, expect, it } from 'vitest';
import type { Car, Expense, Overhead, Payment, Sale } from '../api/types';
import { buildReport } from '../lib/buildReport';
import { carCost, type SaleProfit } from '../lib/costs';
import type { SaleSummary } from '../lib/installment';
import { reportPdfHtml, safeFileName } from '../lib/savePdf';

const car = (id: string, createdAt: string, model: string, plate = '') => ({ id, createdAt, model, plate, year: 2022, price: 0 }) as unknown as Car;
const sale = (id: string, carId: string, saleDate: string, price: number, extra: Partial<Sale> = {}) =>
  ({ id, carId, saleDate, price, type: 'cash', status: 'active', buyerName: 'Shahzod', legacy: false, ...extra }) as unknown as Sale;
const pay = (id: string, saleId: string, date: string, amount: number, isVoided = false) => ({ id, saleId, date, amount, kind: 'cash', method: 'cash', isVoided }) as unknown as Payment;
const exp = (id: string, carId: string, date: string, title: string, amount: number) => ({ id, carId, date, title, amount }) as unknown as Expense;

describe('hisobot ma’lumoti (PDF/Word eksport uchun)', () => {
  const cars = [car('c1', '2026-11-03', 'Tracker', '01 E 105 EE'), car('c2', '2026-10-20', 'Cobalt'), car('c3', '2026-11-10', 'Lacetti')];
  const sales = [sale('s1', 'c2', '2026-11-05', 9_000), sale('s3', 'c3', '2026-11-12', 7_000, { status: 'cancelled' } as Partial<Sale>)];
  const payments = [pay('p1', 's1', '2026-11-05', 9_000), pay('p2', 's1', '2026-11-06', 500, true), pay('p3', 's1', '2026-12-01', 100)];
  const expenses: Record<string, Expense[]> = {
    c1: [exp('e0', 'c1', '2026-11-03', 'Mashina olingan narxi', 12_000), exp('e1', 'c1', '2026-11-04', 'Ta‘mir', 300)],
    c2: [exp('e2', 'c2', '2026-10-20', 'Mashina olingan narxi', 8_000)],
  };
  const overheads = [{ id: 'o1', date: '2026-11-15', category: 'Ijara', note: 'Noyabr', amount: 1_000 }, { id: 'o2', date: '2026-12-15', category: 'Ijara', note: '', amount: 1_000 }] as Overhead[];
  const expensesOf = (id: string) => expenses[id];
  const report = buildReport({
    period: { from: '2026-11-01', to: '2026-11-30', title: 'Oylik hisobot', label: 'Noyabr 2026' },
    cars,
    sales,
    payments,
    overheads,
    expensesOf,
    costOf: (c) => carCost(c, c ? expenses[c.id] : undefined),
    summaryOf: (s) => ({ paid: 9_000, remaining: 0, total: s.price, schedule: [] }) as unknown as SaleSummary,
    profitOf: (s) => ({ profit: s.price - 8_000 }) as unknown as SaleProfit,
  });

  it('davr ichidagi olingan/sotilgan mashinalar, bekor qilingan sotuv kirmaydi', () => {
    expect(report.fileName).toBe('Oylik hisobot Noyabr 2026');
    expect(report.bought.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(report.sold.map((s) => s.id)).toEqual(['s1']);
    expect(report.entries.map((e) => e.key)).toEqual(['c2', 'c1', 'c3']);
    expect(report.entries.find((e) => e.key === 'c3')?.sale).toBeUndefined();
    expect(report.totals).toMatchObject({ boughtSum: 12_000, soldSum: 9_000, cashCount: 1, planCount: 0 });
  });

  it('kassa: faqat davrdagi, bekor qilinmagan to‘lovlar', () => {
    expect(report.payments.map((x) => x.payment.id)).toEqual(['p1']);
    expect(report.totals.received).toBe(9_000);
  });

  it('xarajatlar: olingan narx kirmaydi, umumiy xarajat qo‘shiladi', () => {
    expect(report.expenses.map((e) => [e.title, e.car, e.amount])).toEqual([
      ['Ta‘mir', 'Tracker 01 E 105 EE', 300],
      ['Ijara', 'Umumiy xarajat', 1_000],
    ]);
    expect(report.totals.spent).toBe(1_300);
    expect(report.entries.find((e) => e.key === 'c1')).toMatchObject({ purchase: 12_000, extra: 300 });
  });
});

describe('PDF hujjat HTML', () => {
  const html = reportPdfHtml('<div class="report-doc"><h1>Oylik hisobot — Noyabr</h1></div>', 'Oylik <hisobot>: Noyabr/2026');

  it('oq A4 varaq, yorug‘ rang sxemasi (qorong‘i mavzuga bog‘liq emas)', () => {
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('size: A4 portrait');
    expect(html).toContain('background: #fff !important');
    expect(html).toContain('<meta name="color-scheme" content="light">');
    expect(html).not.toContain('var(--');
  });

  it('jadval sarlavhasi har sahifada takrorlanadi, qatorlar bo‘linmaydi, summalar o‘ngda', () => {
    expect(html).toContain('thead { display: table-header-group; }');
    expect(html).toMatch(/tr \{ break-inside: avoid; page-break-inside: avoid; \}/);
    expect(html).toMatch(/\.num \{ text-align: right;/);
  });

  it('sarlavha xavfsiz, o‘zbek harflari saqlanadi', () => {
    expect(html).toContain('<title>Oylik -hisobot-- Noyabr-2026</title>');
    expect(html).toContain('<meta charset="utf-8">');
    expect(safeFileName('Oʻzbek g‘ildirak — ’')).toBe('Oʻzbek g‘ildirak — ’');
    expect(safeFileName('  ')).toBe('Hisobot');
  });
});
