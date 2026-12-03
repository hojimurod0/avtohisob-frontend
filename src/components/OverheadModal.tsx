// Umumiy xarajat (ijara, reklama...) qo'shish oynasi.
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { errorText } from '../api/http';
import { OVERHEAD_CATEGORIES } from '../lib/costs';
import { today } from '../lib/dates';
import { cx } from '../lib/format';
import { Banner, Button, DateField, Modal, MoneyField, TextField, useDateErrors } from './ui';

export function OverheadModal({ onClose, onSave }: { onClose: () => void; onSave: (o: { date: string; category: string; amount: number; note: string }) => Promise<void> }) {
  const [category, setCategory] = useState(OVERHEAD_CATEGORIES[0]);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const err = touched && amount <= 0 ? 'Summani kiriting' : null;
  const dates = useDateErrors();
  return (
    <Modal
      title="Umumiy xarajat"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            icon={<Plus size={18} />}
            loading={busy}
            onClick={async () => {
              setTouched(true);
              if (amount <= 0 || busy || dates.first) return;
              setBusy(true);
              setError(null);
              try {
                await onSave({ date, category, amount, note: note.trim() });
              } catch (e) {
                setError(errorText(e));
                setBusy(false);
              }
            }}
          >
            Qo‘shish
          </Button>
        </>
      }
    >
      <div className="field">
        <label>Turi</label>
        <div className="preset-chips">
          {OVERHEAD_CATEGORIES.map((c) => (
            <button key={c} type="button" className={cx('chip', category === c && 'active')} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="form-row">
        <MoneyField label="Summa" required value={amount} onChange={setAmount} error={err} autoFocus />
        <DateField label="Sana" value={date} onChange={setDate} max={today()} onInvalid={dates.report('date')} />
      </div>
      <TextField label="Izoh" value={note} onChange={setNote} placeholder="Masalan: noyabr oyi ijarasi" maxLength={80} />
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}
