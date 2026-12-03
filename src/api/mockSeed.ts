// Sinov rejimi ma'lumotlari: namunaviy avtosalon (seed) va brauzer xotirasiga saqlash.
import { addMonths, today } from '../lib/dates';
import { calculatePlan } from '../lib/installment';
import { formatUzPlate } from '../lib/plate';
import type { Car, DataSnapshot, Expense, Overhead, Payment, Sale, Settings, StaffMember } from './types';

const KEY = 'avtohisob.mock.v5-round';

export interface DB extends DataSnapshot {
  expenses: Expense[];
  overheads?: Overhead[];
  /** Serverdagi kabi xom raqam (masalan "RAQAMSIZK9X2QA") — takrorlanishni tekshirish uchun. */
  plates?: Record<string, string>;
  settings: Settings;
  /** Sinov xodimlari (PIN bilan). */
  staff?: (StaffMember & { pin: string })[];
  seq: number;
  receipt: number;
}

/** Yangi kvitansiyali to'lov yozuvi (raqami ketma-ket oshadi). */
export function paymentRow(db: DB, saleId: string, date: string, amount: number, kind: Payment['kind'], method: Payment['method'] = 'cash', note = ''): Payment {
  return {
    id: `p${++db.seq}`,
    saleId,
    date,
    amount,
    kind,
    method,
    note,
    contractAmount: null,
    receiptNumber: `KVT-${String(++db.receipt).padStart(6, '0')}`,
    isVoided: false,
    voidReason: '',
    voidedAt: null,
  };
}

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
    const c: Car = { id: `c${++db.seq}`, model, year, plate: formatUzPlate(plate), status, price: 0, purchasePrice: 0, totalExpenses: 0, expensesTotal: 0, costTotal: 0, profit: null, createdAt: created };
    db.cars.push(c);
    return c;
  };
  const expense = (c: Car, title: string, amount: number, date: string) => {
    db.expenses.push({ id: `e${++db.seq}`, carId: c.id, title, amount, date });
    c.totalExpenses += amount;
  };
  const pay = (s: Sale, amount: number, date: string, kind: Payment['kind'] = 'installment') => db.payments.push(paymentRow(db, s.id, date, amount, kind));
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
  db.staff = demoStaff();
  return db;
}

/** Sinov xodimi: telefon 90 111 22 33, PIN 1111 (xodim rejimini ko'rish uchun). */
function demoStaff(): (StaffMember & { pin: string })[] {
  return [{ id: 'st1', name: 'Jasur Karimov', phone: '+998901112233', position: 'Menejer', isActive: true, lastLoginAt: null, createdAt: new Date().toISOString(), pin: '1111' }];
}

export function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw) as DB;
      saved.overheads ??= demoOverheads();
      saved.staff ??= demoStaff();
      return saved;
    }
  } catch {
    /* */
  }
  const db = seed();
  save(db);
  return db;
}

export function save(db: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* */
  }
}

export function resetMock() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* */
  }
}
