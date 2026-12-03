import { useEffect, useState, type FormEvent } from 'react';
import { CarFront, LineChart, ShieldCheck, Wallet } from 'lucide-react';
import { accessDeniedNotice, errorText, isRateLimited, waitText } from '../api/http';
import { LogoFull } from '../components/Logo';
import { Banner, Button, PhoneField } from '../components/ui';
import { isValidPhone } from '../lib/format';
import { useApp } from '../store/app';

export default function LoginPage() {
  const { login } = useApp();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  // Bloklangan / obunasi tugagan avtosalon sessiyasi yopilgan bo'lsa — sababini ko'rsatamiz.
  const [error, setError] = useState<string | null>(() => accessDeniedNotice.get());
  useEffect(() => accessDeniedNotice.clear(), []);
  const [touched, setTouched] = useState(false);
  // 429 (PIN bloki yoki so'rovlar chegarasi): server aytgan vaqtgacha "Kirish" tugmasi yopiq, qolgan vaqt ko'rinadi.
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!lockedUntil) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= lockedUntil) setLockedUntil(null);
    }, 1000);
    return () => clearInterval(t);
  }, [lockedUntil]);
  // Blok raqamga bog'liq: boshqa raqam kiritilsa tugma ochiladi.
  useEffect(() => setLockedUntil(null), [phone]);
  const lockLeft = lockedUntil ? Math.max(0, Math.ceil((lockedUntil - now) / 1000)) : 0;
  const pinLocked = lockedUntil !== null && error !== null && /bloklandi|xato urinish/i.test(error);

  const phoneErr = touched && !isValidPhone(phone) ? 'Telefon raqamini to‘liq kiriting' : null;
  const pinErr = touched && !/^\d{4}$/.test(pin) ? 'Parol 4 xonali raqam' : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!isValidPhone(phone) || !/^\d{4}$/.test(pin)) return;
    setBusy(true);
    setError(null);
    // Parallel so'rovlardan kechikib kelgan eski 403 xabari keyingi safar qayta chiqmasin.
    accessDeniedNotice.clear();
    try {
      await login(phone, pin);
    } catch (err) {
      setError(errorText(err));
      if (isRateLimited(err) && err.retryAfter > 0) {
        setNow(Date.now());
        setLockedUntil(Date.now() + err.retryAfter * 1000);
      }
      setPin('');
      // PIN tozalandi — server xabari ostida ortiqcha "4 xonali" xatosi chiqmasin.
      setTouched(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <LogoFull width={260} />
        </div>
        <h1>Avtosalon hisobi — bir joyda</h1>
        <p>Mashina ombori, naqd va nasiya sotuvlar, qarzdorlar va kassa. Telefondagi ilova bilan bir xil ma’lumot.</p>
        <ul>
          <li>
            <CarFront size={20} /> Ombor, tannarx va xarajatlar
          </li>
          <li>
            <Wallet size={20} /> Nasiya: oyma-oy jadval, kechikkanlar
          </li>
          <li>
            <LineChart size={20} /> Har bir mashinadan sof foyda
          </li>
          <li>
            <ShieldCheck size={20} /> Ma’lumotlar serverda xavfsiz saqlanadi
          </li>
        </ul>
      </section>

      <section className="login-form-wrap">
        <form className="login-form card" onSubmit={submit} noValidate>
          <div className="login-brand mobile-only">
            <LogoFull width={220} />
          </div>
          <h2>Tizimga kirish</h2>
          <p className="muted">Telefon raqamingiz va 4 xonali parolingizni kiriting</p>

          <PhoneField label="Telefon raqami" required value={phone} onChange={setPhone} error={phoneErr} />

          <div className={`field${pinErr ? ' has-error' : ''}`}>
            <label htmlFor="pin">
              Parol (PIN)<span className="req"> *</span>
            </label>
            <input
              id="pin"
              className="input pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              maxLength={4}
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
            {pinErr && <div className="field-error">{pinErr}</div>}
          </div>

          {error && <Banner tone="bad">{error}</Banner>}
          {pinLocked && (
            <p className="muted small">
              Xavfsizlik uchun bu raqamga kirish vaqtincha to‘xtatildi va salon egasiga xabar yuborildi. PIN esdan chiqqan bo‘lsa — xodimga salon egasi, egasiga administrator tiklab beradi.
            </p>
          )}

          <Button type="submit" block size="lg" loading={busy} disabled={lockLeft > 0}>
            {lockLeft > 0 ? `Kirish — ${waitText(lockLeft)}dan keyin` : 'Kirish'}
          </Button>
        </form>
      </section>
    </div>
  );
}
