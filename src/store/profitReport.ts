// BL-01: davr foydasi va kassa tushumi serverdan (`GET /reports/profit`). Raqamlar faqat serverdan;
// server javob bermasa (internet yo'q, xato) — `fallback` (ilovadagi ma'lumotdan zaxira hisob) va `source: 'local'`.
import { useEffect, useMemo, useRef, useState } from 'react';
import { errorText } from '../api/http';
import type { ProfitReport } from '../api/types';
import type { DateRange } from '../lib/profitReport';
import { useApp } from './app';

/** Sahifalar o'rtasida (Foyda ↔ Naqd ↔ Nasiya) qayta ochilganda darhol ko'rsatish uchun. Kalit — foydalanuvchi va davr. */
const cache = new Map<string, ProfitReport>();
const CACHE_MAX = 40;
/** Bir vaqtda ketayotgan bir xil so'rovlar (bir nechta komponent / StrictMode) bitta so'rovga birlashadi. */
const inflight = new Map<string, Promise<ProfitReport>>();

function remember(key: string, r: ProfitReport) {
  cache.delete(key);
  cache.set(key, r);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
}

export type ProfitSource = 'server' | 'local';

export interface ProfitReportState {
  /** Ko'rsatiladigan hisobot (server, zaxira yoki — yangisi kelguncha — oldingi davrniki). null — hali yo'q. */
  report: ProfitReport | null;
  /** `local` — zaxira hisob (server javob bermadi yoki offline). */
  source: ProfitSource | null;
  /** Ko'rsatilayotgan hisobot boshqa davrniki (yangisi yuklanmoqda). */
  stale: boolean;
  loading: boolean;
  /** Server xatosi matni (zaxiraga o'tilganda). */
  error: string | null;
}

interface Options {
  /** false — so'ralmaydi (masalan, faqat "Hammasi" rejimida kerak bo'lgan diagramma). */
  enabled?: boolean;
  /** O'zgarsa — qayta so'raladi (umumiy xarajat qo'shildi/o'chirildi va h.k.). */
  refreshKey?: unknown;
  /** Zaxira hisob (memo qilingan bo'lsin). Berilmasa, xatoda `report: null`. */
  fallback?: (range: DateRange) => ProfitReport;
}

export function useProfitReport(range: DateRange, opts: Options = {}): ProfitReportState {
  const { repo, user, status, lastLoaded, offlineAt, isOwner } = useApp();
  const { enabled = true, refreshKey, fallback } = opts;
  const from = range.from;
  const to = range.to;
  const key = `${user?.id ?? ''}|${from ?? ''}|${to ?? ''}`;
  const active = enabled && status === 'ready' && isOwner;

  const [data, setData] = useState<{ key: string; report: ProfitReport } | null>(() => (cache.has(key) ? { key, report: cache.get(key)! } : null));
  const [failed, setFailed] = useState<{ key: string; error: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const offline = offlineAt !== null || !user?.id;
  // Ilova ma'lumoti QAYTA yuklansa (sotuv, to'lov, mashina xarajati) — hisobot ham yangilanadi. Birinchi yuklanish
  // hisobga olinmaydi: hisobot undan oldin ham so'ralgan bo'ladi (aks holda ochilishda ikki marta so'ralardi).
  const firstLoaded = useRef<number | null>(null);
  if (lastLoaded && firstLoaded.current === null) firstLoaded.current = lastLoaded;
  const reloadTick = lastLoaded && lastLoaded !== firstLoaded.current ? lastLoaded : 0;

  useEffect(() => {
    if (!active || offline) return;
    const my = ++seq.current;
    const cached = cache.get(key);
    if (cached) setData({ key, report: cached });
    setLoading(true);
    const reqKey = `${key}|${reloadTick}|${String(refreshKey ?? '')}`;
    let req = inflight.get(reqKey);
    if (!req) {
      req = repo.getProfitReport(from, to);
      inflight.set(reqKey, req);
      const done = () => inflight.delete(reqKey);
      req.then(done, done);
    }
    req
      .then((r) => {
        if (my !== seq.current) return;
        remember(key, r);
        setData({ key, report: r });
        setFailed(null); // xato faqat shu yerda tozalanadi (`profitReportView` ga qarang)
      })
      .catch((e) => {
        if (my !== seq.current) return;
        setFailed({ key, error: errorText(e) });
      })
      .finally(() => {
        if (my === seq.current) setLoading(false);
      });
  }, [active, offline, repo, key, from, to, reloadTick, refreshKey]);

  return useMemo<ProfitReportState>(
    () => profitReportView({ active, offline, key, range: { from, to }, data, failed, loading, fallback }),
    [active, data, key, offline, failed, fallback, from, to, loading],
  );
}

export interface ProfitViewInput {
  active: boolean;
  offline: boolean;
  /** Joriy kalit (foydalanuvchi va davr). */
  key: string;
  range: DateRange;
  /** Oxirgi server hisoboti (keshdan yoki so'rovdan) va uning kaliti. */
  data: { key: string; report: ProfitReport } | null;
  /** Oxirgi tugagan so'rov xato bo'lgan kalit. Muvaffaqiyatli javob kelganda tozalanadi. */
  failed: { key: string; error: string } | null;
  loading: boolean;
  fallback?: (range: DateRange) => ProfitReport;
}

/** `useProfitReport` holatidan sahifaga nima ko'rsatilishini tanlaydi (sof funksiya — testlar uchun alohida). */
export function profitReportView(i: ProfitViewInput): ProfitReportState {
  const { active, offline, key, range, data, failed, loading, fallback } = i;
  if (!active) return { report: null, source: null, stale: false, loading: false, error: null };
  const fresh = data?.key === key ? data.report : null;
  // Joriy davr uchun oxirgi so'rov xato bo'lsa — keshdagi hisobot bo'lsa ham zaxira: kesh o'zgarishdan (sotuv, to'lov,
  // umumiy xarajat) oldingi raqamlar, zaxira esa qayta yuklangan ilova ma'lumotidan. Xato faqat muvaffaqiyatli javob
  // kelganda tozalanadi, shuning uchun qayta so'rov ketayotganda ham zaxira qoladi (eski raqam/skeletonga sakramaydi).
  const useLocal = offline || failed?.key === key;
  if (useLocal) {
    return { report: fallback ? fallback(range) : null, source: 'local', stale: false, loading: false, error: offline ? null : failed?.error ?? null };
  }
  if (fresh) return { report: fresh, source: 'server', stale: false, loading, error: null };
  // Yangi davr hali kelmagan: oldingi davr hisobotini xira ko'rsatamiz (sakrash bo'lmasin).
  return { report: data?.report ?? null, source: data ? 'server' : null, stale: !!data, loading: true, error: null };
}

/**
 * Jadval/ro'yxat jami — ko'rsatilgan qatorlar yig'indisi (ilovadagi ma'lumot); tepadagi ko'rsatkichlar — serverdan.
 * Ilovadagi nusxa orqada qolsa (boshqa qurilmada to'lov, eski offline nusxa) ular farq qiladi — shunda izoh ko'rsatiladi.
 * `server` null/undefined — server hisoboti yo'q (zaxira yoki boshqa davr), izoh kerak emas.
 */
export function rowsDifferFromServer(server: number | null | undefined, rowsSum: number): boolean {
  return server != null && Math.abs(server - rowsSum) >= 0.01;
}

export const rowsVsServerNote = (what: 'Jadval' | 'Ro‘yxat') =>
  `${what} ilovadagi ma’lumotdan; umumiy ko‘rsatkich serverdan — farq bo‘lsa sahifani yangilang.`;

/** Testlar uchun. */
export const __clearProfitCache = () => cache.clear();
