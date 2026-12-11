import type { DateStr } from '../api/types';

const pad = (n: number) => String(n).padStart(2, '0');

export const toDateStr = (d: Date): DateStr => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Bugungi sana (Toshkent vaqti bilan, brauzer qaysi zonada bo'lishidan qat'i nazar). */
export function today(): DateStr {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (/^\d{4}-\d{2}-\d{2}$/.test(parts)) return parts;
  } catch {
    /* eski brauzer */
  }
  return toDateStr(new Date());
}

/** Server sanasi ("2026-10-17" yoki ISO vaqt) → "YYYY-MM-DD". */
export function dateOnly(v: unknown): DateStr | null {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m && !s.includes('T')) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  } catch {
    return toDateStr(d);
  }
}

export function parts(d: DateStr): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number);
  return [y, m, day];
}

/** Oy qo'shish: 31-yanvar + 1 oy → 28/29-fevral (keyingi oyga o'tib ketmaydi). */
export function addMonths(d: DateStr, months: number): DateStr {
  const [y, m, day] = parts(d);
  const first = new Date(y, m - 1 + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return toDateStr(new Date(first.getFullYear(), first.getMonth(), Math.min(day, lastDay)));
}

/** Oydagi kunlar soni (`month1` 1..12). */
export function daysInMonth(year: number, month1: number): number {
  if (month1 === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return month1 === 4 || month1 === 6 || month1 === 9 || month1 === 11 ? 30 : 31;
}

/** `d` oyidan `months` oy keyingi oyning `day`-kuni (oy qisqa bo'lsa — oxirgi kuni). */
export function monthDayClamped(d: DateStr, months: number, day: number): DateStr {
  const [y, m] = parts(d);
  const idx = m - 1 + months;
  const ty = y + Math.floor(idx / 12);
  const tm = (((idx % 12) + 12) % 12) + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(day, daysInMonth(ty, tm)))}`;
}

/**
 * Nasiyaning oylik to'lov kuni (O-7) — backend `helpers/due-dates.ts` va mobil `dates.dart` bilan bir xil:
 * birinchi sana yo'q → sotuv kuni; birinchi sana sotuv kunining qisqa oyga qisilgani (31.01 → 28.02) → sotuv kuni;
 * aks holda → birinchi sananing kuni.
 */
export function paymentDayOf(saleDate: DateStr, firstDue: DateStr | null | undefined): number {
  const saleDay = parts(saleDate)[2];
  if (!firstDue) return saleDay;
  const [fy, fm, fd] = parts(firstDue);
  return fd < saleDay && fd === daysInMonth(fy, fm) ? saleDay : fd;
}

/** Teng oylik jadval sanalari: birinchi sana oyidan har oy to'lov kuni bilan (31.01 → 28.02, 31.03, 30.04 …). */
export function dueDates(saleDate: DateStr, firstDue: DateStr | null | undefined, months: number): DateStr[] {
  if (!(months > 0)) return [];
  const first = firstDue || addMonths(saleDate, 1);
  const day = paymentDayOf(saleDate, firstDue);
  return Array.from({ length: months }, (_, i) => monthDayClamped(first, i, day));
}

export function daysBetween(from: DateStr, to: DateStr): number {
  const [a1, a2, a3] = parts(from);
  const [b1, b2, b3] = parts(to);
  return Math.round((Date.UTC(b1, b2 - 1, b3) - Date.UTC(a1, a2 - 1, a3)) / 86_400_000);
}

/** "2026-10" ko'rinishidagi oy kaliti. */
export const monthKey = (d: DateStr) => d.slice(0, 7);

export function addMonthKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthDiff(a: string, b: string): number {
  const [y1, m1] = a.split('-').map(Number);
  const [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** "17 oktabr 2026" */
export function formatDate(d: DateStr | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = parts(d);
  return `${day} ${UZ_MONTHS[m - 1]} ${y}`;
}

/** "17.10.2026" */
export function formatDateShort(d: DateStr | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = parts(d);
  return `${pad(day)}.${pad(m)}.${y}`;
}

/** "Oktabr 2026" (oy kaliti "2026-10" yoki sana) */
export function formatMonthYear(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${cap(UZ_MONTHS[m - 1])} ${y}`;
}

export function monthName(key: string): string {
  const m = Number(key.split('-')[1]);
  return cap(UZ_MONTHS[m - 1]);
}

/** Vaqt bilan: "17 oktabr, 09:30" */
export function formatDateTime(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${UZ_MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function relativeDays(d: DateStr): string {
  const n = daysBetween(d, today());
  if (n === 0) return 'Bugun';
  if (n === 1) return 'Kecha';
  if (n === -1) return 'Ertaga';
  if (n > 0) return `${n} kun oldin`;
  return `${-n} kundan keyin`;
}

const SHORT = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
/** Diagramma uchun qisqa oy nomi: "2026-11" → "Noy" */
export const monthShort = (key: string) => SHORT[Number(key.split('-')[1]) - 1] ?? key;
