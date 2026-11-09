// Avvalgi mashinalar, qo'lda kiritilgan oylik reja, naqd/nasiya ajratish va sotuvchi ma'lumoti.
//
// Backend hozircha bu maydonlarni bilmaydi (BACKEND-VAZIFALAR.md). Shu vaqtgacha:
//  - avvalgi shartnoma belgisi va qo'lda kiritilgan reja shartnoma izohida (note) saqlanadi —
//    server izohni qabul qiladi va qaytaradi, shuning uchun hamma kompyuterda ko'rinadi;
//  - mashina sotuvchisi (ism, telefon) shu brauzerda saqlanadi.
// Backend tayyor bo'lgach `.env` da VITE_API_V2=1 qilinadi: maydonlar serverga to'g'ridan-to'g'ri ketadi.
import type { Car, DateStr, Sale, ScheduleRow } from '../api/types';
import { parsePassportNote } from './passport';

export const API_V2 = import.meta.env.VITE_API_V2 === '1';

/** Naqd: pul to'liq berilgan. Oy kiritilgan bo'lsa (1 oy bo'lsa ham) — nasiya. */
export const isCashLike = (s: Sale) => s.type === 'cash' || s.months <= 0;

/** Avvalgi mashinalar ro'yxati shu yildan boshlanadi. */
export const LEGACY_FROM: DateStr = '2023-01-01';

const LEGACY_TAG = '[[AVVALGI]]';
const SCHEDULE_RE = /\[\[JADVAL ([^\]]*)\]\]/;

/** Izohga belgilarni qo'shadi (backend V2 bo'lmaganda). */
export function encodeSaleNote(text: string, legacy: boolean, schedule: ScheduleRow[] | null): string {
  const lines = [text.trim()];
  if (legacy) lines.push(LEGACY_TAG);
  if (schedule?.length) lines.push(`[[JADVAL ${schedule.map((r) => `${r.dueDate}:${Math.round(r.amount)}`).join(';')}]]`);
  return lines.filter(Boolean).join('\n');
}

/** Izohdan belgilarni ajratadi: odam o'qiydigan matn alohida qoladi. */
export function parseSaleNote(note: string): { text: string; legacy: boolean; schedule: ScheduleRow[] | null } {
  const legacy = note.includes(LEGACY_TAG);
  const m = SCHEDULE_RE.exec(note);
  let schedule: ScheduleRow[] | null = null;
  if (m) {
    const rows = m[1]
      .split(';')
      .map((part) => {
        const [dueDate, amount] = part.split(':');
        return { dueDate, amount: Number(amount) };
      })
      .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.dueDate) && Number.isFinite(r.amount) && r.amount >= 0);
    schedule = rows.length ? rows : null;
  }
  const text = note.replace(LEGACY_TAG, '').replace(SCHEDULE_RE, '').trim();
  return { text, legacy, schedule };
}

/** Server qaytargan sotuvni to'ldiradi: V2 maydonlari bo'lmasa — izohdagi belgilardan. */
export function withLegacyInfo(s: Sale): Sale {
  const passport = parsePassportNote(s.note);
  const parsed = parseSaleNote(passport.text);
  return {
    ...s,
    passportNumber: s.passportNumber || passport.docNumber,
    passportPinfl: s.passportPinfl || passport.pinfl,
    note: parsed.text,
    legacy: s.legacy || parsed.legacy,
    customSchedule: s.customSchedule?.length ? s.customSchedule : parsed.schedule,
  };
}

// ---------- Sotuvchi (kimdan olindi) — backend V2 gacha brauzerda ----------
const SELLER_KEY = 'avtohisob.sellers';

type SellerMap = Record<string, { name: string; phone: string }>;

function readSellers(): SellerMap {
  try {
    return JSON.parse(localStorage.getItem(SELLER_KEY) || '{}') as SellerMap;
  } catch {
    return {};
  }
}

export function saveSellerLocal(carId: string, name: string, phone: string) {
  try {
    const all = readSellers();
    if (name.trim() || phone.trim()) all[carId] = { name: name.trim(), phone: phone.trim() };
    else delete all[carId];
    localStorage.setItem(SELLER_KEY, JSON.stringify(all));
  } catch {
    /* xotira yopiq — ma'lumot faqat shu safar ko'rinmaydi */
  }
}

/** Brauzerda qolgan, serverda hali yo'q sotuvchilar (V2 ga o'tgach bir marta serverga ko'chiriladi). */
export function pendingLocalSellers(cars: Car[]): { carId: string; name: string; phone: string }[] {
  const local = readSellers();
  return cars
    .filter((c) => local[c.id] && !c.sellerName && !c.sellerPhone)
    .map((c) => ({ carId: c.id, name: local[c.id].name, phone: local[c.id].phone }));
}

export function forgetSellerLocal(carId: string) {
  try {
    const all = readSellers();
    delete all[carId];
    localStorage.setItem(SELLER_KEY, JSON.stringify(all));
  } catch {
    /* */
  }
}

export function withSellerInfo(c: Car): Car {
  if (c.sellerName || c.sellerPhone) return c;
  const local = readSellers()[c.id];
  return local ? { ...c, sellerName: local.name, sellerPhone: local.phone } : c;
}

/** Qoldiqni oylarga teng bo'ladi (1000 so'mga yaxlitlab, farq oxirgi oyga) — formada boshlang'ich qiymat. */
export function splitEvenly(total: number, months: number): number[] {
  if (months <= 0 || total <= 0) return [];
  const step = Math.floor(total / months / 1000) * 1000 || Math.floor(total / months);
  return Array.from({ length: months }, (_, i) => (i === months - 1 ? total - step * (months - 1) : step));
}
