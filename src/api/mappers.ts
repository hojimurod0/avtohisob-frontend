// Server JSON (snake_case) → ilova obyektlari (camelCase).
import { dateOnly, today } from '../lib/dates';
import { formatUzPlate } from '../lib/plate';
import type { AppNotification, AppUser, Car, CreatedBy, PublicLink, StaffMember, CarPhoto, CashReport, Expense, Payment, PaymentKind, PaymentMethod, ProfitCashBucket, ProfitFigures, ProfitMonth, ProfitReport, Sale, SaleCancel, Settings, Overhead, Subscription } from './types';

type Json = Record<string, unknown>;

const num = (v: unknown, fallback = 0): number => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : num(v));
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const id = (v: unknown): string => str(v);
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);

/** `created_by: { id, name } | null` (eski yozuvlarda yo'q). */
export function mapCreatedBy(v: unknown): CreatedBy | null {
  const o = obj(v);
  return o && (o.id || o.name) ? { id: id(o.id), name: str(o.name) } : null;
}

export function mapPublicLink(v: unknown): PublicLink | null {
  const o = obj(v);
  return o && o.token ? { token: str(o.token), createdAt: o.created_at ? str(o.created_at) : null } : null;
}

export const mapStaff = (j: Json): StaffMember => ({
  id: id(j.id),
  name: str(j.name),
  phone: str(j.phone),
  position: str(j.position),
  isActive: j.is_active !== false,
  lastLoginAt: j.last_login_at ? str(j.last_login_at) : null,
  createdAt: j.created_at ? str(j.created_at) : null,
});

export const mapCar = (j: Json): Car => {
  const purchasePrice = num(j.purchase_price);
  const totalExpenses = num(j.total_expenses);
  // v3: `cost_total` = olingan narx + xarajatlar (= `total_expenses`). Eski serverda yo'q bo'lsa — `total_expenses`.
  const costTotal = num(j.cost_total, totalExpenses);
  return mapCarFields(j, {
    purchasePrice,
    totalExpenses,
    costTotal,
    expensesTotal: j.expenses_total === undefined || j.expenses_total === null ? Math.max(0, costTotal - purchasePrice) : num(j.expenses_total),
    profit: numOrNull(j.profit),
    createdBy: mapCreatedBy(j.created_by),
    soldBy: mapCreatedBy(obj(j.sale)?.sold_by),
  });
};

type CarMoney = Pick<Car, 'purchasePrice' | 'totalExpenses' | 'costTotal' | 'expensesTotal' | 'profit' | 'createdBy' | 'soldBy'>;

const mapCarFields = (j: Json, money: CarMoney): Car => ({
  id: id(j.id),
  model: str(j.model),
  year: numOrNull(j.year),
  plate: formatUzPlate(str(j.plate)),
  status: str(j.status).toLowerCase() === 'sold' ? 'sold' : 'stock',
  price: num(j.price),
  ...money,
  coverPhotoId: j.cover_photo_id ? id(j.cover_photo_id) : null,
  createdAt: dateOnly(j.created_at) ?? today(),
  sellerName: str(j.seller_name),
  sellerPhone: str(j.seller_phone),
  sellerPassport: str(j.seller_passport),
  sellerPinfl: str(j.seller_pinfl),
  sellerPassportPhoto: str(j.seller_passport_photo),
  sellerPassportPhotoBack: str(j.seller_passport_photo_back),
  // Eski server bu maydonlarni bermaydi — '' / null.
  color: str(j.color).trim(),
  mileage: mileageOrNull(j.mileage),
});

/** Probeg: butun, manfiy bo'lmagan son; aks holda (yo'q, '', xato) — null. */
const mileageOrNull = (v: unknown): number | null => {
  const n = numOrNull(v);
  return n !== null && n >= 0 ? Math.round(n) : null;
};

export const mapExpense = (j: Json, fallbackCarId: string): Expense => ({
  id: id(j.id),
  carId: id(j.car_id) || fallbackCarId,
  date: dateOnly(j.date) ?? today(),
  title: str(j.title),
  amount: num(j.amount),
});

/**
 * `GET /expenses?car_ids=...` javobi → mashina bo'yicha. So'ralgan har mashina kalit sifatida bor (xarajatsizlari — []),
 * shunda ular "yuklangan" hisoblanadi va qayta so'ralmaydi.
 */
export const groupExpensesByCar = (carIds: string[], list: Json[]): Record<string, Expense[]> => {
  const out: Record<string, Expense[]> = Object.fromEntries(carIds.map((c) => [c, [] as Expense[]]));
  for (const j of list) {
    const e = mapExpense(j, '');
    if (e.carId && out[e.carId]) out[e.carId].push(e);
  }
  return out;
};

export const mapOverhead = (j: Json): Overhead => ({
  id: id(j.id),
  date: dateOnly(j.date) ?? today(),
  category: str(j.category),
  note: str(j.note),
  amount: num(j.amount),
});

export function mapSale(j: Json): Sale {
  const car = obj(j.car);
  const status = str(j.status) as Sale['status'];
  return {
    id: id(j.id),
    carId: id(j.car_id ?? car?.id),
    car: car ? { model: str(car.model), plate: formatUzPlate(str(car.plate)), year: numOrNull(car.year) } : null,
    buyerName: str(j.buyer_name),
    buyerPhone: str(j.buyer_phone),
    passportNumber: str(j.passport_number),
    passportPinfl: str(j.passport_pinfl),
    passportPhoto: str(j.passport_photo || j.passport_photo_front),
    passportPhotoBack: str(j.passport_photo_back),
    type: str(j.type) === 'cash' ? 'cash' : 'plan',
    saleDate: dateOnly(j.sale_date) ?? today(),
    price: num(j.price),
    downPayment: num(j.down_payment),
    actualDownPayment: numOrNull(j.actual_down_payment),
    months: num(j.months),
    firstDueDate: dateOnly(j.first_due_date),
    monthlyPayment: num(j.monthly_payment),
    lastPayment: num(j.last_payment),
    financed: num(j.financed),
    note: str(j.note),
    promiseDate: dateOnly(j.promise_date),
    promiseNote: str(j.promise_note),
    status: status === 'closed' || status === 'cancelled' ? status : 'active',
    createdAt: dateOnly(j.created_at) ?? today(),
    legacy: j.is_legacy === true,
    customSchedule: Array.isArray(j.schedule)
      ? (j.schedule as Json[]).map((r) => ({ dueDate: dateOnly(r.due_date) ?? '', amount: num(r.amount) })).filter((r) => r.dueDate)
      : null,
    createdBy: mapCreatedBy(j.created_by),
    publicLink: mapPublicLink(j.public_link),
    cancel: mapSaleCancel(j.cancel),
  };
}

/** M-1: `cancel` bloki (faqat bekor qilingan sotuvda). */
export function mapSaleCancel(v: unknown): SaleCancel | null {
  const c = obj(v);
  if (!c) return null;
  return {
    cancelledAt: c.cancelled_at ? str(c.cancelled_at) : null,
    reason: str(c.reason),
    refundAmount: numOrNull(c.refund_amount),
    refundDate: dateOnly(c.refund_date),
    keptAmount: num(c.kept_amount),
    by: c.by ? str(c.by) : null,
  };
}

const KINDS: PaymentKind[] = ['down', 'installment', 'cash'];
const METHODS: PaymentMethod[] = ['cash', 'card', 'transfer'];

export const mapPayment = (j: Json): Payment => {
  const kind = str(j.kind).toLowerCase() as PaymentKind;
  const method = str(j.method).toLowerCase() as PaymentMethod;
  return {
    id: id(j.id),
    saleId: id(j.sale_id),
    date: dateOnly(j.date) ?? today(),
    amount: num(j.amount),
    kind: KINDS.includes(kind) ? kind : 'installment',
    method: METHODS.includes(method) ? method : 'cash',
    note: str(j.note),
    contractAmount: numOrNull(j.contract_amount),
    receiptNumber: str(j.receipt_number),
    isVoided: j.is_voided === true || j.is_voided === 1 || j.is_voided === 'true',
    voidReason: str(j.void_reason),
    voidedAt: j.voided_at ? str(j.voided_at) : null,
    createdBy: mapCreatedBy(j.created_by),
  };
};

export function mapUser(j: Json): AppUser {
  const u = obj(j.user) ?? j;
  return {
    id: id(u.id),
    name: str(u.name),
    phone: str(u.phone),
    // Eski server "manager" yuborgan bo'lishi mumkin — u ham xodim.
    role: str(u.role) === 'staff' || str(u.role) === 'manager' ? 'staff' : 'owner',
    dealershipName: str(u.dealership_name ?? obj(u.dealership)?.name),
    position: str(u.position) || undefined,
    subscription: mapSubscription('subscription' in j ? j.subscription : u.subscription),
  };
}

/** `subscription: { paid_until, days_left }`; `null` — muddatsiz; yo'q/yaroqsiz — `undefined`. */
export function mapSubscription(v: unknown): Subscription | null | undefined {
  if (v === null) return null;
  const s = obj(v);
  if (!s) return undefined;
  const paidUntil = str(s.paid_until).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(paidUntil)) return undefined;
  return { paidUntil, daysLeft: Math.max(0, Math.floor(num(s.days_left))) };
}

export const mapSettings = (j: Json): Settings => ({
  dealershipName: str(j.dealership_name),
  accountantPhone: str(j.accountant_phone),
  reminderEnabled: j.reminder_enabled === undefined || j.reminder_enabled === null ? true : Boolean(j.reminder_enabled),
  reminderTime: str(j.reminder_time).slice(0, 5) || '09:00',
});

export function mapCashReport(j: unknown): CashReport | null {
  const r = obj(j);
  if (!r || !('street_money' in r)) return null;
  const months = Array.isArray(r.months) ? (r.months as Json[]) : [];
  return {
    date: dateOnly(r.date),
    streetMoney: num(r.street_money),
    collectedToday: num(obj(r.today)?.collected),
    todayCount: num(obj(r.today)?.count),
    overdueTotal: num(obj(r.overdue)?.total),
    overdueCount: num(obj(r.overdue)?.count),
    months: months
      .map((m) => ({ month: /^\d{4}-\d{2}/.test(str(m.month)) ? `${str(m.month).slice(0, 7)}-01` : '', amount: num(m.amount), count: num(m.count) }))
      .filter((m) => m.month),
  };
}

/**
 * `GET /notifications` javobidagi `meta.unread_count` (yoki `/notifications/unread-count` dagi `unread_count`):
 * ro'yxat 50 tadan kesilsa ham dilerning barcha o'qilmaganlari. Eski serverda yo'q — null.
 */
export function unreadCountOf(data: unknown): number | null {
  const d = (data && typeof data === 'object' ? data : {}) as Json;
  const meta = (d.meta && typeof d.meta === 'object' ? d.meta : {}) as Json;
  const inner = (d.data && typeof d.data === 'object' && !Array.isArray(d.data) ? d.data : {}) as Json;
  for (const v of [meta.unread_count, meta.unreadCount, d.unread_count, inner.unread_count]) {
    if (v === null || v === undefined || v === '') continue;
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return Math.floor(n);
  }
  return null;
}

export function mapNotification(j: Json): AppNotification {
  const data = obj(j.data) ?? {};
  const sale = j.sale_id ?? data.sale_id;
  return {
    id: id(j.id),
    title: str(j.title),
    body: str(j.body ?? j.message ?? j.text),
    type: str(j.type ?? data.type),
    isRead: Boolean(j.is_read ?? j.read) || (j.read_at !== null && j.read_at !== undefined),
    saleId: sale ? id(sale) : null,
    createdAt: j.created_at ? str(j.created_at) : j.sent_at ? str(j.sent_at) : null,
  };
}

export const mapCarPhoto = (j: Json): CarPhoto => ({
  id: id(j.id),
  carId: id(j.car_id),
  url: str(j.url),
  position: num(j.position),
});

const mapProfitFigures = (j: Json): ProfitFigures => ({
  salesCount: num(j.sales_count),
  knownCount: num(j.known_count),
  unknownCount: num(j.unknown_count),
  revenue: num(j.revenue),
  knownRevenue: num(j.known_revenue),
  purchase: num(j.purchase),
  carExpenses: num(j.car_expenses),
  cost: num(j.cost),
  grossProfit: num(j.gross_profit),
  overheads: num(j.overheads),
  overheadsCount: num(j.overheads_count),
  expensesTotal: num(j.expenses_total),
  cancelKept: num(j.cancel_kept),
  cancelCount: num(j.cancel_count),
  netProfit: num(j.net_profit),
});

const mapCashBucket = (v: unknown): ProfitCashBucket => {
  const o = obj(v) ?? {};
  return { received: num(o.received), refunded: num(o.refunded), paymentsCount: num(o.payments_count), soldCount: num(o.sold_count) };
};

export const mapProfitMonth = (j: Json): ProfitMonth => ({
  month: str(j.month).slice(0, 7),
  ...mapProfitFigures(j),
  cashReceived: num(j.cash_received),
  planReceived: num(j.plan_received),
  refunded: num(j.refunded),
});

/** `GET /reports/profit` (BL-01). Javob obyekt bo'lmasa — xato (sahifa zaxira hisobga o'tadi). */
export function mapProfitReport(j: unknown): ProfitReport {
  const r = obj(j);
  if (!r || !('net_profit' in r)) throw new Error('Foyda hisoboti noto‘g‘ri formatda');
  const cash = obj(r.cash) ?? {};
  const stock = obj(r.stock_expenses) ?? {};
  const months = Array.isArray(r.by_month) ? (r.by_month as unknown[]).map(obj).filter((m): m is Json => !!m) : [];
  return {
    from: dateOnly(r.from),
    to: dateOnly(r.to),
    currency: str(r.currency) || 'USD',
    ...mapProfitFigures(r),
    legacyCount: num(r.legacy_count),
    cash: { received: num(cash.received), paymentsCount: num(cash.payments_count), refunded: num(cash.refunded), refundsCount: num(cash.refunds_count), cashSales: mapCashBucket(cash.cash_sales), planSales: mapCashBucket(cash.plan_sales) },
    stockExpenses: { amount: num(stock.amount), carsCount: num(stock.cars_count) },
    byMonth: months
      .map(mapProfitMonth)
      .filter((m) => /^\d{4}-\d{2}$/.test(m.month))
      .sort((a, b) => a.month.localeCompare(b.month)),
  };
}
