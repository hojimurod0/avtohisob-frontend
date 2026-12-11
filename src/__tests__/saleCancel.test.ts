import { describe, expect, it } from 'vitest';
import { mapProfitReport, mapSale } from '../api/mappers';
import type { Payment, Sale } from '../api/types';
import { saleStatusLabel, summarizeSale } from '../lib/installment';
import { localProfitReport } from '../lib/profitReport';
import { cancelLine, keptOf, refundError, refundsByMonth } from '../lib/saleCancel';

// Audit (M-1) misoli: iyulda $12 000 nasiya, jami to'langan $8 000, 10.12 da bekor: $6 500 qaytarildi, $1 500 ushlab qolindi.
const sale = (extra: Partial<Sale> = {}): Sale =>
  ({ id: 's1', carId: 'c1', saleDate: '2026-07-05', price: 12000, type: 'plan', months: 8, status: 'cancelled', legacy: false, ...extra }) as unknown as Sale;
const pay = (id: string, date: string, amount: number, extra: Partial<Payment> = {}): Payment =>
  ({ id, saleId: 's1', date, amount, kind: 'installment', isVoided: false, contractAmount: null, ...extra }) as unknown as Payment;
const PAYS = [
  pay('p1', '2026-07-05', 4000, { kind: 'down' }),
  pay('p2', '2026-08-05', 1000),
  pay('p3', '2026-09-05', 1000),
  pay('p4', '2026-10-05', 1000),
  pay('p5', '2026-11-05', 1000),
];
const CANCEL = { cancelledAt: '2026-12-10T08:00:00.000Z', reason: 'Mijoz qaytardi', refundAmount: 6500, refundDate: '2026-12-10', keptAmount: 1500, by: 'Egasi' };

describe('M-1: qaytarilgan summa (bekor qilish oynasi)', () => {
  it('0 … to‘langan; manfiy, kasr va ortig‘i — xato', () => {
    expect(refundError(8000, 8000)).toBeNull();
    expect(refundError(8000, 0)).toBeNull();
    expect(refundError(8000, 6500)).toBeNull();
    expect(refundError(8000, 8001)).toMatch(/oshmasin/);
    expect(refundError(8000, -1)).not.toBeNull();
    expect(refundError(8000, 10.5)).not.toBeNull();
    expect(keptOf(8000, 6500)).toBe(1500);
    expect(keptOf(8000, 9000)).toBe(0);
  });

  it('sotuv qatori: "Bekor qilingan · qaytarildi … · ushlab qolindi …"; eski bekor qilishda faqat holat', () => {
    expect(cancelLine(CANCEL)).toMatch(/^Bekor qilingan · qaytarildi .*6.?500 · ushlab qolindi .*1.?500$/);
    expect(cancelLine({ ...CANCEL, refundAmount: null, keptAmount: 0 })).toBe('Bekor qilingan');
    expect(cancelLine(null)).toBe('Bekor qilingan');
  });

  it('server javobi: cancel bloki o‘qiladi; faol sotuvda null', () => {
    const s = mapSale({
      id: 's1',
      car_id: 'c1',
      status: 'cancelled',
      cancel: { cancelled_at: CANCEL.cancelledAt, reason: 'Mijoz qaytardi', refund_amount: 6500, refund_date: '2026-12-10', kept_amount: 1500, by: 'Egasi' },
    });
    expect(s.status).toBe('cancelled');
    expect(s.cancel).toEqual(CANCEL);
    expect(mapSale({ id: 's2', status: 'active', cancel: null }).cancel).toBeNull();
    expect(mapSale({ id: 's3', status: 'cancelled', cancel: { refund_amount: null } }).cancel?.refundAmount).toBeNull();
  });

  it('holat yorlig‘i: bekor qilinganda kechikish ko‘rsatilmaydi', () => {
    const s = sale({ cancel: CANCEL });
    const sum = summarizeSale(s, PAYS, '2027-03-01');
    expect(saleStatusLabel(s, sum)).toEqual({ text: 'Bekor qilingan', tone: 'bad' });
  });
});

describe('M-1: zaxira hisobot (server profit-report.ts bilan bir xil)', () => {
  const input = (s: Sale) => ({
    sales: [s],
    profitOf: () => ({ profit: null }) as never,
    paymentsOf: (id: string) => PAYS.filter((p) => p.saleId === id),
    overheads: [],
    stockExpenses: { amount: 0, carsCount: 0 },
  });

  it('o‘tgan oylar kassasi saqlanadi; dekabrda −6 500; ushlab qolingan sof foydada', () => {
    const r = localProfitReport(input(sale({ cancel: CANCEL })));
    const m = (k: string) => r.byMonth.find((x) => x.month === k)!;
    expect(m('2026-07').planReceived).toBe(4000);
    expect(m('2026-11').planReceived).toBe(1000);
    expect(m('2026-12')).toMatchObject({ planReceived: -6500, refunded: 6500, cancelKept: 1500, netProfit: 1500 });
    expect(r.salesCount).toBe(0); // bekor qilingan sotuv foydaga kirmaydi
    expect(r.cash).toMatchObject({ received: 1500, refunded: 6500, refundsCount: 1 });
    expect(r.netProfit).toBe(1500);
  });

  it('davr filtri: noyabr — qaytarish yo‘q; dekabr — faqat qaytarish', () => {
    const nov = localProfitReport(input(sale({ cancel: CANCEL })), { from: '2026-11-01', to: '2026-11-30' });
    expect(nov.cash.received).toBe(1000);
    expect(nov.cancelKept).toBe(0);
    const dec = localProfitReport(input(sale({ cancel: CANCEL })), { from: '2026-12-01', to: '2026-12-31' });
    expect(dec.cash.received).toBe(-6500);
    expect(dec.cancelKept).toBe(1500);
  });

  it('eski bekor qilish (to‘lovlar void, summa yo‘q) — hech qayerga kirmaydi', () => {
    const voided = PAYS.map((p) => ({ ...p, isVoided: true }));
    const r = localProfitReport({ ...input(sale({ cancel: { ...CANCEL, refundAmount: null, refundDate: null, keptAmount: 0 } })), paymentsOf: () => voided });
    expect(r.cash.received).toBe(0);
    expect(r.netProfit).toBe(0);
    expect(r.byMonth).toEqual([]);
  });

  it('oylar bo‘yicha qaytarishlar (daromad/nasiya ro‘yxatlari uchun)', () => {
    const m = refundsByMonth([sale({ cancel: CANCEL }), sale({ id: 's2', cancel: { ...CANCEL, refundAmount: 500 } }), sale({ id: 's3', status: 'active' })]);
    expect([...m.entries()]).toEqual([['2026-12', 7000]]);
  });

  it('server javobidagi yangi maydonlar o‘qiladi', () => {
    const r = mapProfitReport({
      net_profit: 1500,
      cancel_kept: 1500,
      cancel_count: 1,
      cash: { received: 1500, refunded: 6500, refunds_count: 1, plan_sales: { received: 1500, refunded: 6500 } },
      by_month: [{ month: '2026-12', plan_received: -6500, refunded: 6500, cancel_kept: 1500 }],
    });
    expect(r).toMatchObject({ cancelKept: 1500, cancelCount: 1, cash: { received: 1500, refunded: 6500, refundsCount: 1, planSales: { refunded: 6500 } } });
    expect(r.byMonth[0]).toMatchObject({ planReceived: -6500, refunded: 6500, cancelKept: 1500 });
  });
});
