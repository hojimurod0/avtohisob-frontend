// Shartnomani tahrirlash (O-2): forma → so'rov, yangi jadval ko'rinishi va tekshiruv (backend bilan bir xil qoidalar).
import { describe, expect, it } from 'vitest';
import type { Payment, Sale } from '../api/types';
import { formatMoney } from '../lib/format';
import { buildSalePatch, formFromPatch, initialEditForm, previewSaleEdit, validateSaleEdit } from '../lib/saleEdit';

const ASOF = '2026-12-10';

function pay(id: string, kind: Payment['kind'], amount: number, date = '2026-06-01'): Payment {
  return { id, saleId: 's1', date, amount, kind, method: 'cash', note: '', contractAmount: null, receiptNumber: '', isVoided: false, voidReason: '', voidedAt: null };
}

/** Nasiya: $15 000, boshlang'ich $3 000, 12 oy, 01.07.2026 dan; 6 oy ($6 000) to'langan. */
const sale: Sale = {
  id: 's1',
  carId: 'c1',
  car: null,
  buyerName: 'Ali Valiyev',
  buyerPhone: '+998901234567',
  passportNumber: '',
  passportPinfl: '',
  passportPhoto: '',
  passportPhotoBack: '',
  type: 'plan',
  saleDate: '2026-06-01',
  price: 15000,
  downPayment: 3000,
  actualDownPayment: null,
  months: 12,
  firstDueDate: '2026-07-01',
  monthlyPayment: 1000,
  lastPayment: 1000,
  financed: 12000,
  note: '',
  promiseDate: null,
  promiseNote: '',
  status: 'active',
  createdAt: '2026-06-01',
};
const payments = [pay('p0', 'down', 3000), ...[1, 2, 3, 4, 5, 6].map((n) => pay(`p${n}`, 'installment', 1000))];
const cash: Sale = { ...sale, type: 'cash', price: 9000, downPayment: 0, months: 0, firstDueDate: null, monthlyPayment: 0, lastPayment: 0, financed: 0, status: 'closed' };

describe('shartnomani tahrirlash (veb)', () => {
  it('forma hozirgi qiymatlar bilan ochiladi va o‘zgarmasa so‘rov bo‘sh', () => {
    const f = initialEditForm(sale);
    expect(f).toMatchObject({ buyerName: 'Ali Valiyev', phone: '90 123 45 67', price: 15000, down: 3000, actualDown: null, months: 12, firstDue: '2026-07-01', rows: null });
    expect(buildSalePatch(sale, f)).toEqual({});
  });

  it('faqat o‘zgargan maydonlar yuboriladi; telefon server formatida', () => {
    const f = { ...initialEditForm(sale), price: 13500, phone: '93 111 22 33', months: 10 };
    expect(buildSalePatch(sale, f)).toEqual({ price: 13500, buyer_phone: '+998931112233', months: 10 });
  });

  it('narx tuzatilsa: to‘lovlar saqlanadi, oylik qayta hisoblanadi, 6 oy to‘langanligicha qoladi', () => {
    const { summary, sale: next } = previewSaleEdit(sale, { ...initialEditForm(sale), price: 13500 }, payments, ASOF);
    expect(next).toMatchObject({ financed: 10500, monthlyPayment: 875, lastPayment: 875 });
    expect(summary).toMatchObject({ total: 13500, paid: 9000, remaining: 4500, paidMonths: 6 });
    expect(summary.schedule[6]).toMatchObject({ covered: 750, state: 'partial' });
  });

  it('amalda olingan boshlang‘ich tuzatilsa — boshlang‘ich to‘lov yozuvi ham tenglashadi', () => {
    const { summary, payments: list } = previewSaleEdit(sale, { ...initialEditForm(sale), actualDown: 2000 }, payments, ASOF);
    expect(list.find((p) => p.kind === 'down')?.amount).toBe(2000);
    expect(summary.paid).toBe(8000);
    expect(summary.unpaidShortfall).toBe(1000);
  });

  it('yangi shartlar to‘langanga teng — shartnoma yopiladi; naqd sotuvda naqd to‘lov ham yangi narxga teng', () => {
    expect(previewSaleEdit(sale, { ...initialEditForm(sale), price: 9000 }, payments, ASOF).sale.status).toBe('closed');
    const c = previewSaleEdit(cash, { ...initialEditForm(cash), price: 8500 }, [pay('pc', 'cash', 9000)], ASOF);
    expect(c.summary).toMatchObject({ total: 8500, paid: 8500, remaining: 0 });
  });

  it('rad etish: to‘langanidan kam jami, amalda > kelishilgan, sana chegarasi, jadval yig‘indisi', () => {
    const v = (patch: Partial<ReturnType<typeof initialEditForm>>) => validateSaleEdit(sale, { ...initialEditForm(sale), ...patch }, payments);
    expect(v({ price: 8000 }).total).toBe(`Yangi shartnoma summasi (${formatMoney(8000)}) allaqachon to‘langan summadan (${formatMoney(9000)}) kam bo‘lishi mumkin emas`);
    expect(v({ actualDown: 3500 }).actualDown).toBeTruthy();
    expect(v({ down: 15000 }).down).toBeTruthy();
    expect(v({ months: 0 }).months).toBeTruthy();
    expect(v({ firstDue: '2026-06-01' }).firstDue).toBe('Birinchi to‘lov sanasi sotuv kunidan keyin bo‘lishi kerak');
    expect(v({ firstDue: '2026-09-02' }).firstDue).toBe('Birinchi to‘lov sotuvdan 3 oy ichida bo‘lishi kerak');
    expect(v({ rows: [{ dueDate: '2026-07-01', amount: 5000 }, { dueDate: '2026-08-01', amount: 6000 }] }).rows).toContain('qoldiqqa');
    expect(v({ buyerName: ' ' }).buyer).toBeTruthy();
    expect(v({ price: 14000 })).toEqual({});
  });

  it('qo‘lda jadval: almashtirilsa jadval yuboriladi; teng bo‘lishga qaytilsa — bo‘sh jadval, muddat va sana', () => {
    const rows = [
      { dueDate: '2026-07-01', amount: 6000 },
      { dueDate: '2026-08-01', amount: 6000 },
    ];
    expect(buildSalePatch(sale, { ...initialEditForm(sale), rows })).toEqual({
      schedule: [
        { due_date: '2026-07-01', amount: 6000 },
        { due_date: '2026-08-01', amount: 6000 },
      ],
      months: 2,
      first_due_date: '2026-07-01',
    });
    const custom: Sale = { ...sale, months: 2, customSchedule: rows, financed: 12000 };
    expect(buildSalePatch(custom, { ...initialEditForm(custom), rows: null, months: 12 })).toEqual({ schedule: [], months: 12, first_due_date: '2026-07-01' });
  });

  it('serverga yuborilgan so‘rovdan forma qayta tiklanadi (mock ham shu yo‘ldan)', () => {
    const f = formFromPatch(sale, { price: 13500, actual_down_payment: 2000, buyer_phone: '' });
    expect(f).toMatchObject({ price: 13500, actualDown: 2000, phone: '', months: 12 });
  });
});
