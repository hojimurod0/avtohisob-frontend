import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError, GET_ALL_MAX_PAGES, createHttp, httpRequest, newIdempotencyKey } from '../api/http';

const BASE = 'http://localhost:4000/api/v1';

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });
}

afterEach(() => vi.unstubAllGlobals());

describe('429 (W-1, S-1)', () => {
  it('PIN bloki: server matni, retryAfter, POST qayta yuborilmaydi', async () => {
    const fetch = vi.fn().mockResolvedValue(
      reply(
        429,
        { success: false, message: 'Juda koʻp xato urinishlar. Telefon raqami 1 soatga bloklandi', error: { code: 'TOO_MANY_ATTEMPTS', retry_after: 3600 } },
        { 'Retry-After': '3600' },
      ),
    );
    vi.stubGlobal('fetch', fetch);
    const e = await httpRequest(BASE, 'POST', '/auth/login', { phone: '1', password: '1' }, null).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).message).toContain('1 soatga bloklandi');
    expect((e as AppError).retryAfter).toBe(3600);
    expect((e as AppError).code).toBe('TOO_MANY_ATTEMPTS');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('umumiy throttle: inglizcha xabar o‘rniga o‘zbekcha, uzoq kutishda GET qayta urinmaydi', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(429, { success: false, message: 'ThrottlerException: Too Many Requests', error: { code: 'THROTTLEREXCEPTION' } }, { 'Retry-After': '45' }));
    vi.stubGlobal('fetch', fetch);
    const e = (await httpRequest(BASE, 'GET', '/cars', undefined, 't').catch((x: unknown) => x)) as AppError;
    expect(e.message).toBe('So‘rovlar juda ko‘p. 45 soniyadan keyin qayta urinib ko‘ring');
    expect(e.retryAfter).toBe(45);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('qisqa Retry-After da GET kutib qayta yuboriladi', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply(429, { success: false, message: 'x' }, { 'Retry-After': '1' }))
      .mockResolvedValueOnce(reply(200, { success: true, data: [{ id: 1 }] }));
    vi.stubGlobal('fetch', fetch);
    await expect(httpRequest(BASE, 'GET', '/cars', undefined, 't')).resolves.toEqual([{ id: 1 }]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe('getAll (W-1)', () => {
  it('limit=500 bilan so‘raydi', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(200, { success: true, data: [{ id: 1 }], meta: { total_pages: 1 } }));
    vi.stubGlobal('fetch', fetch);
    await createHttp(BASE, () => undefined).getAll('/payments');
    expect(String(fetch.mock.calls[0][0])).toContain('limit=500');
  });

  it('sahifalar chegarasidan oshsa jim kesmaydi — TOO_MANY_RECORDS', async () => {
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(reply(200, { success: true, data: [{ id: 1 }] })));
    vi.stubGlobal('fetch', fetch);
    const e = (await createHttp(BASE, () => undefined)
      .getAll('/payments', {}, 1)
      .catch((x: unknown) => x)) as AppError;
    expect(e.code).toBe('TOO_MANY_RECORDS');
    expect(fetch).toHaveBeenCalledTimes(GET_ALL_MAX_PAGES);
  });
});

describe('Idempotency-Key (W-3)', () => {
  it('post sarlavhani yuboradi', async () => {
    const fetch = vi.fn().mockResolvedValue(reply(201, { success: true, data: { payment: { receipt_number: 'R-1' } } }));
    vi.stubGlobal('fetch', fetch);
    const key = newIdempotencyKey();
    await createHttp(BASE, () => undefined).post('/sales/s1/payments', { amount: 10 }, { 'Idempotency-Key': key });
    const init = fetch.mock.calls[0][1] as RequestInit;
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(key);
    expect(key.length).toBeGreaterThanOrEqual(32);
    expect(newIdempotencyKey()).not.toBe(key);
  });
});
