// Hisobot hujjatining umumiy qismlari: turlar, matn yordamchilari va kichik jadval bo'laklari.
import type { ReactNode } from 'react';
import type { Car, Expense, Payment, Sale } from '../api/types';
import type { SaleSummary } from '../lib/installment';

export const DASH = '—';

export const KIND: Record<string, string> = { down: 'Boshlang‘ich to‘lov', installment: 'Oylik to‘lov', cash: 'Naqd sotuv' };
export const METHOD: Record<string, string> = { cash: 'Naqd', card: 'Karta', transfer: 'O‘tkazma' };
export const STATE: Record<string, string> = { paid: 'To‘langan', overdue: 'Kechikkan', partial: 'Qisman', upcoming: 'Kutilmoqda' };
export const txt = (s?: string | null) => s?.trim() || DASH;
export const plateOf = (p?: string) => p?.trim() || 'Raqamsiz';

/** Hisobotdagi bitta mashina yozuvi. */
export interface Entry {
  key: string;
  date: string;
  model: string;
  year: number | null;
  plate: string;
  car?: Car;
  sale?: Sale;
  summary?: SaleSummary;
  payments: Payment[];
  /** Mashinaning o'z xarajatlari (olingan narxidan tashqari). */
  expenses: Expense[];
  purchase: number;
  extra: number;
  profit: number | null;
}

export interface ExpenseRow {
  id: string;
  date: string;
  car: string;
  title: string;
  note: string;
  amount: number;
}

export interface Report {
  title: string;
  period: string;
  fileName: string;
  bought: Car[];
  sold: Sale[];
  entries: Entry[];
  payments: { payment: Payment; sale: Sale }[];
  expenses: ExpenseRow[];
  totals: { boughtSum: number; soldSum: number; cashCount: number; planCount: number; received: number; spent: number };
}

export const sum = <T,>(rows: T[], get: (x: T) => number) => rows.reduce((a, r) => a + get(r), 0);
export const carTitle = (e: { model: string; year: number | null }) => [e.model, e.year && `${e.year}-yil`].filter(Boolean).join(', ');

export function Kv({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <table className="rd-kv">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th>{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Empty = ({ cols, children }: { cols: number; children: ReactNode }) => (
  <tr>
    <td colSpan={cols} className="rd-empty">
      {children}
    </td>
  </tr>
);
