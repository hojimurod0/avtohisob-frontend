// Bildirishnomalar: serverdan har daqiqada tekshiriladi; yangisi kelsa ovoz, toast va brauzer xabari.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { IS_MOCK } from '../api';
import { errorText } from '../api/http';
import type { AppNotification } from '../api/types';
import { groupNotifications, sameNotifications } from '../lib/notifyGroups';
import { playChime, readPrefs, setTitleBadge, showDesktop, unlockAudioOnFirstGesture, writePrefs, type NotifyPrefs } from '../lib/notify';
import { useApp } from './app';
import { useUi } from './ui';

const POLL_MS = 60_000;

interface NotificationsState {
  items: AppNotification[] | null;
  unread: number;
  error: string | null;
  loading: boolean;
  prefs: NotifyPrefs;
  setPrefs: (p: NotifyPrefs) => void;
  /** Qo'lda yangilash ("Yangilash" tugmasi): `loading` ko'rsatiladi. */
  refresh: () => Promise<void>;
  /** Oxirgi so'rov [maxAgeMs] dan eski bo'lsa (yoki hali so'ralmagan bo'lsa) — jimgina yangilaydi. */
  refreshIfStale: (maxAgeMs: number) => Promise<void>;
  markRead: (n: AppNotification) => void;
  markAllRead: () => Promise<void>;
  openTarget: (n: AppNotification) => void;
}

const Ctx = createContext<NotificationsState | null>(null);

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { repo, status, reload, saleById } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  // Serverdagi barcha o'qilmaganlar (ro'yxat 50 tadan kesilganda ham to'g'ri). null — eski server, sahifadan sanaymiz.
  const [serverUnread, setServerUnread] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [prefs, setPrefsState] = useState<NotifyPrefs>(readPrefs);
  const seen = useRef<Set<string> | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const fetchedAt = useRef(0);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => unlockAudioOnFirstGesture(), []);

  const setPrefs = useCallback((p: NotifyPrefs) => {
    setPrefsState(p);
    writePrefs(p);
  }, []);

  const openTarget = useCallback(
    (n: AppNotification) => {
      const t = n.type.toLowerCase();
      // Shartnoma bor bo'lsa — mijoz sahifasi; bekor qilingan/o'chirilgan bo'lsa — xabar turi bo'yicha bo'lim.
      if (n.saleId && saleById(n.saleId)) nav(`/clients/${n.saleId}`);
      else if (t.includes('overdue') || t.includes('due') || t.includes('promise')) nav('/clients?tab=debtors');
      else if (t.includes('payment') || t.includes('closed')) nav('/nasiya');
      else if (t.includes('sale')) nav('/clients');
      else if (n.saleId) toast('Bu shartnoma topilmadi — bekor qilingan bo‘lishi mumkin', true);
    },
    [nav, saleById, toast],
  );

  // Har daqiqalik tekshiruv jim: `loading` o'zgarmaydi, natija avvalgisi bilan bir xil bo'lsa `items` almashtirilmaydi —
  // shunda hech narsa o'zgarmaganda sahifa va menyu qayta chizilmaydi.
  // `useNavigate` har sahifa almashganda yangi funksiya beradi → `openTarget` ham. Ular ref orqali olinadi, aks holda
  // `fetchNow` → fon effekti har navigatsiyada qayta ishga tushib, ortiqcha so'rov yuborib, taymerni qayta boshlardi.
  const live = useRef({ toast, reload, openTarget });
  live.current = { toast, reload, openTarget };
  const fetchNow = useCallback((manual: boolean) => {
    if (manual && inFlight.current) setLoading(true);
    inFlight.current ??= (async () => {
      if (manual) setLoading(true);
      try {
        const { items: list, unreadCount } = await repo.getNotifications();
        fetchedAt.current = Date.now();
        list.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
        const known = seen.current;
        const fresh = known ? list.filter((n) => !n.isRead && !known.has(n.id)) : [];
        seen.current = new Set(list.map((n) => n.id));
        setItems((prev) => (sameNotifications(prev, list) ? prev : list));
        setServerUnread(unreadCount);
        setError(null);
        // Sinov rejimida (namoyish, video) — yangi xabar ovozi va qalqib chiquvchi oynalar ko'rsatilmaydi.
        if (fresh.length && !IS_MOCK) {
          const { toast, reload, openTarget } = live.current;
          const p = prefsRef.current;
          if (p.sound) playChime();
          const first = fresh[0];
          toast(fresh.length === 1 ? `🔔 ${first.title}` : `🔔 ${fresh.length} ta yangi bildirishnoma`);
          if (p.desktop && document.visibilityState !== 'visible') {
            // Bir mijozning ketma-ket to'lovlari — bitta kompyuter xabari.
            for (const g of groupNotifications(fresh).slice(0, 3)) {
              const n = g.items[0];
              if (g.items.length > 1) showDesktop(`${g.items.length} ta to‘lov`, n.body || n.title, () => openTarget(n));
              else showDesktop(n.title, n.body, () => openTarget(n));
            }
          }
          // Yangi to'lov yoki sotuv bo'lgan bo'lishi mumkin — ro'yxatlarni yangilaymiz.
          void reload();
        }
      } catch (e) {
        setError(errorText(e));
        setItems((prev) => prev ?? []);
      } finally {
        setLoading(false);
        inFlight.current = null;
      }
    })();
    return inFlight.current;
  }, [repo]);

  const refresh = useCallback(() => fetchNow(true), [fetchNow]);
  const poll = useCallback(() => fetchNow(false), [fetchNow]);
  const refreshIfStale = useCallback(
    (maxAgeMs: number) => (inFlight.current ?? (Date.now() - fetchedAt.current > maxAgeMs ? poll() : Promise.resolve())),
    [poll],
  );

  // Kirgandan keyin: darhol, keyin har daqiqada va oynaga qaytilganda tekshirish.
  useEffect(() => {
    if (status !== 'ready') {
      setItems(null);
      setServerUnread(null);
      seen.current = null;
      fetchedAt.current = 0;
      return;
    }
    if (!prefs.enabled) return;
    void poll();
    const timer = window.setInterval(() => void poll(), POLL_MS);
    // Oynaga qaytilganda: oxirgi tekshiruvdan 15 soniya o'tgan bo'lsa.
    const onVisible = () => document.visibilityState === 'visible' && void refreshIfStale(15_000);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [status, prefs.enabled, poll, refreshIfStale]);

  const pageUnread = items?.filter((n) => !n.isRead).length ?? 0;
  const unread = serverUnread !== null ? Math.max(serverUnread, pageUnread) : pageUnread;
  useEffect(() => setTitleBadge(prefs.enabled ? unread : 0), [unread, prefs.enabled]);

  const markRead = useCallback(
    (n: AppNotification) => {
      if (n.isRead) return;
      setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)) ?? null);
      setServerUnread((c) => (c === null ? null : Math.max(0, c - 1)));
      repo.markNotificationRead(n.id).catch(() => undefined);
    },
    [repo],
  );

  const markAllRead = useCallback(async () => {
    const unreadList = items?.filter((n) => !n.isRead) ?? [];
    // Yuklangan 50 tadan tashqarida ham o'qilmagan bo'lishi mumkin — server soniga qaraymiz.
    if (!unreadList.length && !serverUnread) return;
    setItems((list) => list?.map((x) => ({ ...x, isRead: true })) ?? null);
    setServerUnread((c) => (c === null ? null : 0));
    // Bitta so'rov (POST /notifications/read-all); server eski bo'lsa — bittalab.
    try {
      await repo.markAllNotificationsRead();
    } catch {
      for (let i = 0; i < unreadList.length; i += 5) {
        await Promise.all(unreadList.slice(i, i + 5).map((n) => repo.markNotificationRead(n.id).catch(() => undefined)));
      }
    }
  }, [items, repo, serverUnread]);

  // Qiymat obyekti faqat ichidagisi o'zgarganda yangilanadi (aks holda har render'da menyu va sahifa qayta chiziladi).
  const value = useMemo(
    () => ({ items, unread, error, loading, prefs, setPrefs, refresh, refreshIfStale, markRead, markAllRead, openTarget }),
    [items, unread, error, loading, prefs, setPrefs, refresh, refreshIfStale, markRead, markAllRead, openTarget],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useNotifications(): NotificationsState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useNotifications NotificationsProvider ichida ishlatilishi kerak');
  return v;
}
