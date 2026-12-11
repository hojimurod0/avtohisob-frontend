// Shartnomani tahrirlash (O-2): forma qiymatlari, tekshiruv, serverga so'rov va yangi jadval ko'rinishi.
// Sof funksiyalar (ekransiz). Qoidalar backend `sales-update.ts` va mobil `sale_edit.dart` bilan aynan bir xil.
import type { DateStr, Payment, Sale, SaleStatus, ScheduleRow } from '../api/types';
import { addMonths } from './dates';
import { formatMoney, formatPhoneInput, isValidPhone, phoneDigits, toApiPhone } from './format';
import { calculatePlan, effectiveAmount, firstDue, isPlan, summarizeSale, type SaleSummary } from './installment';
import { downPaymentError, MAX_MONTHS, validateBuyer } from './sellValidation';

export interface SaleEditForm {
  buyerName: string;
  /** Kiritish maydonidagi ko'rinish ("90 123 45 67"); bo'sh — telefon yo'q. */
  phone: string;
  price: number;
  /** Kelishilgan boshlang'ich to'lov. */
  down: number;
  /** Amalda olingan boshlang'ich: `null` — kelishilgani to'liq olingan. */
  actualDown: number | null;
  months: number;
  firstDue: DateStr;
  /** Qo'lda kiritilgan jadval; `null` — oylar teng bo'linadi. */
  rows: ScheduleRow[] | null;
}

/** `PATCH /sales/:id` tanasi: faqat o'zgargan maydonlar. */
export interface SaleEditPatch {
  buyer_name?: string;
  buyer_phone?: string;
  price?: number;
  down_payment?: number;
  actual_down_payment?: number | null;
  months?: number;
  first_due_date?: DateStr;
  /** Berilsa — jadval almashtiriladi; bo'sh ro'yxat — oylar teng bo'linadi. */
  schedule?: { due_date: DateStr; amount: number }[];
}

export function initialEditForm(sale: Sale): SaleEditForm {
  return {
    buyerName: sale.buyerName,
    phone: formatPhoneInput(sale.buyerPhone),
    price: sale.price,
    down: sale.downPayment,
    actualDown: sale.actualDownPayment,
    months: sale.months,
    firstDue: firstDue(sale),
    rows: sale.customSchedule?.length ? sale.customSchedule.map((r) => ({ ...r })) : null,
  };
}

/** "Amalda olingan" maydoni: kelishilganiga teng (yoki undan ko'p kiritilmagan) bo'lsa — to'liq olingan (`null`). */
export const actualDownFromInput = (value: number, down: number): number | null => (value === down ? null : value);

const sameRows = (a: ScheduleRow[] | null, b: ScheduleRow[] | null) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const sumRows = (rows: ScheduleRow[]) => rows.reduce((s, r) => s + r.amount, 0);

/** Yangi birinchi to'lov sanasi: sotuv kunidan keyin va 3 oy ichida (sotish formasidagi qoida). */
export function firstDueError(due: DateStr, saleDate: DateStr): string | null {
  if (due <= saleDate) return 'Birinchi to‘lov sanasi sotuv kunidan keyin bo‘lishi kerak';
  if (due > addMonths(saleDate, 3)) return 'Birinchi to‘lov sotuvdan 3 oy ichida bo‘lishi kerak';
  return null;
}

/** Faqat o'zgargan maydonlar. Bo'sh obyekt — saqlashga hech narsa yo'q. */
export function buildSalePatch(sale: Sale, form: SaleEditForm): SaleEditPatch {
  const init = initialEditForm(sale);
  const p: SaleEditPatch = {};
  const name = form.buyerName.trim();
  if (name !== sale.buyerName.trim()) p.buyer_name = name;
  const phone = phoneDigits(form.phone) ? toApiPhone(form.phone) : '';
  if (phone !== (sale.buyerPhone || '')) p.buyer_phone = phone;
  if (form.price !== init.price) p.price = form.price;
  if (!isPlan(sale)) return p;

  if (form.down !== init.down) p.down_payment = form.down;
  if (form.actualDown !== init.actualDown) p.actual_down_payment = form.actualDown;
  if (form.rows) {
    if (!sameRows(form.rows, init.rows)) {
      p.schedule = form.rows.map((r) => ({ due_date: r.dueDate, amount: r.amount }));
      p.months = form.rows.length;
      if (form.rows[0]) p.first_due_date = form.rows[0].dueDate;
    }
  } else {
    // Qo'lda kiritilgan jadvaldan teng bo'linishga qaytish: muddat va birinchi sana aniq yuboriladi.
    if (init.rows) p.schedule = [];
    if (init.rows || form.months !== init.months) p.months = form.months;
    if (init.rows || form.firstDue !== init.firstDue) p.first_due_date = form.firstDue;
  }
  return p;
}

export interface SaleEditPreview {
  sale: Sale;
  payments: Payment[];
  summary: SaleSummary;
}

/**
 * Saqlashdan oldin: yangi shartlar va saqlanib qolgan to'lovlar bilan shartnoma qanday ko'rinadi.
 * Boshlang'ich (naqd sotuvda — naqd) to'lov yozuvi tuzatilgan summaga tenglashadi (server ham shunday qiladi).
 */
export function previewSaleEdit(sale: Sale, form: SaleEditForm, payments: Payment[], asOf?: DateStr): SaleEditPreview {
  const plan = isPlan(sale);
  const init = initialEditForm(sale);
  const rows = plan && form.rows && form.rows.length > 0 ? form.rows : null;
  const calc = calculatePlan(form.price, form.down, form.months);

  const next: Sale = plan
    ? {
        ...sale,
        price: form.price,
        downPayment: form.down,
        actualDownPayment: form.actualDown,
        months: rows ? rows.length : form.months,
        firstDueDate: rows ? rows[0].dueDate : form.firstDue === init.firstDue && !init.rows ? sale.firstDueDate : form.firstDue,
        monthlyPayment: rows ? rows[0].amount : calc.monthly,
        lastPayment: rows ? rows[rows.length - 1].amount : calc.lastMonthly,
        financed: rows ? sumRows(rows) : calc.financed,
        customSchedule: rows,
      }
    : { ...sale, price: form.price };

  const syncInitial = plan ? form.down !== init.down || form.actualDown !== init.actualDown : form.price !== init.price;
  let list = payments;
  if (syncInitial) {
    const kind = plan ? 'down' : 'cash';
    const target = plan ? (form.actualDown ?? form.down) : form.price;
    const initial = payments.find((p) => !p.isVoided && p.kind === kind);
    if (initial && target === 0) list = payments.filter((p) => p !== initial);
    else if (initial) list = payments.map((p) => (p === initial ? { ...p, amount: target, contractAmount: null } : p));
    else if (target > 0)
      list = [
        ...payments,
        {
          id: 'preview',
          saleId: sale.id,
          date: sale.saleDate,
          amount: target,
          kind,
          method: 'cash',
          note: '',
          contractAmount: null,
          receiptNumber: '',
          isVoided: false,
          voidReason: '',
          voidedAt: null,
        },
      ];
  }

  const summary = summarizeSale(next, list, asOf);
  const status: SaleStatus = summary.remaining === 0 ? 'closed' : 'active';
  return { sale: { ...next, status }, payments: list, summary };
}

/** Bekor qilinmagan to'lovlar yig'indisi (shartnoma valyutasida). */
export const paidTotal = (payments: Payment[]) => payments.reduce((s, p) => s + (p.isVoided ? 0 : effectiveAmount(p)), 0);

/** Maydon kaliti → xato matni. Bo'sh obyekt — hammasi to'g'ri. */
export function validateSaleEdit(sale: Sale, form: SaleEditForm, payments: Payment[]): Record<string, string> {
  const e: Record<string, string> = {};
  const init = initialEditForm(sale);
  const b = validateBuyer(form.buyerName);
  if (b) e.buyer = b;
  if (phoneDigits(form.phone) && !isValidPhone(form.phone)) e.phone = 'Telefon raqamini to‘liq kiriting';
  if (form.price <= 0) e.price = 'Sotuv narxini kiriting';

  if (isPlan(sale)) {
    const d = downPaymentError(form.price, form.down);
    if (d) e.down = d;
    if (form.actualDown !== null && form.actualDown > form.down) e.actualDown = 'Amalda olingan boshlang‘ich to‘lov kelishilganidan ko‘p bo‘lishi mumkin emas';
    if (form.rows) {
      const rows = form.rows;
      if (rows.length < 1 || rows.length > MAX_MONTHS) e.rows = `Muddat 1 oydan ${MAX_MONTHS} oygacha bo‘lishi kerak`;
      else if (rows.some((r) => !(r.amount > 0))) e.rows = 'Har bir oy summasi musbat bo‘lishi kerak';
      else if (rows.some((r, i) => i > 0 && r.dueDate <= rows[i - 1].dueDate)) e.rows = 'To‘lov sanalari ketma-ket o‘sib borishi kerak';
      else if (sumRows(rows) !== form.price - form.down)
        e.rows = `Oylar yig‘indisi (${formatMoney(sumRows(rows))}) qoldiqqa (${formatMoney(form.price - form.down)}) teng bo‘lishi kerak`;
      else if (rows[0].dueDate !== init.firstDue) {
        const f = firstDueError(rows[0].dueDate, sale.saleDate);
        if (f) e.rows = f;
      }
    } else {
      if (form.months < 1 || form.months > MAX_MONTHS) e.months = `Muddat 1 oydan ${MAX_MONTHS} oygacha bo‘lishi kerak`;
      if (form.firstDue !== init.firstDue) {
        const f = firstDueError(form.firstDue, sale.saleDate);
        if (f) e.firstDue = f;
      }
    }
  }

  if (Object.keys(e).length === 0) {
    const { summary } = previewSaleEdit(sale, form, payments);
    if (summary.paid > summary.total)
      e.total = `Yangi shartnoma summasi (${formatMoney(summary.total)}) allaqachon to‘langan summadan (${formatMoney(summary.paid)}) kam bo‘lishi mumkin emas`;
  }
  return e;
}

/** Server so'rovidan forma (mock va testlar uchun): yuborilmagan maydon — hozirgi qiymat. */
export function formFromPatch(sale: Sale, patch: SaleEditPatch): SaleEditForm {
  const f = initialEditForm(sale);
  const rows = patch.schedule === undefined ? f.rows : patch.schedule.length ? patch.schedule.map((r) => ({ dueDate: r.due_date, amount: r.amount })) : null;
  return {
    buyerName: patch.buyer_name ?? f.buyerName,
    phone: patch.buyer_phone !== undefined ? formatPhoneInput(patch.buyer_phone) : f.phone,
    price: patch.price ?? f.price,
    down: patch.down_payment ?? f.down,
    actualDown: patch.actual_down_payment !== undefined ? patch.actual_down_payment : f.actualDown,
    months: patch.months ?? (rows ? rows.length : f.months),
    firstDue: patch.first_due_date ?? (rows ? rows[0].dueDate : f.firstDue),
    rows,
  };
}
