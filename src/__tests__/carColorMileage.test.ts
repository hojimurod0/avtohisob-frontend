// Mashina rangi va probegi (veb): mapper, forma validatsiyasi, saqlash yuklamasi; yon menyuda "Avvalgi mashinalar" yo'q.
import { describe, expect, it } from 'vitest';
import { mapCar } from '../api/mappers';
import { SIDE_NAV, NAV } from '../components/navItems';
import { formatNumber } from '../lib/format';
import { carExtrasLine, carExtrasPatch, mileageInput, parseMileage, validateColor, validateMileage } from '../lib/carExtras';

const base = { id: 'c1', model: 'Cobalt', year: 2022, plate: '01A123BC', status: 'STOCK', price: 0, created_at: '2026-11-01' };

describe('mapCar: color / mileage', () => {
  it('server bergan qiymatlar', () => {
    const c = mapCar({ ...base, color: ' Oq ', mileage: 45000 });
    expect(c.color).toBe('Oq');
    expect(c.mileage).toBe(45000);
  });
  it('eski server (maydon yo‘q) — "" va null, xato yo‘q', () => {
    const c = mapCar(base);
    expect(c.color).toBe('');
    expect(c.mileage).toBeNull();
  });
  it('null / "" / manfiy probeg — null; 0 km saqlanadi', () => {
    expect(mapCar({ ...base, color: null, mileage: null }).mileage).toBeNull();
    expect(mapCar({ ...base, mileage: '' }).mileage).toBeNull();
    expect(mapCar({ ...base, mileage: -5 }).mileage).toBeNull();
    expect(mapCar({ ...base, mileage: 0 }).mileage).toBe(0);
    expect(mapCar({ ...base, mileage: '120000' }).mileage).toBe(120000);
  });
});

describe('forma validatsiyasi', () => {
  it('rang ≤ 30 belgi, ixtiyoriy', () => {
    expect(validateColor('')).toBeUndefined();
    expect(validateColor('Qora metallik')).toBeUndefined();
    expect(validateColor('x'.repeat(30))).toBeUndefined();
    expect(validateColor('x'.repeat(31))).toMatch(/30/);
  });
  it('probeg: bo‘sh — mumkin, butun son, chegara', () => {
    expect(validateMileage('')).toBeUndefined();
    expect(validateMileage('0')).toBeUndefined();
    expect(validateMileage('45000')).toBeUndefined();
    expect(validateMileage('12.5')).toBeTruthy();
    expect(validateMileage('abc')).toBeTruthy();
    expect(validateMileage('2000001')).toBeTruthy();
  });
  it('kiritishda faqat raqam qoladi', () => {
    expect(mileageInput('45 000 km')).toBe('45000');
    expect(mileageInput('123456789')).toBe('1234567');
    expect(parseMileage('')).toBeNull();
    expect(parseMileage('007')).toBe(7);
  });
});

describe('saqlash yuklamasi (carExtrasPatch)', () => {
  it('yangi mashina: bo‘sh maydonlar yuborilmaydi', () => {
    expect(carExtrasPatch('', '')).toEqual({});
    expect(carExtrasPatch(' Oq ', '45000')).toEqual({ color: 'Oq', mileage: 45000 });
  });
  it('tahrir: faqat o‘zgargani; tozalash — "" / null', () => {
    const ex = { color: 'Oq', mileage: 45000 };
    expect(carExtrasPatch('Oq', '45000', ex)).toEqual({});
    expect(carExtrasPatch('Qora', '45000', ex)).toEqual({ color: 'Qora' });
    expect(carExtrasPatch('', '', ex)).toEqual({ color: '', mileage: null });
    expect(carExtrasPatch('', '', {})).toEqual({});
  });
  it('kartadagi qisqa qator', () => {
    expect(carExtrasLine({ color: 'Oq', mileage: 45000 })).toBe(`Oq · ${formatNumber(45000)} km`);
    expect(carExtrasLine({ color: '', mileage: null })).toBe('');
    expect(carExtrasLine({})).toBe('');
  });
});

describe('yon menyu', () => {
  it('"Avvalgi mashinalar" bandi yo‘q (sahifa Mashinalar tepasidagi tugmadan ochiladi)', () => {
    expect(SIDE_NAV.some((n) => (n.to as string) === '/legacy' || n.label.includes('Avvalgi'))).toBe(false);
    expect(NAV.some((n) => (n.to as string) === '/legacy')).toBe(false);
    expect(SIDE_NAV.map((n) => n.to)).toEqual(['/cars', '/clients', '/hisobot', '/foyda', '/call', '/saqlash']);
  });
});
