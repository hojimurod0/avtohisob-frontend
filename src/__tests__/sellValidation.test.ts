import { describe, expect, it } from 'vitest';
import { downPaymentError, liveSaleErrors, validateSale, type SaleFormValues } from '../lib/sellValidation';

const base: SaleFormValues = {
  buyerName: 'Ali Valiyev',
  phone: '',
  docNumber: '',
  pinfl: '',
  car: { status: 'stock' },
  price: 7_500,
  saleDate: '2020-01-10',
  isPlan: true,
  down: 1_000,
  months: 6,
  firstDue: '2020-02-10',
};

describe('boshlang‘ich to‘lov (B1)', () => {
  it('narxdan kam bo‘lsa — xato yo‘q', () => {
    expect(downPaymentError(7_500, 1_000)).toBeNull();
    expect(validateSale(base).down).toBeUndefined();
  });
  it('narxdan katta yoki teng bo‘lsa — xato', () => {
    expect(downPaymentError(7_500, 9_000)).toMatch(/kam bo‘lishi kerak/);
    expect(downPaymentError(7_500, 7_500)).not.toBeNull();
    expect(validateSale({ ...base, down: 9_000 }).down).toBeTruthy();
  });
  it('yozish paytidagi (live) xato faqat nasiyada va summa kiritilganda', () => {
    expect(liveSaleErrors({ isPlan: true, price: 7_500, down: 9_000 }).down).toBeTruthy();
    expect(liveSaleErrors({ isPlan: true, price: 7_500, down: 0 })).toEqual({});
    expect(liveSaleErrors({ isPlan: false, price: 7_500, down: 9_000 })).toEqual({});
    expect(liveSaleErrors({ isPlan: true, price: 7_500, down: 2_000 })).toEqual({});
  });
});
