import { describe, expect, it } from 'vitest';
import { checkUzDate } from '../components/formFields';

describe('sana maydoni tekshiruvi (B2)', () => {
  it('to‘g‘ri sana → ISO', () => {
    expect(checkUzDate('28.02.2026')).toEqual({ iso: '2026-02-28' });
    expect(checkUzDate('29.02.2028')).toEqual({ iso: '2028-02-29' });
  });
  it('mavjud bo‘lmagan sana → "Bunday sana yo‘q"', () => {
    expect(checkUzDate('31.02.2026')).toEqual({ error: 'Bunday sana yo‘q' });
    expect(checkUzDate('29.02.2026')).toEqual({ error: 'Bunday sana yo‘q' });
    expect(checkUzDate('10.13.2026')).toEqual({ error: 'Bunday sana yo‘q' });
  });
  it('chala yozilgan sana → to‘liq yozish so‘raladi', () => {
    expect(checkUzDate('12.03')).toHaveProperty('error');
  });
  it('bo‘sh → null', () => {
    expect(checkUzDate('')).toBeNull();
  });
  it('min/max oralig‘i', () => {
    expect(checkUzDate('01.01.2026', '2026-02-01')).toHaveProperty('error');
    expect(checkUzDate('01.03.2026', undefined, '2026-02-01')).toHaveProperty('error');
    expect(checkUzDate('15.02.2026', '2026-02-01', '2026-03-01')).toEqual({ iso: '2026-02-15' });
  });
});
