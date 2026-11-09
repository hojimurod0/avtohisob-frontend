// Nasiya hisob-kitobi — mobil ilovadagi installment.dart va BACKEND_TZ 6-bo'lim bilan aynan bir xil.
import type { DateStr, Payment, Sale } from '../api/types';
import { addMonths, daysBetween, today } from './dates';
import { normalizePlate, plateText } from './plate';


export interface PlanResult {
  remainder: number;
  financed: number;
  monthly: number;
  lastMonthly: number;
  total: number;
}

/** Nasiya (dollarda): oylik butun dollarga pastga yaxlitlanadi, qoldiq oxirgi oyga. */
export function calculatePlan(price: number, downPayment: number, months: number): PlanResult {
  const remainder = Math.max(0, price - downPayment);
  if (months <= 0 || remainder === 0) {
    return { remainder, financed: remainder, monthly: 0, lastMonthly: 0, total: downPayment + remainder };
  }
  const financed = remainder;
  const monthly = Math.floor(financed / months);
  const lastMonthly = financed - monthly * (months - 1);
  return { remainder, financed, monthly, lastMonthly, total: downPayment + financed };
}

export interface PlannedPayment {
  number: number;
  dueDate: DateStr;
  amount: number;
  balanceAfter: number;
}

export function plannedSchedule(plan: PlanResult, months: number, firstDue: DateStr): PlannedPayment[] {
  if (months <= 0 || plan.financed <= 0) return [];
  let balance = plan.financed;
  const out: PlannedPayment[] = [];
  for (let i = 1; i <= months; i++) {
    const amount = i === months ? plan.lastMonthly : plan.monthly;
    balance -= amount;
    out.push({ number: i, dueDate: addMonths(firstDue, i - 1), amount, balanceAfter: balance });
  }
  return out;
}

export type InstallmentState = 'paid' | 'partial' | 'overdue' | 'upcoming';

export interface ScheduleItem {
  number: number;
  dueDate: DateStr;
  amount: number;
  covered: number;
  left: number;
  state: InstallmentState;
}

export interface SaleSummary {
  total: number;
  paid: number;
  remaining: number;
  schedule: ScheduleItem[];
  overdueAmount: number;
  overdueDays: number;
  next: ScheduleItem | null;
  paidMonths: number;
  isClosed: boolean;
  isOverdue: boolean;
  progress: number;
  /** Boshlang'ich to'lovdan hali olinmagan qism. */
  unpaidShortfall: number;
}

export const isPlan = (s: Sale) => s.type === 'plan';

/** Oylik reja: qo'lda kiritilgan bo'lsa — o'sha, aks holda oylar teng (oxirgisi qoldiq). */
export function scheduleRows(s: Sale): { dueDate: DateStr; amount: number }[] {
  if (!isPlan(s)) return [];
  if (s.customSchedule?.length) return s.customSchedule;
  return Array.from({ length: s.months }, (_, k) => ({ dueDate: dueDate(s, k + 1), amount: k + 1 === s.months ? s.lastPayment : s.monthlyPayment }));
}

export const contractTotal = (s: Sale) =>
  isPlan(s) ? s.downPayment + (s.customSchedule?.length ? s.customSchedule.reduce((a, r) => a + r.amount, 0) : s.financed) : s.price;
export const firstDue = (s: Sale): DateStr => s.firstDueDate ?? addMonths(s.saleDate, 1);
export const dueDate = (s: Sale, n: number): DateStr => addMonths(firstDue(s), n - 1);
export const effectiveAmount = (p: Payment) => p.contractAmount ?? p.amount;
export const initialDownPaid = (s: Sale) => s.actualDownPayment ?? s.downPayment;

export function summarizeSale(sale: Sale, payments: Payment[], asOf: DateStr = today()): SaleSummary {
  let downPaid = 0;
  let installmentPaid = 0;
  let cashPaid = 0;
  for (const p of payments) {
    if (p.isVoided) continue;
    const a = effectiveAmount(p);
    if (p.kind === 'down') downPaid += a;
    else if (p.kind === 'cash') cashPaid += a;
    else installmentPaid += a;
  }

  const paid = downPaid + installmentPaid + cashPaid;
  const total = contractTotal(sale);
  const remaining = Math.max(0, total - paid);

  const rawShortfall = isPlan(sale) && sale.actualDownPayment !== null ? Math.max(0, sale.downPayment - sale.actualDownPayment) : 0;
  const extraDownPaid = sale.actualDownPayment !== null ? Math.max(0, downPaid - sale.actualDownPayment) : 0;
  const leftShortfall = Math.max(0, rawShortfall - extraDownPaid);
  const fromInstallment = Math.min(installmentPaid, leftShortfall);
  let credit = Math.max(0, installmentPaid - fromInstallment);
  const unpaidShortfall = leftShortfall - fromInstallment;

  const schedule: ScheduleItem[] = [];
  let overdueAmount = 0;
  let firstOverdue: DateStr | null = null;
  let next: ScheduleItem | null = null;

  if (unpaidShortfall > 0 && asOf > sale.saleDate) {
    overdueAmount += unpaidShortfall;
    firstOverdue = sale.saleDate;
  }

  if (isPlan(sale)) {
    const rows = scheduleRows(sale);
    for (let i = 1; i <= rows.length; i++) {
      const { amount, dueDate: due } = rows[i - 1];
      const covered = Math.min(amount, credit);
      credit -= covered;
      const state: InstallmentState = covered >= amount ? 'paid' : due < asOf ? 'overdue' : covered > 0 ? 'partial' : 'upcoming';
      const item: ScheduleItem = { number: i, dueDate: due, amount, covered, left: amount - covered, state };
      schedule.push(item);
      if (state === 'overdue') {
        overdueAmount += amount - covered;
        firstOverdue ??= due;
      }
      if (!next && state !== 'paid') next = item;
    }
  }

  return {
    total,
    paid,
    remaining,
    schedule,
    overdueAmount,
    overdueDays: firstOverdue ? daysBetween(firstOverdue, asOf) : 0,
    next,
    paidMonths: schedule.filter((e) => e.state === 'paid').length,
    isClosed: remaining === 0,
    isOverdue: overdueAmount > 0,
    progress: total === 0 ? 1 : Math.min(1, Math.max(0, paid / total)),
    unpaidShortfall,
  };
}

export interface PaymentAllocation {
  label: string;
  amount: number;
  isOverdue: boolean;
  isFullyCovered: boolean;
}

/** To'lov qabul qilishdan oldin: pul qaysi oylarga taqsimlanishi (FIFO). */
export function previewPaymentDistribution(sale: Sale, summary: SaleSummary, paymentAmount: number): PaymentAllocation[] {
  if (paymentAmount <= 0) return [];
  let available = paymentAmount;
  const out: PaymentAllocation[] = [];
  if (summary.unpaidShortfall > 0) {
    const a = Math.min(available, summary.unpaidShortfall);
    available -= a;
    out.push({ label: 'Boshlang‘ich to‘lov qoldig‘i', amount: a, isOverdue: true, isFullyCovered: a === summary.unpaidShortfall });
  }
  for (const item of summary.schedule) {
    if (available <= 0) break;
    if (item.left <= 0) continue;
    const a = Math.min(available, item.left);
    available -= a;
    const overdue = item.state === 'overdue';
    out.push({ label: `${overdue ? 'Kechikkan ' : ''}${item.number}-oy to‘lovi`, amount: a, isOverdue: overdue, isFullyCovered: a === item.left });
  }
  if (!isPlan(sale) && available > 0) out.push({ label: 'Qarz', amount: available, isOverdue: false, isFullyCovered: true });
  return out;
}

/** Mijoz holati (kartochkadagi yozuv). */
export function saleStatusLabel(sale: Sale, s: SaleSummary): { text: string; tone: 'ok' | 'warn' | 'bad' | 'muted' | 'closed' } {
  if (!isPlan(sale)) return s.isClosed ? { text: 'Naqd to‘langan ✓', tone: 'ok' } : { text: 'Qarz bor', tone: 'warn' };
  if (s.isClosed) return { text: 'Yopilgan ✓', tone: 'closed' };
  if (s.isOverdue) return { text: `${s.overdueDays} kun kechikdi`, tone: 'bad' };
  if (s.next && s.next.dueDate === today()) return { text: 'Bugun to‘lov kuni', tone: 'warn' };
  return { text: 'To‘lab bormoqda', tone: 'muted' };
}

export const STATE_LABEL: Record<InstallmentState, string> = {
  paid: 'To‘landi',
  partial: 'Qisman',
  overdue: 'Kechikdi',
  upcoming: 'Kutilmoqda',
};

export const METHOD_LABEL: Record<string, string> = { cash: 'Naqd', card: 'Karta', transfer: 'O‘tkazma' };
export const KIND_LABEL: Record<string, string> = { down: 'Boshlang‘ich to‘lov', installment: 'Oylik to‘lov', cash: 'Naqd sotuv' };

/** Sotuv bo'yicha mijoz, mashina, raqam yoki telefon qidiruvi (global reusable) */
export function matchesSale(s: Sale, q: string): boolean {
  if (!q) return true;
  const term = q.trim().toLowerCase();
  if (!term) return true;
  const digits = term.replace(/\D/g, '');
  return (
    s.buyerName.toLowerCase().includes(term) ||
    (s.car?.model ?? '').toLowerCase().includes(term) ||
    normalizePlate(s.car?.plate ?? '').includes(normalizePlate(term)) ||
    (digits.length >= 3 && s.buyerPhone.replace(/\D/g, '').includes(digits))
  );
}

/** Sotuvdagi mashina modeli va davlat raqamini chiroyli ko'rsatish (global reusable) */
export function saleCarTitle(s: Sale): string {
  return [s.car?.model ?? 'Mashina', plateText(s.car?.plate ?? '')].filter(Boolean).join(' · ');
}

