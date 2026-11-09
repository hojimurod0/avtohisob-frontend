// Server JSON (snake_case) → ilova obyektlari (camelCase).
import { dateOnly, today } from '../lib/dates';
import { formatUzPlate } from '../lib/plate';
import type { AppNotification, AppUser, Car, CashReport, Expense, Payment, PaymentKind, PaymentMethod, Sale, Settings, Overhead } from './types';

type Json = Record<string, unknown>;

const num = (v: unknown, fallback = 0): number => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? fallback : Number(v));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : num(v));
const str = (v: unknown): string => (v === null || v === undefined ? '' : String(v));
const id = (v: unknown): string => str(v);
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);

export const mapCar = (j: Json): Car => ({
  id: id(j.id),
  model: str(j.model),
  year: numOrNull(j.year),
  plate: formatUzPlate(str(j.plate)),
  status: str(j.status).toLowerCase() === 'sold' ? 'sold' : 'stock',
  price: num(j.price),
  purchasePrice: num(j.purchase_price),
  totalExpenses: num(j.total_expenses),
  createdAt: dateOnly(j.created_at) ?? today(),
  sellerName: str(j.seller_name),
  sellerPhone: str(j.seller_phone),
});

export const mapExpense = (j: Json, fallbackCarId: string): Expense => ({
  id: id(j.id),
  carId: id(j.car_id) || fallbackCarId,
  date: dateOnly(j.date) ?? today(),
  title: str(j.title),
  amount: num(j.amount),
});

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
  };
};

export function mapUser(j: Json): AppUser {
  const u = obj(j.user) ?? j;
  return {
    id: id(u.id),
    name: str(u.name),
    phone: str(u.phone),
    role: str(u.role) === 'manager' ? 'manager' : 'owner',
    dealershipName: str(u.dealership_name ?? obj(u.dealership)?.name),
  };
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
