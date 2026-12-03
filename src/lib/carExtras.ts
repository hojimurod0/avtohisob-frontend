import type { Car } from '../api/types';
import { formatNumber } from './format';

/** Mashina rangi va probegi (ixtiyoriy maydonlar): forma, validatsiya, ko'rsatish. */

export const COLOR_MAX = 30;
export const MAX_MILEAGE = 2_000_000;
/** Probeg maydoni: faqat raqamlar, ko'pi bilan 7 ta. */
export const MILEAGE_DIGITS = 7;

/** Kiritilgan matndan faqat raqamlarni qoldiradi (probeg maydoni uchun). */
export const mileageInput = (raw: string): string => raw.replace(/\D/g, '').slice(0, MILEAGE_DIGITS);

/** '' → null; aks holda butun son (km). */
export function parseMileage(text: string): number | null {
  const t = text.trim();
  if (!t || !/^\d+$/.test(t)) return null;
  return Number(t);
}

export function validateColor(color: string): string | undefined {
  if (color.trim().length > COLOR_MAX) return `Rangi ${COLOR_MAX} belgidan oshmasin`;
  return undefined;
}

export function validateMileage(text: string): string | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (!/^\d+$/.test(t)) return 'Probegni faqat raqamda kiriting';
  if (Number(t) > MAX_MILEAGE) return `Probeg ${formatNumber(MAX_MILEAGE)} km dan oshmasin`;
  return undefined;
}

/**
 * Saqlashga yuboriladigan rang/probeg: faqat o'zgargani (yangi mashinada — to'ldirilgani) beriladi.
 * O'zgarmagan maydon `undefined` — serverga yuborilmaydi (eski server ortiqcha maydonga 400 bermasin).
 */
export function carExtrasPatch(color: string, mileageText: string, existing?: Pick<Car, 'color' | 'mileage'>): { color?: string; mileage?: number | null } {
  const out: { color?: string; mileage?: number | null } = {};
  const c = color.trim();
  const m = parseMileage(mileageText);
  if (c !== (existing?.color ?? '').trim()) out.color = c;
  if (m !== (existing?.mileage ?? null)) out.mileage = m;
  return out;
}

export const formatMileage = (km: number): string => `${formatNumber(km)} km`;

/** Kartada qisqa: "Oq · 45 000 km". Ikkalasi ham bo'sh — ''. */
export function carExtrasLine(car: Pick<Car, 'color' | 'mileage'>): string {
  const parts: string[] = [];
  if (car.color?.trim()) parts.push(car.color.trim());
  if (car.mileage != null) parts.push(formatMileage(car.mileage));
  return parts.join(' · ');
}
