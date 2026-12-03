// Kassa hisob-kitobi (mobil ilovadagi kassa_data.dart bilan bir xil).
import type { CashReport, Payment, Sale } from '../api/types';
import { addMonthKey, monthDiff, monthKey, today } from './dates';
import { effectiveAmount, type SaleSummary } from './installment';

export interface DueRow {
  sale: Sale;
  due: string;
  amount: number;
  left: number;
  overdue: boolean;
}

export interface PaidRow {
  sale: Sale;
  payment: Payment;
  amount: number;
}

export interface MonthInfo {
  key: string; // "2026-10"
  kind: number; // <0 o'tgan, 0 bu oy, >0 keyingi
  due: number;
  left: number;
  clients: number;
  rows: DueRow[];
}

export interface Cash {
  collectedToday: number;
  todayCount: number;
  today: PaidRow[];
  thisMonthPaid: PaidRow[];
  collectedThisMonth: number;
  debt: number;
  overdue: number;
  overdueClients: number;
  activeClients: number;
  dueThisMonth: number;
  leftThisMonth: number;
  thisMonthRows: DueRow[];
  overdueRows: DueRow[];
  timeline: MonthInfo[];
}

/** Hisobot oynasi: bu oydan 5 oy oldin va 6 oy keyin (12 oy). Karusel ham, diagramma ham shu oylarni ko'rsatadi. */
export const WINDOW_BACK = 5;
export const WINDOW_AHEAD = 6;

/** Oylar ro'yxatidan karusel va diagramma uchun umumiy oraliqni ajratadi (ikkalasi bir xil oylarni ko'rsatsin). */
export function reportWindow<T extends { key: string }>(months: T[], current: string): T[] {
  const from = addMonthKey(current, -WINDOW_BACK);
  const to = addMonthKey(current, WINDOW_AHEAD);
  return months.filter((m) => m.key >= from && m.key <= to);
}

/** Bir oyda kassaga amalda tushgan nasiya puli: jami va shundan boshlang'ich to'lovlar. */
export interface MonthReceived {
  total: number;
  down: number;
}

/** To'lov sanasi bo'yicha oyma-oy tushum (qaysi oy qarzi uchun berilganidan qat'i nazar). */
export function receivedByMonth(sales: Sale[], paymentsOf: (id: string) => Payment[]): Map<string, MonthReceived> {
  const m = new Map<string, MonthReceived>();
  for (const sale of sales)
    for (const p of paymentsOf(sale.id)) {
      if (p.isVoided) continue;
      const k = monthKey(p.date);
      const a = effectiveAmount(p);
      const o = m.get(k) ?? { total: 0, down: 0 };
      m.set(k, { total: o.total + a, down: o.down + (p.kind === 'down' ? a : 0) });
    }
  return m;
}

type Agg = { amount: number; left: number; clients: number };

export function computeCash(
  sales: Sale[],
  summaryOf: (s: Sale) => SaleSummary,
  paymentsOf: (id: string) => Payment[],
  report: CashReport | null,
  now = today(),
): Cash {
  const current = monthKey(now);
  const cash: Cash = {
    collectedToday: 0,
    todayCount: 0,
    today: [],
    thisMonthPaid: [],
    collectedThisMonth: 0,
    debt: 0,
    overdue: 0,
    overdueClients: 0,
    activeClients: 0,
    dueThisMonth: 0,
    leftThisMonth: 0,
    thisMonthRows: [],
    overdueRows: [],
    timeline: [],
  };
  const upcoming = new Map<string, Agg>();
  const monthRows = new Map<string, DueRow[]>();
  const past = new Map<string, Agg>();
  const pastRows = new Map<string, DueRow[]>();
  const push = <T>(m: Map<string, T[]>, k: string, v: T) => (m.get(k) ?? m.set(k, []).get(k)!).push(v);

  for (const sale of sales) {
    const s = summaryOf(sale);
    cash.debt += s.remaining;
    if (!s.isClosed) cash.activeClients++;
    if (s.isOverdue) {
      cash.overdue += s.overdueAmount;
      cash.overdueClients++;
    }
    for (const p of paymentsOf(sale.id)) {
      if (p.isVoided) continue;
      const a = effectiveAmount(p);
      if (monthKey(p.date) === current) {
        cash.collectedThisMonth += a;
        cash.thisMonthPaid.push({ sale, payment: p, amount: a });
      }
      if (p.date === now) {
        cash.collectedToday += a;
        cash.todayCount++;
        cash.today.push({ sale, payment: p, amount: a });
      }
    }
    const perMonth = new Map<string, Agg>();
    for (const item of s.schedule) {
      const key = monthKey(item.dueDate);
      if (key === current) {
        cash.thisMonthRows.push({ sale, due: item.dueDate, amount: item.amount, left: item.left, overdue: item.state === 'overdue' });
        cash.dueThisMonth += item.amount;
        cash.leftThisMonth += item.left;
      }
      if (key < current) {
        const unpaid = item.left > 0;
        push(pastRows, key, { sale, due: item.dueDate, amount: item.amount, left: item.left, overdue: unpaid });
        const o = past.get(key);
        past.set(key, { amount: (o?.amount ?? 0) + item.amount, left: (o?.left ?? 0) + item.left, clients: (o?.clients ?? 0) + (unpaid ? 1 : 0) });
      }
      if (item.left > 0 && item.state === 'overdue') {
        cash.overdueRows.push({ sale, due: item.dueDate, amount: item.amount, left: item.left, overdue: true });
      } else if (key >= current) {
        push(monthRows, key, { sale, due: item.dueDate, amount: item.amount, left: item.left, overdue: false });
        const o = perMonth.get(key);
        perMonth.set(key, { amount: (o?.amount ?? 0) + item.amount, left: (o?.left ?? 0) + item.left, clients: (o?.clients ?? 0) + 1 });
      }
    }
    for (const [k, v] of perMonth) {
      const o = upcoming.get(k);
      upcoming.set(k, { amount: (o?.amount ?? 0) + v.amount, left: (o?.left ?? 0) + v.left, clients: (o?.clients ?? 0) + v.clients });
    }
  }

  // Server hisoboti (`/reports/cash`) bo'lsa — asosiy raqamlar shundan.
  if (report && report.date === now) {
    cash.debt = report.streetMoney;
    cash.overdue = report.overdueTotal;
    cash.overdueClients = report.overdueCount;
    cash.collectedToday = report.collectedToday;
    cash.todayCount = report.todayCount;
    for (const m of report.months) {
      const k = monthKey(m.month);
      if (k < current) continue;
      const o = upcoming.get(k);
      upcoming.set(k, { amount: o?.amount ?? m.amount, left: m.amount, clients: m.count });
    }
  }

  const cur = upcoming.get(current);
  if (cur) {
    if (cash.dueThisMonth === 0) cash.dueThisMonth = cur.amount;
    if (cash.leftThisMonth === 0 && cur.left > 0) cash.leftThisMonth = cur.left;
  }

  // Oylar: birinchi to'lov oyidan oxirgisigacha ketma-ket (kamida bu oydan 6 oy oldinga).
  const keys = [addMonthKey(current, -1), current, addMonthKey(current, 6), ...past.keys(), ...upcoming.keys()].sort();
  const first = keys[0];
  const last = keys[keys.length - 1];
  const thisMonthUnpaid = new Set(cash.thisMonthRows.filter((r) => r.left > 0).map((r) => r.sale.id)).size;
  for (let k = first; k <= last; k = addMonthKey(k, 1)) {
    const diff = monthDiff(current, k);
    if (diff === 0) {
      cash.timeline.push({ key: k, kind: 0, due: cash.dueThisMonth, left: cash.leftThisMonth, clients: thisMonthUnpaid, rows: cash.thisMonthRows });
    } else {
      const u = diff < 0 ? past.get(k) : upcoming.get(k);
      cash.timeline.push({ key: k, kind: diff, due: u?.amount ?? 0, left: u?.left ?? 0, clients: u?.clients ?? 0, rows: (diff < 0 ? pastRows.get(k) : monthRows.get(k)) ?? [] });
    }
  }
  cash.overdueRows.sort((a, b) => a.due.localeCompare(b.due));
  return cash;
}
