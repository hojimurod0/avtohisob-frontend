import { useState, type FormEvent } from 'react';
import { CarFront, LineChart, ShieldCheck, Wallet } from 'lucide-react';
import { IS_MOCK } from '../api';
import { errorText } from '../api/http';
import { Banner, Button, PhoneField } from '../components/ui';
import { isValidPhone } from '../lib/format';
import { useApp } from '../store/app';

export default function LoginPage() {
  const { login } = useApp();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);

  const phoneErr = touched && !isValidPhone(phone) ? 'Telefon raqamini to‘liq kiriting' : null;
  const pinErr = touched && !/^\d{4}$/.test(pin) ? 'Parol 4 xonali raqam' : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!isValidPhone(phone) || !/^\d{4}$/.test(pin)) return;
    setBusy(true);
    setError(null);
    try {
      await login(phone, pin);
    } catch (err) {
      setError(errorText(err));
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <div className="login-brand">
          <img src="/logo.png" alt="" />
          <strong>AvtoDiler</strong>
        </div>
        <h1>Avtosalon hisobi — bir joyda</h1>
        <p>Mashina ombori, naqd va nasiya sotuvlar, qarzdorlar va kassa. Telefondagi ilova bilan bir xil ma’lumot.</p>
        <ul>
          <li>
            <CarFront size={20} /> Ombordagi mashinalar va xarajatlar
          </li>
          <li>
            <Wallet size={20} /> Nasiya: oyma-oy jadval, kechikkanlar
          </li>
          <li>
            <LineChart size={20} /> Kassa, ko‘chadagi pul va foyda
          </li>
          <li>
            <ShieldCheck size={20} /> Ma’lumotlar serverda xavfsiz saqlanadi
          </li>
        </ul>
      </section>

      <section className="login-form-wrap">
        <form className="login-form card" onSubmit={submit} noValidate>
          <div className="login-brand mobile-only">
            <img src="/logo.png" alt="" />
            <strong>AvtoDiler</strong>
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

          <Button type="submit" block size="lg" loading={busy}>
            Kirish
          </Button>
          {IS_MOCK && <p className="muted small center">Sinov rejimi: istalgan raqam va 4 xonali PIN bilan kiriladi</p>}
        </form>
      </section>
    </div>
  );
}
