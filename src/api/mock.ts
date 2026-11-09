// Sinov rejimi (`npm run dev:mock`): serversiz, brauzer xotirasidagi namunaviy ma'lumotlar bilan.
// Dizayn va sahifalarni internet/serversiz tekshirish uchun. Ishlab chiqarishda ishlatilmaydi.
import { addMonths, today } from '../lib/dates';
import { calculatePlan, summarizeSale } from '../lib/installment';
import { carPlatePayload, formatUzPlate, normalizePlate } from '../lib/plate';
import { AppError } from './http';
import type { AppNotification, Car, DataSnapshot, Expense, Overhead, Payment, Repository, Sale, Settings } from './types';

const KEY = 'avtohisob.mock.v5-round';
const SESSION = 'avtohisob.mock.session';

interface DB extends DataSnapshot {
  expenses: Expense[];
  overheads?: Overhead[];
  /** Serverdagi kabi xom raqam (masalan "RAQAMSIZK9X2QA") — takrorlanishni tekshirish uchun. */
  plates?: Record<string, string>;
  settings: Settings;
  seq: number;
  receipt: number;
}

const delay = <T>(v: T, ms = 150) => new Promise<T>((r) => setTimeout(() => r(v), ms));

/** Namunaviy umumiy xarajatlar (ijara, reklama) — sinov rejimi uchun. */
function demoOverheads(): Overhead[] {
  const t = today();
  const m = (n: number) => addMonths(t, -n).slice(0, 8) + '05';
  let i = 0;
  const o = (date: string, category: string, amount: number, note = ''): Overhead => ({ id: `oh${++i}`, date, category, amount, note });
  return [o(m(0), 'Ijara', 200, 'Avtosalon maydoni'), o(m(0), 'Reklama', 50, 'Instagram, OLX'), o(m(1), 'Ijara', 200, 'Avtosalon maydoni'), o(m(2), 'Ijara', 200, 'Avtosalon maydoni')];
}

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
    const c: Car = { id: `c${++db.seq}`, model, year, plate: formatUzPlate(plate), status, price: 0, purchasePrice: 0, totalExpenses: 0, createdAt: created };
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
      passportNumber: '',
      passportPinfl: '',
      passportPhoto: '',
      passportPhotoBack: '',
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

  // Namunaviy avtosalon (narxlar — O'zbekiston bozori, 2026-yil oktabr, dollarda):
  // olingan narx bozordan biroz past, sotilgan narx bozor narxiga yaqin. Summalar yaxlit:
  // (narx − boshlang'ich) oylarga qoldiqsiz bo'linadi — oylik to'lov butun son chiqadi.
  const bought = (c: Car, amount: number, seller: string, date: string) => {
    c.sellerName = seller;
    expense(c, 'Mashina olingan narxi', amount, date);
  };
  const monthlyPays = (s: Sale, count: number) => {
    const plan = calculatePlan(s.price, s.downPayment, s.months);
    for (let i = 1; i <= count; i++) pay(s, plan.monthly, addMonths(s.saleDate, i));
  };
  const thisMonthStart = `${t.slice(0, 8)}01`;

  // 1) QARZDOR — Gentra, nasiya 10 oy: 1-oyni to'ladi, 2- va 3-oy to'lanmagan.
  const gentra = car('Gentra', 2023, '01D456CC', ago(5), 'sold');
  bought(gentra, 11_000, 'Bekzod Yusupov', ago(5));
  expense(gentra, 'Ta’mir', 200, ago(5));
  const sGentra = sell(gentra, 'Abror Toshmatov', '+998935554411', 'plan', ago(4), 13_000, 3_000, 10);
  monthlyPays(sGentra, 1);

  // 2) NASIYA, o'z vaqtida — Cobalt, 12 oy: o'tgan 4 oyni to'lagan, bugun navbatdagi to'lov kuni.
  const cobalt = car('Cobalt', 2023, '10C123BA', ago(6), 'sold');
  bought(cobalt, 10_000, 'Otabek Rahimov', ago(6));
  const sCobalt = sell(cobalt, 'Sardor Karimov', '+998901234567', 'plan', ago(5), 12_000, 3_000, 12);
  monthlyPays(sCobalt, 4);

  // 3) NASIYA, o'z vaqtida — Onix, 10 oy: 1-oyni to'lagan.
  const onix = car('Onix', 2024, '01E777EA', ago(3), 'sold');
  bought(onix, 12_000, 'Javohir Aliyev', ago(3));
  expense(onix, 'Polirovka va tonirovka', 200, ago(3));
  const sOnix = sell(onix, 'Dilnoza Ergasheva', '+998977778899', 'plan', ago(2), 14_000, 4_000, 10);
  monthlyPays(sOnix, 1);

  // 4) NAQD sotilgan — Damas, shu oyda.
  const damas = car('Damas', 2022, '40F321FE', ago(1), 'sold');
  bought(damas, 5_500, 'Ulug‘bek Norov', ago(1));
  expense(damas, 'Hujjat rasmiylashtirish', 100, ago(1));
  sell(damas, 'Jasur Olimov', '+998909998877', 'cash', thisMonthStart, 6_500);

  // 5-6) OMBORDA — Lacetti va Labo, sotish narxi belgilangan.
  const lacetti = car('Lacetti', 2013, '01G654FF', ago(1));
  bought(lacetti, 6_000, 'Sherzod Qodirov', ago(1));
  expense(lacetti, 'Bo‘yoq ishlari', 200, ago(1));
  lacetti.price = 7_000;
  const labo = car('Labo', 2023, '01H808HA', t);
  bought(labo, 6_500, 'Farhod Ismoilov', t);
  labo.price = 7_500;
  db.overheads = demoOverheads();
  return db;
}

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as DB;
      saved.overheads ??= demoOverheads();
      return saved;
    }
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
      // Server qoidasi: omborda bir xil raqamli ikkita mashina bo'lmaydi (409 CAR_ALREADY_IN_STOCK).
      const raw = carPlatePayload(d.plate, !d.id);
      const rawOf = (c: Car) => db.plates?.[c.id] ?? normalizePlate(c.plate === 'Raqamsiz' ? 'RAQAMSIZ' : c.plate);
      if (raw !== null && db.cars.some((c) => c.id !== d.id && c.status === 'stock' && rawOf(c) === raw)) {
        throw new AppError('Bu davlat raqamli mashina omborda mavjud', 409);
      }
      db.plates ??= {};
      if (d.id) {
        const c = db.cars.find((x) => x.id === d.id);
        if (!c) throw new AppError('Mashina topilmadi', 404);
        if (c.status === 'sold') throw new AppError('Sotilgan mashinani tahrirlab bo‘lmaydi', 409);
        Object.assign(c, { model: d.model.trim(), year: d.year, price: d.price, sellerName: d.sellerName ?? '', sellerPhone: d.sellerPhone ?? '' });
        if (raw !== null) {
          c.plate = formatUzPlate(raw);
          db.plates[c.id] = raw;
        }
        commit();
        return delay({ ...c });
      }
      const c: Car = { id: `c${++db.seq}`, model: d.model.trim(), year: d.year, plate: formatUzPlate(raw ?? ''), status: 'stock', price: d.price, purchasePrice: 0, totalExpenses: 0, createdAt: d.createdAt ?? today(), sellerName: d.sellerName ?? '', sellerPhone: d.sellerPhone ?? '' };
      db.plates[c.id] = raw ?? '';
      db.cars.unshift(c);
      commit();
      return delay({ ...c });
    },
    async deleteCar(id) {
      db.cars = db.cars.filter((c) => c.id !== id);
      commit();
    },
    getExpenses: async (carId) => delay(db.expenses.filter((e) => e.carId === carId)),
    getOverheads: async () => delay([...(db.overheads ?? [])]),
    async addOverhead(o) {
      const row: Overhead = { ...o, id: `oh${++db.seq}` };
      (db.overheads ??= []).unshift(row);
      commit();
      return delay(row);
    },
    async deleteOverhead(id) {
      db.overheads = (db.overheads ?? []).filter((x) => x.id !== id);
      commit();
    },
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
        passportNumber: d.passportNumber ?? '',
        passportPinfl: d.passportPinfl ?? '',
        passportPhoto: d.passportPhotoFile ? URL.createObjectURL(d.passportPhotoFile) : '',
        passportPhotoBack: d.passportPhotoBackFile ? URL.createObjectURL(d.passportPhotoBackFile) : '',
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
        legacy: !!d.legacy,
        customSchedule: isPlanSale && d.customSchedule?.length ? d.customSchedule : null,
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
    async updatePassport(saleId, number, pinfl) {
      const s = sale(saleId);
      s.passportNumber = number.trim();
      s.passportPinfl = pinfl.trim();
      commit();
      return delay({ ...s });
    },
    async uploadPassportPhoto(saleId, side, file) {
      const s = sale(saleId);
      const url = URL.createObjectURL(file);
      if (side === 'back') {
        s.passportPhotoBack = url;
      } else {
        s.passportPhoto = url;
      }
      commit();
      return delay(undefined);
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
        notifs.unshift({ id: `n${Date.now()}`, title: 'To‘lov qabul qilindi', body: `${s?.buyerName ?? 'Mijoz'} — 450 (Naqd)`, type: 'payment_received', isRead: false, saleId: s?.id ?? null, createdAt: new Date().toISOString() });
      }
      return delay(notifs.map((n) => ({ ...n })));
    },
    async markNotificationRead(id) {
      const n = notifs.find((x) => x.id === id);
      if (n) n.isRead = true;
    },
    async updateCarSeller(id, name, phone) {
      const c = db.cars.find((x) => x.id === id);
      if (c) Object.assign(c, { sellerName: name.trim(), sellerPhone: phone.trim() });
      commit();
    },
    async markAllNotificationsRead() {
      for (const n of notifs) n.isRead = true;
    },
    async createLegacySale(d) {
      const isPlan = d.schedule.length > 0;
      const car = await this.saveCar({ model: d.model, year: d.year, plate: d.plate, price: d.price, sellerName: d.sellerName, sellerPhone: d.sellerPhone, createdAt: d.saleDate });
      const saleId = await this.createSale({
        carId: car.id,
        buyerName: d.buyerName,
        buyerPhone: d.buyerPhone,
        type: isPlan ? 'plan' : 'cash',
        saleDate: d.saleDate,
        price: d.price,
        downPayment: isPlan ? d.downPayment : d.price,
        months: isPlan ? d.months : 0,
        firstDueDate: d.firstDueDate ?? d.saleDate,
        note: d.note ?? '',
        legacy: true,
        customSchedule: isPlan ? d.schedule.map(({ dueDate, amount }) => ({ dueDate, amount })) : null,
      });
      for (const [i, r] of d.schedule.entries())
        if (r.paid) await this.addPayment({ saleId, amount: r.amount, date: r.dueDate, method: 'cash', note: `${i + 1}-oy (avvalgi)` });
      return saleId;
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
