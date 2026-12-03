// 6-sessiya (S-10, P-6 veb): mashina kartasi v3 — tannarx `cost_total` dan (ikki marta hisoblanmaydi),
// foyda, kim olgan / kim sotgan.
import { describe, expect, it } from 'vitest';
import { mapCar } from '../api/mappers';
import type { Expense, Sale } from '../api/types';
import { carCost, PURCHASE_TITLE, saleProfit } from '../lib/costs';
import { carHistory, UNKNOWN_AUTHOR } from '../lib/carHistory';

// Talabdagi misol: olingan narx 10 000 + 300 + 100 + 50 = 10 450; sotuv 12 000 → foyda 1 550.
const v3Json = {
  id: 'c1',
  model: 'Cobalt',
  year: 2022,
  plate: '01A123BC',
  status: 'SOLD',
  price: 12_500,
  purchase_price: 10_000,
  expenses_total: 450,
  cost_total: 10_450,
  total_expenses: 10_450,
  profit: 1_550,
  created_at: '2026-11-01T08:00:00.000Z',
  created_by: { id: 'st1', name: 'Ali (xodim)' },
  sale: { id: 's1', price: 12_000, type: 'cash', status: 'closed', sold_by: { id: 'u1', name: 'Egasi' } },
};

const expenses: Expense[] = [
  { id: 'e1', carId: 'c1', date: '2026-11-01', title: PURCHASE_TITLE, amount: 10_000 },
  { id: 'e2', carId: 'c1', date: '2026-11-02', title: 'Ta’mir', amount: 300 },
  { id: 'e3', carId: 'c1', date: '2026-11-03', title: 'Hujjat', amount: 100 },
  { id: 'e4', carId: 'c1', date: '2026-11-04', title: 'Yuvish', amount: 50 },
];

const sale = { id: 's1', carId: 'c1', price: 12_000, saleDate: '2026-11-20', buyerName: 'Vali', type: 'cash', months: 0, createdBy: { id: 'u1', name: 'Egasi' } } as unknown as Sale;

describe('mapCar v3', () => {
  it('yangi maydonlar: cost_total, expenses_total, profit, created_by, sold_by', () => {
    const c = mapCar(v3Json);
    expect(c).toMatchObject({ purchasePrice: 10_000, expensesTotal: 450, costTotal: 10_450, totalExpenses: 10_450, profit: 1_550 });
    expect(c.createdBy).toEqual({ id: 'st1', name: 'Ali (xodim)' });
    expect(c.soldBy).toEqual({ id: 'u1', name: 'Egasi' });
  });

  it('eski server (cost_total/expenses_total yo‘q): total_expenses dan, profit null', () => {
    const c = mapCar({ id: 'c2', model: 'Nexia', status: 'stock', total_expenses: 8_200, purchase_price: 8_000 });
    expect(c).toMatchObject({ costTotal: 8_200, expensesTotal: 200, profit: null, createdBy: null, soldBy: null });
  });
});

describe('carCost — ikki marta hisoblash yo‘q (P-6)', () => {
  it('xarajatlar yuklanmagan: tannarx = cost_total (purchase_price + total_expenses EMAS)', () => {
    const c = mapCar(v3Json);
    const cost = carCost(c);
    expect(cost).toEqual({ purchase: 10_000, extra: 450, total: 10_450, known: true, loaded: false });
    expect(cost.total).not.toBe(c.purchasePrice + c.totalExpenses);
  });

  it('yuklangan va yuklanmagan shox bir xil natija beradi; foyda 1 550 (server bilan teng)', () => {
    const c = mapCar(v3Json);
    const a = saleProfit(sale, c);
    const b = saleProfit(sale, c, expenses);
    expect(a.profit).toBe(1_550);
    expect(b.profit).toBe(1_550);
    expect(a.cost.total).toBe(b.cost.total);
    expect(a.profit).toBe(c.profit);
  });

  it('eski offline nusxa (costTotal yo‘q): NaN emas, totalExpenses dan', () => {
    const { costTotal: _c, expensesTotal: _e, ...old } = mapCar(v3Json);
    expect(carCost(old as never)).toEqual({ purchase: 10_000, extra: 450, total: 10_450, known: true, loaded: false });
  });

  it('olingan narxi kiritilmagan: foyda hisoblanmaydi (server profit:null bilan bir xil)', () => {
    const c = mapCar({ ...v3Json, purchase_price: 0, expenses_total: 450, cost_total: 450, total_expenses: 450, profit: null });
    expect(carCost(c).known).toBe(false);
    expect(saleProfit(sale, c).profit).toBeNull();
  });
});

describe('carHistory — kim olgan / kim sotgan', () => {
  it('sotilgan mashina: olgan, sotgan, sana, narx, xaridor, tur, holat', () => {
    const h = carHistory(mapCar(v3Json), sale, true);
    expect(h.bought).toEqual({ by: 'Ali (xodim)', date: '2026-11-01' });
    expect(h.sold).toEqual({ by: 'Egasi', date: '2026-11-20', price: 12_000, buyer: 'Vali', type: 'cash', months: 0, closed: true });
  });

  it('eski yozuvlar (created_by/sold_by null): "—", sotilmagan mashinada sotuv bloki yo‘q', () => {
    const old = mapCar({ ...v3Json, created_by: null, sale: { sold_by: null } });
    expect(carHistory(old, { ...sale, createdBy: null }, false).sold?.by).toBe(UNKNOWN_AUTHOR);
    expect(carHistory(old, undefined, false).bought.by).toBe(UNKNOWN_AUTHOR);
    expect(carHistory({ ...old, status: 'stock' }, sale, false).sold).toBeNull();
  });
});
