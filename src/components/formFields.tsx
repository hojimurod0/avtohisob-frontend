// Forma maydonlari: matn, summa, son, telefon, sana va davlat raqami.
import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';
import { cx, formatNumber, formatPhoneInput, parseMoney, phoneDigits } from '../lib/format';
import { livePlate, NO_PLATE } from '../lib/plate';

export function Field({ label, required, error, hint, children, htmlFor }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className={cx('field', error && 'has-error')}>
      <label htmlFor={htmlFor}>
        {label}
        {required && <span className="req"> *</span>}
      </label>
      {children}
      {error ? <div className="field-error">{error}</div> : hint ? <div className="field-hint">{hint}</div> : null}
    </div>
  );
}

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>;

export function TextField({ label, required, error, hint, value, onChange, className, ...rest }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; value: string; onChange: (v: string) => void } & InputProps) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input id={id} className={className ? `input ${className}` : 'input'} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} {...rest} />
    </Field>
  );
}

export function MoneyField({ label, required, error, hint, value, onChange, autoFocus, placeholder = '0' }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; value: number; onChange: (v: number) => void; autoFocus?: boolean; placeholder?: string }) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <div className="input-wrap">
        <input
          id={id}
          className="input money"
          inputMode="numeric"
          autoComplete="off"
          value={value ? formatNumber(value) : ''}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          onChange={(e) => onChange(Math.min(parseMoney(e.target.value), 99_999_999_999))}
        />
        <span className="suffix">$</span>
      </div>
    </Field>
  );
}

export function NumberField({ label, required, error, hint, value, onChange, max = 999, placeholder }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; value: number; onChange: (v: number) => void; max?: number; placeholder?: string }) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input
        id={id}
        className="input"
        inputMode="numeric"
        value={value ? String(value) : ''}
        placeholder={placeholder}
        aria-invalid={!!error}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, '').slice(0, String(max).length));
          onChange(Math.min(n || 0, max));
        }}
      />
    </Field>
  );
}

export function PhoneField({ label, required, error, value, onChange, hint }: { label: string; required?: boolean; error?: string | null; value: string; onChange: (v: string) => void; hint?: ReactNode }) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <div className="input-wrap">
        <span className="prefix">+998</span>
        <input
          id={id}
          className="input with-prefix"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="90 123 45 67"
          value={formatPhoneInput(value)}
          aria-invalid={!!error}
          onChange={(e) => onChange(phoneDigits(e.target.value))}
        />
      </div>
    </Field>
  );
}

/** "2026-11-06" → "06.11.2026" */
const isoToUz = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

/** Yozilayotgan matnni "kk.oo.yyyy" ko'rinishiga keltiradi. */
function maskUzDate(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}.${d.slice(2)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 4)}.${d.slice(4)}`;
}

/** "06.11.2026" → "2026-11-06" (haqiqiy sana bo'lmasa — null). */
function uzToIso(text: string): string | null {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
  if (!m) return null;
  const [, dd, mm, yyyy] = m;
  const dt = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (dt.getFullYear() !== Number(yyyy) || dt.getMonth() !== Number(mm) - 1 || dt.getDate() !== Number(dd)) return null;
  return `${yyyy}-${mm}-${dd}`;
}

/** Sana maydonidagi matnni tekshiradi: to'g'ri bo'lsa ISO sana, bo'lmasa xato matni. Bo'sh matn — `null`. */
export function checkUzDate(text: string, min?: string, max?: string): { iso: string } | { error: string } | null {
  if (!text) return null;
  if (text.length < 10) return { error: 'Sanani to‘liq yozing: kk.oo.yyyy' };
  const iso = uzToIso(text);
  if (!iso) return { error: 'Bunday sana yo‘q' };
  if (min && iso < min) return { error: `Sana ${isoToUz(min)} dan oldin bo‘lmasin` };
  if (max && iso > max) return { error: `Sana ${isoToUz(max)} dan keyin bo‘lmasin` };
  return { iso };
}

/**
 * Formadagi sana maydonlarining xatolarini yig'adi: maydonda noto'g'ri sana yozilgan bo'lsa,
 * forma eski qiymat bilan saqlanib ketmasin. `report('saleDate')` → DateField'ning `onInvalid`iga beriladi.
 */
export function useDateErrors() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cache = useRef(new Map<string, (msg: string | null) => void>());
  const report = (key: string) => {
    let fn = cache.current.get(key);
    if (!fn) {
      fn = (msg) =>
        setErrors((prev) => {
          if ((prev[key] ?? null) === msg) return prev;
          const next = { ...prev };
          if (msg) next[key] = msg;
          else delete next[key];
          return next;
        });
      cache.current.set(key, fn);
    }
    return fn;
  };
  const first = Object.values(errors)[0] ?? null;
  return { errors, first, report };
}

/**
 * Sana: o'zbekcha "06.11.2026" ko'rinishida yoziladi, yonidagi tugma kalendarni ochadi. Qiymat — "YYYY-MM-DD".
 * Noto'g'ri sana yozilsa, matn o'chirilmaydi va ostida xato chiqadi; forma bilishi uchun `onInvalid` chaqiriladi.
 */
export function DateField({ label, required, error, value, onChange, min, max, hint, onInvalid }: { label: string; required?: boolean; error?: string | null; value: string; onChange: (v: string) => void; min?: string; max?: string; hint?: ReactNode; onInvalid?: (msg: string | null) => void }) {
  const id = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(isoToUz(value));
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    setText(isoToUz(value));
    setBad(null);
  }, [value]);
  const reportRef = useRef(onInvalid);
  reportRef.current = onInvalid;
  // Forma uchun: matn hali tugallanmagan yoki noto'g'ri bo'lsa ham xabar beramiz (ekranda esa faqat chiqqanda/to'liq yozilganda).
  const checked = checkUzDate(text, min, max);
  // Matn qiymatga teng bo'lsa — eskirgan qiymat yo'q, oraliq tekshiruvini forma o'zi qiladi.
  const textErr = text !== isoToUz(value) && checked && 'error' in checked ? checked.error : null;
  useEffect(() => reportRef.current?.(textErr), [textErr]);
  useEffect(() => () => reportRef.current?.(null), []);

  function apply(next: string, final: boolean) {
    const r = checkUzDate(next, min, max);
    if (!r) {
      // Bo'sh qoldirilsa — oldingi qiymat qaytadi (sana majburiy maydon).
      if (final) setText(isoToUz(value));
      setBad(null);
    } else if ('iso' in r) {
      setBad(null);
      if (r.iso !== value) onChange(r.iso);
    } else if (final || next.length === 10) {
      setBad(r.error);
    } else {
      setBad(null);
    }
  }

  function accept(iso: string) {
    setText(isoToUz(iso));
    apply(isoToUz(iso), true);
  }

  function openPicker() {
    const el = picker.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') el.showPicker();
      else el.click();
    } catch {
      el.focus();
    }
  }

  return (
    <Field label={label} required={required} error={error ?? bad} hint={hint} htmlFor={id}>
      <div className="date-field">
        <input
          id={id}
          className="input"
          inputMode="numeric"
          autoComplete="off"
          placeholder="kk.oo.yyyy"
          value={text}
          aria-invalid={!!(error ?? bad)}
          onChange={(e) => {
            const next = maskUzDate(e.target.value);
            setText(next);
            apply(next, false);
          }}
          onBlur={() => apply(text, true)}
        />
        <button type="button" className="date-btn" onClick={openPicker} aria-label="Kalendardan tanlash" title="Kalendardan tanlash">
          <CalendarDays size={18} />
        </button>
        <input
          ref={picker}
          className="date-native"
          type="date"
          tabIndex={-1}
          aria-hidden
          value={value}
          min={min}
          max={max}
          onChange={(e) => e.target.value && accept(e.target.value)}
        />
      </div>
    </Field>
  );
}

/** Davlat raqami: "01 A 123 BC" maskasi, "Raqamsiz" tugmasi. */
export function PlateField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  const id = useId();
  const none = value === 'Raqamsiz' || value.toUpperCase() === NO_PLATE;
  return (
    <Field label="Davlat raqami" required error={error} htmlFor={id} hint="Yangi mashina hali davlat raqami olmagan bo‘lsa — “Raqamsiz”">
      <div className="plate-row">
        <div className={cx('plate', none && 'disabled')}>
          <span className="plate-flag" aria-hidden>
            <i />
            UZ
          </span>
          <input
            id={id}
            value={none ? '' : value}
            disabled={none}
            placeholder="01 A 123 BC"
            autoComplete="off"
            aria-invalid={!!error}
            onChange={(e) => onChange(livePlate(e.target.value))}
          />
        </div>
        <button type="button" className={cx('chip', none && 'active')} onClick={() => onChange(none ? '' : 'Raqamsiz')} aria-pressed={none}>
          Raqamsiz
        </button>
      </div>
    </Field>
  );
}

