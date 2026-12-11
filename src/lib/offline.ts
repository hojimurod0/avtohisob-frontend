// Internetsiz ko'rish: oxirgi muvaffaqiyatli yuklangan ma'lumotning nusxasi (brauzer IndexedDB'sida).
// Faqat o'qish uchun: internet yo'q paytda mashinalar, sotuvlar, to'lovlar va hisobotlarni ko'rish mumkin.
import type { AppUser, Car, CashReport, Expense, Payment, Sale, Settings } from '../api/types';

export interface Snapshot {
  savedAt: number;
  user: AppUser;
  cars: Car[];
  sales: Sale[];
  payments: Payment[];
  /** M-1: bekor qilingan sotuvlar (eski nusxada yo'q bo'lishi mumkin). */
  cancelledSales?: Sale[];
  settings: Settings | null;
  cashReport: CashReport | null;
  expenses: Record<string, Expense[]>;
}

const DB = 'avtohisob-offline';
const STORE = 'snapshot';
const KEY = 'last';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB yo‘q'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Nusxani saqlaydi. Xato bo'lsa (xotira to'lgan, maxfiy rejim) — jim o'tadi, ilova ishlashda davom etadi. */
export async function saveSnapshot(s: Snapshot): Promise<void> {
  try {
    await run('readwrite', (st) => st.put(s, KEY));
  } catch {
    /* nusxa ixtiyoriy */
  }
}

export async function loadSnapshot(): Promise<Snapshot | null> {
  try {
    const s = await run<Snapshot | undefined>('readonly', (st) => st.get(KEY));
    return s && Array.isArray(s.cars) && Array.isArray(s.sales) ? s : null;
  } catch {
    return null;
  }
}

/** Tizimdan chiqilganda: boshqa foydalanuvchi ma'lumoti qolib ketmasin. */
export async function clearSnapshot(): Promise<void> {
  try {
    await run('readwrite', (st) => st.delete(KEY));
  } catch {
    /* ahamiyatsiz */
  }
}
