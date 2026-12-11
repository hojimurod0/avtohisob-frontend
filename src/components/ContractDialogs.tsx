// Shartnoma sahifasi oynalari: to'lovni bekor qilish va sotuvni bekor qilish.
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { errorText } from '../api/http';
import type { Payment } from '../api/types';
import { formatDate } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { keptOf, refundError } from '../lib/saleCancel';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { Banner, Button, Modal, MoneyField, TextField } from './ui';

export function VoidDialog({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();
  const [reason, setReason] = useState('Xato kiritildi');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (reason.trim().length < 3) return toast('Sababini yozing (kamida 3 ta belgi)', true);
    setBusy(true);
    try {
      await repo.voidPayment(payment.id, reason.trim());
      await reload();
      toast('To‘lov bekor qilindi');
      onClose();
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="To‘lovni bekor qilish"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Yo‘q
          </Button>
          <Button variant="danger" loading={busy} onClick={() => void submit()}>
            Bekor qilish
          </Button>
        </>
      }
    >
      <p>
        <b>{formatMoney(payment.amount)}</b> ({formatDate(payment.date)}) to‘lovi bekor qilinadi. Kassa tarixida “bekor qilingan” bo‘lib qoladi.
      </p>
      <div className="chips">
        {['Xato kiritildi', 'Ikki marta yozildi', 'Summa noto‘g‘ri'].map((r) => (
          <button type="button" key={r} className={`chip${reason === r ? ' active' : ''}`} onClick={() => setReason(r)}>
            {r}
          </button>
        ))}
      </div>
      <TextField label="Sababi" required value={reason} onChange={setReason} placeholder="Masalan: xato kiritildi" />
    </Modal>
  );
}

/**
 * M-1: bekor qilish — to'lovlar tarixda qoladi; "Mijozga qaytarilgan summa" (standart — hammasi, 0 … to'langan)
 * bekor qilingan kuni kassadan chiqim, qolgani ushlab qolingan daromad. Avvalgi sotuv — tuzatish (O-1).
 */
export function CancelSaleDialog({ saleId, buyer, paid, legacy = false, onClose }: { saleId: string; buyer: string; paid: number; legacy?: boolean; onClose: () => void }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(paid);
  const [busy, setBusy] = useState(false);
  const err = legacy ? null : refundError(paid, refund);
  const submit = async () => {
    if (reason.trim().length < 3) return toast('Sababini yozing (kamida 3 ta belgi)', true);
    if (err) return toast(err, true);
    setBusy(true);
    try {
      await repo.cancelSale(saleId, reason.trim(), legacy ? undefined : refund);
      await reload();
      toast(legacy ? 'Avvalgi sotuv bekor qilindi' : 'Sotuv bekor qilindi, mashina omborga qaytdi');
      onClose();
    } catch (e) {
      toast(errorText(e), true);
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Sotuvni bekor qilish"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Yo‘q
          </Button>
          <Button variant="danger" loading={busy} disabled={!!err} onClick={() => void submit()}>
            Sotuvni bekor qilish
          </Button>
        </>
      }
    >
      {legacy ? (
        <Banner tone="bad" icon={<AlertTriangle size={18} />}>
          {buyer} bilan avvalgi (tarixdan kiritilgan) sotuv bekor qilinadi: to‘lovlari kassadan chiqadi, mashina ombordan ham olib tashlanadi. To‘g‘ri ma’lumot bilan qayta kiritishingiz mumkin.
        </Banner>
      ) : (
        <>
          <Banner tone="bad" icon={<AlertTriangle size={18} />}>
            {buyer} bilan shartnoma bekor qilinadi va mashina omborga qaytadi. To‘lovlar tarixda qoladi; qaytarilgan summa bugun kassadan chiqim bo‘ladi.
          </Banner>
          <MoneyField
            label="Mijozga qaytarilgan summa"
            required
            value={refund}
            onChange={setRefund}
            error={err}
            hint={
              <>
                To‘langan: <b>{formatMoney(paid)}</b> · ushlab qolinadi: <b>{formatMoney(keptOf(paid, refund))}</b>
              </>
            }
          />
        </>
      )}
      <TextField label="Sababi" required value={reason} onChange={setReason} placeholder="Masalan: mijoz qaytardi" />
    </Modal>
  );
}
