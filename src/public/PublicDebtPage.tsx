// Mijozga ochiq qarz sahifasi (`/q/:token`): login'siz, faqat o'qish. Diler ilovasini yuklamaydi.
import { useEffect, useState } from 'react';
import { formatDate, formatDateTime, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { loadPublicSale, type PublicLoadResult } from './api';
import type { PublicInstallmentStatus } from './types';
import './public.css';

const STATUS_LABEL: Record<PublicInstallmentStatus, string> = {
  paid: 'To‘landi',
  partial: 'Qisman',
  overdue: 'Kechikdi',
  upcoming: 'Kutilmoqda',
};

const FAIL_TEXT = {
  not_found: { title: 'Havola topilmadi', text: 'Havola bekor qilingan yoki noto‘g‘ri. Avtosalondan yangi havola so‘rang.' },
  network: { title: 'Ma’lumotni olib bo‘lmadi', text: 'Internetni tekshirib, sahifani qayta yuklang.' },
  busy: { title: 'Juda ko‘p urinish', text: 'Bir daqiqadan so‘ng sahifani qayta yuklang.' },
} as const;

export default function PublicDebtPage({ token }: { token: string }) {
  const [state, setState] = useState<PublicLoadResult | null>(null);

  useEffect(() => {
    let alive = true;
    void loadPublicSale(token).then((r) => alive && setState(r));
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (state?.ok) document.title = `${state.data.dealershipName || 'Avtosalon'} — to‘lov jadvali`;
  }, [state]);

  if (!state)
    return (
      <div className="q-page q-center">
        <div className="q-spinner" aria-label="Yuklanmoqda" />
      </div>
    );

  if (!state.ok) {
    const f = FAIL_TEXT[state.reason];
    return (
      <div className="q-page q-center">
        <div className="q-card q-fail">
          <h1>{f.title}</h1>
          <p>{f.text}</p>
          {state.reason !== 'not_found' && (
            <button type="button" className="q-btn" onClick={() => location.reload()}>
              Qayta yuklash
            </button>
          )}
        </div>
      </div>
    );
  }

  const d = state.data;
  const closed = d.remaining <= 0;
  const progress = d.price > 0 ? Math.min(1, Math.max(0, d.paidTotal / d.price)) : 0;
  // Kechikkan bo'lsa server `next_due` — kechikkan oy; "keyingi" sifatida muddati hali kelmagan oyni ko'rsatamiz.
  const day = today();
  const upcoming = d.schedule.find((r) => r.left > 0 && r.dueDate >= day);
  const next = d.overdue ? (upcoming ? { date: upcoming.dueDate, amount: upcoming.left } : null) : d.nextDue;

  return (
    <div className="q-page">
      <header className="q-head">
        <span className="q-dealer">{d.dealershipName || 'Avtosalon'}</span>
        <h1>Hurmatli {d.buyerName}!</h1>
        <p>
          {d.car.model}
          {d.car.year ? `, ${d.car.year}-yil` : ''} · {formatDate(d.saleDate)}
        </p>
      </header>

      <section className={`q-card q-hero${d.overdue ? ' bad' : closed ? ' ok' : ''}`}>
        <div className="q-grid">
          <div>
            <span>Narxi</span>
            <b>{formatMoney(d.price)}</b>
          </div>
          <div>
            <span>To‘landi</span>
            <b className="t-ok">{formatMoney(d.paidTotal)}</b>
          </div>
          <div>
            <span>Qoldiq</span>
            <b className={closed ? 't-ok' : 't-warn'}>{formatMoney(d.remaining)}</b>
          </div>
        </div>
        <div className="q-progress" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${progress * 100}%` }} />
        </div>
        {d.overdue && (
          <p className="q-banner bad">
            <b>{formatMoney(d.overdue.amount)}</b> to‘lov {d.overdue.days} kun kechikdi
          </p>
        )}
        {closed && <p className="q-banner ok">Qarz to‘liq yopilgan. Rahmat!</p>}
        {!closed && next && (
          <p className="q-banner">
            Keyingi to‘lov: <b>{formatDate(next.date)}</b> — <b>{formatMoney(next.amount)}</b>
          </p>
        )}
      </section>

      {d.schedule.length > 0 && (
        <section className="q-card">
          <h2>To‘lov jadvali</h2>
          {d.downPayment > 0 && (
            <div className={`q-row${d.downPaymentLeft > 0 ? ' partial' : ''}`}>
              <span className="q-num">0</span>
              <span className="q-grow">
                Boshlang‘ich to‘lov
                {d.downPaymentLeft > 0 && <small> · qisman, qoldig‘i {formatMoney(d.downPaymentLeft)}</small>}
              </span>
              <b>{formatMoney(d.downPayment)}</b>
            </div>
          )}
          {d.schedule.map((r) => (
            <div key={r.number} className={`q-row ${r.status}`}>
              <span className="q-num">{r.number}</span>
              <span className="q-grow">
                {formatDate(r.dueDate)}
                {r.status === 'partial' && <small> · to‘landi {formatMoney(r.paid)}</small>}
              </span>
              <span className="q-r">
                <b>{formatMoney(r.status === 'paid' ? r.amount : r.left)}</b>
                <em className={`q-pill ${r.status}`}>{STATUS_LABEL[r.status]}</em>
              </span>
            </div>
          ))}
        </section>
      )}

      <footer className="q-foot">
        {d.updatedAt && <span>Yangilangan: {formatDateTime(d.updatedAt)}</span>}
        <span>Savollar bo‘lsa, avtosalonga murojaat qiling.</span>
      </footer>
    </div>
  );
}
