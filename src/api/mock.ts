// Sinov rejimi (`npm run dev:mock`): serversiz, brauzer xotirasidagi namunaviy ma'lumotlar bilan.
// Dizayn va sahifalarni internet/serversiz tekshirish uchun. Ishlab chiqarishda ishlatilmaydi.
import { addMonths, today } from '../lib/dates';
import { calculatePlan, summarizeSale } from '../lib/installment';
import { formatUzPlate, plateForApi } from '../lib/plate';
import { AppError } from './http';
import type { AppNotification, Car, DataSnapshot, Expense, Payment, Repository, Sale, Settings } from './types';

const KEY = 'avtodiler.mock.v1';
const SESSION = 'avtodiler.mock.session';

interface DB extends DataSnapshot {
  expenses: Expense[];
  settings: Settings;
  seq: number;
  receipt: number;
}

const delay = <T>(v: T, ms = 150) => new Promise<T>((r) => setTimeout(() => r(v), ms));

function seed(): DB {
  const t = today();
  const ago = (n: number) => addMonths(t, -n);
  const db: DB = {
    cars: [],
    sales: [],
    payments: [],
    expenses: [],
    settings: { dealershipName: 'Avto Lux', accountantPhone: '+998901112233', reminderEnabled: true, reminderTime: '09:00' },
    seq: 100,
    receipt: 0,
  };
  const car = (model: string, year: number, plate: string, created: string, status: Car['status'] = 'stock'): Car => {
    const c: Car = { id: `c${++db.seq}`, model, year, plate: formatUzPlate(plate), status, price: 0, totalExpenses: 0, createdAt: created };
    db.cars.push(c);
    return c;
  };
  const expense = (c: Car, title: string, amount: number, date: string) => {
    db.expenses.push({ id: `e${++db.seq}`, carId: c.id, title, amount, date });
    c.totalExpenses += amount;
  };
  const pay = (s: Sale, amount: number, date: string, kind: Payment['kind'] = 'installment') =>
    db.payments.push({
      id: `p${++db.seq}`,
      saleId: s.id,
      date,
      amount,
      kind,
      method: 'cash',
      note: '',
      contractAmount: null,
      receiptNumber: `KVT-${String(++db.receipt).padStart(6, '0')}`,
      isVoided: false,
      voidReason: '',
      voidedAt: null,
    });
  const sell = (c: Car, buyer: string, phone: string, type: Sale['type'], date: string, price: number, down = 0, months = 0): Sale => {
    c.status = 'sold';
    const plan = calculatePlan(price, down, months);
    const s: Sale = {
      id: `s${++db.seq}`,
      carId: c.id,
      car: { model: c.model, plate: c.plate, year: c.year },
      buyerName: buyer,
      buyerPhone: phone,
      type,
      saleDate: date,
      price,
      downPayment: type === 'cash' ? price : down,
      actualDownPayment: type === 'cash' ? price : down,
      months: type === 'plan' ? months : 0,
      firstDueDate: type === 'plan' ? addMonths(date, 1) : null,
      monthlyPayment: type === 'plan' ? plan.monthly : 0,
      lastPayment: type === 'plan' ? plan.lastMonthly : 0,
      financed: type === 'plan' ? plan.financed : 0,
      note: '',
      promiseDate: null,
      promiseNote: '',
      status: 'active',
      createdAt: date,
    };
    db.sales.push(s);
    if (type === 'cash') pay(s, price, date, 'cash');
    else if (down > 0) pay(s, down, date, 'down');
    return s;
  };

  const k5 = car('Kia K5 GT-Line', 2023, '01A505KK', ago(1));
  expense(k5, 'Mashina olingan narxi', 280_000_000, ago(1));
  car('Tracker', 2024, '01B777AA', ago(0));
  car('BYD Song Plus', 2024, 'RAQAMSIZ', t);
  const cobalt = car('Cobalt', 2022, '10C123BA', ago(6), 'sold');
  expense(cobalt, 'Mashina olingan narxi', 110_000_000, ago(6));
  expense(cobalt, 'Ta’mir', 3_500_000, ago(6));
  const s1 = sell(cobalt, 'Abror Toshmatov', '+998935554411', 'plan', ago(5), 150_000_000, 30_000_000, 12);
  pay(s1, 10_000_000, ago(4));
  pay(s1, 10_000_000, ago(3));
  const gentra = car('Gentra', 2021, '01D456CC', ago(3), 'sold');
  expense(gentra, 'Mashina olingan narxi', 120_000_000, ago(3));
  const s2 = sell(gentra, 'Sardor Karimov', '+998901234567', 'plan', ago(2), 140_000_000, 20_000_000, 6);
  pay(s2, 20_000_000, ago(1));
  const malibu = car('Malibu 2', 2020, '40E888DD', ago(2), 'sold');
  expense(malibu, 'Mashina olingan narxi', 190_000_000, ago(2));
  sell(malibu, 'Dilshod Rahimov', '+998977778899', 'cash', ago(0), 215_000_000);
  const nexia = car('Nexia 3', 2019, '01F321EE', ago(4), 'sold');
  const s4 = sell(nexia, 'Ali Valiyev', '+998909998877', 'plan', ago(3), 90_000_000, 0, 3);
  pay(s4, 90_000_000, ago(1));
  const spark = car('Spark', 2021, '01G654FF', ago(1), 'sold');
  sell(spark, 'Jasur Olimov', '', 'plan', addMonths(t, -1).slice(0, 8) + t.slice(8), 80_000_000, 10_000_000, 7);
  return db;
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as DB;
  } catch {
    /* */
  }
  const db = seed();
  save(db);
  return db;
}

function save(db: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* */
  }
}

export function createMockRepository(): Repository {
  let db = load();
  const commit = () => save(db);
  const sale = (id: string) => {
    const s = db.sales.find((x) => x.id === id);
    if (!s) throw new AppError('Shartnoma topilmadi', 404);
    return s;
  };

  let notifCalls = 0;
  const notifs: AppNotification[] = [
    { id: 'n1', title: 'Abror Toshmatovning to‘lovi kechikyapti', body: 'Qo‘ng‘iroq qiling', type: 'daily_overdue', isRead: false, saleId: db.sales[0]?.id ?? null, createdAt: new Date().toISOString() },
    { id: 'n2', title: 'Yangi sotuv', body: 'Malibu 2 — Dilshod Rahimov, Naqd', type: 'sale_created', isRead: true, saleId: null, createdAt: new Date(Date.now() - 86_400_000).toISOString() },
  ];

  return {
    mode: 'mock',
    hasSession: () => {
      try {
        return localStorage.getItem(SESSION) === '1';
      } catch {
        return false;
      }
    },
    async login(phone, password) {
      if (!/^\d{4}$/.test(password)) throw new AppError('Telefon yoki parol noto‘g‘ri', 401);
      try {
        localStorage.setItem(SESSION, '1');
      } catch {
        /* */
      }
      return delay({ id: 'u1', name: 'Sinov foydalanuvchi', phone, role: 'owner' as const, dealershipName: db.settings.dealershipName });
    },
    me: async () => delay({ id: 'u1', name: 'Sinov foydalanuvchi', phone: '+998900000000', role: 'owner' as const, dealershipName: db.settings.dealershipName }),
    async logout() {
      try {
        localStorage.removeItem(SESSION);
      } catch {
        /* */
      }
    },
    changePassword: async () => delay(undefined),
    loadAll: async () => delay({ cars: [...db.cars], sales: db.sales.filter((s) => s.status !== 'cancelled'), payments: [...db.payments] }, 250),
    getCashReport: async () => null,

    async saveCar(d) {
      if (d.id) {
        const c = db.cars.find((x) => x.id === d.id);
        if (!c) throw new AppError('Mashina topilmadi', 404);
        if (c.status === 'sold') throw new AppError('Sotilgan mashinani tahrirlab bo‘lmaydi', 409);
        Object.assign(c, { model: d.model.trim(), year: d.year, plate: formatUzPlate(plateForApi(d.plate)), price: d.price });
        commit();
        return delay({ ...c });
      }
      const c: Car = { id: `c${++db.seq}`, model: d.model.trim(), year: d.year, plate: formatUzPlate(plateForApi(d.plate)), status: 'stock', price: d.price, totalExpenses: 0, createdAt: today() };
      db.cars.unshift(c);
      commit();
      return delay({ ...c });
    },
    async deleteCar(id) {
      db.cars = db.cars.filter((c) => c.id !== id);
      commit();
    },
    getExpenses: async (carId) => delay(db.expenses.filter((e) => e.carId === carId)),
    async addExpense(carId, e) {
      db.expenses.push({ id: `e${++db.seq}`, carId, ...e });
      const c = db.cars.find((x) => x.id === carId);
      if (c) c.totalExpenses += e.amount;
      commit();
    },
    async deleteExpense(id) {
      const e = db.expenses.find((x) => x.id === id);
      db.expenses = db.expenses.filter((x) => x.id !== id);
      const c = e && db.cars.find((x) => x.id === e.carId);
      if (c && e) c.totalExpenses -= e.amount;
      commit();
    },

    async createSale(d) {
      const c = db.cars.find((x) => x.id === d.carId);
      if (!c || c.status !== 'stock') throw new AppError('Bu mashina allaqachon sotilgan', 409);
      c.status = 'sold';
      const plan = calculatePlan(d.price, d.downPayment, d.months);
      const isPlanSale = d.type === 'plan';
      const s: Sale = {
        id: `s${++db.seq}`,
        carId: c.id,
        car: { model: c.model, plate: c.plate, year: c.year },
        buyerName: d.buyerName.trim(),
        buyerPhone: d.buyerPhone,
        type: d.type,
        saleDate: d.saleDate,
        price: d.price,
        downPayment: isPlanSale ? d.downPayment : d.price,
        actualDownPayment: isPlanSale ? d.downPayment : d.price,
        months: isPlanSale ? d.months : 0,
        firstDueDate: isPlanSale ? d.firstDueDate : null,
        monthlyPayment: isPlanSale ? plan.monthly : 0,
        lastPayment: isPlanSale ? plan.lastMonthly : 0,
        financed: isPlanSale ? plan.financed : 0,
        note: d.note,
        promiseDate: null,
        promiseNote: '',
        status: 'active',
        createdAt: today(),
      };
      db.sales.push(s);
      const first = isPlanSale ? d.downPayment : d.price;
      if (first > 0)
        db.payments.push({
          id: `p${++db.seq}`,
          saleId: s.id,
          date: d.saleDate,
          amount: first,
          kind: isPlanSale ? 'down' : 'cash',
          method: 'cash',
          note: '',
          contractAmount: null,
          receiptNumber: `KVT-${String(++db.receipt).padStart(6, '0')}`,
          isVoided: false,
          voidReason: '',
          voidedAt: null,
        });
      commit();
      return delay(s.id);
    },
    async cancelSale(saleId) {
      const s = sale(saleId);
      s.status = 'cancelled';
      const c = db.cars.find((x) => x.id === s.carId);
      if (c) c.status = 'stock';
      db.payments.forEach((p) => {
        if (p.saleId === saleId) Object.assign(p, { isVoided: true, voidReason: 'Sotuv bekor qilindi' });
      });
      commit();
    },
    async updatePromise(saleId, promiseDate, note) {
      Object.assign(sale(saleId), { promiseDate, promiseNote: note });
      commit();
    },
    async addPayment(p) {
      const s = sale(p.saleId);
      const sum = summarizeSale(s, db.payments.filter((x) => x.saleId === s.id));
      if (p.amount > sum.remaining) throw new AppError('Qoldiq qarzdan ko‘p summa kiritildi', 422);
      const receiptNumber = `KVT-${String(++db.receipt).padStart(6, '0')}`;
      db.payments.push({ id: `p${++db.seq}`, saleId: s.id, date: p.date, amount: p.amount, kind: 'installment', method: p.method, note: p.note, contractAmount: null, receiptNumber, isVoided: false, voidReason: '', voidedAt: null });
      commit();
      return delay({ receiptNumber });
    },
    async voidPayment(id, reason) {
      const p = db.payments.find((x) => x.id === id);
      if (p) Object.assign(p, { isVoided: true, voidReason: reason, voidedAt: new Date().toISOString() });
      commit();
    },
    getReportText: async () => null,
    getSettings: async () => delay({ ...db.settings }),
    async saveSettings(patch) {
      db.settings = { ...db.settings, ...patch };
      commit();
      return delay({ ...db.settings });
    },
    async getNotifications() {
      // Sinov: har 2-tekshiruvda yangi xabar "keladi" (ovoz va belgi ishlashini ko'rish uchun).
      notifCalls++;
      if (notifCalls > 1 && notifCalls % 2 === 0) {
        const s = db.sales[notifCalls % Math.max(1, db.sales.length)];
        notifs.unshift({ id: `n${Date.now()}`, title: 'To‘lov qabul qilindi', body: `${s?.buyerName ?? 'Mijoz'} — 5 000 000 so‘m (Naqd)`, type: 'payment_received', isRead: false, saleId: s?.id ?? null, createdAt: new Date().toISOString() });
      }
      return delay(notifs.map((n) => ({ ...n })));
    },
    async markNotificationRead(id) {
      const n = notifs.find((x) => x.id === id);
      if (n) n.isRead = true;
    },
    async markAllNotificationsRead() {
      for (const n of notifs) n.isRead = true;
    },
  };
}

export function resetMock() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* */
  }
}
