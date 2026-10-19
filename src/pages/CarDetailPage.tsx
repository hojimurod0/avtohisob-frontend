import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car as CarIcon, Pencil, Plus, Receipt, Tag, Trash2, User } from 'lucide-react';
import { errorText } from '../api/http';
import type { Expense } from '../api/types';
import { PlateBadge } from '../components/CarCard';
import { Banner, Button, Card, DateField, Empty, IconButton, KV, MoneyField, PageHeader, Pill, Spinner, TextField } from '../components/ui';
import { daysBetween, formatDate, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { contractTotal } from '../lib/installment';
import { PURCHASE_EXPENSE_TITLE } from '../lib/profit';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

const QUICK = ['Ta’mir', 'Hujjat', 'Benzin', 'Shina', 'Yuvish', PURCHASE_EXPENSE_TITLE];

export default function CarDetailPage() {
  const { id = '' } = useParams();
  const { carById, saleOfCar, summaryOf, repo, reload, isOwner } = useApp();
  const { confirm, toast } = useUi();
  const nav = useNavigate();
  const car = carById(id);
  const sale = saleOfCar(id);

  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [expError, setExpError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);

  const loadExpenses = useCallback(async () => {
    try {
      const list = await repo.getExpenses(id);
      setExpenses(list.sort((a, b) => b.date.localeCompare(a.date)));
      setExpError(null);
    } catch (e) {
      setExpError(errorText(e));
      setExpenses([]);
    }
  }, [repo, id]);

  useEffect(() => {
    if (car) void loadExpenses();
  }, [car, loadExpenses]);

  if (!car)
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Mashina topilmadi" action={<Button onClick={() => nav('/cars')}>Mashinalarga qaytish</Button>} />
      </div>
    );

  const total = expenses ? expenses.reduce((a, e) => a + e.amount, 0) : car.totalExpenses;
  const purchase = expenses?.filter((e) => e.title === PURCHASE_EXPENSE_TITLE).reduce((a, e) => a + e.amount, 0) ?? 0;
  const revenue = sale ? contractTotal(sale) : car.price;
  const summary = sale ? summaryOf(sale) : null;
  const sold = car.status === 'sold';

  async function addExpense(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return toast('Xarajat nomini kiriting', true);
    if (amount <= 0) return toast('Summani kiriting', true);
    setBusy(true);
    try {
      await repo.addExpense(id, { date, title, amount });
      setTitle('');
      setAmount(0);
      setAdding(false);
      toast('Xarajat qo‘shildi');
      await Promise.all([loadExpenses(), reload()]);
    } catch (err) {
      toast(errorText(err), true);
    } finally {
      setBusy(false);
    }
  }

  async function removeExpense(x: Expense) {
    if (!(await confirm({ title: 'Xarajatni o‘chirish', message: `${x.title} — ${formatMoney(x.amount)} so‘m`, confirmLabel: 'O‘chirish', danger: true }))) return;
    try {
      await repo.deleteExpense(x.id);
      toast('Xarajat o‘chirildi');
      await Promise.all([loadExpenses(), reload()]);
    } catch (err) {
      toast(errorText(err), true);
    }
  }

  async function removeCar() {
    if (!car) return;
    if (!(await confirm({ title: 'Mashinani o‘chirish', message: `“${car.model}” ombordan o‘chiriladi.`, confirmLabel: 'O‘chirish', danger: true }))) return;
    try {
      await repo.deleteCar(car.id);
      await reload();
      toast('Mashina o‘chirildi');
      nav('/cars', { replace: true });
    } catch (err) {
      toast(errorText(err), true);
    }
  }

  return (
    <div className="page">
      <PageHeader
        title={car.model}
        subtitle={
          <span className="row gap-s center-y wrap">
            <PlateBadge plate={car.plate} />
            {car.year && <span>{car.year}-yil</span>}
            {sold ? <Pill tone="ok">Sotilgan</Pill> : <Pill tone="accent">Omborda</Pill>}
          </span>
        }
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          !sold && (
            <>
              <Button variant="outline" icon={<Pencil size={16} />} onClick={() => nav(`/cars/${car.id}/edit`)}>
                Tahrirlash
              </Button>
              <Button icon={<Tag size={16} />} onClick={() => nav(`/sell?car=${car.id}`)}>
                Shu mashinani sotish
              </Button>
            </>
          )
        }
      />

      <div className="split">
        <div className="stack">
          <Card>
            <h3 className="section-title">Mashina</h3>
            <div className="kv-list">
              <KV k="Nomi" v={car.model} />
              <KV k="Yili" v={car.year ? `${car.year}-yil` : '—'} />
              <KV k="Davlat raqami" v={car.plate || '—'} />
              <KV k="Omborga kelgan" v={`${formatDate(car.createdAt)}${!sold ? ` · ${daysBetween(car.createdAt, today())} kun` : ''}`} />
              {car.price > 0 && <KV k="Narxi" v={`${formatMoney(car.price)} so‘m`} />}
            </div>
          </Card>

          <Card>
            <div className="row between center-y">
              <h3 className="section-title">Xarajatlar</h3>
              {!adding && (
                <Button size="sm" variant="soft" icon={<Plus size={16} />} onClick={() => setAdding(true)}>
                  Xarajat qo‘shish
                </Button>
              )}
            </div>
            {adding && (
              <form className="expense-form" onSubmit={addExpense}>
                <div className="chips">
                  {QUICK.map((q) => (
                    <button type="button" key={q} className={`chip${title === q ? ' active' : ''}`} onClick={() => setTitle(q)}>
                      {q}
                    </button>
                  ))}
                </div>
                <div className="form-row">
                  <TextField label="Nima uchun" required value={title} onChange={setTitle} placeholder="Masalan: Ta’mir" />
                  <MoneyField label="Summa" required value={amount} onChange={setAmount} />
                </div>
                <DateField label="Sana" value={date} onChange={setDate} max={today()} />
                <div className="form-actions">
                  <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                    Bekor qilish
                  </Button>
                  <Button type="submit" loading={busy}>
                    Qo‘shish
                  </Button>
                </div>
              </form>
            )}
            {expError && <Banner tone="bad">Xarajatlar yuklanmadi: {expError}</Banner>}
            {expenses === null ? (
              <div className="center-box sm">
                <Spinner />
              </div>
            ) : expenses.length === 0 ? (
              <p className="muted small">Xarajat yozilmagan (ta’mir, hujjat, yuvish...)</p>
            ) : (
              <ul className="list">
                {expenses.map((x) => (
                  <li key={x.id} className="list-row">
                    <span className="list-icon">
                      <Receipt size={16} />
                    </span>
                    <div className="grow min0">
                      <b className="ellipsis">{x.title}</b>
                      <span className="muted small">{formatDate(x.date)}</span>
                    </div>
                    <b>{formatMoney(x.amount)} so‘m</b>
                    {!sold && (
                      <IconButton label="Xarajatni o‘chirish" onClick={() => void removeExpense(x)}>
                        <Trash2 size={16} />
                      </IconButton>
                    )}
                  </li>
                ))}
                <li className="list-row total">
                  <span className="grow">Jami xarajat</span>
                  <b>{formatMoney(total)} so‘m</b>
                </li>
              </ul>
            )}
          </Card>
        </div>

        <aside className="side-col">
          <Card className="profit-card">
            <h3 className="section-title">Foyda</h3>
            <div className="kv-list">
              <KV k={sold ? 'Sotildi' : 'Narxi'} v={revenue ? `${formatMoney(revenue)} so‘m` : 'Narx yozilmagan'} />
              <KV k="Tannarx (xarajatlar)" v={`${formatMoney(total)} so‘m`} />
              {purchase === 0 && expenses && <p className="muted small">Olingan narxi yozilmagan — foyda aniq hisoblanmaydi</p>}
              {revenue > 0 && total > 0 && <KV strong k={sold ? 'Foyda' : 'Kutilgan foyda'} v={`${formatMoney(revenue - total)} so‘m`} tone={revenue - total >= 0 ? 'ok' : 'bad'} />}
            </div>
          </Card>

          {sale && summary && (
            <Card onClick={() => nav(`/clients/${sale.id}`)} className="sale-link">
              <div className="row gap center-y">
                <span className="list-icon accent">
                  <User size={18} />
                </span>
                <div className="grow min0 left">
                  <span className="muted small">Kimga sotildi</span>
                  <b className="ellipsis">{sale.buyerName}</b>
                  <span className="muted small">
                    {formatDate(sale.saleDate)} · {sale.type === 'plan' ? `Nasiya, ${sale.months} oy` : 'Naqd'}
                  </span>
                </div>
              </div>
              {sale.type === 'plan' && <KV k="Qoldiq qarz" v={`${formatMoney(summary.remaining)} so‘m`} tone={summary.isOverdue ? 'bad' : summary.isClosed ? 'ok' : 'warn'} />}
              <span className="link">Mijoz sahifasi →</span>
            </Card>
          )}

          {!sold && isOwner && (
            <Button variant="outline" className="danger-text" icon={<Trash2 size={16} />} onClick={() => void removeCar()}>
              Mashinani ombordan o‘chirish
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}
