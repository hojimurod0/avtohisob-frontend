// Umumiy xarajatlar (ijara, oylik, reklama...): har bir diler hisobi uchun alohida.
// Serverda bunday bo'lim hozircha yo'q, shuning uchun shu brauzer xotirasida saqlanadi.
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import type { Overhead } from '../api/types';
import { IS_MOCK } from '../api';
import { addMonths, today } from '../lib/dates';

const PREFIX = 'avtohisob.overheads.';
const listeners = new Set<() => void>();
const cache = new Map<string, Overhead[]>();

function read(key: string): Overhead[] {
  const hit = cache.get(key);
  if (hit) return hit;
  let list: Overhead[] = [];
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw) list = (JSON.parse(raw) as Overhead[]).filter((o) => o && typeof o.amount === 'number' && o.date);
    else if (IS_MOCK) list = demo();
  } catch {
    list = [];
  }
  cache.set(key, list);
  return list;
}

function write(key: string, list: Overhead[]) {
  const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
  cache.set(key, sorted);
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(sorted));
  } catch {
    /* xotira to'la yoki bloklangan — shu sessiyada baribir ishlaydi */
  }
  listeners.forEach((l) => l());
}

function demo(): Overhead[] {
  const t = today();
  const m = (n: number) => addMonths(t, -n).slice(0, 8) + '05';
  let i = 0;
  const o = (date: string, category: string, amount: number, note = ''): Overhead => ({ id: `demo${++i}`, date, category, amount, note });
  return [o(m(0), 'Ijara', 200, 'Avtosalon maydoni'), o(m(0), 'Reklama', 50, 'Instagram, OLX'), o(m(1), 'Ijara', 200, 'Avtosalon maydoni'), o(m(2), 'Ijara', 200, 'Avtosalon maydoni')];
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const LAST_OWNER = 'avtohisob.overheads.lastOwner';

/** Egasi aniq bo'lmasa (internetsiz ochilganda foydalanuvchi ID bo'sh) — oxirgi ma'lum hisob ishlatiladi. */
function ownerKey(owner: string): string {
  try {
    if (owner) {
      localStorage.setItem(LAST_OWNER, owner);
      return owner;
    }
    return localStorage.getItem(LAST_OWNER) || 'default';
  } catch {
    return owner || 'default';
  }
}

export function useOverheads(owner: string) {
  const key = ownerKey(owner);
  const list = useSyncExternalStore(subscribe, () => read(key));
  const add = useCallback((o: Omit<Overhead, 'id'>) => write(key, [{ ...o, id: `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` }, ...read(key)]), [key]);
  const remove = useCallback((id: string) => write(key, read(key).filter((o) => o.id !== id)), [key]);
  return useMemo(() => ({ list, add, remove }), [list, add, remove]);
}
