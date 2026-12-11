import { afterEach, describe, expect, it, vi } from 'vitest';
import { mapProfitReport } from '../api/mappers';
import { createRemoteRepository } from '../api/remote';
import type { Car, Expense, Overhead, Payment, Sale } from '../api/types';
import { inPeriod, overheadTotal, saleProfit, totalsOf } from '../lib/costs';
import { fillMonths, localProfitReport, monthEnd, monthOf, monthRange, monthsRange, yearRange } from '../lib/profitReport';

// bl-01-backend-handover.md dagi namuna javob.
const SAMPLE = {
  from: '2026-12-01',
  to: '2026-12-31',
  currency: 'USD',
  sales_count: 2,
  known_count: 1,
  unknown_count: 1,
  revenue: 20000,
  known_revenue: 12000,
  purchase: 10000,
  car_expenses: 450,
  cost: 10450,
  gross_profit: 1550,
  overheads: 750,
  overheads_count: 2,
  expenses_total: 1200,
  net_profit: 800,
  legacy_count: 1,
  cash: {
    received: 16200,
    payments_count: 4,
    cash_sales: { received: 12000, payments_count: 1, sold_count: 1 },
    plan_sales: { received: 4200, payments_count: 3, sold_count: 2 },
  },
  stock_expenses: { amount: 400, cars_count: 1 },
  by_month: [
    {
      month: '2026-12',
      sales_count: 2,
      known_count: 1,
      unknown_count: 1,
      revenue: 20000,
      known_revenue: 12000,
      purchase: 10000,
      car_expenses: 450,
      cost: 10450,
      gross_profit: 1550,
      overheads: 750,
      overheads_count: 2,
      expenses_total: 1200,
      net_profit: 800,
      cash_received: 12000,
      plan_received: 4200,
    },
    { month: '2026-10', net_profit: -50, overheads: 50, overheads_count: 1, expenses_total: 50, cash_received: 0, plan_received: 0 },
  ],
};

describe('mapProfitReport (BL-01)', () => {
  it('snake_case → camelCase, oylar o‘sish tartibida', () => {
    const r = mapProfitReport(SAMPLE);
    expect(r).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      currency: 'USD',
      salesCount: 2,
      knownCount: 1,
      unknownCount: 1,
      knownRevenue: 12000,
      purchase: 10000,
      carExpenses: 450,
      grossProfit: 1550,
      overheads: 750,
      expensesTotal: 1200,
      netProfit: 800,
      legacyCount: 1,
      stockExpenses: { amount: 400, carsCount: 1 },
    });
    expect(r.cash.cashSales).toEqual({ received: 12000, refunded: 0, paymentsCount: 1, soldCount: 1 });
    expect(r.cash.planSales).toEqual({ received: 4200, refunded: 0, paymentsCount: 3, soldCount: 2 });
    expect(r.byMonth.map((m) => m.month)).toEqual(['2026-10', '2026-12']);
    expect(r.byMonth[0]).toMatchObject({ netProfit: -50, salesCount: 0, cashReceived: 0 });
    expect(r.byMonth[1]).toMatchObject({ netProfit: 800, cashReceived: 12000, planReceived: 4200 });
  });

  it('butun davr: from/to null; noto‘g‘ri javob — xato (sahifa zaxiraga o‘tadi)', () => {
    expect(mapProfitReport({ ...SAMPLE, from: null, to: null }).from).toBeNull();
    expect(() => mapProfitReport(null)).toThrow();
    expect(() => mapProfitReport({ items: [] })).toThrow();
  });
});

describe('remote getProfitReport', () => {
  afterEach(() => vi.unstubAllGlobals());
  const ok = () => new Response(JSON.stringify({ success: true, data: SAMPLE }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  it('davr bilan va davrsiz so‘rov manzili', async () => {
    const fetch = vi.fn().mockImplementation(async () => ok());
    vi.stubGlobal('fetch', fetch);
    const repo = createRemoteRepository('http://x/api/v1', () => undefined);
    const r = await repo.getProfitReport('2026-12-01', '2026-12-31');
    expect(r.netProfit).toBe(800);
    expect(String(fetch.mock.calls[0][0])).toBe('http://x/api/v1/reports/profit?from=2026-12-01&to=2026-12-31');
    await repo.getProfitReport();
    expect(String(fetch.mock.calls[1][0])).toBe('http://x/api/v1/reports/profit');
  });
});

describe('davr chegaralari va bo‘sh oylar', () => {
  it('oy, yil, oxirgi N oy', () => {
    expect(monthEnd('2026-02')).toBe('2026-02-28');
    expect(monthEnd('2028-02')).toBe('2028-02-29');
    expect(monthEnd('2026-12')).toBe('2026-12-31');
    expect(monthRange('2026-04')).toEqual({ from: '2026-04-01', to: '2026-04-30' });
    expect(yearRange(2026)).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(monthsRange('2026-03', 6)).toEqual({ from: '2025-10-01', to: '2026-03-31' });
  });

  it('by_month dagi yo‘q oylar 0 bilan to‘ldiriladi', () => {
    const r = mapProfitReport(SAMPLE);
    const filled = fillMonths(r, ['2026-10', '2026-11', '2026-12']);
    expect(filled.map((m) => m.netProfit)).toEqual([-50, 0, 800]);
    expect(filled[1]).toMatchObject({ month: '2026-11', salesCount: 0, cashReceived: 0 });
    expect(monthOf(r, '2025-01').netProfit).toBe(0);
    expect(monthOf(null, '2026-12').netProfit).toBe(0);
  });
});

// --- Zaxira hisob: eski veb hisobi (costs.ts totalsOf/overheadTotal) bilan bir xil bo'lishi kerak. ---
const car = (id: string, status: Car['status'] = 'sold'): Car => ({ id, model: `M-${id}`, plate: '', status, purchasePrice: 0, totalExpenses: 0, expensesTotal: 0, costTotal: 0 }) as unknown as Car;
const sale = (id: string, carId: string, saleDate: string, price: number, extra: Partial<Sale> = {}): Sale =>
  ({ id, carId, saleDate, price, type: 'installment', months: 6, status: 'active', legacy: false, ...extra }) as unknown as Sale;
const exp = (id: string, carId: string, title: string, amount: number): Expense => ({ id, carId, date: '2026-01-01', title, amount });
const pay = (id: string, saleId: string, date: string, amount: number, extra: Partial<Payment> = {}): Payment =>
  ({ id, saleId, date, amount, kind: 'installment', isVoided: false, contractAmount: null, ...extra }) as unknown as Payment;

function fixture() {
  const cars = [car('c1'), car('c2'), car('c3'), car('c4'), car('c5'), car('s1', 'stock')];
  const expenses: Record<string, Expense[]> = {
    c1: [exp('e1', 'c1', 'Mashina olingan narxi', 10000), exp('e2', 'c1', 'Ta’mir', 300), exp('e3', 'c1', 'Hujjat', 100), exp('e4', 'c1', ' mashina OLINGAN narxi ', 0), exp('e5', 'c1', 'Yuvish', 50)],
    c2: [exp('e6', 'c2', 'Ta’mir', 200)], // olingan narx yo'q → noma'lum
    c3: [exp('e7', 'c3', 'Mashina olingan narxi', 5000)],
    c4: [exp('e8', 'c4', 'Mashina olingan narxi', 7000)],
    c5: [exp('e9', 'c5', 'Mashina olingan narxi', 1)],
    s1: [exp('e10', 's1', 'Mashina olingan narxi', 9000), exp('e11', 's1', 'Bo‘yoq', 400)],
  };
  const sales = [
    sale('a', 'c1', '2026-12-05', 12000, { type: 'cash', months: 0 }),
    sale('b', 'c2', '2026-12-10', 8000),
    sale('c', 'c3', '2026-11-20', 4500), // zarar
    sale('d', 'c4', '2026-12-15', 9000, { status: 'cancelled' }), // bekor — kirmaydi
    sale('e', 'c5', '2026-12-01', 3000, { legacy: true }), // avvalgi — foydaga kirmaydi, kassaga kiradi
  ];
  const payments = [
    pay('p1', 'a', '2026-12-05', 12000, { kind: 'cash' }),
    pay('p2', 'b', '2026-12-10', 3000, { kind: 'down' }),
    pay('p3', 'b', '2026-12-20', 1000, { contractAmount: 1200 }),
    pay('p4', 'b', '2026-12-21', 999, { isVoided: true }),
    pay('p5', 'd', '2026-12-15', 9000, { isVoided: true }), // eski bekor qilish: to'lovlari void (M-1 dan oldin)
    pay('p6', 'e', '2026-12-02', 500),
    pay('p7', 'c', '2026-11-20', 4500),
  ];
  const overheads: Overhead[] = [
    { id: 'o1', date: '2026-12-01', category: 'Ijara', amount: 500, note: '' },
    { id: 'o2', date: '2026-12-31', category: 'Reklama', amount: 250, note: '' },
    { id: 'o3', date: '2026-10-15', category: 'Ijara', amount: 50, note: '' },
  ];
  const carMap = new Map(cars.map((c) => [c.id, c]));
  const profitOf = (s: Sale) => saleProfit(s, carMap.get(s.carId), expenses[s.carId]);
  const paymentsOf = (id: string) => payments.filter((p) => p.saleId === id);
  return { sales, payments, overheads, profitOf, paymentsOf, input: { sales, profitOf, paymentsOf, overheads, stockExpenses: { amount: 400, carsCount: 1 } } };
}

/** ProfitPage'ning BL-01 dan oldingi hisobi (asos). */
function oldWebFigures(f: ReturnType<typeof fixture>, period: string) {
  const own = f.sales.filter((s) => s.status !== 'cancelled' && !s.legacy);
  const t = totalsOf(own.filter((s) => inPeriod(s.saleDate, period)).map(f.profitOf));
  const overhead = overheadTotal(f.overheads, period);
  return { knownRevenue: t.knownRevenue, purchase: t.purchase, expenses: t.extra + overhead, net: t.knownRevenue - t.purchase - t.extra - overhead, known: t.knownCount, unknown: t.unknownCount };
}

describe('localProfitReport — zaxira hisob (offline / server xatosi / sinov rejimi)', () => {
  it('backend namunasi: 10 000 + 300 + 100 + 50 = 10 450 → foyda 1 550, sof 800', () => {
    const r = localProfitReport(fixture().input, monthRange('2026-12'));
    expect(r).toMatchObject({
      salesCount: 2,
      knownCount: 1,
      unknownCount: 1,
      revenue: 20000,
      knownRevenue: 12000,
      purchase: 10000,
      carExpenses: 450,
      cost: 10450,
      grossProfit: 1550,
      overheads: 750,
      overheadsCount: 2,
      expensesTotal: 1200,
      netProfit: 800,
      legacyCount: 1,
      stockExpenses: { amount: 400, carsCount: 1 },
    });
    // Kassa: void va bekor qilingan sotuv to'lovi yo'q, kontrakt summasi, avvalgi sotuv to'lovi bor.
    expect(r.cash.cashSales).toEqual({ received: 12000, refunded: 0, paymentsCount: 1, soldCount: 1 });
    expect(r.cash.planSales).toEqual({ received: 3000 + 1200 + 500, refunded: 0, paymentsCount: 3, soldCount: 2 });
    expect(r.byMonth.map((m) => m.month)).toEqual(['2026-12']);
  });

  it('eski veb hisobi bilan aynan teng (oy, yil, hammasi)', () => {
    const f = fixture();
    const cases: [string, ReturnType<typeof monthRange>][] = [
      ['2026-12', monthRange('2026-12')],
      ['2026-11', monthRange('2026-11')],
      ['2026-10', monthRange('2026-10')],
      ['2026', yearRange(2026)],
      ['all', {}],
    ];
    for (const [period, range] of cases) {
      const r = localProfitReport(f.input, range);
      const old = oldWebFigures(f, period);
      expect({ period, kr: r.knownRevenue, p: r.purchase, x: r.expensesTotal, n: r.netProfit, k: r.knownCount, u: r.unknownCount }).toEqual({
        period,
        kr: old.knownRevenue,
        p: old.purchase,
        x: old.expenses,
        n: old.net,
        k: old.known,
        u: old.unknown,
      });
    }
  });

  it('oyma-oy diagramma: oylar yig‘indisi davr jamiga teng, faqat avvalgi sotuvli oy yo‘q', () => {
    const f = fixture();
    const r = localProfitReport(f.input, yearRange(2026));
    expect(r.byMonth.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(r.byMonth.reduce((a, m) => a + m.netProfit, 0)).toBe(r.netProfit);
    expect(monthOf(r, '2026-11')).toMatchObject({ netProfit: -500, salesCount: 1, planReceived: 4500 });
    expect(monthOf(r, '2026-10').netProfit).toBe(oldWebFigures(f, '2026-10').net);
  });
});
