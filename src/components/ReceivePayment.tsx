import { useMemo, useRef, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, Landmark, MessageSquare, Send } from 'lucide-react';
import { errorText, newIdempotencyKey } from '../api/http';
import type { PaymentMethod, Sale } from '../api/types';
import { formatDate, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { previewPaymentDistribution, type SaleSummary } from '../lib/installment';
import { accountantPaymentText, paymentReceiptSms } from '../lib/texts';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { ShareModal } from './ShareModal';
import { Banner, Button, DateField, Field, KV, Modal, MoneyField, Segmented, TextField, useDateErrors } from './ui';

export function ReceivePayment({ sale, summary, onClose }: { sale: Sale; summary: SaleSummary; onClose: () => void }) {
  const { repo, reload, carById, settings } = useApp();
  const { toast } = useUi();
  const suggested = summary.isOverdue ? Math.min(summary.overdueAmount, summary.remaining) : Math.min(summary.next?.left ?? summary.remaining, summary.remaining);
  const [amount, setAmount] = useState(suggested);
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ receipt: string; amount: number; remaining: number } | null>(null);
  const [share, setShare] = useState<'buyer' | 'accountant' | null>(null);
  const car = carById(sale.carId);
  // Oyna ochiq turganda bir xil kalit: "Server javob bermadi" dan keyin qayta bosilsa server ikkinchi to'lov yozmaydi.
  const idempotencyKey = useRef(newIdempotencyKey()).current;

  const distribution = useMemo(() => previewPaymentDistribution(sale, summary, Math.min(amount, summary.remaining)), [sale, summary, amount]);
  const amountErr = amount <= 0 ? 'To‘lov summasini kiriting' : amount > summary.remaining ? `Summa qarzdan ko‘p. Qoldiq: ${formatMoney(summary.remaining)}` : null;
  const dateErr = date < sale.saleDate ? 'To‘lov sanasi sotuv sanasidan oldin bo‘lmaydi' : date > today() ? 'To‘lov sanasi kelajakda bo‘lishi mumkin emas' : null;

  const dates = useDateErrors();

  async function submit() {
    if (amountErr || dateErr || dates.first) return setError(amountErr ?? dateErr ?? dates.first);
    setBusy(true);
    setError(null);
    try {
      const r = await repo.addPayment({ saleId: sale.id, amount, date, method, note, idempotencyKey });
      await reload();
      setDone({ receipt: r.receiptNumber, amount, remaining: summary.remaining - amount });
      toast('To‘lov qabul qilindi');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    if (share === 'buyer')
      return <ShareModal title="Xaridorga kvitansiya" text={paymentReceiptSms(sale, done.amount, done.receipt, done.remaining, car)} phone={sale.buyerPhone} phoneLabel="Xaridor" onClose={() => setShare(null)} />;
    if (share === 'accountant')
      return (
        <ShareModal
          title="Hisobchiga yuborish"
          text={accountantPaymentText(sale, { amount: done.amount, date, method, receiptNumber: done.receipt }, done.remaining, car)}
          phone={settings?.accountantPhone}
          phoneLabel="Hisobchi"
          onClose={() => setShare(null)}
        />
      );
    return (
      <Modal title="To‘lov qabul qilindi" onClose={onClose} footer={<Button onClick={onClose}>Tayyor</Button>}>
        <div className="receipt">
          <CheckCircle2 size={40} className="t-ok" />
          <strong>{formatMoney(done.amount)}</strong>
          <span className="muted">{sale.buyerName}</span>
          <div className="kv-list">
            {done.receipt && <KV k="Kvitansiya" v={done.receipt} />}
            <KV k="Sana" v={formatDate(date)} />
            <KV k="Usul" v={method === 'cash' ? 'Naqd' : method === 'card' ? 'Karta' : 'O‘tkazma'} />
            <KV strong k="Qoldiq qarz" v={`${formatMoney(Math.max(0, done.remaining))}`} tone={done.remaining <= 0 ? 'ok' : 'warn'} />
          </div>
          {done.remaining <= 0 && <Banner tone="ok">Qarz to‘liq yopildi!</Banner>}
        </div>
        <div className="row gap wrap">
          <Button variant="soft" icon={<MessageSquare size={16} />} onClick={() => setShare('buyer')}>
            Xaridorga SMS
          </Button>
          <Button variant="soft" icon={<Send size={16} />} onClick={() => setShare('accountant')}>
            Hisobchiga yuborish
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="To‘lovni qabul qilish"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button loading={busy} onClick={() => void submit()} icon={<CheckCircle2 size={18} />}>
            Qabul qilish
          </Button>
        </>
      }
    >
      <div className="pay-head">
        <span className="muted small">{sale.buyerName}</span>
        <div className="row between">
          <span>Qoldiq qarz</span>
          <b>{formatMoney(summary.remaining)}</b>
        </div>
        {summary.isOverdue && (
          <div className="row between t-bad">
            <span>Kechikkan</span>
            <b>{formatMoney(summary.overdueAmount)}</b>
          </div>
        )}
      </div>
      <MoneyField label="Summa" required value={amount} onChange={setAmount} error={amount ? amountErr : null} autoFocus />
      <div className="chips">
        {summary.isOverdue && (
          <button type="button" className="chip" onClick={() => setAmount(Math.min(summary.overdueAmount, summary.remaining))}>
            Kechikkan: {formatMoney(summary.overdueAmount)}
          </button>
        )}
        {summary.next && (
          <button type="button" className="chip" onClick={() => setAmount(Math.min(summary.next!.left, summary.remaining))}>
            {summary.next.number}-oy: {formatMoney(summary.next.left)}
          </button>
        )}
        <button type="button" className="chip" onClick={() => setAmount(summary.remaining)}>
          Hammasi: {formatMoney(summary.remaining)}
        </button>
      </div>
      {distribution.length > 0 && !amountErr && (
        <div className="distribution">
          <span className="muted small">Pul shunday taqsimlanadi:</span>
          {distribution.map((d, i) => (
            <div key={i} className={`dist-row${d.isOverdue ? ' t-bad' : ''}`}>
              <span>
                {d.label}
                {!d.isFullyCovered && <small className="muted"> (qisman)</small>}
              </span>
              <b>{formatMoney(d.amount)}</b>
            </div>
          ))}
        </div>
      )}
      <Field label="To‘lov usuli">
        <Segmented
          value={method}
          onChange={setMethod}
          items={[
            { value: 'cash', label: 'Naqd', icon: <Banknote size={16} /> },
            { value: 'card', label: 'Karta', icon: <CreditCard size={16} /> },
            { value: 'transfer', label: 'O‘tkazma', icon: <Landmark size={16} /> },
          ]}
        />
      </Field>
      <div className="form-row">
        <DateField label="Sana" value={date} onChange={setDate} min={sale.saleDate} max={today()} error={dateErr} onInvalid={dates.report('date')} />
        <TextField label="Izoh" value={note} onChange={setNote} placeholder="Ixtiyoriy" />
      </div>
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}
