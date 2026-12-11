// Sinov rejimi (`npm run dev:mock`): serversiz, brauzer xotirasidagi namunaviy ma'lumotlar bilan.
// Dizayn va sahifalarni internet/serversiz tekshirish uchun. Ishlab chiqarishda ishlatilmaydi.
import { isPurchase, saleProfit } from '../lib/costs';
import { today } from '../lib/dates';
import { formatMoney, phoneDigits, toApiPhone } from '../lib/format';
import { calculatePlan, effectiveAmount, summarizeSale } from '../lib/installment';
import { formFromPatch, previewSaleEdit, validateSaleEdit } from '../lib/saleEdit';
import { carPlatePayload, formatUzPlate, normalizePlate } from '../lib/plate';
import { localProfitReport } from '../lib/profitReport';
import { AppError, FORBIDDEN_FOR_STAFF_TEXT } from './http';
import { load, paymentRow, save } from './mockSeed';
import type { AppNotification, AppUser, Car, CarPhoto, CreatedBy, Overhead, Repository, Sale, StaffMember } from './types';

export { resetMock } from './mockSeed';

/** '1' — egasi, 'staff:<id>' — xodim. */
const SESSION = 'avtohisob.mock.session';

function sessionValue(): string | null {
  try {
    return localStorage.getItem(SESSION);
  } catch {
    return null;
  }
}

function setSession(v: string | null) {
  try {
    if (v) localStorage.setItem(SESSION, v);
    else localStorage.removeItem(SESSION);
  } catch {
    /* */
  }
}

/** Mijozga ochiq havola tokeni (≥32 belgi, taxmin qilib bo'lmaydigan). */
function randomToken(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const delay = <T>(v: T, ms = 150) => new Promise<T>((r) => setTimeout(() => r(v), ms));

/** Sinov rejimi: mashina rasmlari xotirada. */
const mockPhotos: Record<string, CarPhoto[]> = {};

export function createMockRepository(): Repository {
  let db = load();
  const idempotent = new Map<string, string>();
  const commit = () => save(db);
  const sale = (id: string) => {
    const s = db.sales.find((x) => x.id === id);
    if (!s) throw new AppError('Shartnoma topilmadi', 404);
    return s;
  };

  const OWNER = { id: 'u1', name: 'Sinov foydalanuvchi', phone: '+998900000000' };
  const staffList = () => (db.staff ??= []);
  /** Joriy xodim (xodim sessiyasi bo'lsa). */
  const currentStaff = () => {
    const v = sessionValue();
    return v?.startsWith('staff:') ? staffList().find((x) => x.id === v.slice(6)) ?? null : null;
  };
  const isStaff = () => sessionValue()?.startsWith('staff:') ?? false;
  /** Server kabi: xodim tokeni bilan faqat egasiga ruxsat etilgan amal — 403 FORBIDDEN_FOR_STAFF. */
  const ownerOnly = () => {
    if (isStaff()) throw new AppError(FORBIDDEN_FOR_STAFF_TEXT, 403, [], 'FORBIDDEN_FOR_STAFF');
  };
  const author = (): CreatedBy => {
    const st = currentStaff();
    return st ? { id: st.id, name: st.name } : { id: OWNER.id, name: OWNER.name };
  };
  /** Server `carCostFields` kabi: purchase_price, expenses_total, cost_total, profit, sold_by. */
  const withMoney = (c: Car): Car => {
    const list = db.expenses.filter((e) => e.carId === c.id);
    const purchasePrice = list.filter(isPurchase).reduce((a, e) => a + e.amount, 0);
    const costTotal = list.reduce((a, e) => a + e.amount, 0);
    const sale = c.status === 'sold' ? db.sales.find((s) => s.carId === c.id && s.status !== 'cancelled') : undefined;
    return {
      ...c,
      purchasePrice,
      totalExpenses: costTotal,
      expensesTotal: costTotal - purchasePrice,
      costTotal,
      profit: sale && purchasePrice > 0 ? sale.price - costTotal : null,
      createdBy: c.createdBy ?? null,
      soldBy: sale?.createdBy ?? null,
    };
  };
  const userOf = (): AppUser => {
    const st = currentStaff();
    if (st) {
      if (!st.isActive) throw new AppError('Akkauntingiz bloklangan. Salon egasiga murojaat qiling', 401, [], 'STAFF_BLOCKED');
      return { id: st.id, name: st.name, phone: st.phone, role: 'staff', position: st.position, dealershipName: db.settings.dealershipName };
    }
    return { ...OWNER, role: 'owner', dealershipName: db.settings.dealershipName };
  };
  const publicStaff = (st: StaffMember & { pin: string }): StaffMember => {
    const { pin: _pin, ...rest } = st;
    return rest;
  };
  const staffById = (id: string) => {
    const st = staffList().find((x) => x.id === id);
    if (!st) throw new AppError('Xodim topilmadi', 404);
    return st;
  };
  const phoneTaken = (phone: string) => phoneDigits(phone) === phoneDigits(OWNER.phone) || staffList().some((x) => phoneDigits(x.phone) === phoneDigits(phone));

  let notifCalls = 0;
  const notifs: AppNotification[] = [
    { id: 'n1', title: 'Abror Toshmatovning to‘lovi kechikyapti', body: 'Qo‘ng‘iroq qiling', type: 'daily_overdue', isRead: false, saleId: db.sales[0]?.id ?? null, createdAt: new Date().toISOString() },
  ];
  // "Yangi sotuv" — soxta bazadagi haqiqiy naqd sotuvdan (mijozlar ro'yxatida bor odam).
  const cashSale = db.sales.find((x) => x.type === 'cash');
  if (cashSale)
    notifs.push({ id: 'n2', title: 'Yangi sotuv', body: `${cashSale.car?.model ?? 'Mashina'} — ${cashSale.buyerName}, Naqd`, type: 'sale_created', isRead: true, saleId: cashSale.id, createdAt: new Date(Date.now() - 86_400_000).toISOString() });

  return {
    mode: 'mock',
    hasSession: () => !!sessionValue(),
    async login(phone, password) {
      if (!/^\d{4}$/.test(password)) throw new AppError('Telefon yoki parol noto‘g‘ri', 401);
      // Sinov: xodim telefoni bilan kirilsa — xodim rejimi (PIN tekshiriladi), boshqa raqam — egasi.
      const st = staffList().find((x) => phoneDigits(x.phone) === phoneDigits(phone));
      if (st) {
        if (st.pin !== password) throw new AppError('Telefon yoki parol noto‘g‘ri', 401);
        if (!st.isActive) throw new AppError('Akkauntingiz bloklangan. Salon egasiga murojaat qiling', 403, [], 'STAFF_BLOCKED');
        st.lastLoginAt = new Date().toISOString();
        commit();
        setSession(`staff:${st.id}`);
      } else setSession('1');
      return delay(userOf());
    },
    me: async () => delay(userOf()),
    async logout() {
      setSession(null);
    },
    async changePassword(_old, next) {
      const st = currentStaff();
      if (st) {
        st.pin = next;
        commit();
      }
      return delay(undefined);
    },
    loadAll: async () => {
      // Server kabi (v3): xodim ham individual tannarx va foydani ko'radi; pul maydonlari xarajatlardan hisoblanadi.
      const cars = db.cars.map(withMoney);
      return delay(
        {
          cars,
          sales: db.sales.filter((s) => s.status !== 'cancelled').map((s) => ({ ...s })),
          payments: [...db.payments],
          cancelledSales: db.sales.filter((s) => s.status === 'cancelled').map((s) => ({ ...s })),
        },
        250,
      );
    },
    getCashReport: async () => {
      ownerOnly();
      return null;
    },
    getProfitReport: async (from, to) => {
      ownerOnly();
      // Sinov rejimi: server qoidalari bilan bir xil zaxira hisob (lib/profitReport.ts).
      const cars = new Map(db.cars.map((c) => [c.id, withMoney(c)]));
      const expensesOf = (carId: string) => db.expenses.filter((e) => e.carId === carId);
      const stock = db.cars.filter((c) => c.status === 'stock').map((c) => expensesOf(c.id).filter((e) => !isPurchase(e)).reduce((a, e) => a + e.amount, 0));
      const report = localProfitReport(
        {
          sales: db.sales,
          profitOf: (s) => saleProfit(s, cars.get(s.carId), cars.has(s.carId) ? expensesOf(s.carId) : undefined),
          paymentsOf: (saleId) => db.payments.filter((p) => p.saleId === saleId),
          overheads: db.overheads ?? [],
          stockExpenses: { amount: stock.reduce((a, x) => a + x, 0), carsCount: stock.filter((x) => x > 0).length },
        },
        { from, to },
      );
      return delay(report);
    },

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
        if (d.sellerPassport !== undefined) c.sellerPassport = d.sellerPassport.trim();
        if (d.sellerPinfl !== undefined) c.sellerPinfl = d.sellerPinfl.trim();
        if (d.color !== undefined) c.color = d.color.trim();
        if (d.mileage !== undefined) c.mileage = d.mileage;
        if (raw !== null) {
          c.plate = formatUzPlate(raw);
          db.plates[c.id] = raw;
        }
        commit();
        return delay(withMoney(c));
      }
      const c: Car = { id: `c${++db.seq}`, model: d.model.trim(), year: d.year, plate: formatUzPlate(raw ?? ''), status: 'stock', price: d.price, purchasePrice: 0, totalExpenses: 0, expensesTotal: 0, costTotal: 0, profit: null, createdBy: author(), createdAt: d.createdAt ?? today(), sellerName: d.sellerName ?? '', sellerPhone: d.sellerPhone ?? '', sellerPassport: (d.sellerPassport ?? '').trim(), sellerPinfl: (d.sellerPinfl ?? '').trim(), color: (d.color ?? '').trim(), mileage: d.mileage ?? null };
      db.plates[c.id] = raw ?? '';
      db.cars.unshift(c);
      commit();
      return delay(withMoney(c));
    },
    async deleteCar(id) {
      ownerOnly();
      db.cars = db.cars.filter((c) => c.id !== id);
      commit();
    },
    getExpenses: async (carId) => delay(db.expenses.filter((e) => e.carId === carId)),
    getOverheads: async () => {
      ownerOnly();
      return delay([...(db.overheads ?? [])]);
    },
    async addOverhead(o) {
      ownerOnly();
      const row: Overhead = { ...o, id: `oh${++db.seq}` };
      (db.overheads ??= []).unshift(row);
      commit();
      return delay(row);
    },
    async deleteOverhead(id) {
      ownerOnly();
      db.overheads = (db.overheads ?? []).filter((x) => x.id !== id);
      commit();
    },
    async addExpense(carId, e) {
      db.expenses.push({ id: `e${++db.seq}`, carId, ...e });
      const c = db.cars.find((x) => x.id === carId);
      if (c) c.totalExpenses += e.amount;
      commit();
    },
    async getCarPhotos(carId) {
      return delay((mockPhotos[carId] ?? []).map((p, i) => ({ ...p, position: i })));
    },
    async addCarPhoto(carId, file) {
      const list = (mockPhotos[carId] ??= []);
      const p = { id: `ph-${Date.now()}`, carId, url: URL.createObjectURL(file), position: list.length };
      list.push(p);
      return delay(p);
    },
    async deleteCarPhoto(carId, photoId) {
      mockPhotos[carId] = (mockPhotos[carId] ?? []).filter((p) => p.id !== photoId);
      return delay(undefined);
    },
    async deleteExpense(id) {
      ownerOnly();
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
        createdBy: author(),
        publicLink: null,
      };
      db.sales.push(s);
      const first = isPlanSale ? d.downPayment : d.price;
      if (first > 0) db.payments.push({ ...paymentRow(db, s.id, d.saleDate, first, isPlanSale ? 'down' : 'cash'), createdBy: author() });
      commit();
      return delay(s.id);
    },
    async cancelSale(saleId, reason, refundAmount) {
      ownerOnly();
      const s = sale(saleId);
      if (s.status === 'cancelled') throw new AppError('Sotuv allaqachon bekor qilingan', 409, [], 'SALE_ALREADY_CANCELLED');
      // Server (M-1) kabi: to'lovlar saqlanadi, qaytarilgan summa sotuvda; avvalgi sotuv — tuzatish (O-1).
      const paid = db.payments.filter((p) => p.saleId === saleId && !p.isVoided).reduce((a, p) => a + effectiveAmount(p), 0);
      const refund = s.legacy ? null : refundAmount ?? paid;
      if (refund !== null && (refund < 0 || refund > paid)) throw new AppError(`Qaytarilgan summa ${formatMoney(paid)} dan oshmasligi kerak`, 400, [], 'REFUND_EXCEEDS_PAID');
      s.status = 'cancelled';
      s.publicLink = null; // sotuv bekor qilinsa havola ishlamaydi
      s.cancel = {
        cancelledAt: new Date().toISOString(),
        reason,
        refundAmount: refund,
        refundDate: refund === null ? null : today(),
        keptAmount: refund === null ? 0 : paid - refund,
        by: author().name,
      };
      const ci = db.cars.findIndex((x) => x.id === s.carId);
      if (s.legacy) {
        db.payments.forEach((p) => {
          if (p.saleId === saleId) Object.assign(p, { isVoided: true, voidReason: 'Avvalgi sotuv bekor qilindi' });
        });
        if (ci >= 0) db.cars.splice(ci, 1); // server: deleted_at — ombordan yashiriladi
      } else if (ci >= 0) db.cars[ci].status = 'stock';
      commit();
    },
    async updateSale(saleId, patch) {
      ownerOnly();
      const s = sale(saleId);
      if (s.status === 'cancelled') throw new AppError('Bekor qilingan sotuvni tahrirlab boʻlmaydi', 409, [], 'SALE_CANCELLED');
      const pays = db.payments.filter((p) => p.saleId === saleId);
      const form = formFromPatch(s, patch);
      const err = Object.values(validateSaleEdit(s, form, pays))[0];
      if (err) throw new AppError(err, 422);
      const res = previewSaleEdit(s, form, pays);
      Object.assign(s, res.sale, { buyerName: form.buyerName.trim(), buyerPhone: toApiPhone(form.phone) });
      const kept = new Set(res.payments.map((p) => p.id));
      pays.forEach((p) => {
        if (!p.isVoided && !kept.has(p.id)) Object.assign(p, { isVoided: true, voidReason: 'Shartnoma tahrirlandi' });
      });
      for (const np of res.payments) {
        const old = pays.find((p) => p.id === np.id);
        if (old) old.amount = np.amount;
        else db.payments.push({ ...paymentRow(db, saleId, s.saleDate, np.amount, np.kind), createdBy: author() });
      }
      commit();
      return delay({ ...s });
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
      // Backend kabi: bir xil Idempotency-Key bilan qayta yuborilsa — avvalgi to'lov qaytadi.
      const seen = p.idempotencyKey ? idempotent.get(p.idempotencyKey) : undefined;
      if (seen) return delay({ receiptNumber: seen });
      const s = sale(p.saleId);
      const sum = summarizeSale(s, db.payments.filter((x) => x.saleId === s.id));
      if (p.amount > sum.remaining) throw new AppError('Qoldiq qarzdan ko‘p summa kiritildi', 422);
      const row = { ...paymentRow(db, s.id, p.date, p.amount, 'installment', p.method, p.note), createdBy: author() };
      db.payments.push(row);
      commit();
      if (p.idempotencyKey) idempotent.set(p.idempotencyKey, row.receiptNumber);
      return delay({ receiptNumber: row.receiptNumber });
    },
    async voidPayment(id, reason) {
      ownerOnly();
      const p = db.payments.find((x) => x.id === id);
      if (p && db.sales.find((s) => s.id === p.saleId)?.status === 'cancelled')
        throw new AppError('Sotuv bekor qilingan — uning toʻlovlarini oʻzgartirib boʻlmaydi', 409, [], 'SALE_CANCELLED');
      if (p) Object.assign(p, { isVoided: true, voidReason: reason, voidedAt: new Date().toISOString() });
      commit();
    },
    getReportText: async () => null,
    getSettings: async () => {
      ownerOnly();
      return delay({ ...db.settings });
    },
    async saveSettings(patch) {
      ownerOnly();
      db.settings = { ...db.settings, ...patch };
      commit();
      return delay({ ...db.settings });
    },
    async getNotifications() {
      // Sinov: har 2-tekshiruvda yangi xabar "keladi" (ovoz va belgi ishlashini ko'rish uchun).
      notifCalls++;
      if (notifCalls > 1 && notifCalls % 2 === 0) {
        // Faqat nasiya mijozidan: oylik to'lov, summa "$450" ko'rinishida (haqiqiy backend matniga o'xshash).
        const plans = db.sales.filter((x) => x.type === 'plan');
        const s = plans[notifCalls % Math.max(1, plans.length)];
        if (s)
          notifs.unshift({ id: `n${Date.now()}`, title: 'To‘lov qabul qilindi', body: `${s.buyerName} — ${formatMoney(450)} (oylik to‘lov, naqd pul)`, type: 'payment_received', isRead: false, saleId: s.id, createdAt: new Date().toISOString() });
      }
      return delay({ items: notifs.map((n) => ({ ...n })), unreadCount: notifs.filter((n) => !n.isRead).length });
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
    async updateCarSellerPassport(id, number, pinfl) {
      const c = db.cars.find((x) => x.id === id);
      if (c) Object.assign(c, { sellerPassport: number.trim(), sellerPinfl: pinfl.trim() });
      commit();
    },
    async uploadCarPassportPhoto(id, side, file) {
      const c = db.cars.find((x) => x.id === id);
      if (!c) throw new AppError('Mashina topilmadi', 404);
      const url = URL.createObjectURL(file);
      if (side === 'back') c.sellerPassportPhotoBack = url;
      else c.sellerPassportPhoto = url;
      commit();
      return delay(undefined);
    },
    async markAllNotificationsRead() {
      for (const n of notifs) n.isRead = true;
    },

    async getStaff() {
      ownerOnly();
      return delay(staffList().map(publicStaff));
    },
    async createStaff(d) {
      ownerOnly();
      if (phoneTaken(d.phone)) throw new AppError('Bu telefon raqam tizimda allaqachon bor', 409, [], 'PHONE_ALREADY_EXISTS');
      const st = { id: `st${++db.seq}`, name: d.name.trim(), phone: toApiPhone(d.phone), position: d.position.trim(), isActive: true, lastLoginAt: null, createdAt: new Date().toISOString(), pin: d.pin };
      staffList().push(st);
      commit();
      return delay(publicStaff(st));
    },
    async updateStaff(id, patch) {
      ownerOnly();
      const st = staffById(id);
      if (patch.name !== undefined) st.name = patch.name.trim();
      if (patch.position !== undefined) st.position = patch.position.trim();
      if (patch.isActive !== undefined) st.isActive = patch.isActive;
      commit();
      return delay(publicStaff(st));
    },
    async resetStaffPin(id, pin) {
      ownerOnly();
      staffById(id).pin = pin;
      commit();
      return delay(undefined);
    },
    async deleteStaff(id) {
      ownerOnly();
      const st = staffById(id);
      db.staff = staffList().filter((x) => x.id !== st.id);
      commit();
      return delay(undefined);
    },

    async createPublicLink(saleId) {
      const s = sale(saleId);
      if (s.status === 'cancelled') throw new AppError('Sotuv bekor qilingan', 409, [], 'SALE_CANCELLED');
      s.publicLink ??= { token: randomToken(), createdAt: new Date().toISOString() };
      commit();
      return delay({ ...s.publicLink });
    },
    async deletePublicLink(saleId) {
      sale(saleId).publicLink = null;
      commit();
      return delay(undefined);
    },

    async createLegacySale(d) {
      ownerOnly();
      const isPlan = d.schedule.length > 0;
      const car = await this.saveCar({ model: d.model, year: d.year, plate: d.plate, price: d.price, sellerName: d.sellerName, sellerPhone: d.sellerPhone, color: d.color, mileage: d.mileage, createdAt: d.saleDate });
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
