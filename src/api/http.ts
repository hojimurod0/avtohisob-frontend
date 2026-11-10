// Backend bilan ishlovchi HTTP mijoz (fetch).
// Server javobi: { success, message, data, error: { code, details } } — metodlar faqat `data` ni qaytaradi.
// Bearer token; 401 da bitta umumiy refresh; 429 (daqiqasiga 100 so'rov) da GET bir marta qayta urinadi.

export class AppError extends Error {
  status: number;
  details: string[];
  constructor(message: string, status = 0, details: string[] = []) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
  }
}

export function messageForStatus(status: number, serverMessage?: string): string {
  if (serverMessage) return serverMessage;
  if (status === 0) return 'Serverga ulanib bo‘lmadi. Internetni tekshiring';
  if (status === 400 || status === 422) return 'Ma’lumotlar noto‘g‘ri kiritildi';
  if (status === 401) return 'Sessiya tugadi. Qaytadan kiring';
  if (status === 403) return 'Bu amalni bajarish uchun ruxsat yo‘q';
  if (status === 404) return 'Ma’lumot topilmadi';
  if (status === 409) return 'Amalni bajarib bo‘lmadi';
  if (status === 429) return 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring';
  if (status >= 500) return 'Serverda nosozlik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring';
  return `Xatolik yuz berdi (${status})`;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Kutilmagan xatolik yuz berdi');

// ---------- Tokenlar ----------
export interface Tokens {
  accessToken: string;
  refreshToken: string | null;
}

const TOKENS_KEY = 'avtohisob.tokens.v3';

export const tokenStore = {
  get(): Tokens | null {
    try {
      const raw = localStorage.getItem(TOKENS_KEY);
      return raw ? (JSON.parse(raw) as Tokens) : null;
    } catch {
      return null;
    }
  },
  set(t: Tokens) {
    try {
      localStorage.setItem(TOKENS_KEY, JSON.stringify(t));
    } catch {
      /* private rejim */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKENS_KEY);
    } catch {
      /* */
    }
  },
};

type Json = Record<string, unknown>;

/** Login/refresh javobidan tokenlar (server `access_token` yoki `token` yuboradi). */
export function tokensFrom(data: unknown, fallbackRefresh: string | null = null): Tokens | null {
  const d = (data ?? {}) as Json;
  const access = (d.access_token ?? d.token) as string | undefined;
  if (!access) return null;
  return { accessToken: String(access), refreshToken: (d.refresh_token as string | undefined) ?? fallbackRefresh };
}

export function unwrap(body: unknown): unknown {
  if (body && typeof body === 'object' && !Array.isArray(body) && 'success' in body && 'data' in body) return (body as Json).data;
  return body;
}

export function listOf(data: unknown): Json[] {
  const d = data as Json;
  const raw = Array.isArray(data) ? data : Array.isArray(d?.data) ? (d.data as unknown[]) : Array.isArray(d?.items) ? (d.items as unknown[]) : [];
  return raw.filter((x): x is Json => !!x && typeof x === 'object');
}

export const mapOf = (data: unknown): Json => (data && typeof data === 'object' && !Array.isArray(data) ? (data as Json) : {});

function detailsOf(json: Json | null): string[] {
  const err = json?.error as Json | undefined;
  const raw = err?.details ?? json?.errors;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') return [raw];
  if (raw && typeof raw === 'object') return Object.values(raw as Json).flat().map(String);
  return [];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * URL ni xavfsiz shaklga keltiradi:
 * 1. Agar brauzer HTTPS da bo'lsa (masalan Vercel) va backend HTTP bo'lsa,
 *    Mixed Content xatoligining oldini olish uchun relative proxy yo'liga o'tkazadi.
 * 2. Kelajakda backend HTTPS ga o'tsa (https://api.sizning-domeningiz.uz), uni ham to'g'ri qabul qiladi.
 */
export function toSafeApiUrl(baseUrl: string, path: string): string {
  if (!path) return baseUrl;
  if (path.startsWith('blob:') || path.startsWith('data:')) return path;

  // Agar path allaqachon to'liq URL bo'lsa
  if (/^https?:\/\//i.test(path)) {
    try {
      const u = new URL(path);
      if (typeof window !== 'undefined' && window.location.protocol === 'https:' && u.protocol === 'http:') {
        return u.pathname + u.search;
      }
      return path;
    } catch {
      return path;
    }
  }

  // Agar baseUrl to'liq http bo'lsa va sahifa https bo'lsa
  if (/^http:\/\//i.test(baseUrl) && typeof window !== 'undefined' && window.location.protocol === 'https:') {
    try {
      const u = new URL(baseUrl);
      const cleanPath = path.startsWith('/') ? path : `/${path}`;
      return `${u.pathname.replace(/\/+$/, '')}${cleanPath}`;
    } catch {
      /* ignore */
    }
  }

  const cleanBase = baseUrl.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

/** Media (pasport rasmlari va h.k.) manzillarini Mixed Content bo'lmaydigan xavfsiz URL ga aylantirish */
export function resolveMediaUrl(path: string, apiPrefix = '/api/v1'): string {
  if (!path) return '';
  if (path.startsWith('blob:') || path.startsWith('data:')) return path;

  if (/^https?:\/\//i.test(path)) {
    try {
      const u = new URL(path);
      if (typeof window !== 'undefined' && window.location.protocol === 'https:' && u.protocol === 'http:') {
        return u.pathname + u.search;
      }
      return path;
    } catch {
      return path;
    }
  }

  const clean = path.startsWith('/') ? path : `/${path}`;
  if (clean.startsWith('/api/') || clean.startsWith('/uploads/')) return clean;
  return `${apiPrefix.replace(/\/+$/, '')}${clean}`;
}

export function createHttp(baseUrl: string, onUnauthorized: () => void) {
  let refreshing: Promise<string | null> | null = null;

  async function raw(method: string, path: string, body: unknown, token: string | null, retried = false): Promise<unknown> {
    let res: Response;
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const url = toSafeApiUrl(baseUrl, path);
    try {
      res = await fetch(url, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
      });
    } catch {
      throw new AppError(messageForStatus(0), 0);
    }

    if (res.status === 429 && method === 'GET' && !retried) {
      const reset = Number(res.headers.get('x-ratelimit-reset') || res.headers.get('retry-after') || 2);
      await sleep(Math.min(Math.max(reset || 2, 1), 5) * 1000);
      return raw(method, path, body, token, true);
    }

    const text = await res.text();
    let json: Json | null = null;
    try {
      json = text ? (JSON.parse(text) as Json) : null;
    } catch {
      json = null;
    }
    if (!res.ok || json?.success === false) {
      const details = detailsOf(json);
      const msg = typeof json?.message === 'string' ? json.message : Array.isArray(json?.message) ? (json.message as string[]).join('. ') : '';
      const status = res.ok ? 400 : res.status;
      // "Validatsiya xatoligi" kabi umumiy xabar o'rniga aniq sababni ko'rsatamiz (masalan: "Yili kiritilishi shart").
      const generic = !msg || /^validatsiya xatoligi$/i.test(msg.trim());
      throw new AppError(messageForStatus(status, details.length && generic ? details.join('. ') : msg), status, details);
    }
    return unwrap(json);
  }

  function refresh(): Promise<string | null> {
    const current = tokenStore.get();
    if (!current?.refreshToken) return Promise.resolve(null);
    refreshing ??= raw('POST', '/auth/refresh', { refresh_token: current.refreshToken }, null)
      .then((data) => {
        const next = tokensFrom(data, current.refreshToken);
        if (!next) return null;
        tokenStore.set(next);
        return next.accessToken;
      })
      .catch((e: unknown) => {
        // Tarmoq xatosida sessiyani o'chirmaymiz — faqat server rad etsa.
        if (e instanceof AppError && e.status === 0) throw e;
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  }

  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    const token = tokenStore.get()?.accessToken ?? null;
    try {
      return await raw(method, path, body, token);
    } catch (e) {
      if (!(e instanceof AppError) || e.status !== 401 || !token) throw e;
      const fresh = await refresh();
      if (!fresh) {
        tokenStore.clear();
        onUnauthorized();
        throw new AppError('Sessiya tugadi. Qaytadan kiring', 401);
      }
      return raw(method, path, body, fresh);
    }
  }

  async function getAll(path: string, query: Record<string, string> = {}, limit = 100): Promise<Json[]> {
    const items: Json[] = [];
    for (let page = 1; page <= 200; page++) {
      const params = new URLSearchParams({ ...query, page: String(page), limit: String(limit) });
      const data = await request('GET', `${path}?${params}`);
      const list = listOf(data);
      items.push(...list);
      const meta = mapOf(mapOf(data).meta);
      const totalPages = Number(meta.total_pages ?? meta.totalPages);
      if (!totalPages || page >= totalPages || list.length === 0) break;
    }
    return items;
  }

  return {
    get: (path: string) => request('GET', path),
    getAll,
    post: (path: string, body: unknown = {}) => request('POST', path, body),
    put: (path: string, body: unknown = {}) => request('PUT', path, body),
    del: (path: string) => request('DELETE', path),
    public: (method: string, path: string, body?: unknown) => raw(method, path, body, null),
  };
}
