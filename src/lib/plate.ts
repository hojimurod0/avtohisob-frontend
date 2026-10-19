// O'zbekiston davlat raqami (mobil ilovadagi car_validation.dart bilan bir xil).

export const NO_PLATE = 'RAQAMSIZ';
export const TRANSIT = 'TRANZIT';

export const UZ_REGIONS = new Set(['01', '10', '20', '25', '30', '40', '50', '60', '70', '75', '80', '85', '90', '95']);

const PERSON = /^\d{2}[A-Z]\d{3}[A-Z]{2}$/;
const COMPANY = /^\d{2}\d{3}[A-Z]{3}$/;

export const normalizePlate = (v: string) => String(v ?? '').replace(/\s/g, '').toUpperCase();

export function isSpecialPlate(plate: string): boolean {
  const p = normalizePlate(plate);
  return p === NO_PLATE || p === 'RAQAMSIZ' || p.startsWith(TRANSIT);
}

export function validateUzPlate(raw: string): string | null {
  const plate = normalizePlate(raw);
  if (!plate) return 'Davlat raqamini kiriting yoki "Raqamsiz" ni tanlang';
  if (isSpecialPlate(plate)) return null;
  if (plate.length < 2 || !UZ_REGIONS.has(plate.slice(0, 2))) return `Hudud kodi noto‘g‘ri (${plate.slice(0, 2)})`;
  if (!PERSON.test(plate) && !COMPANY.test(plate)) return 'Format: 01 A 123 BC yoki 01 123 ABC';
  return null;
}

/** "01A123BC" → "01 A 123 BC"; "RAQAMSIZ" → "Raqamsiz" */
export function formatUzPlate(raw: string): string {
  const p = normalizePlate(raw);
  if (!p) return '';
  if (p === NO_PLATE) return 'Raqamsiz';
  if (p.startsWith(TRANSIT)) {
    const t = String(raw).trim();
    const rest = t.slice(t.toUpperCase().indexOf(TRANSIT) + TRANSIT.length).trim();
    return rest ? `Tranzit · ${rest}` : 'Tranzit';
  }
  if (PERSON.test(p)) return `${p.slice(0, 2)} ${p[2]} ${p.slice(3, 6)} ${p.slice(6)}`;
  if (COMPANY.test(p)) return `${p.slice(0, 2)} ${p.slice(2, 5)} ${p.slice(5)}`;
  return String(raw);
}

/** Yozish paytida chiroyli ko'rinish (to'liq bo'lmasa ham): "01A12" → "01 A 12" */
export function livePlate(raw: string): string {
  const p = normalizePlate(raw).replace(/[^0-9A-Z]/g, '').slice(0, 8);
  if (p.length <= 2) return p;
  const region = p.slice(0, 2);
  const rest = p.slice(2);
  if (/^[A-Z]/.test(rest)) {
    // jismoniy: A 123 BC
    return [region, rest.slice(0, 1), rest.slice(1, 4), rest.slice(4, 6)].filter(Boolean).join(' ');
  }
  return [region, rest.slice(0, 3), rest.slice(3, 6)].filter(Boolean).join(' ');
}

/** Serverga yuborish: bo'shliqsiz, katta harf. Tranzit/raqamsiz o'z holicha. */
export function plateForApi(display: string): string {
  if (!display || display === 'Raqamsiz') return NO_PLATE;
  if (display.startsWith('Tranzit')) return `${TRANSIT} ${display.replace(/^Tranzit\s*·?\s*/, '')}`.trim().toUpperCase();
  return isSpecialPlate(display) ? display.trim().toUpperCase() : normalizePlate(display);
}

export const plateText = (plate: string) => (plate && plate !== 'Raqamsiz' ? plate : '');
