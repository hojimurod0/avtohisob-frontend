import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Ban, CalendarClock, Car as CarIcon, CheckCircle2, MessageSquare, Phone, Printer, Send, Share2, Undo2, Wallet } from 'lucide-react';
import { errorText } from '../api/http';
import type { Payment } from '../api/types';
import { PlateBadge } from '../components/CarCard';
import { ReceivePayment } from '../components/ReceivePayment';
import { ShareModal } from '../components/ShareModal';
import { Banner, Button, Card, DateField, Empty, IconButton, KV, Modal, PageHeader, Pill, Progress, TextField } from '../components/ui';
import { addMonths, formatDate, today } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import { effectiveAmount, initialDownPaid, isPlan, KIND_LABEL, METHOD_LABEL, saleStatusLabel, STATE_LABEL, type ScheduleItem } from '../lib/installment';
import { accountantSaleText, fullContractText, reminderSms, telHref } from '../lib/texts';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

type Dialog = 'pay' | 'promise' | 'reminder' | 'contract' | 'accountant' | 'cancel' | { void: Payment } | null;

export default function ContractPage() {
  const { saleId = '' } = useParams();
  const { saleById, carById, summaryOf, paymentsOf, isOwner, settings, user } = useApp();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const sale = saleById(saleId);

  if (!sale)
    return (
      <div className="page">
        <Empty icon={<Wallet size={32} />} title="Mijoz topilmadi" action={<Button onClick={() => nav('/clients')}>Mijozlar</Button>} />
      </div>
    );

  const car = carById(sale.carId);
  const s = summaryOf(sale);
  const payments = paymentsOf(sale.id);
  const plan = isPlan(sale);
  const st = saleStatusLabel(sale, s);
  const dealer = settings?.dealershipName || user?.dealershipName || 'AvtoDiler';
  const currentMonth = today().slice(0, 7);

  return (
    <div className="page">
      <PageHeader
        title={sale.buyerName}
        subtitle={
          <span className="row gap-s center-y wrap">
            {sale.buyerPhone ? formatPhone(sale.buyerPhone) : 'Telefon kiritilmagan'}
            <Pill tone={st.tone}>{st.text}</Pill>
          </span>
        }
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          <>
            {sale.buyerPhone && (
              <a className="btn outline" href={telHref(sale.buyerPhone)}>
                <Phone size={16} />
                <span>Qo‘ng‘iroq</span>
              </a>
            )}
            {!s.isClosed && (
              <Button icon={<Wallet size={18} />} onClick={() => setDialog('pay')}>
                To‘lovni qabul qilish
              </Button>
            )}
          </>
        }
      />

      <div className="split contract-split">
        <div className="stack">
          {/* Asosiy raqamlar */}
          <Card className={`debt-hero ${s.isOverdue ? 'bad' : s.isClosed ? 'ok' : ''}`}>
            <div className="debt-grid">
              <div>
                <span>Jami</span>
                <b>{formatMoney(s.total)}</b>
              </div>
              <div>
                <span>To‘landi</span>
                <b className="t-ok">{formatMoney(s.paid)}</b>
              </div>
              <div>
                <span>Qoldi</span>
                <b className={s.isClosed ? 't-ok' : 't-warn'}>{formatMoney(s.remaining)}</b>
              </div>
            </div>
            <Progress value={s.progress} tone={s.isOverdue ? 'bad' : s.isClosed ? 'ok' : 'accent'} />
            <div className="row between small muted">
              <span>{plan ? `${s.paidMonths} / ${sale.months} oy to‘langan` : 'Naqd sotuv'}</span>
              <span>{Math.round(s.progress * 100)}%</span>
            </div>
            {s.isOverdue && (
              <Banner tone="bad" icon={<AlertTriangle size={18} />}>
                <b>{formatMoney(s.overdueAmount)} so‘m</b> to‘lov {s.overdueDays} kun kechikdi
              </Banner>
            )}
            {s.isClosed && (
              <Banner tone="ok" icon={<CheckCircle2 size={18} />}>
                {plan ? 'Qarz to‘liq yopilgan' : 'Naqd sotuv · to‘liq to‘langan'}
              </Banner>
            )}
            {!s.isClosed && !s.isOverdue && s.next && (
              <div className="next-pay">
                <CalendarClock size={18} />
                <span className="grow">
                  Keyingi to‘lov: <b>{formatDate(s.next.dueDate)}</b>
                </span>
                <b>{formatMoney(s.next.left)} so‘m</b>
              </div>
            )}
            {sale.promiseDate && (
              <div className={`promise ${sale.promiseDate < today() ? 'broken' : ''}`}>
                <CalendarClock size={14} /> To‘lashga va’da: <b>{formatDate(sale.promiseDate)}</b>
                {sale.promiseNote && <span className="muted"> — {sale.promiseNote}</span>}
              </div>
            )}
          </Card>

          {/* Oyma-oy jadval */}
          {plan && (
            <Card>
              <h3 className="section-title">Oyma-oy to‘lovlar</h3>
              {s.unpaidShortfall > 0 && (
                <Banner tone="bad">
                  Boshlang‘ich to‘lovdan qoldiq: <b>{formatMoney(s.unpaidShortfall)} so‘m</b>
                </Banner>
              )}
              <div className="schedule">
                {s.schedule.map((i) => (
                  <ScheduleRow key={i.number} item={i} current={i.dueDate.slice(0, 7) === currentMonth} />
                ))}
              </div>
            </Card>
          )}

          {/* To'lovlar tarixi */}
          <Card>
            <h3 className="section-title">To‘lovlar tarixi</h3>
            {payments.length === 0 ? (
              <p className="muted small">Hali to‘lov yo‘q</p>
            ) : (
              <ul className="list">
                {payments.map((p) => (
                  <li key={p.id} className={`list-row${p.isVoided ? ' voided' : ''}`}>
                    <span className={`list-icon ${p.isVoided ? 'muted' : 'ok'}`}>{p.isVoided ? <Ban size={16} /> : <CheckCircle2 size={16} />}</span>
                    <div className="grow min0">
                      <b>
                        {formatMoney(effectiveAmount(p))} so‘m <span className="muted small">· {METHOD_LABEL[p.method]}</span>
                      </b>
                      <span className="muted small">
                        {formatDate(p.date)} · {KIND_LABEL[p.kind]}
                        {p.receiptNumber && ` · ${p.receiptNumber}`}
                        {p.note && ` · ${p.note}`}
                      </span>
                      {p.isVoided && <span className="t-bad small">Bekor qilingan{p.voidReason ? `: ${p.voidReason}` : ''}</span>}
                    </div>
                    {isOwner && !p.isVoided && p.kind === 'installment' && (
                      <IconButton label="To‘lovni bekor qilish" onClick={() => setDialog({ void: p })}>
                        <Undo2 size={16} />
                      </IconButton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="side-col">
          <Card>
            <h3 className="section-title">Shartnoma</h3>
            <div className="row gap center-y">
              <div className="car-thumb sm">
                <CarIcon size={20} />
              </div>
              <div className="min0">
                <b className="ellipsis">{car?.model ?? sale.car?.model ?? 'Mashina'}</b>
                <div className="row gap-s center-y">
                  <PlateBadge plate={car?.plate ?? sale.car?.plate ?? ''} />
                  {(car?.year ?? sale.car?.year) && <span className="muted small">{car?.year ?? sale.car?.year}-yil</span>}
                </div>
              </div>
            </div>
            <div className="kv-list">
              <KV k="Shartnoma turi" v={plan ? 'Nasiya (foizsiz)' : 'Naqd'} />
              <KV k="Sotilgan sana" v={formatDate(sale.saleDate)} />
              <KV k="Narxi" v={`${formatMoney(sale.price)} so‘m`} />
              {plan && (
                <>
                  <KV k="Boshlang‘ich to‘lov" v={`${formatMoney(initialDownPaid(sale))} so‘m`} />
                  <KV k="Oylik to‘lov" v={`${formatMoney(sale.monthlyPayment)} so‘m`} />
                  <KV k="Muddat" v={`${sale.months} oy`} />
                  <KV k="Birinchi to‘lov kuni" v={formatDate(s.schedule[0]?.dueDate)} />
                </>
              )}
              {sale.note && <KV k="Izoh" v={sale.note} />}
            </div>
          </Card>

          <Card className="action-list">
            {!s.isClosed && plan && (
              <button type="button" onClick={() => setDialog('promise')}>
                <CalendarClock size={18} /> To‘lashga va’da yozish
              </button>
            )}
            {!s.isClosed && plan && (
              <button type="button" onClick={() => setDialog('reminder')}>
                <MessageSquare size={18} /> SMS eslatma yuborish
              </button>
            )}
            <button type="button" onClick={() => setDialog('contract')}>
              <Share2 size={18} /> Shartnomani ulashish
            </button>
            <button type="button" onClick={() => setDialog('accountant')}>
              <Send size={18} /> Hisobchiga yuborish
            </button>
            <button type="button" onClick={() => window.print()}>
              <Printer size={18} /> Chop etish
            </button>
            {car && (
              <button type="button" onClick={() => nav(`/cars/${car.id}`)}>
                <CarIcon size={18} /> Mashina sahifasi
              </button>
            )}
            {isOwner && (
              <button type="button" className="danger" onClick={() => setDialog('cancel')}>
                <Ban size={18} /> Sotuvni bekor qilish
              </button>
            )}
          </Card>
        </aside>
      </div>

      {dialog === 'pay' && <ReceivePayment sale={sale} summary={s} onClose={() => setDialog(null)} />}
      {dialog === 'promise' && <PromiseDialog saleId={sale.id} current={sale.promiseDate} note={sale.promiseNote} onClose={() => setDialog(null)} />}
      {dialog === 'reminder' && <ShareModal title="SMS eslatma" text={reminderSms(sale, s, car)} phone={sale.buyerPhone} phoneLabel="Mijoz" onClose={() => setDialog(null)} />}
      {dialog === 'contract' && <ShareModal title="Shartnomani ulashish" text={fullContractText(sale, s, car)} phone={sale.buyerPhone} phoneLabel="Mijoz" onClose={() => setDialog(null)} />}
      {dialog === 'accountant' && <ShareModal title="Hisobchiga yuborish" text={accountantSaleText(sale, s, dealer, car)} phone={settings?.accountantPhone} phoneLabel="Hisobchi" onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelSaleDialog saleId={sale.id} buyer={sale.buyerName} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'void' in dialog && <VoidDialog payment={dialog.void} onClose={() => setDialog(null)} />}
    </div>
  );
}

function ScheduleRow({ item, current }: { item: ScheduleItem; current: boolean }) {
  const tone = item.state === 'paid' ? 'ok' : item.state === 'overdue' ? 'bad' : item.state === 'partial' ? 'warn' : 'muted';
  return (
    <div className={`sched-row ${item.state}${current ? ' current' : ''}`}>
      <span className="sched-num">{item.number}</span>
      <div className="grow min0">
        <b>{formatDate(item.dueDate)}</b>
        {current && <span className="pill accent xs">Bu oy</span>}
        {item.state === 'partial' && <span className="muted small"> · to‘landi {formatMoney(item.covered)}</span>}
      </div>
      <div className="r">
        <b>{formatMoney(item.state === 'paid' ? item.amount : item.left)}</b>
        <Pill tone={tone}>{STATE_LABEL[item.state]}</Pill>
      </div>
    </div>
  );
}

function PromiseDialog({ saleId, current, note: initialNote, onClose }: { saleId: string; current: string | null; note: string; onClose: () => void }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();
  const [date, setDate] = useState(current ?? addMonths(today(), 0));
  const [note, setNote] = useState(initialNote);
  const [busy, setBusy] = useState(false);
  const save = async (d: string | null) => {
    setBusy(true);
    try {
      await repo.updatePromise(saleId, d, d ? note : '');
      await reload();
      toast(d ? 'Va’da saqlandi' : 'Va’da o‘chirildi');
      onClose();
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="To‘lashga va’da"
      onClose={onClose}
      footer={
        <>
          {current && (
            <Button variant="ghost" className="danger-text" onClick={() => void save(null)} disabled={busy}>
              Va’dani o‘chirish
            </Button>
          )}
          <Button loading={busy} onClick={() => void save(date)}>
            Saqlash
          </Button>
        </>
      }
    >
      <p className="muted">Mijoz qachon to‘lashini aytdi? (Shartnoma hisob-kitobi o‘zgarmaydi)</p>
      <DateField label="Sana" value={date} onChange={setDate} min={today()} />
      <TextField label="Izoh (ixtiyoriy)" value={note} onChange={setNote} placeholder="Masalan: oylik olgach to‘laydi" />
    </Modal>
  );
}

function VoidDialog({ payment, onClose }: { payment: Payment; onClose: () => void }) {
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
        <b>{formatMoney(payment.amount)} so‘m</b> ({formatDate(payment.date)}) to‘lovi bekor qilinadi. Kassa tarixida “bekor qilingan” bo‘lib qoladi.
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

function CancelSaleDialog({ saleId, buyer, onClose }: { saleId: string; buyer: string; onClose: () => void }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (reason.trim().length < 3) return toast('Sababini yozing (kamida 3 ta belgi)', true);
    setBusy(true);
    try {
      await repo.cancelSale(saleId, reason.trim());
      await reload();
      toast('Sotuv bekor qilindi, mashina omborga qaytdi');
      nav('/clients', { replace: true });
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
          <Button variant="danger" loading={busy} onClick={() => void submit()}>
            Sotuvni bekor qilish
          </Button>
        </>
      }
    >
      <Banner tone="bad" icon={<AlertTriangle size={18} />}>
        {buyer} bilan shartnoma bekor qilinadi, barcha to‘lovlar bekor qilingan deb belgilanadi va mashina omborga qaytadi.
      </Banner>
      <TextField label="Sababi" required value={reason} onChange={setReason} placeholder="Masalan: mijoz qaytardi" />
    </Modal>
  );
}
