import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Ban, CalendarClock, Car as CarIcon, CheckCircle2, MessageSquare, Pencil, Phone, Printer, Send, Share2, Undo2, Wallet } from 'lucide-react';
import type { Payment, Sale } from '../api/types';
import { CancelSaleDialog, VoidDialog } from '../components/ContractDialogs';
import { PassportCard } from '../components/PassportCard';
import { PublicLinkCard } from '../components/PublicLinkCard';
import { ReceivePayment } from '../components/ReceivePayment';
import { SaleEditModal } from '../components/SaleEditModal';
import { ShareModal } from '../components/ShareModal';
import { Banner, Button, Card, ContractSkeleton, Empty, IconButton, KV, PageHeader, Pill, PlateBadge, Progress } from '../components/ui';
import { formatDate, today } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import { cancelLine } from '../lib/saleCancel';
import { effectiveAmount, initialDownPaid, isPlan, KIND_LABEL, METHOD_LABEL, saleStatusLabel, STATE_LABEL, type ScheduleItem } from '../lib/installment';
import { accountantSaleText, fullContractText, publicDebtUrl, reminderSms, telHref } from '../lib/texts';
import { BRAND } from '../lib/brand';
import { useApp } from '../store/app';

type Dialog = 'pay' | 'reminder' | 'contract' | 'accountant' | 'cancel' | 'edit' | { void: Payment } | null;

export default function ContractPage() {
  const { saleId = '' } = useParams();
  const { saleById, cancelledSaleById, carById, summaryOf, paymentsOf, isOwner, settings, user, loading, lastLoaded } = useApp();
  const nav = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  // M-1: bekor qilingan sotuv ham ochiladi (qaytarilgan / ushlab qolingan, to'lovlar tarixi) — faqat ko'rish.
  const sale = saleById(saleId) ?? cancelledSaleById(saleId);

  if (!sale) {
    if (loading && !lastLoaded) return <ContractSkeleton />;
    return (
      <div className="page">
        <Empty icon={<Wallet size={32} />} title="Mijoz topilmadi" action={<Button onClick={() => nav('/clients')}>Mijozlar</Button>} />
      </div>
    );
  }


  const car = carById(sale.carId);
  const s = summaryOf(sale);
  const payments = paymentsOf(sale.id);
  const plan = isPlan(sale);
  const st = saleStatusLabel(sale, s);
  const cancelled = sale.status === 'cancelled';
  const dealer = settings?.dealershipName || user?.dealershipName || BRAND;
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
            {!cancelled && !s.isClosed && (
              <Button icon={<Wallet size={18} />} onClick={() => setDialog('pay')}>
                To‘lovni qabul qilish
              </Button>
            )}
          </>
        }
      />

      <div className="split contract-split">
        <div className="stack">
          {/* Asosiy raqamlar (M-1: bekor qilinganda — to'langan / qaytarilgan / ushlab qolingan) */}
          {cancelled ? (
            <CancelledCard sale={sale} paid={s.paid} />
          ) : (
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
                <b>{formatMoney(s.overdueAmount)}</b> to‘lov {s.overdueDays} kun kechikdi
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
                <b>{formatMoney(s.next.left)}</b>
              </div>
            )}
          </Card>
          )}

          {/* Oyma-oy jadval */}
          {plan && !cancelled && (
            <Card>
              <h3 className="section-title">Oyma-oy to‘lovlar</h3>
              {s.unpaidShortfall > 0 && (
                <Banner tone="warn">
                  Boshlang‘ich to‘lov: <b>qisman</b> olingan, qoldig‘i <b>{formatMoney(s.unpaidShortfall)}</b> (kechikkan emas, qoldiqqa kiradi)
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
                        {formatMoney(effectiveAmount(p))} <span className="muted small">· {METHOD_LABEL[p.method]}</span>
                      </b>
                      <span className="muted small">
                        {formatDate(p.date)} · {KIND_LABEL[p.kind]}
                        {p.receiptNumber && ` · ${p.receiptNumber}`}
                        {p.note && ` · ${p.note}`}
                        {p.createdBy?.name && ` · kiritdi: ${p.createdBy.name}`}
                      </span>
                      {p.isVoided && <span className="t-bad small">Bekor qilingan{p.voidReason ? `: ${p.voidReason}` : ''}</span>}
                    </div>
                    {isOwner && !cancelled && !p.isVoided && p.kind === 'installment' && (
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
              <KV k="Shartnoma turi" v={plan ? 'Nasiya' : 'Naqd'} />
              <KV k="Sotilgan sana" v={formatDate(sale.saleDate)} />
              <KV k="Narxi" v={`${formatMoney(sale.price)}`} />
              {plan && (
                <>
                  <KV k="Boshlang‘ich to‘lov" v={`${formatMoney(initialDownPaid(sale))}`} />
                  <KV k="Oylik to‘lov" v={sale.customSchedule?.length ? 'Qo‘lda kiritilgan reja (jadvalda)' : `${formatMoney(sale.monthlyPayment)}`} />
                  <KV k="Muddat" v={`${sale.months} oy`} />
                  <KV k="Birinchi to‘lov kuni" v={formatDate(s.schedule[0]?.dueDate)} />
                </>
              )}
              {sale.note && <KV k="Izoh" v={sale.note} />}
              {sale.createdBy?.name && <KV k="Sotgan" v={sale.createdBy.name} />}
            </div>
          </Card>

          {!cancelled && <PassportCard sale={sale} />}

          {plan && !cancelled && <PublicLinkCard sale={sale} dealership={dealer === BRAND ? '' : dealer} />}

          <Card className="action-list">
            {!cancelled && !s.isClosed && plan && (
              <button type="button" onClick={() => setDialog('reminder')}>
                <MessageSquare size={18} /> Eslatma yuborish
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
            {isOwner && sale.status !== 'cancelled' && (
              <button type="button" onClick={() => setDialog('edit')}>
                <Pencil size={18} /> Tahrirlash
              </button>
            )}
            {isOwner && !cancelled && (
              <button type="button" className="danger" onClick={() => setDialog('cancel')}>
                <Ban size={18} /> Sotuvni bekor qilish
              </button>
            )}
          </Card>
        </aside>
      </div>

      {dialog === 'pay' && <ReceivePayment sale={sale} summary={s} onClose={() => setDialog(null)} />}
      {dialog === 'reminder' && (
        <ShareModal
          title="Eslatma yuborish"
          text={reminderSms(sale, s, car, { dealership: dealer === BRAND ? '' : dealer, link: sale.publicLink ? publicDebtUrl(sale.publicLink.token) : null })}
          phone={sale.buyerPhone}
          phoneLabel="Mijoz"
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'contract' && <ShareModal title="Shartnomani ulashish" text={fullContractText(sale, s, car)} phone={sale.buyerPhone} phoneLabel="Mijoz" onClose={() => setDialog(null)} />}
      {dialog === 'accountant' && <ShareModal title="Hisobchiga yuborish" text={accountantSaleText(sale, s, dealer, car)} phone={settings?.accountantPhone} phoneLabel="Hisobchi" onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <SaleEditModal sale={sale} payments={payments} summary={s} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelSaleDialog saleId={sale.id} buyer={sale.buyerName} paid={s.paid} legacy={!!sale.legacy} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && 'void' in dialog && <VoidDialog payment={dialog.void} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** M-1: bekor qilingan sotuv — to'langan, mijozga qaytarilgan va ushlab qolingan pul. */
function CancelledCard({ sale, paid }: { sale: Sale; paid: number }) {
  const c = sale.cancel;
  const known = !!c && c.refundAmount !== null;
  return (
    <Card className="debt-hero bad">
      {known && (
        <div className="debt-grid">
          <div>
            <span>To‘langan</span>
            <b>{formatMoney(paid)}</b>
          </div>
          <div>
            <span>Qaytarildi</span>
            <b className="t-bad">{formatMoney(c!.refundAmount!)}</b>
          </div>
          <div>
            <span>Ushlab qolindi</span>
            <b className="t-ok">{formatMoney(c!.keptAmount)}</b>
          </div>
        </div>
      )}
      <Banner tone="bad" icon={<Ban size={18} />}>
        <b>{cancelLine(c)}</b>
        {c && (c.refundDate || c.by || c.reason) && (
          <span className="small">
            {' '}
            ({[c.refundDate && formatDate(c.refundDate), c.by && `bekor qildi: ${c.by}`, c.reason && `sababi: ${c.reason}`].filter(Boolean).join(' · ')})
          </span>
        )}
      </Banner>
      <p className="muted small" style={{ margin: 0 }}>
        {known ? 'Qarz va kechikish yo‘q. To‘lovlar tarixda qoladi; qaytarilgan summa bekor qilingan kuni kassadan chiqim.' : 'Qarz va kechikish yo‘q.'}
      </p>
    </Card>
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
