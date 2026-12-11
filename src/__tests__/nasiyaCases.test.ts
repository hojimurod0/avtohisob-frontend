import { describe, expect, it } from 'vitest';
import type { Payment, PaymentKind, Sale } from '../api/types';
import { dueDates, paymentDayOf } from '../lib/dates';
import { calculatePlan, plannedSchedule, previewPaymentDistribution, saleStatusLabel, summarizeSale } from '../lib/installment';
import table from './fixtures/nasiya-cases.json';

// Umumiy nasiya jadvali (O-7 to'lov kuni, M-2 boshlang'ich kamomadi): backend `nasiya-cases.spec.ts`
// va mobil `test/domain/nasiya_cases_test.dart` aynan shu jadvalni tekshiradi.

type SummaryCase = (typeof table.summaries)[number];

function saleOf(c: SummaryCase): Sale {
  const s = c.sale;
  const plan = calculatePlan(s.price, s.downPayment, s.months);
  return {
    id: 'sale-1',
    carId: 'car-1',
    car: null,
    buyerName: 'Ali',
    buyerPhone: '',
    passportNumber: '',
    passportPinfl: '',
    passportPhoto: '',
    passportPhotoBack: '',
    type: s.type as Sale['type'],
    saleDate: s.saleDate,
    price: s.price,
    downPayment: s.downPayment,
    actualDownPayment: s.actualDownPayment,
    months: s.months,
    firstDueDate: s.firstDueDate,
    monthlyPayment: plan.monthly,
    lastPayment: plan.lastMonthly,
    financed: plan.financed,
    note: '',
    promiseDate: null,
    promiseNote: '',
    status: 'active',
    createdAt: s.saleDate,
  };
}

const paymentsOf = (c: SummaryCase): Payment[] =>
  c.payments.map((p, i) => ({
    id: `p${i}`,
    saleId: 'sale-1',
    date: p.date,
    amount: p.amount,
    kind: p.kind as PaymentKind,
    method: 'cash',
    note: '',
    contractAmount: null,
    receiptNumber: '',
    isVoided: false,
    voidReason: '',
    voidedAt: null,
  }));

describe('Umumiy nasiya jadvali — to‘lov sanalari (O-7)', () => {
  it.each(table.dueDates.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    expect(paymentDayOf(c.saleDate, c.firstDueDate)).toBe(c.paymentDay);
    expect(dueDates(c.saleDate, c.firstDueDate, c.months)).toEqual(c.expected);
    // Sotish formasidagi reja ham xuddi shu sanalar (forma birinchi sanani doim yuboradi).
    const first = c.firstDueDate ?? c.expected[0];
    const planned = plannedSchedule(calculatePlan(1_000_000, 0, c.months), c.months, first, c.saleDate);
    expect(planned.map((p) => p.dueDate)).toEqual(c.expected);
  });
});

describe('Umumiy nasiya jadvali — qarz holati (M-2)', () => {
  it.each(table.summaries.map((c) => [c.name, c] as const))('%s', (_n, c) => {
    const sale = saleOf(c);
    const s = summarizeSale(sale, paymentsOf(c), c.today);
    expect({
      total: s.total,
      paid: s.paid,
      remaining: s.remaining,
      overdueAmount: s.overdueAmount,
      overdueDays: s.overdueDays,
      isOverdue: s.isOverdue,
      downPaymentLeft: s.unpaidShortfall,
      paidMonths: s.paidMonths,
      nextDueDate: s.next?.dueDate ?? null,
      states: s.schedule.map((i) => i.state),
    }).toEqual(c.expected);

    if ('allocate' in c && c.allocate) {
      const got = previewPaymentDistribution(sale, s, c.allocate.amount).map((a) => {
        const m = /(\d+)-oy/.exec(a.label);
        return m
          ? { kind: 'month', number: Number(m[1]), amount: a.amount, isOverdue: a.isOverdue }
          : { kind: 'down', amount: a.amount, isOverdue: a.isOverdue };
      });
      expect(got).toEqual(c.allocate.expected);
    }

    // Kamomad bo'lsa ham holat yozuvi "kechikdi" emas (agar oylar kechikmagan bo'lsa).
    if (!c.expected.isOverdue) expect(saleStatusLabel(sale, s).tone).not.toBe('bad');
  });
});
