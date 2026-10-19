import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { cx, formatMoney, formatPhoneInput, initials, parseMoney, phoneDigits } from '../lib/format';
import { livePlate, NO_PLATE } from '../lib/plate';

export type Tone = 'ok' | 'warn' | 'bad' | 'muted' | 'accent';

export function Spinner({ size = 18 }: { size?: number }) {
  return <Loader2 size={size} className="spin" aria-hidden />;
}

export function Button({
  children,
  variant = 'primary',
  icon,
  loading,
  block,
  size,
  ...rest
}: {
  children?: ReactNode;
  variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'soft' | 'dark';
  icon?: ReactNode;
  loading?: boolean;
  block?: boolean;
  size?: 'sm' | 'lg';
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  return (
    <button {...rest} className={cx('btn', variant, block && 'block', size, rest.className)} disabled={rest.disabled || loading}>
      {loading ? <Spinner /> : icon}
      {children && <span>{children}</span>}
    </button>
  );
}

export function IconButton({ label, children, ...rest }: { label: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...rest} className={cx('icon-btn', rest.className)} aria-label={label} title={label}>
      {children}
    </button>
  );
}

export function Card({ children, className, onClick, as = 'div' }: { children: ReactNode; className?: string; onClick?: () => void; as?: 'div' | 'button' }) {
  if (as === 'button' || onClick)
    return (
      <button type="button" className={cx('card clickable', className)} onClick={onClick}>
        {children}
      </button>
    );
  return <div className={cx('card', className)}>{children}</div>;
}

export function Pill({ tone = 'muted', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('pill', tone)}>{children}</span>;
}

export function Banner({ tone = 'warn', icon, children, action }: { tone?: Tone; icon?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx('banner', tone)} role={tone === 'bad' ? 'alert' : undefined}>
      {icon}
      <div className="grow">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ icon, title, message, action }: { icon: ReactNode; title: string; message?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      {message && <p className="muted">{message}</p>}
      {action}
    </div>
  );
}

export function Avatar({ name, tone = 'accent' }: { name: string; tone?: Tone }) {
  return <div className={cx('avatar', tone)}>{initials(name)}</div>;
}

export function Progress({ value, tone = 'accent' }: { value: number; tone?: Tone }) {
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('progress-bar', tone)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, back }: { title: string; subtitle?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="row gap center-y">
        {back}
        <div className="grow min0">
          <h1>{title}</h1>
          {subtitle && <div className="subtitle">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="header-actions">{actions}</div>}
    </header>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="search">
      <Search size={18} aria-hidden />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && (
        <button type="button" className="search-clear" onClick={() => onChange('')} aria-label="Tozalash">
          <X size={16} />
        </button>
      )}
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; badge?: number; tone?: Tone }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((it) => (
        <button key={it.value} role="tab" aria-selected={value === it.value} className={cx('tab', value === it.value && 'active')} onClick={() => onChange(it.value)}>
          {it.label}
          {it.badge ? <span className={cx('tab-badge', it.tone ?? 'muted')}>{it.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string; icon?: ReactNode }[] }) {
  return (
    <div className="segmented">
      {items.map((it) => (
        <button type="button" key={it.value} className={cx(value === it.value && 'active')} onClick={() => onChange(it.value)} aria-pressed={value === it.value}>
          {it.icon}
          {it.label}
        </button>
      ))}
    </div>
  );
}

// ---------- Forma maydonlari ----------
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

export function TextField({ label, required, error, hint, value, onChange, ...rest }: { label: string; required?: boolean; error?: string | null; hint?: ReactNode; value: string; onChange: (v: string) => void } & InputProps) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error} {...rest} />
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
          value={value ? formatMoney(value) : ''}
          placeholder={placeholder}
          autoFocus={autoFocus}
          aria-invalid={!!error}
          onChange={(e) => onChange(Math.min(parseMoney(e.target.value), 99_999_999_999))}
        />
        <span className="suffix">so‘m</span>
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

export function DateField({ label, required, error, value, onChange, min, max, hint }: { label: string; required?: boolean; error?: string | null; value: string; onChange: (v: string) => void; min?: string; max?: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <Field label={label} required={required} error={error} hint={hint} htmlFor={id}>
      <input id={id} className="input" type="date" value={value} min={min} max={max} onChange={(e) => e.target.value && onChange(e.target.value)} />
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

// ---------- Modal (telefonda pastdan chiqadi, kompyuterda markazda) ----------
export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector<HTMLElement>('input, textarea, select')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={cx('modal', wide && 'wide')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton label="Yopish" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Kalit — qiymat qatori. */
export function KV({ k, v, tone, strong }: { k: ReactNode; v: ReactNode; tone?: Tone; strong?: boolean }) {
  return (
    <div className={cx('kv', strong && 'strong')}>
      <span className="k">{k}</span>
      <span className={cx('v', tone && `t-${tone}`)}>{v}</span>
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon, onClick }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; icon?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      <div className="stat-top">
        {icon && <span className={cx('stat-icon', tone)}>{icon}</span>}
        <span className="stat-label">{label}</span>
      </div>
      <div className={cx('stat-value', tone && `t-${tone}`)}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </>
  );
  return onClick ? (
    <button type="button" className="card stat clickable" onClick={onClick}>
      {body}
    </button>
  ) : (
    <div className="card stat">{body}</div>
  );
}

export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function Money({ v, unit = true, className }: { v: number; unit?: boolean; className?: string }) {
  return (
    <span className={cx('money-text', className)}>
      {formatMoney(v)}
      {unit && <small> so‘m</small>}
    </span>
  );
}
