// Ilova holati: kirgan foydalanuvchi, mashinalar, sotuvlar, to'lovlar, sozlamalar va hisoblangan ko'rsatkichlar.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRepository } from '../api';
import { AppError, errorText } from '../api/http';
import type { AppUser, Car, CashReport, Payment, Repository, Sale, Settings } from '../api/types';
import { today } from '../lib/dates';
import { summarizeSale, type SaleSummary } from '../lib/installment';

type Status = 'checking' | 'guest' | 'ready';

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

  const clear = useCallback(() => {
    setUser(null);
    setCars([]);
    setSales([]);
    setPayments([]);
    setSettings(null);
    setCashReport(null);
    setStatus('guest');
  }, []);
  expiredRef.current = clear;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [data, report, st] = await Promise.all([repo.loadAll(), repo.getCashReport(today()), repo.getSettings().catch(() => null)]);
      setCars(data.cars);
      setSales(data.sales);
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

  // Oynaga qaytilganda (5 daqiqadan keyin) ma'lumotni yangilash — boshqa telefondagi o'zgarishlar ko'rinsin.
  useEffect(() => {
    if (status !== 'ready') return;
    const onFocus = () => {
      if (!loading && lastLoaded && Date.now() - lastLoaded > 5 * 60_000) void reload();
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
    const t = today();
    const summaries = new Map<string, SaleSummary>();
    for (const s of sales) summaries.set(s.id, summarizeSale(s, paysBySale.get(s.id) ?? [], t));
    const summaryOf = (s: Sale) => summaries.get(s.id) ?? summarizeSale(s, paysBySale.get(s.id) ?? [], t);
    const overdueSales = sales.filter((s) => summaryOf(s).isOverdue).sort((a, b) => summaryOf(b).overdueDays - summaryOf(a).overdueDays);
    const dueTodaySales = sales.filter((s) => {
      const sum = summaryOf(s);
      return !sum.isOverdue && !sum.isClosed && sum.schedule.some((i) => i.dueDate === t && i.left > 0);
    });
    return {
      stock: cars.filter((c) => c.status === 'stock').sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      carById: (id: string) => carMap.get(id),
      saleById: (id: string) => saleMap.get(id),
      saleOfCar: (carId: string) => saleByCar.get(carId),
      paymentsOf: (saleId: string) => paysBySale.get(saleId) ?? [],
      summaryOf,
      overdueSales,
      dueTodaySales,
    };
  }, [cars, sales, payments]);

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
