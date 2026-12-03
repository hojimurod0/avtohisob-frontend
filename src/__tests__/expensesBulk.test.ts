import { describe, expect, it } from 'vitest';
import { groupExpensesByCar } from '../api/mappers';

describe('groupExpensesByCar (A6: GET /expenses?car_ids=)', () => {
  it('mashina bo‘yicha guruhlaydi, xarajatsiz mashina ham [] bilan qaytadi', () => {
    const got = groupExpensesByCar(
      ['c1', 'c2', 'c3'],
      [
        { id: 'e1', car_id: 'c1', date: '2026-11-09', title: 'Ta’mir', amount: 250 },
        { id: 'e2', car_id: 'c2', date: '2026-11-10', title: 'Mashina olingan narxi', amount: 6000 },
        { id: 'e3', car_id: 'c1', date: '2026-11-11', title: 'Yuvish', amount: 10 },
      ],
    );
    expect(Object.keys(got)).toEqual(['c1', 'c2', 'c3']);
    expect(got.c1.map((e) => e.id)).toEqual(['e1', 'e3']);
    expect(got.c2[0]).toMatchObject({ carId: 'c2', amount: 6000, date: '2026-11-10' });
    expect(got.c3).toEqual([]);
  });

  it('so‘ralmagan mashinaning xarajati qo‘shilmaydi', () => {
    const got = groupExpensesByCar(['c1'], [{ id: 'e9', car_id: 'boshqa', date: '2026-11-09', title: 'x', amount: 1 }]);
    expect(got).toEqual({ c1: [] });
  });
});
