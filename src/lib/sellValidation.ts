// Sotish formasini tekshirish: sof funksiya (ekransiz), shuning uchun alohida sinash mumkin.
import type { Car } from '../api/types';
import { addMonths, today } from './dates';
import { isValidPhone, phoneDigits } from './format';
import { validateDocNumber, validatePinfl } from './passport';

export const MAX_MONTHS = 120;

export function validateBuyer(name: string): string | null {
  const n = name.trim();
  if (!n) return 'Xaridor ismini kiriting';
  if ((n.match(/\p{L}/gu) ?? []).length < 3) return 'Xaridor ismini to‘liq kiriting (kamida 3 ta harf)';
  return null;
}

export interface SaleFormValues {
  buyerName: string;
  phone: string;
  docNumber: string;
  /** JShShIR formada so'ralmaydi; berilsa tekshiriladi. */
  pinfl?: string;
  car: Pick<Car, 'status'> | undefined;
  price: number;
  saleDate: string;
  isPlan: boolean;
  down: number;
  months: number;
  firstDue: string;
}

/** Boshlang'ich to'lov narxdan kam bo'lishi kerak (nasiyada qarz qolishi uchun). */
export function downPaymentError(price: number, down: number): string | null {
  if (down < 0 || (price > 0 && down >= price)) return 'Boshlang‘ich to‘lov sotuv narxidan kam bo‘lishi kerak';
  return null;
}

/**
 * Yozish davomida (forma hali yuborilmasdan) ko'rsatiladigan xatolar: bular shartnoma oldindan ko'rinishini
 * chalg'ituvchi qiladi, shuning uchun "Davom etish"ni kutmaymiz.
 */
export function liveSaleErrors(v: Pick<SaleFormValues, 'isPlan' | 'price' | 'down'>): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.isPlan && v.down > 0) {
    const d = downPaymentError(v.price, v.down);
    if (d) e.down = d;
  }
  return e;
}

/** Maydon kaliti → xato matni. Bo'sh obyekt — hammasi to'g'ri. */
export function validateSale(v: SaleFormValues): Record<string, string> {
  const e: Record<string, string> = {};
  const b = validateBuyer(v.buyerName);
  if (b) e.buyer = b;
  if (phoneDigits(v.phone) && !isValidPhone(v.phone)) e.phone = 'Telefon raqamini to‘liq kiriting';
  const docErr = validateDocNumber(v.docNumber);
  if (docErr) e.docNumber = docErr;
  const pinflErr = validatePinfl(v.pinfl ?? '');
  if (pinflErr) e.pinfl = pinflErr;
  if (!v.car) e.car = 'Ombordan mashina tanlang';
  else if (v.car.status !== 'stock') e.car = 'Bu mashina allaqachon sotilgan';
  if (v.price <= 0) e.price = 'Sotuv narxini kiriting';
  if (v.saleDate > today()) e.saleDate = 'Sotuv sanasi kelajakda bo‘lishi mumkin emas';
  if (v.isPlan) {
    const d = downPaymentError(v.price, v.down);
    if (d) e.down = d;
    if (v.months < 1 || v.months > MAX_MONTHS) e.months = `Muddat 1 oydan ${MAX_MONTHS} oygacha bo‘lishi kerak`;
    if (v.firstDue <= v.saleDate) e.firstDue = 'Birinchi to‘lov sanasi sotuv kunidan keyin bo‘lishi kerak';
    else if (v.firstDue > addMonths(v.saleDate, 3)) e.firstDue = 'Birinchi to‘lov sotuvdan 3 oy ichida bo‘lishi kerak';
  }
  return e;
}
