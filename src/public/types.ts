// Mijozga ochiq qarz havolasi (`GET /public/sales/:token`) javobi. Pasport, telefon, xarajat, foyda — yo'q.

export type PublicInstallmentStatus = 'paid' | 'partial' | 'overdue' | 'upcoming';

export interface PublicSale {
  dealershipName: string;
  buyerName: string;
  car: { model: string; year: number | null };
  saleDate: string;
  price: number;
  downPayment: number;
  /** Boshlang'ich to'lovdan hali olinmagan qism ("qisman", kechikkan emas); 0 — to'liq olingan. */
  downPaymentLeft: number;
  schedule: { number: number; dueDate: string; amount: number; paid: number; left: number; status: PublicInstallmentStatus }[];
  paidTotal: number;
  remaining: number;
  nextDue: { date: string; amount: number } | null;
  overdue: { days: number; amount: number } | null;
  updatedAt: string | null;
}

/** `/q/<token>` → token (bo'lmasa — bo'sh satr). */
export const publicTokenFromPath = (path: string) => decodeURIComponent(path.match(/^\/q\/([^/?#]+)/)?.[1] ?? '');
