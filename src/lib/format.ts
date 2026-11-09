/** Raqam, belgisiz: 4550 → "4 550" (kiritish maydonlari uchun). */
export function formatNumber(value: number): string {
  const sign = value < 0 ? '−' : '';
  const digits = String(Math.abs(Math.round(value)));
  // Bo'linmaydigan bo'shliq: summa hech qachon ikki qatorga uzilmaydi ("24 000").
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Summa dollarda: 4550 → "$4 550", −120 → "−$120" */
export function formatMoney(value: number): string {
  const n = formatNumber(Math.abs(value));
  return value < 0 && Math.round(value) !== 0 ? `−$${n}` : `$${n}`;
}

/** Summa (dollarda). */
export const som = (v: number) => formatMoney(v);

/** Kartalardagi qisqa summa: "4 550", katta bo'lsa "1,2 mln". */
export function compactMoney(v: number): string {
  const a = Math.abs(v);
  const f = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
  if (a >= 1e6) return `${v < 0 ? '−' : ''}$${f(Math.round((a / 1e6) * 10) / 10)} mln`;
  return formatMoney(v);
}

/** "4 550" → 4550 */
export function parseMoney(s: string): number {
  const n = Number(String(s).replace(/[^\d]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** Raqamlar: faqat 9 ta (operator + raqam), +998 siz. */
export function phoneDigits(raw: string): string {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.startsWith('998') && d.length > 9) d = d.slice(3);
  return d.slice(0, 9);
}

/** Server formati: "+998901234567" yoki "" */
export function toApiPhone(raw: string): string {
  const d = phoneDigits(raw);
  return d.length === 9 ? `+998${d}` : '';
}

/** "+998 90 123 45 67" */
export function formatPhone(raw: string): string {
  const d = phoneDigits(raw);
  if (!d) return '';
  const p = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return `+998 ${p.join(' ')}`;
}

/** Kiritish maydoni uchun: "90 123 45 67" */
export function formatPhoneInput(raw: string): string {
  const d = phoneDigits(raw);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
}

export const isValidPhone = (raw: string) => phoneDigits(raw).length === 9;

export function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean);
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || '?';
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function pluralKun(n: number) {
  return `${n} kun`;
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}
