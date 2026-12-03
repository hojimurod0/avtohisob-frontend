import { describe, expect, it } from 'vitest';
import type { Payment, Sale } from '../api/types';
import { receivedByMonth, reportWindow } from '../lib/kassa';
import { addMonthKey } from '../lib/dates';

describe('nasiya oylar oralig‘i (B5)', () => {
  it('karusel va diagramma uchun bir xil, takrorsiz oylar', () => {
    const cur = '2026-11';
    const months = Array.from({ length: 30 }, (_, i) => ({ key: addMonthKey('2026-01', i) }));
    const w = reportWindow(months, cur).map((m) => m.key);
    expect(w[0]).toBe('2026-06');
    expect(w[w.length - 1]).toBe('2027-05');
    expect(w.length).toBe(12);
    expect(new Set(w).size).toBe(w.length);
  });
  it('kassaga tushum: boshlang‘ich to‘lov alohida, bekor qilingan to‘lov kirmaydi', () => {
    const sale = { id: 's1' } as Sale;
    const pay = (date: string, amount: number, kind: string, isVoided = false) => ({ id: date + amount, date, amount, kind, isVoided }) as unknown as Payment;
    const m = receivedByMonth([sale], () => [pay('2026-07-05', 3_000, 'down'), pay('2026-07-20', 750, 'installment'), pay('2026-07-21', 999, 'installment', true)]);
    expect(m.get('2026-07')).toEqual({ total: 3_750, down: 3_000 });
  });
});
