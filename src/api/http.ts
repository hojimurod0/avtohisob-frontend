// Backend bilan ishlovchi HTTP mijoz (fetch).
// Server javobi: { success, message, data, error: { code, details } } — metodlar faqat `data` ni qaytaradi.
// Bearer token; 401 da bitta umumiy refresh; 429 (daqiqasiga 100 so'rov) da GET `Retry-After` bo'yicha kutib
// ikki martagacha qayta urinadi; pul yozadigan so'rovlar `Idempotency-Key` bilan (takror yuborilsa ikkinchi yozuv bo'lmaydi).

export class AppError extends Error {
  status: number;
  details: string[];
  /** Server xato kodi (`error.code`), masalan `DEALERSHIP_BLOCKED`. */
  code: string;
  /** 429 da: necha soniyadan keyin qayta urinish mumkin (`Retry-After` / `error.retry_after`); noma'lum — 0. */
  retryAfter: number;
  constructor(message: string, status = 0, details: string[] = [], code = '', retryAfter = 0) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.details = details;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** 429: so'rovlar chegarasi yoki PIN urinishlari bloki (`TOO_MANY_ATTEMPTS`). */
export const isRateLimited = (e: unknown): e is AppError => e instanceof AppError && e.status === 429;

/** "5 soniya", "3 daqiqa", "1 soat" — 429 xabarlari va kirish sahifasidagi sanoq uchun. */
export function waitText(seconds: number): string {
  const s = Math.max(1, Math.ceil(seconds));
  if (s < 60) return `${s} soniya`;
  const m = Math.ceil(s / 60);
  if (m < 60) return `${m} daqiqa`;
  return `${Math.ceil(m / 60)} soat`;
}

/** Umumiy so'rovlar chegarasi (throttle) uchun tushunarli matn: server xabari inglizcha bo'ladi. */
export const rateLimitText = (retryAfter: number) =>
  retryAfter > 0 ? `So‘rovlar juda ko‘p. ${waitText(retryAfter)}dan keyin qayta urinib ko‘ring` : 'So‘rovlar juda ko‘p. Birozdan keyin qayta urinib ko‘ring';

/** Pul yozadigan so'rov uchun kalit: bir oynadagi barcha urinishlarda bir xil yuboriladi. */
export function newIdempotencyKey(): string {
  const c = typeof crypto !== 'undefined' ? crypto : undefined;
  if (c?.randomUUID) return c.randomUUID();
  // randomUUID faqat HTTPS/localhost da bor; boshqa holatda ham taxmin qilib bo'lmaydigan kalit.
  const bytes = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Avtosalon bloklangan, obunasi tugagan yoki xodim bloklangan — sessiya yopiladi, sabab kirish sahifasida ko'rsatiladi. */
const ACCESS_DENIED_CODES = new Set(['DEALERSHIP_BLOCKED', 'SUBSCRIPTION_EXPIRED', 'STAFF_BLOCKED']);
const ACCESS_DENIED_KEY = 'avtohisob.access_denied';
// STAFF_BLOCKED ishlab turgan sessiyada 401 bilan keladi (refresh qilinmaydi — tokenlar bekor).
export const isAccessDenied = (e: unknown): e is AppError =>
  e instanceof AppError && (e.status === 403 || (e.status === 401 && e.code === 'STAFF_BLOCKED')) && ACCESS_DENIED_CODES.has(e.code);

/** Xodim tokeni bilan faqat egasiga ruxsat etilgan amal. */
export const FORBIDDEN_FOR_STAFF_TEXT = 'Bu amal faqat salon egasiga ruxsat etilgan';
export const isForbiddenForStaff = (e: unknown): e is AppError => e instanceof AppError && e.status === 403 && e.code === 'FORBIDDEN_FOR_STAFF';

export const accessDeniedNotice = {
  set(message: string) {
    try {
      sessionStorage.setItem(ACCESS_DENIED_KEY, message);
    } catch {
      /* ignore */
    }
  },
  get(): string | null {
    try {
      return sessionStorage.getItem(ACCESS_DENIED_KEY);
    } catch {
      return null;
    }
  },
  clear() {
    try {
      sessionStorage.removeItem(ACCESS_DENIED_KEY);
    } catch {
      /* ignore */
    }
  },
};

export function messageForStatus(status: number, serverMessage?: string): string {
  // 5xx: server ichki xabari (ko'pincha inglizcha "Internal server error") foydalanuvchiga tushunarsiz.
  if (serverMessage && status < 500) return serverMessage;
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

/**
 * Bitta HTTP so'rov (tokenni chaqiruvchi beradi; refresh mantiqi yo'q).
 * Diler mijozi shundan foydalanadi (admin panel — alohida `admin/` loyihada, shu faylning nusxasi bilan).
 */
export interface RequestOptions {
  /** Qo'shimcha sarlavhalar (masalan `Idempotency-Key`). */
  headers?: Record<string, string>;
  /** Ichki: 429 dan keyin necha marta qayta urinilgani. */
  attempt?: number;
}

/** 429 da GET avtomatik qayta urinishlar soni va bitta kutishning eng ko'p vaqti (soniya). */
const RATE_LIMIT_RETRIES = 2;
const RATE_LIMIT_MAX_WAIT = 20;

export async function httpRequest(baseUrl: string, method: string, path: string, body: unknown, token: string | null, opts: RequestOptions = {}): Promise<unknown> {
  const attempt = opts.attempt ?? 0;
  let res: Response;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const url = toSafeApiUrl(baseUrl, path);
  // Javob kelmasa so'rov abadiy osilib qolmasin: oddiy so'rov 30 s, fayl yuklash 120 s.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), isFormData ? 120_000 : 30_000);
  try {
    res = await fetch(url, {
      signal: ctrl.signal,
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json; charset=UTF-8' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
      body: body !== undefined ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch {
    clearTimeout(timer);
    throw new AppError(ctrl.signal.aborted ? 'Server javob bermadi. Internetni tekshirib, qayta urinib ko‘ring' : messageForStatus(0), 0);
  }

  // Throttle 429: GET ni server aytgan vaqtcha kutib qayta yuboramiz (uzoq blokda kutmaymiz — xato ko'rsatiladi).
  const headerWait = res.status === 429 ? Number(res.headers.get('retry-after') || res.headers.get('x-ratelimit-reset')) || 0 : 0;
  if (res.status === 429 && method === 'GET' && attempt < RATE_LIMIT_RETRIES && headerWait <= RATE_LIMIT_MAX_WAIT) {
    clearTimeout(timer);
    await sleep(Math.min(Math.max(headerWait || 2, 1), RATE_LIMIT_MAX_WAIT) * 1000);
    return httpRequest(baseUrl, method, path, body, token, { ...opts, attempt: attempt + 1 });
  }

  let text = '';
  try {
    text = await res.text();
  } catch {
    throw new AppError(messageForStatus(0), 0);
  } finally {
    clearTimeout(timer);
  }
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
    const err = (json?.error ?? {}) as Json;
    const code = typeof err.code === 'string' ? err.code : '';
    if (code === 'FORBIDDEN_FOR_STAFF') throw new AppError(FORBIDDEN_FOR_STAFF_TEXT, status, details, code);
    if (status === 429) {
      const retryAfter = Math.max(headerWait, Number(err.retry_after) || 0);
      // PIN bloki (`TOO_MANY_ATTEMPTS`) va admin bloki tayyor o'zbekcha matn bilan keladi; umumiy throttle xabari inglizcha.
      const own = msg && (code === 'TOO_MANY_ATTEMPTS' || /juda ko/i.test(msg));
      throw new AppError(own ? msg : rateLimitText(retryAfter), status, details, code, retryAfter);
    }
    throw new AppError(messageForStatus(status, details.length && generic ? details.join('. ') : msg), status, details, code);
  }
  return unwrap(json);
}

/** `getAll` sahifa hajmi (backend `MAX_PAGE_LIMIT`) va eng ko'p sahifalar soni. */
export const GET_ALL_PAGE_SIZE = 500;
export const GET_ALL_MAX_PAGES = 200;
export const tooManyRecordsText = (n: number) =>
  `Ma’lumotlar juda ko‘p (${n.toLocaleString('ru-RU')} dan ortiq yozuv) — hammasini yuklab bo‘lmadi. Hisob noto‘g‘ri chiqmasligi uchun ko‘rsatilmadi; administratorga murojaat qiling`;

export function createHttp(baseUrl: string, onUnauthorized: () => void) {
  let refreshing: Promise<string | null> | null = null;
  const raw = (method: string, path: string, body: unknown, token: string | null, headers?: Record<string, string>) =>
    httpRequest(baseUrl, method, path, body, token, { headers });

  /** Avtosalon bloklangan / obunasi tugagan: tokenlar o'chadi, kirish sahifasi sababni ko'rsatadi. */
  function denyAccess(e: AppError): never {
    accessDeniedNotice.set(e.message);
    tokenStore.clear();
    onUnauthorized();
    throw e;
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
        if (isAccessDenied(e)) accessDeniedNotice.set(e.message);
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  }

  async function request(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<unknown> {
    const token = tokenStore.get()?.accessToken ?? null;
    try {
      return await raw(method, path, body, token, headers);
    } catch (e) {
      if (isAccessDenied(e) && token) denyAccess(e);
      if (!(e instanceof AppError) || e.status !== 401 || !token) throw e;
      const fresh = await refresh();
      if (!fresh) {
        tokenStore.clear();
        onUnauthorized();
        throw new AppError('Sessiya tugadi. Qaytadan kiring', 401);
      }
      return raw(method, path, body, fresh, headers);
    }
  }

  /**
   * Ro'yxatni to'liq yuklaydi (backend `MAX_PAGE_LIMIT` = 500). `GET_ALL_MAX_PAGES` dan oshsa jim kesmaymiz
   * (to'lovlar kesilsa qarz va kechikish noto'g'ri chiqadi) — aniq xato beramiz.
   */
  async function getAll(path: string, query: Record<string, string> = {}, limit = GET_ALL_PAGE_SIZE): Promise<Json[]> {
    const items: Json[] = [];
    for (let page = 1; ; page++) {
      if (page > GET_ALL_MAX_PAGES) throw new AppError(tooManyRecordsText(GET_ALL_MAX_PAGES * limit), 0, [], 'TOO_MANY_RECORDS');
      const params = new URLSearchParams({ ...query, page: String(page), limit: String(limit) });
      const data = await request('GET', `${path}?${params}`);
      const list = listOf(data);
      items.push(...list);
      const meta = mapOf(mapOf(data).meta);
      const totalPages = Number(meta.total_pages ?? meta.totalPages);
      if (list.length === 0) break;
      // Server sahifalar sonini yubormasa: to'liq sahifa kelgan bo'lsa davom etamiz (ma'lumot kesilib qolmasin).
      if (totalPages ? page >= totalPages : list.length < limit) break;
    }
    return items;
  }

  return {
    get: (path: string) => request('GET', path),
    getAll,
    post: (path: string, body: unknown = {}, headers?: Record<string, string>) => request('POST', path, body, headers),
    put: (path: string, body: unknown = {}) => request('PUT', path, body),
    patch: (path: string, body: unknown = {}) => request('PATCH', path, body),
    del: (path: string) => request('DELETE', path),
    public: (method: string, path: string, body?: unknown) => raw(method, path, body, null),
  };
}
