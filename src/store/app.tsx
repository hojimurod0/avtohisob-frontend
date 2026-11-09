// Ilova holati: kirgan foydalanuvchi, mashinalar, sotuvlar, to'lovlar, sozlamalar va hisoblangan ko'rsatkichlar.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRepository } from '../api';
import { AppError, errorText } from '../api/http';
import type { AppUser, Car, CashReport, Expense, Payment, Repository, Sale, Settings } from '../api/types';
import { carCost, saleProfit, type CarCost, type SaleProfit } from '../lib/costs';
import { today } from '../lib/dates';
import { summarizeSale, type SaleSummary } from '../lib/installment';
import { API_V2, forgetSellerLocal, pendingLocalSellers, withLegacyInfo, withSellerInfo } from '../lib/legacy';

type Status = 'checking' | 'guest' | 'ready';

/** Shu sessiyada serverga ko'chirishga uringan mashinalar: har biri bir marta, har yangilanishda emas. */
const sellerSyncTried = new Set<string>();

interface AppState {
  repo: Repository;
  status: Status;
  user: AppUser | null;
  isOwner: boolean;
  loading: boolean;
  loadError: string | null;
  lastLoaded: number | null;
  cars: Car[];
  sales: Sale[];
  payments: Payment[];
  settings: Settings | null;
  cashReport: CashReport | null;
  stock: Car[];
  carById: (id: string) => Car | undefined;
  saleById: (id: string) => Sale | undefined;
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

export function AppProvider({ children }: { children: ReactNode }) {
  const expiredRef = useRef<() => void>(() => undefined);
  const repo = useMemo(() => createRepository(() => expiredRef.current()), []);
  const [status, setStatus] = useState<Status>(repo.hasSession() ? 'checking' : 'guest');
  const [user, setUser] = useState<AppUser | null>(null);
  const [cars, setCars] = useState<Car[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [cashReport, setCashReport] = useState<CashReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastLoaded, setLastLoaded] = useState<number | null>(null);
  const [expenses, setExpenses] = useState<Record<string, Expense[]>>({});
  const inflight = useRef(new Set<string>());
  // Bugungi sana: sahifa ochiq turgan holda kun almashsa, "bugun"/"kechikdi" va kassa qayta hisoblanadi.
  const [day, setDay] = useState(today);
  useEffect(() => {
    const id = window.setInterval(() => setDay((d) => (today() !== d ? today() : d)), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const clear = useCallback(() => {
    setUser(null);
    setCars([]);
    setSales([]);
    setPayments([]);
    setSettings(null);
    setCashReport(null);
    setExpenses({});
    setStatus('guest');
  }, []);
  expiredRef.current = clear;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [data, report, st] = await Promise.all([repo.loadAll(), repo.getCashReport(today()), repo.getSettings().catch(() => null)]);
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
      setCashReport(report);
      if (st) setSettings(st);
      setLoadError(null);
      setLastLoaded(Date.now());
    } catch (e) {
      if (e instanceof AppError && e.status === 401) return;
      setLoadError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  // Ilova ochilganda: saqlangan sessiyani tekshirish.
  useEffect(() => {
    if (status !== 'checking') return;
    let alive = true;
    repo
      .me()
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setStatus('ready');
        void reload();
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof AppError && e.status === 0) {
          // Internet yo'q: sessiya saqlanadi, ma'lumot keyin yuklanadi.
          setUser({ id: '', name: '', phone: '', role: 'owner', dealershipName: '' });
          setStatus('ready');
          setLoadError(errorText(e));
        } else clear();
      });
    return () => {
      alive = false;
    };
  }, [status, repo, reload, clear]);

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
        // Bir vaqtda 6 tadan so'rov — server ortiqcha yuklanmasin.
        for (let i = 0; i < todo.length; i += 6) {
          const part = todo.slice(i, i + 6);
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

  const logout = useCallback(async () => {
    await repo.logout();
    clear();
  }, [repo, clear]);

  const derived = useMemo(() => {
    const carMap = new Map(cars.map((c) => [c.id, c]));
    const saleMap = new Map(sales.map((s) => [s.id, s]));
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
      saleOfCar: (carId: string) => saleByCar.get(carId),
      paymentsOf: (saleId: string) => paysBySale.get(saleId) ?? [],
      summaryOf,
      overdueSales,
      dueTodaySales,
    };
  }, [cars, sales, payments, day, expenses]);

  const value: AppState = {
    repo,
    status,
    user,
    isOwner: user?.role !== 'manager',
    loading,
    loadError,
    lastLoaded,
    cars,
    sales,
    payments,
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
