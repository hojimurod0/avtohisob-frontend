// Ochiq qarz sahifasi uchun yengil so'rov: diler ilovasining http/repository qatlamini yuklamaydi.
import type { PublicInstallmentStatus, PublicSale } from './types';

type Json = Record<string, unknown>;

const API_URL = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/+$/, '');
const IS_MOCK = import.meta.env.VITE_MOCK === '1';

export type PublicLoadResult = { ok: true; data: PublicSale } | { ok: false; reason: 'not_found' | 'network' | 'busy' };

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const STATUSES: PublicInstallmentStatus[] = ['paid', 'partial', 'overdue', 'upcoming'];

export function mapPublicSale(j: Json): PublicSale {
  const car = (j.car ?? {}) as Json;
  const next = j.next_due as Json | null;
  const overdue = j.overdue as Json | null;
  return {
    dealershipName: str(j.dealership_name),
    buyerName: str(j.buyer_name),
    car: { model: str(car.model), year: car.year ? num(car.year) : null },
    saleDate: str(j.sale_date).slice(0, 10),
    price: num(j.price),
    downPayment: num(j.down_payment),
    downPaymentLeft: num(j.down_payment_left),
    schedule: (Array.isArray(j.schedule) ? (j.schedule as Json[]) : []).map((r) => ({
      number: num(r.number),
      dueDate: str(r.due_date).slice(0, 10),
      amount: num(r.amount),
      paid: num(r.paid),
      left: num(r.left),
      status: STATUSES.includes(r.status as PublicInstallmentStatus) ? (r.status as PublicInstallmentStatus) : 'upcoming',
    })),
    paidTotal: num(j.paid_total),
    remaining: num(j.remaining),
    nextDue: next && next.date ? { date: str(next.date).slice(0, 10), amount: num(next.amount) } : null,
    overdue: overdue && num(overdue.days) > 0 ? { days: num(overdue.days), amount: num(overdue.amount) } : null,
    updatedAt: j.updated_at ? str(j.updated_at) : null,
  };
}

export async function loadPublicSale(token: string): Promise<PublicLoadResult> {
  if (!token) return { ok: false, reason: 'not_found' };
  if (IS_MOCK) {
    // Sinov rejimi: brauzer xotirasidagi namunaviy bazadan (faqat `npm run dev:mock`).
    const { mockPublicSale } = await import('../api/mockPublic');
    const data = mockPublicSale(token);
    return data ? { ok: true, data } : { ok: false, reason: 'not_found' };
  }
  try {
    const res = await fetch(`${API_URL}/public/sales/${encodeURIComponent(token)}`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) return { ok: false, reason: 'not_found' };
    if (res.status === 429) return { ok: false, reason: 'busy' };
    if (!res.ok) return { ok: false, reason: 'network' };
    const body = (await res.json()) as Json;
    const data = (body && typeof body === 'object' && 'data' in body ? body.data : body) as Json | null;
    return data ? { ok: true, data: mapPublicSale(data) } : { ok: false, reason: 'not_found' };
  } catch {
    return { ok: false, reason: 'network' };
  }
}
