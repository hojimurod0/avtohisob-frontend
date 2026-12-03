// Mashina kartasi: kim olgan (omborga qo'shgan) va kim sotgan. Ismlar serverdan (auth'dagi foydalanuvchi, o'sha paytdagi ism) —
// eski yozuvlarda yo'q bo'lsa "—".
import type { Car, Sale } from '../api/types';

export interface CarHistory {
  bought: { by: string; date: string };
  sold: { by: string; date: string; price: number; buyer: string; type: Sale['type']; months: number; closed: boolean } | null;
}

export const UNKNOWN_AUTHOR = '—';

export function carHistory(car: Car, sale: Sale | undefined, closed: boolean): CarHistory {
  const bought = { by: car.createdBy?.name || UNKNOWN_AUTHOR, date: car.createdAt };
  if (car.status !== 'sold' || !sale) return { bought, sold: null };
  // `sale.sold_by` (mashina javobida) va `sale.created_by` (sotuvlar ro'yxatida) — bir xil foydalanuvchi.
  const by = car.soldBy?.name || sale.createdBy?.name || UNKNOWN_AUTHOR;
  return { bought, sold: { by, date: sale.saleDate, price: sale.price, buyer: sale.buyerName, type: sale.type, months: sale.months, closed } };
}
