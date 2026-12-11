// Ilova holati: kirgan foydalanuvchi, mashinalar, sotuvlar, to'lovlar, sozlamalar va hisoblangan ko'rsatkichlar.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRepository } from '../api';
import { AppError, errorText, isRateLimited } from '../api/http';
import { EXPENSES_BULK_MAX, type AppUser, type Car, type CashReport, type Expense, type Payment, type Repository, type Sale, type Settings } from '../api/types';
import { carCost, saleProfit, type CarCost, type SaleProfit } from '../lib/costs';
import { today } from '../lib/dates';
import { summarizeSale, type SaleSummary } from '../lib/installment';
import { clearSnapshot, loadSnapshot, saveSnapshot, type Snapshot } from '../lib/offline';
import { API_V2, forgetSellerLocal, pendingLocalSellers, withLegacyInfo, withSellerInfo } from '../lib/legacy';

type Status = 'checking' | 'guest' | 'ready';

/** Server yoki internet mavjud emas (tarmoq xatosi yoki 5xx): sessiya tugagani emas, nusxa ko'rsatiladi. */
const isUnreachable = (e: unknown) => e instanceof AppError && (e.status === 0 || e.status >= 500);

/** Shu sessiyada serverga ko'chirishga uringan mashinalar: har biri bir marta, har yangilanishda emas. */
const sellerSyncTried = new Set<string>();

interface AppState {
  repo: Repository;
  status: Status;
  user: AppUser | null;
  /** Salon egasi. Xodimda (`staff`) hisobot, foyda, tannarx, sozlamalar va o'chirish amallari yopiq. */
  isOwner: boolean;
  loading: boolean;
  loadError: string | null;
  /** Server so'rovlar chegarasiga (429) yetdi: ma'lumot o'zi biroz keyin qayta yuklanadi. */
  rateLimited: boolean;
  lastLoaded: number | null;
  /** Internet yo'q: ma'lumot oxirgi saqlangan nusxadan (shu vaqtdagi) ko'rsatilmoqda — faqat o'qish. */
  offlineAt: number | null;
  cars: Car[];
  sales: Sale[];
  payments: Payment[];
  /** M-1: bekor qilingan sotuvlar — faqat ko'rish va kassa (to'lovlar tarixi, qaytarish) uchun. */
  cancelledSales: Sale[];
  settings: Settings | null;
  cashReport: CashReport | null;
  stock: Car[];
  carById: (id: string) => Car | undefined;
  saleById: (id: string) => Sale | undefined;
  /** Bekor qilingan sotuv (M-1: shartnoma sahifasida qaytarilgan/ushlab qolingan ko'rinadi). */
  cancelledSaleById: (id: string) => Sale | undefined;
  saleOfCar: (carId: string) => Sale | undefined;
  paymentsOf: (saleId: string) => Payment[];
  summaryOf: (s: Sale) => SaleSummary;
  overdueSales: Sale[];
  dueTodaySales: Sale[];
  /** Yuklangan xarajatlar (mashina bo'yicha). */
  expensesOf: (carId: string) => Expense[] | undefined;
  /** Xarajatlarni serverdan yuklash: yuklanmaganlarini (force — hammasini qaytadan). */
  loadExpenses: (carIds: string[], force?: boolean) => Promise<void>;
  costOf: (car: Car | undefined) => CarCost;
  profitOf: (sale: Sale) => SaleProfit;
  login: (phone: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  setSettings: (s: Settings) => void;
}

const Ctx = createContext<AppState | null>(null);

/** Xodimda `/settings` yopiq: salon nomi profildan, qolganlari standart. */
const staffSettings = (u: AppUser | null): Settings => ({ dealershipName: u?.dealershipName ?? '', accountantPhone: '', reminderEnabled: true, reminderTime: '09:00' });

export function AppProvider({ children }: { children: ReactNode }) {
  const expiredRef = useRef<() => void>(() => undefined);
  const repo = useMemo(() => createRepository(() => expiredRef.current()), []);
  const [status, setStatus] = useState<Status>(repo.hasSession() ? 'checking' : 'guest');
  const [user, setUser] = useState<AppUser | null>(null);
  const [cars, setCars] = useState<Car[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [cancelledSales, setCancelledSales] = useState<Sale[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cashReport, setCashReport] = useState<CashReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [rateLimited, setRateLimited] = useState(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [lastLoaded, setLastLoaded] = useState<number | null>(null);
  const [offlineAt, setOfflineAt] = useState<number | null>(null);
  const [expenses, setExpenses] = useState<Record<string, Expense[]>>({});
  const inflight = useRef(new Set<string>());
  /** Server `GET /expenses?car_ids=` ni bilmaydi (eski versiya) — har mashina alohida so'raladi. */
  const bulkMissing = useRef(false);
  // Bugungi sana: sahifa ochiq turgan holda kun almashsa, "bugun"/"kechikdi" va kassa qayta hisoblanadi.
  const [day, setDay] = useState(today);
  useEffect(() => {
    const id = window.setInterval(() => setDay((d) => (today() !== d ? today() : d)), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const clear = useCallback(() => {
    void clearSnapshot();
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;
    setRateLimited(false);
    setOfflineAt(null);
    setUser(null);
    setCars([]);
    setSales([]);
    setPayments([]);
    setCancelledSales([]);
    setSettings(null);
    setCashReport(null);
    setExpenses({});
    setStatus('guest');
  }, []);
  expiredRef.current = clear;

  /** Saqlangan nusxani ekranga qo'yadi (internet yo'q paytda). */
  const applySnapshot = useCallback((snap: Snapshot) => {
    setUser(snap.user);
    setCars(snap.cars);
    setSales(snap.sales);
    setPayments(snap.payments);
    setCancelledSales(snap.cancelledSales ?? []);
    setSettings(snap.settings);
    setCashReport(snap.cashReport);
    setExpenses(snap.expenses ?? {});
    setOfflineAt(snap.savedAt);
    setLastLoaded(snap.savedAt);
  }, []);

  // Bir vaqtda bir nechta yangilash ketsa (fokus, amal, internet qaytishi), faqat eng oxirgisining javobi qo'llanadi.
  const reloadSeq = useRef(0);
  const userRef = useRef(user);
  userRef.current = user;
  const reload = useCallback(async () => {
    const seq = ++reloadSeq.current;
    const stale = () => seq !== reloadSeq.current;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;
    setLoading(true);
    try {
      // Xodimga kassa hisoboti va sozlamalar yopiq (403) — so'ralmaydi; salon nomi /auth/me dan.
      const staff = userRef.current?.role === 'staff';
      const [data, report, st] = await Promise.all([
        repo.loadAll(),
        staff ? Promise.resolve(null) : repo.getCashReport(today()),
        staff ? Promise.resolve(staffSettings(userRef.current)) : repo.getSettings().catch(() => null),
      ]);
      if (stale()) return;
      // Ilova internetsiz ochilgan bo'lsa foydalanuvchi vaqtinchalik (bo'sh) edi — endi serverdan olamiz (rol, diler nomi).
      if (!userRef.current?.id) {
        const me = await repo.me().catch(() => null);
        if (me && !stale()) setUser(me);
      }
      else if (userRef.current.role !== 'staff') {
        // Obuna holati (tugashiga qolgan kunlar) har yangilanishda serverdan — faqat login paytida emas.
        const me = await repo.me().catch(() => null);
        if (me && !stale() && me.subscription !== undefined) setUser((u) => (u && u.id === me.id ? { ...u, subscription: me.subscription } : u));
      }
      setCars(data.cars.map(withSellerInfo));
      // V2: shu brauzerda qolgan eski sotuvchi ma'lumotlarini serverga bir marta ko'chiramiz (fonda).
      if (API_V2)
        for (const p of pendingLocalSellers(data.cars)) {
          if (sellerSyncTried.has(p.carId)) continue;
          sellerSyncTried.add(p.carId);
          repo.updateCarSeller(p.carId, p.name, p.phone).then(
            () => forgetSellerLocal(p.carId),
            // Server ma'lumotni rad etsa (noto'g'ri raqam, mashina yo'q) — qayta urinishdan foyda yo'q.
            // Tarmoq xatosida keyingi safar ilova ochilganda yana uriniladi.
            (e) => e instanceof AppError && e.status >= 400 && e.status < 500 && e.status !== 401 && e.status !== 429 && forgetSellerLocal(p.carId),
          );
        }
      setSales(data.sales.map(withLegacyInfo));
      setPayments(data.payments);
      setCancelledSales(data.cancelledSales ?? []);
      setCashReport(report);
      if (st) setSettings(st);
      setLoadError(null);
      setRateLimited(false);
      setOfflineAt(null);
      setLastLoaded(Date.now());
    } catch (e) {
      if (stale() || (e instanceof AppError && e.status === 401)) return;
      const limited = isRateLimited(e);
      if ((isUnreachable(e) || limited) && !lastLoadedRef.current) {
        // Internet yo'q (yoki server so'rovlar chegarasida) va hali ma'lumot yuklanmagan: oxirgi nusxani ko'rsatamiz.
        const snap = await loadSnapshot();
        if (snap) applySnapshot(snap);
      }
      setRateLimited(limited);
      // 429 — xato emas, "keyinroq": server aytgan vaqtdan keyin o'zimiz qayta yuklaymiz (5 s – 2 daq oralig'ida).
      if (limited) {
        const wait = Math.min(Math.max(e.retryAfter || 30, 5), 120);
        retryTimer.current = setTimeout(() => void reloadRef.current(), wait * 1000);
      }
      setLoadError(limited ? `${e.message}. Ma’lumot o‘zi qayta yuklanadi` : errorText(e));
    } finally {
      if (!stale()) setLoading(false);
    }
  }, [repo, applySnapshot]);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  useEffect(() => () => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
  }, []);

  // Ilova ochilganda: saqlangan sessiyani tekshirish.
  useEffect(() => {
    if (status !== 'checking') return;
    let alive = true;
    repo
      .me()
      .then((u) => {
        if (!alive) return;
        userRef.current = u;
        setUser(u);
        setStatus('ready');
        void reload();
      })
      .catch((e) => {
        if (!alive) return;
        if (isUnreachable(e)) {
          // Internet yoki server yo'q: sessiya saqlanadi; oxirgi nusxa (bo'lsa) ko'rsatiladi, internet kelganda yangilanadi.
          void loadSnapshot().then((snap) => {
            if (!alive) return;
            if (snap) applySnapshot(snap);
            else setUser({ id: '', name: '', phone: '', role: 'owner', dealershipName: '' });
            setStatus('ready');
            setLoadError(errorText(e));
          });
        } else clear();
      });
    return () => {
      alive = false;
    };
  }, [status, repo, reload, clear, applySnapshot]);

  const lastLoadedRef = useRef(lastLoaded);
  lastLoadedRef.current = lastLoaded;

  // Ma'lumot o'zgargach (internet bor paytda) oxirgi nusxani saqlab boramiz — internetsiz ko'rish uchun.
  useEffect(() => {
    if (status !== 'ready' || !user || !user.id || offlineAt !== null || !lastLoaded) return;
    const t = window.setTimeout(() => void saveSnapshot({ savedAt: lastLoaded, user, cars, sales, payments, cancelledSales, settings, cashReport, expenses }), 1500);
    return () => window.clearTimeout(t);
  }, [status, user, cars, sales, payments, cancelledSales, settings, cashReport, expenses, lastLoaded, offlineAt]);

  // Kun almashganda (sahifa ochiq qolgan bo'lsa) bugungi kassa hisobotini qayta olamiz.
  const firstDay = useRef(day);
  useEffect(() => {
    if (status !== 'ready' || day === firstDay.current) return;
    firstDay.current = day;
    void reload();
  }, [status, day, reload]);

  // Internet qaytganda — avtomatik yangilash.
  useEffect(() => {
    if (status !== 'ready') return;
    const onOnline = () => void reload();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [status, reload]);

  // Oynaga qaytilganda (30 soniyadan keyin) ma'lumotni yangilash — telefonda sotilgan mashina webda ham darhol ko'rinsin.
  useEffect(() => {
    if (status !== 'ready') return;
    const onFocus = () => {
      if (!loading && lastLoaded && Date.now() - lastLoaded > 30_000) void reload();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [status, loading, lastLoaded, reload]);

  const login = useCallback(
    async (phone: string, password: string) => {
      const u = await repo.login(phone, password);
      userRef.current = u;
      setUser(u);
      setStatus('ready');
      void reload();
    },
    [repo, reload],
  );

  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const loadExpenses = useCallback(
    async (carIds: string[], force = false) => {
      const todo = [...new Set(carIds)].filter((id) => id && !inflight.current.has(id) && (force || !expensesRef.current[id]));
      if (!todo.length) return;
      todo.forEach((id) => inflight.current.add(id));
      try {
        // Avval bitta so'rovda ko'p mashina (100+ mashinada alohida so'rovlar throttle 429 berardi — audit A6).
        let rest = todo;
        if (repo.getExpensesForCars && !bulkMissing.current) {
          rest = [];
          for (let i = 0; i < todo.length; i += EXPENSES_BULK_MAX) {
            const part = todo.slice(i, i + EXPENSES_BULK_MAX);
            try {
              const got = await repo.getExpensesForCars(part);
              setExpenses((prev) => ({ ...prev, ...got }));
            } catch (e) {
              // Eski server (yo'l yo'q) — qolganlari bittalab. Boshqa xato — shu bo'lak keyingi safar qayta so'raladi.
              if (e instanceof AppError && (e.status === 404 || e.status === 405)) {
                bulkMissing.current = true;
                rest = todo.slice(i);
                break;
              }
            }
          }
        }
        // Bir vaqtda 6 tadan so'rov — server ortiqcha yuklanmasin.
        for (let i = 0; i < rest.length; i += 6) {
          const part = rest.slice(i, i + 6);
          const got = await Promise.all(part.map((id) => repo.getExpenses(id).then((l) => [id, l] as const, () => null)));
          const ok = got.filter((g): g is readonly [string, Expense[]] => g !== null);
          if (ok.length) setExpenses((prev) => ({ ...prev, ...Object.fromEntries(ok) }));
        }
      } finally {
        todo.forEach((id) => inflight.current.delete(id));
      }
    },
    [repo],
  );

  // Server/internet javob bermasa ham shu qurilmadan chiqiladi.
  const logout = useCallback(async () => {
    try {
      await repo.logout();
    } catch {
      /* lokal sessiya baribir tozalanadi */
    } finally {
      clear();
    }
  }, [repo, clear]);

  const derived = useMemo(() => {
    const carMap = new Map(cars.map((c) => [c.id, c]));
    const saleMap = new Map(sales.map((s) => [s.id, s]));
    const cancelledMap = new Map(cancelledSales.map((s) => [s.id, s]));
    const saleByCar = new Map(sales.map((s) => [s.carId, s]));
    const paysBySale = new Map<string, Payment[]>();
    for (const p of payments) (paysBySale.get(p.saleId) ?? paysBySale.set(p.saleId, []).get(p.saleId)!).push(p);
    for (const list of paysBySale.values()) list.sort((a, b) => b.date.localeCompare(a.date));
    const t = day;
    const summaries = new Map<string, SaleSummary>();
    for (const s of sales) summaries.set(s.id, summarizeSale(s, paysBySale.get(s.id) ?? [], t));
    const summaryOf = (s: Sale) => summaries.get(s.id) ?? summarizeSale(s, paysBySale.get(s.id) ?? [], t);
    const overdueSales = sales.filter((s) => summaryOf(s).isOverdue).sort((a, b) => summaryOf(b).overdueDays - summaryOf(a).overdueDays);
    const dueTodaySales = sales.filter((s) => {
      const sum = summaryOf(s);
      return !sum.isOverdue && !sum.isClosed && sum.schedule.some((i) => i.dueDate === t && i.left > 0);
    });
    const expensesOf = (carId: string) => expenses[carId];
    const costOf = (car: Car | undefined) => carCost(car, car ? expenses[car.id] : undefined);
    const profitOf = (s: Sale) => {
      const car = carMap.get(s.carId);
      return saleProfit(s, car, expenses[s.carId]);
    };
    return {
      expensesOf,
      costOf,
      profitOf,
      stock: cars.filter((c) => c.status === 'stock').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      carById: (id: string) => carMap.get(id),
      saleById: (id: string) => saleMap.get(id),
      cancelledSaleById: (id: string) => cancelledMap.get(id),
      saleOfCar: (carId: string) => saleByCar.get(carId),
      paymentsOf: (saleId: string) => paysBySale.get(saleId) ?? [],
      summaryOf,
      overdueSales,
      dueTodaySales,
    };
  }, [cars, sales, cancelledSales, payments, day, expenses]);

  const value: AppState = {
    repo,
    status,
    user,
    isOwner: user?.role !== 'staff',
    loading,
    loadError,
    rateLimited,
    lastLoaded,
    offlineAt,
    cars,
    sales,
    payments,
    cancelledSales,
    settings,
    cashReport,
    ...derived,
    loadExpenses,
    login,
    logout,
    reload,
    setSettings,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp AppProvider ichida ishlatilishi kerak');
  return v;
}
