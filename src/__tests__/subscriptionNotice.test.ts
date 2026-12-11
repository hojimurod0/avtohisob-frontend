import { describe, expect, it } from 'vitest';
import { mapUser } from '../api/mappers';
import { formatPaidUntil, subscriptionNotice } from '../lib/subscription';
import type { AppUser } from '../api/types';

const owner = (daysLeft: number | null, paidUntil = '2026-12-15'): Pick<AppUser, 'role' | 'subscription'> => ({
  role: 'owner',
  subscription: daysLeft === null ? null : { paidUntil, daysLeft },
});

describe('obuna ogohlantirishi', () => {
  it('7 kun va kam qolsa — matn va sana', () => {
    const n = subscriptionNotice(owner(3))!;
    expect(n.text).toBe('Obuna 15.12.2026 kuni tugaydi (3 kun qoldi). Uzaytirish uchun administrator bilan bog‘laning.');
    expect(n.tone).toBe('warn');
    expect(subscriptionNotice(owner(7))?.tone).toBe('warn');
  });

  it('7 kundan ko‘p yoki muddatsiz — ko‘rinmaydi', () => {
    expect(subscriptionNotice(owner(8))).toBeNull();
    expect(subscriptionNotice(owner(null))).toBeNull();
    expect(subscriptionNotice({ role: 'owner' })).toBeNull();
    expect(subscriptionNotice(null)).toBeNull();
  });

  it('1 kun va kam — qizil; oxirgi kun — "bugun tugaydi"', () => {
    expect(subscriptionNotice(owner(1))?.tone).toBe('bad');
    const last = subscriptionNotice(owner(0))!;
    expect(last.tone).toBe('bad');
    expect(last.text).toContain('bugun tugaydi');
    expect(last.text).toContain('15.12.2026');
  });

  it('xodimga ko‘rsatilmaydi', () => {
    expect(subscriptionNotice({ role: 'staff', subscription: { paidUntil: '2026-12-15', daysLeft: 0 } })).toBeNull();
  });

  it('formatPaidUntil', () => {
    expect(formatPaidUntil('2026-01-05')).toBe('05.01.2026');
  });
});

describe('mapUser: subscription', () => {
  const base = { id: 'u1', name: 'A', phone: '+998901112233', role: 'owner', dealership_name: 'S' };
  it('login/me javobidan', () => {
    expect(mapUser({ ...base, subscription: { paid_until: '2026-12-15', days_left: 3 } }).subscription).toEqual({ paidUntil: '2026-12-15', daysLeft: 3 });
  });
  it('null — muddatsiz; yo‘q — noma’lum', () => {
    expect(mapUser({ ...base, subscription: null }).subscription).toBeNull();
    expect(mapUser(base).subscription).toBeUndefined();
    expect(mapUser({ ...base, subscription: { paid_until: 'x', days_left: 1 } }).subscription).toBeUndefined();
  });
});
