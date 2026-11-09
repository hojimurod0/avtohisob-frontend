// Mijoz hujjati: JShShIR (shaxsiy raqam) va ID-karta / pasport raqami.
// Mobil ilovada pasport rasmga olinadi; kompyuterdan sotishda shu ikki raqam qo'lda kiritiladi (ixtiyoriy).
//
// Backend hozircha bu maydonlarni bilmaydi (BACKEND-VAZIFALAR-v1.4.md). Shu vaqtgacha ular shartnoma izohida
// `[[PASPORT AD1234567;50208037340059]]` belgisi bilan saqlanadi — server izohni qaytaradi, hamma joyda ko'rinadi.
// Backend tayyor bo'lgach `.env` da VITE_API_PASSPORT=1 qilinadi: maydonlar serverga to'g'ridan-to'g'ri ketadi.

export const API_PASSPORT = import.meta.env.VITE_API_PASSPORT === '1';

/** JShShIR — 14 ta raqam. */
export const PINFL_LENGTH = 14;
/** ID-karta / pasport: 2 ta lotin harfi + 7 ta raqam ("AD1234567"). */
export const DOC_NUMBER_LENGTH = 9;

/** Kiritishda: faqat raqamlar, ko'pi bilan 14 ta. */
export function cleanPinfl(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, PINFL_LENGTH);
}

/**
 * Kiritishda: dastlabki 2 belgi — faqat lotin harfi (katta), keyingi 7 tasi — faqat raqam.
 * Kirill harflari mos lotinchaga o'giriladi (АВ → AB), boshqa belgilar tashlanadi.
 */
export function cleanDocNumber(raw: string): string {
  const cyr: Record<string, string> = { А: 'A', В: 'B', С: 'C', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', Т: 'T', Х: 'X' };
  let letters = '';
  let digits = '';
  for (const ch0 of raw.toUpperCase()) {
    const ch = cyr[ch0] ?? ch0;
    if (letters.length < 2) {
      if (/[A-Z]/.test(ch)) letters += ch;
      // Harf o'rniga raqam yozilsa — e'tiborsiz (seriya harf bilan boshlanadi).
    } else if (/\d/.test(ch) && digits.length < 7) {
      digits += ch;
    }
  }
  return letters + digits;
}

/** Bo'sh — xato emas (ixtiyoriy). To'ldirilgan bo'lsa to'liq va to'g'ri bo'lishi kerak. */
export function validatePinfl(v: string): string | null {
  if (!v) return null;
  if (!/^\d+$/.test(v)) return 'JShShIR faqat raqamlardan iborat';
  if (v.length !== PINFL_LENGTH) return `JShShIR ${PINFL_LENGTH} ta raqam bo‘lishi kerak (hozir ${v.length} ta)`;
  if (!/^[1-6]/.test(v)) return 'JShShIR 1–6 raqamlaridan biri bilan boshlanadi';
  return null;
}

export function validateDocNumber(v: string): string | null {
  if (!v) return null;
  if (!/^[A-Z]{2}/.test(v)) return 'Seriya 2 ta lotin harfi bilan boshlanadi (masalan: AD)';
  if (!/^[A-Z]{2}\d{7}$/.test(v)) return 'Karta raqami: 2 ta harf va 7 ta raqam (masalan: AD1234567)';
  return null;
}

/** "AD1234567" → "AD 1234567" (ko'rsatish uchun). */
export const formatDocNumber = (v: string) => (v.length > 2 ? `${v.slice(0, 2)} ${v.slice(2)}` : v);

const TAG_RE = /\[\[PASPORT ([A-Z0-9]*);(\d*)\]\]/;

/** Izohga pasport belgisini qo'shadi (backend V1.4 gacha). */
export function encodePassportNote(note: string, docNumber: string, pinfl: string): string {
  if (!docNumber && !pinfl) return note;
  return [note.trim(), `[[PASPORT ${docNumber};${pinfl}]]`].filter(Boolean).join('\n');
}

/** Izohdan pasport belgisini ajratadi. */
export function parsePassportNote(note: string): { text: string; docNumber: string; pinfl: string } {
  const m = TAG_RE.exec(note);
  if (!m) return { text: note, docNumber: '', pinfl: '' };
  return { text: note.replace(TAG_RE, '').trim(), docNumber: m[1], pinfl: m[2] };
}
