import { describe, expect, it, vi } from 'vitest';
import type { ProfitReport } from '../api/types';
import type { DateRange } from '../lib/profitReport';
import { profitReportView, rowsDifferFromServer, rowsVsServerNote, type ProfitViewInput } from '../store/profitReport';

// Hook bu yerda chaqirilmaydi: ilova holatini (va uning importlarini) yuklamaslik uchun.
vi.mock('../store/app', () => ({ useApp: () => ({}) }));

const KEY = 'u1|2026-12-01|2026-12-31';
const RANGE: DateRange = { from: '2026-12-01', to: '2026-12-31' };
// Tanlov mantig'i hisobot ichini o'qimaydi: raqamlar faqat qaysi hisobot ko'rsatilganini ajratish uchun.
const report = (netProfit: number) => ({ netProfit }) as unknown as ProfitReport;
const CACHED = report(1000); // 500$ umumiy xarajat qo'shilishidan oldingi server hisoboti
const LOCAL = report(500); // yangilangan ilova ma'lumotidan zaxira hisob
const fallback = vi.fn((_: DateRange) => LOCAL);

const view = (over: Partial<ProfitViewInput>) =>
  profitReportView({ active: true, offline: false, key: KEY, range: RANGE, data: null, failed: null, loading: false, fallback, ...over });

describe('profitReportView — server hisoboti yoki zaxira (BL-01)', () => {
  it('yangilash xato bo‘lsa, keshdagi eski hisobot emas — zaxira va xato matni', () => {
    const v = view({ data: { key: KEY, report: CACHED }, failed: { key: KEY, error: 'Server xatosi (500)' } });
    expect(v).toEqual({ report: LOCAL, source: 'local', stale: false, loading: false, error: 'Server xatosi (500)' });
    expect(fallback).toHaveBeenLastCalledWith(RANGE);
  });

  it('xatodan keyin qayta so‘rov ketayotganda ham zaxira qoladi (eski raqamga qaytmaydi)', () => {
    const v = view({ data: { key: KEY, report: CACHED }, failed: { key: KEY, error: 'x' }, loading: true });
    expect(v).toMatchObject({ report: LOCAL, source: 'local' });
  });

  it('birinchi yuklanish xato (kesh yo‘q) — zaxira va ogohlantirish', () => {
    expect(view({ failed: { key: KEY, error: 'Tarmoq xatosi' } })).toMatchObject({ report: LOCAL, source: 'local', error: 'Tarmoq xatosi' });
  });

  it('zaxirasiz (Naqd/Nasiya sahifalari): xatoda server hisoboti berilmaydi — sahifa o‘z hisobiga o‘tadi', () => {
    const v = view({ data: { key: KEY, report: CACHED }, failed: { key: KEY, error: 'x' }, fallback: undefined });
    expect(v.source).toBe('local');
    expect(v.report).toBeNull();
  });

  it('so‘rov ketayotganda (oldingi xato yo‘q) keshdagi hisobot ko‘rsatiladi', () => {
    expect(view({ data: { key: KEY, report: CACHED }, loading: true })).toEqual({ report: CACHED, source: 'server', stale: false, loading: true, error: null });
  });

  it('boshqa davrning xatosi joriy davr hisobotiga ta’sir qilmaydi', () => {
    const v = view({ data: { key: KEY, report: CACHED }, failed: { key: 'u1|2026-11-01|2026-11-30', error: 'x' } });
    expect(v).toMatchObject({ report: CACHED, source: 'server', error: null });
  });

  it('offline — zaxira, xato matnisiz', () => {
    expect(view({ offline: true, data: { key: KEY, report: CACHED } })).toMatchObject({ report: LOCAL, source: 'local', error: null });
  });

  it('yangi davr hali kelmagan — oldingi davr hisoboti xira (stale)', () => {
    const v = view({ data: { key: 'u1|2026-11-01|2026-11-30', report: CACHED }, loading: true });
    expect(v).toEqual({ report: CACHED, source: 'server', stale: true, loading: true, error: null });
  });

  it('o‘chiq (enabled=false yoki egasi emas) — bo‘sh holat', () => {
    expect(view({ active: false, failed: { key: KEY, error: 'x' } })).toEqual({ report: null, source: null, stale: false, loading: false, error: null });
  });
});

describe('rowsDifferFromServer — jadval jami (qatorlardan) va server ko‘rsatkichi', () => {
  it('server hisoboti yo‘q (zaxira) — izoh yo‘q', () => {
    expect(rowsDifferFromServer(null, 1200)).toBe(false);
    expect(rowsDifferFromServer(undefined, 0)).toBe(false);
  });

  it('teng (yaxlitlash farqi tiyindan kam) — izoh yo‘q', () => {
    expect(rowsDifferFromServer(1200, 1200)).toBe(false);
    expect(rowsDifferFromServer(0.3, 0.1 + 0.2)).toBe(false);
  });

  it('ilovadagi nusxa orqada (boshqa qurilmada to‘lov) — izoh', () => {
    expect(rowsDifferFromServer(1700, 1200)).toBe(true);
    expect(rowsDifferFromServer(500, 0)).toBe(true); // ro‘yxat bo‘sh, serverda bor
  });

  it('izoh matni', () => {
    expect(rowsVsServerNote('Jadval')).toBe('Jadval ilovadagi ma’lumotdan; umumiy ko‘rsatkich serverdan — farq bo‘lsa sahifani yangilang.');
  });
});
