// Hisobot davrlari: kun / hafta / oy / yil / hammasi.
import { addMonthKey, formatDate, formatMonthYear, toDateStr, today } from './dates';

export type Mode = 'day' | 'week' | 'month' | 'year' | 'all';

const fromStr = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const addDays = (s: string, n: number) => {
  const d = fromStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};
/** Hafta dushanbadan boshlanadi. */
const weekStart = (s: string) => addDays(s, -((fromStr(s).getDay() + 6) % 7));

export interface Period {
  from: string;
  to: string;
  title: string;
  label: string;
}

export function periodOf(mode: Mode, anchor: string, first: string): Period {
  if (mode === 'day') {
    const label = formatDate(anchor);
    return { from: anchor, to: anchor, label, title: anchor === today() ? 'Bugungi hisobot' : 'Kunlik hisobot' };
  }
  if (mode === 'week') {
    const from = weekStart(anchor);
    const to = addDays(from, 6);
    return { from, to, label: `${formatDate(from)} – ${formatDate(to)}`, title: 'Haftalik hisobot' };
  }
  if (mode === 'month') {
    const key = anchor.slice(0, 7);
    return { from: `${key}-01`, to: `${key}-31`, label: formatMonthYear(key), title: 'Oylik hisobot' };
  }
  if (mode === 'year') {
    const y = anchor.slice(0, 4);
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: `${y}-yil`, title: 'Yillik hisobot' };
  }
  return { from: first, to: today(), label: `${formatDate(first)} – ${formatDate(today())}`, title: 'Umumiy hisobot' };
}

export function shift(mode: Mode, anchor: string, n: number): string {
  if (mode === 'day') return addDays(anchor, n);
  if (mode === 'week') return addDays(anchor, 7 * n);
  if (mode === 'month') return `${addMonthKey(anchor.slice(0, 7), n)}-01`;
  if (mode === 'year') return `${Number(anchor.slice(0, 4)) + n}-01-01`;
  return anchor;
}
