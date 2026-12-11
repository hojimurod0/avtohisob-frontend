// Sinov rejimi: ochiq qarz havolasi (`GET /public/sales/:token`) server javobiga o'xshash ma'lumot.
import { firstName } from '../lib/format';
import { summarizeSale } from '../lib/installment';
import type { PublicSale } from '../public/types';
import { load } from './mockSeed';

export function mockPublicSale(token: string): PublicSale | null {
  const db = load();
  const sale = db.sales.find((s) => s.publicLink?.token === token && s.status !== 'cancelled');
  if (!sale) return null;
  const s = summarizeSale(sale, db.payments.filter((p) => p.saleId === sale.id));
  return {
    dealershipName: db.settings.dealershipName,
    buyerName: firstName(sale.buyerName),
    car: { model: sale.car?.model ?? '', year: sale.car?.year ?? null },
    saleDate: sale.saleDate,
    price: sale.price,
    downPayment: sale.downPayment,
    downPaymentLeft: s.unpaidShortfall,
    schedule: s.schedule.map((i) => ({ number: i.number, dueDate: i.dueDate, amount: i.amount, paid: i.covered, left: i.left, status: i.state })),
    paidTotal: s.paid,
    remaining: s.remaining,
    nextDue: s.next ? { date: s.next.dueDate, amount: s.next.left } : null,
    overdue: s.isOverdue ? { days: s.overdueDays, amount: s.overdueAmount } : null,
    updatedAt: new Date().toISOString(),
  };
}
