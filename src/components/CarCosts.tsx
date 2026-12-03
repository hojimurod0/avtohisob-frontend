// Mashina tannarxi: olingan narx + xarajatlar, va shu asosda foyda.
import { useEffect, useState } from 'react';
import { Coins, Pencil, Plus, Receipt, ShoppingCart, Trash2, Wrench } from 'lucide-react';
import type { Car, Expense, Sale } from '../api/types';
import { errorText } from '../api/http';
import { EXPENSE_PRESETS, isPurchase, PURCHASE_TITLE } from '../lib/costs';
import { formatDate, today } from '../lib/dates';
import { cx, formatMoney } from '../lib/format';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { Banner, Button, Card, DateField, IconButton, Modal, MoneyField, Spinner, TextField, useDateErrors } from './ui';

/** Olingan narxni almashtirish: eski "olingan narx" yozuvlari o'chiriladi, yangisi qo'shiladi. */
export async function setPurchasePrice(repo: ReturnType<typeof useApp>['repo'], carId: string, current: Expense[], amount: number, date = today()) {
  for (const e of current.filter(isPurchase)) await repo.deleteExpense(e.id);
  if (amount > 0) await repo.addExpense(carId, { date, title: PURCHASE_TITLE, amount });
}

export function CarCosts({ car, sale }: { car: Car; sale?: Sale }) {
  const { repo, expensesOf, loadExpenses, costOf, reload, isOwner } = useApp();
  const { toast, confirm } = useUi();
  const list = expensesOf(car.id);
  const cost = costOf(car);
  const [adding, setAdding] = useState(false);
  const [editPurchase, setEditPurchase] = useState(false);

  useEffect(() => {
    void loadExpenses([car.id], true);
  }, [car.id, loadExpenses]);

  const refresh = async () => {
    await loadExpenses([car.id], true);
    void reload();
  };

  const extras = (list ?? []).filter((e) => !isPurchase(e)).sort((a, b) => b.date.localeCompare(a.date));
  const price = sale?.price ?? car.price;
  const profit = cost.known && price > 0 ? price - cost.total : null;
  // v3: xodim ham olingan narx, tannarx va foydani ko'radi. Xarajatni o'chirish faqat egasiga (server 403) —
  // olingan narxni almashtirish eski yozuvni o'chiradi, shuning uchun xodim uni faqat hali kiritilmagan bo'lsa qo'yadi.
  const canEditPurchase = isOwner || (!!list && !list.some(isPurchase));

  async function remove(e: Expense) {
    if (!(await confirm({ title: 'Xarajatni o‘chirish', message: `${e.title} — ${formatMoney(e.amount)}`, confirmLabel: 'O‘chirish', danger: true }))) return;
    try {
      await repo.deleteExpense(e.id);
      toast('Xarajat o‘chirildi');
      await refresh();
    } catch (err) {
      toast(errorText(err), true);
    }
  }

  return (
    <Card className="cost-card">
      <div className="card-head">
        <h3 className="section-title row gap-s">
          <Coins size={18} className="t-accent" /> Tannarx va foyda
        </h3>
        {!list && <Spinner />}
      </div>

      <div className="exp-row">
        <span className="list-icon accent">
          <ShoppingCart size={17} />
        </span>
        <div className="grow min0">
          <b>Olingan narxi</b>
          <span className="muted small">{car.sellerName ? `${car.sellerName}dan` : 'Mashina necha pulga olingani'}</span>
        </div>
        {cost.purchase > 0 ? <b className="amt">{formatMoney(cost.purchase)}</b> : <span className="muted small">Kiritilmagan</span>}
        {canEditPurchase && (
          <IconButton label="Olingan narxini o‘zgartirish" onClick={() => setEditPurchase(true)}>
            <Pencil size={16} />
          </IconButton>
        )}
      </div>

      {extras.map((e) => (
        <div className="exp-row" key={e.id}>
          <span className="list-icon warn">
            <Wrench size={16} />
          </span>
          <div className="grow min0">
            <b className="ellipsis">{e.title}</b>
            <span className="muted small">{formatDate(e.date)}</span>
          </div>
          <b className="amt">{formatMoney(e.amount)}</b>
          {isOwner && (
            <IconButton label="O‘chirish" onClick={() => void remove(e)}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
      ))}

      <Button variant="soft" block icon={<Plus size={16} />} onClick={() => setAdding(true)}>
        Xarajat qo‘shish
      </Button>

      {/* Tartib: Olingan narxi → Xarajatlar → Sotilgan narxi → Foyda */}
      {cost.known ? (
        <div className="calc">
          <div className="calc-row">
            <span>Olingan narxi</span>
            <b>{formatMoney(cost.purchase)}</b>
          </div>
          <div className="calc-row">
            <span>Qilingan xarajatlar</span>
            <b className="t-warn">{formatMoney(cost.extra)}</b>
          </div>
          {price > 0 && (
            <div className="calc-row">
              <span>{sale ? 'Sotilgan narxi' : 'Sotish narxi'}</span>
              <b>{formatMoney(price)}</b>
            </div>
          )}
          {profit !== null ? (
            <div className={profit < 0 ? 'calc-row total neg' : 'calc-row total'}>
              <span>
                {profit < 0 ? 'Zarar' : sale ? 'Foyda' : 'Kutilgan foyda'}
                <small
                  className="muted"
                  style={{ display: 'block', fontWeight: 500 }}
                  title={isOwner ? 'Ijara, xodimlar oyligi kabi umumiy xarajatlar “Foyda va xarajat” sahifasida ayriladi' : 'Ijara, xodimlar oyligi kabi umumiy xarajatlar hisobga olinmagan'}
                >
                  umumiy xarajatlarsiz
                </small>
              </span>
              <b>{formatMoney(profit)}</b>
            </div>
          ) : (
            <div className="calc-row total muted-total">
              <span>Jami ketgan pul</span>
              <b>{formatMoney(cost.total)}</b>
            </div>
          )}
        </div>
      ) : (
        <Banner tone="muted" icon={<Receipt size={18} />}>
          Olingan narxini kiriting — foyda avtomatik hisoblanadi.
        </Banner>
      )}

      {adding && (
        <ExpenseModal
          onClose={() => setAdding(false)}
          onSave={async (e) => {
            await repo.addExpense(car.id, e);
            toast('Xarajat qo‘shildi');
            setAdding(false);
            await refresh();
          }}
        />
      )}
      {editPurchase && canEditPurchase && (
        <PurchaseModal
          value={cost.purchase}
          onClose={() => setEditPurchase(false)}
          onSave={async (amount) => {
            await setPurchasePrice(repo, car.id, list ?? [], amount, car.createdAt);
            toast('Olingan narxi saqlandi');
            setEditPurchase(false);
            await refresh();
          }}
        />
      )}
    </Card>
  );
}

function ExpenseModal({ onClose, onSave }: { onClose: () => void; onSave: (e: { date: string; title: string; amount: number }) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleErr = touched && !title.trim() ? 'Nima uchun xarajat qilinganini yozing' : null;
  const amountErr = touched && amount <= 0 ? 'Summani kiriting' : null;
  const dates = useDateErrors();

  async function save() {
    setTouched(true);
    if (!title.trim() || amount <= 0 || dates.first) return;
    setBusy(true);
    setError(null);
    try {
      await onSave({ date, title: title.trim(), amount });
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Mashinaga xarajat"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button icon={<Plus size={18} />} loading={busy} onClick={() => void save()}>
            Qo‘shish
          </Button>
        </>
      }
    >
      <div className="preset-chips">
        {EXPENSE_PRESETS.map((p) => (
          <button key={p} type="button" className={cx('chip', title === p && 'active')} onClick={() => setTitle(p)}>
            {p}
          </button>
        ))}
      </div>
      <TextField label="Xarajat nomi" required value={title} onChange={setTitle} error={titleErr} placeholder="Masalan: Old bamper almashtirildi" maxLength={120} />
      <div className="form-row">
        <MoneyField label="Summa" required value={amount} onChange={setAmount} error={amountErr} />
        <DateField label="Sana" value={date} onChange={setDate} max={today()} onInvalid={dates.report('date')} />
      </div>
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}

function PurchaseModal({ value, onClose, onSave }: { value: number; onClose: () => void; onSave: (amount: number) => Promise<void> }) {
  const [amount, setAmount] = useState(value);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      title="Olingan narxi"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onSave(amount);
              } catch (e) {
                setError(errorText(e));
                setBusy(false);
              }
            }}
          >
            Saqlash
          </Button>
        </>
      }
    >
      <MoneyField label="Mashina necha pulga olindi" value={amount} onChange={setAmount} autoFocus hint="Foyda = sotilgan narx − (olingan narx + xarajatlar)" />
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}
