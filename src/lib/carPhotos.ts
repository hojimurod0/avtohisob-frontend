// Mashina rasmlari: serverda saqlanadi (`/cars/:id/photos`), rasm fayli token bilan olinadi.
// Yuklashdan oldin rasm kichraytiriladi (eng uzun tomoni 1280 px, JPEG).
// Ilgari faqat shu brauzerda (IndexedDB) saqlangan rasmlar mashina sahifasi ochilganda bir marta serverga ko'chiriladi.
import { useCallback, useEffect, useState } from 'react';
import { API_URL } from '../api';
import { resolveMediaUrl, tokenStore } from '../api/http';
import type { CarPhoto } from '../api/types';
import { useApp } from '../store/app';

export const MAX_PHOTOS = 8;

// ---------- Eski (brauzerdagi) rasmlar: faqat o'qish va o'chirish, serverga ko'chirish uchun ----------
const LEGACY_DB = 'avtohisob-car-photos';
const LEGACY_STORE = 'photos';

function openLegacy(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB yo‘q'));
    const req = indexedDB.open(LEGACY_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(LEGACY_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function legacyRun<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openLegacy();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(LEGACY_STORE, mode).objectStore(LEGACY_STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

async function takeLegacyPhotos(carId: string): Promise<string[]> {
  try {
    const v = await legacyRun<string[] | undefined>('readonly', (s) => s.get(carId));
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

async function dropLegacyPhotos(carId: string): Promise<void> {
  try {
    await legacyRun<unknown>('readwrite', (s) => s.delete(carId) as IDBRequest<unknown>);
  } catch {
    /* ahamiyatsiz */
  }
}

async function dataUrlToFile(dataUrl: string, name: string): Promise<File> {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type || 'image/jpeg' });
}

// ---------- Rasmni kichraytirish ----------

/** Rasm faylini kichraytirib, JPEG fayl qaytaradi. */
export function compressImage(file: File, maxSide = 1280, quality = 0.8): Promise<File> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * k));
      canvas.height = Math.max(1, Math.round(img.height * k));
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(url);
      if (!ctx) return reject(new Error('Rasmni qayta ishlab bo‘lmadi'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (b) => (b ? resolve(new File([b], 'car-photo.jpg', { type: 'image/jpeg' })) : reject(new Error('Rasmni qayta ishlab bo‘lmadi'))),
        'image/jpeg',
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Bu fayl rasm emas'));
    };
    img.src = url;
  });
}

// ---------- Himoyalangan rasmni ko'rsatish ----------

/** Token bilan rasm oladi va brauzer manzili (blob:) qaytaradi; `path` bo'sh bo'lsa — null. */
export function useProtectedImage(path: string | null | undefined): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!path) {
      setSrc(null);
      return;
    }
    if (path.startsWith('blob:') || path.startsWith('data:')) {
      setSrc(path);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    const token = tokenStore.get()?.accessToken;
    fetch(resolveMediaUrl(path, API_URL), { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => !cancelled && setSrc(null));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return src;
}

/** Ro'yxat kartasi uchun: mashinaning asosiy rasmi (bo'lmasa null). */
export function useFirstPhoto(carId: string, coverPhotoId?: string | null): string | null {
  return useProtectedImage(coverPhotoId ? `/cars/${encodeURIComponent(carId)}/photos/${encodeURIComponent(coverPhotoId)}` : null);
}

// ---------- Mashina sahifasi ----------

/** Mashina rasmlari: ro'yxat, qo'shish, o'chirish (serverda). */
export function useCarPhotos(carId: string) {
  const { repo, reload } = useApp();
  const [photos, setPhotos] = useState<CarPhoto[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const list = await repo.getCarPhotos(carId);
    setPhotos(list);
    return list;
  }, [repo, carId]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      try {
        const list = await repo.getCarPhotos(carId);
        if (!alive) return;
        setPhotos(list);
        setLoading(false);
        // Ilgari shu brauzerda saqlangan rasmlar — bir marta serverga (xato bo'lsa serverdagi rasmlar ko'rinib turaveradi).
        const legacy = await takeLegacyPhotos(carId);
        if (!legacy.length) return;
        const room = Math.max(0, MAX_PHOTOS - list.length);
        for (const [i, dataUrl] of legacy.slice(0, room).entries()) {
          await repo.addCarPhoto(carId, await dataUrlToFile(dataUrl, `car-photo-${i}.jpg`));
        }
        await dropLegacyPhotos(carId);
        const fresh = await repo.getCarPhotos(carId);
        if (alive) setPhotos(fresh);
        void reload();
      } catch {
        /* rasmlar ixtiyoriy: ro'yxat yuklanmasa bo'sh, ko'chirish keyingi safar qayta uriniladi */
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [repo, carId, reload]);

  /** Qo'shilgan rasmlar soni qaytadi; xato bo'lsa — xabar bilan tashlaydi. */
  const add = useCallback(
    async (files: File[]) => {
      const room = MAX_PHOTOS - photos.length;
      if (room <= 0) throw new Error(`Eng ko‘pi bilan ${MAX_PHOTOS} ta rasm`);
      const images = files.filter((f) => f.type.startsWith('image/')).slice(0, room);
      if (!images.length) throw new Error('Rasm tanlanmadi');
      const wasEmpty = photos.length === 0;
      try {
        for (const f of images) await repo.addCarPhoto(carId, await compressImage(f));
      } finally {
        // Bir qismi yuklanib, keyingisida xato bo'lsa ham ro'yxat serverdagi holatga tenglashsin.
        await refresh().catch(() => undefined);
        if (wasEmpty) void reload(); // ro'yxatdagi kartada asosiy rasm paydo bo'lsin
      }
      return images.length;
    },
    [repo, carId, photos.length, refresh, reload],
  );

  const remove = useCallback(
    async (index: number) => {
      const p = photos[index];
      if (!p) return;
      await repo.deleteCarPhoto(carId, p.id);
      await refresh();
      if (index === 0) void reload(); // asosiy rasm almashdi
    },
    [repo, carId, photos, refresh, reload],
  );

  return { photos, loading, add, remove };
}
