import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CheckCircle2, MessageSquare, Phone, Users } from 'lucide-react';
import type { Sale } from '../api/types';
import { ShareModal } from '../components/ShareModal';
import { Avatar, Button, Card, Empty, PageHeader, Pill, Progress, SearchBox, Segmented, Stat, Tabs } from '../components/ui';
import { formatDate, formatDateShort, today } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import { isPlan, saleStatusLabel, type SaleSummary } from '../lib/installment';
import { normalizePlate, plateText } from '../lib/plate';
import { reminderSms, telHref } from '../lib/texts';
import { useApp } from '../store/app';

type Tab = 'plan' | 'cash' | 'debtors';
type PlanFilter = 'active' | 'closed' | 'all';

export default function ClientsPage() {
  const { sales, summaryOf, overdueSales, dueTodaySales, paymentsOf } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (['plan', 'cash', 'debtors'].includes(params.get('tab') ?? '') ? params.get('tab') : 'plan') as Tab;
  const [q, setQ] = useState('');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('active');

  const planSales = sales.filter(isPlan);
  const cashSales = sales.filter((s) => !isPlan(s));

  // Oxirgi faollik: oxirgi bekor qilinmagan to'lov sanasi, bo'lmasa sotuv sanasi.
  const lastActivity = (s: Sale) => paymentsOf(s.id).find((p) => !p.isVoided)?.date ?? s.saleDate;

  const list = useMemo(() => {
    let base = tab === 'cash' ? cashSales : planSales;
    if (tab === 'plan' && planFilter !== 'all') base = base.filter((s) => (planFilter === 'closed') === summaryOf(s).isClosed);
    const term = q.trim().toLowerCase();
    if (term) {
      const digits = term.replace(/\D/g, '');
      base = base.filter(
        (s) =>
          s.buyerName.toLowerCase().includes(term) ||
          (digits.length >= 3 && s.buyerPhone.replace(/\D/g, '').includes(digits)) ||
          (s.car?.model ?? '').toLowerCase().includes(term) ||
          normalizePlate(s.car?.plate ?? '').includes(normalizePlate(term)),
      );
    }
    return [...base].sort((a, b) => lastActivity(b).localeCompare(lastActivity(a)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, planFilter, sales, summaryOf]);

  const overdueTotal = overdueSales.reduce((a, s) => a + summaryOf(s).overdueAmount, 0);

  return (
    <div className="page">
      <PageHeader
        title="Sotilgan mashinalar"
        subtitle={
          <>
            Jami <b>{sales.length} ta</b> sotilgan mashina
          </>
        }
      />
      <Tabs
        value={tab}
        onChange={(v) => setParams({ tab: v }, { replace: true })}
        items={[
          { value: 'plan', label: 'Nasiya', badge: planSales.length },
          { value: 'cash', label: 'Naqd', badge: cashSales.length },
          { value: 'debtors', label: 'Qarzdorlar', badge: overdueSales.length, tone: 'bad' },
        ]}
      />

      {tab === 'debtors' ? (
        <Debtors overdue={overdueSales} dueToday={dueTodaySales} total={overdueTotal} />
      ) : (
        <>
          <div className="toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Ism, telefon yoki mashina" />
            {tab === 'plan' && (
              <Segmented
                value={planFilter}
                onChange={setPlanFilter}
                items={[
                  { value: 'active', label: 'To‘lab bormoqda' },
                  { value: 'closed', label: 'Yopilgan' },
                  { value: 'all', label: 'Hammasi' },
                ]}
              />
            )}
          </div>
          {list.length === 0 ? (
            <Empty
              icon={<Users size={32} />}
              title={q ? 'Hech kim topilmadi' : tab === 'cash' ? 'Naqd sotuvlar yo‘q' : planFilter === 'closed' ? 'Yopilgan shartnoma yo‘q' : 'Nasiyaga sotilgan mashina yo‘q'}
              message={q ? undefined : 'Sotuv amalga oshirilgach mijoz shu yerda paydo bo‘ladi'}
            />
          ) : (
            <div className="client-list">
              <div className="client-head">
                <span>Mijoz</span>
                <span>Mashina</span>
                <span>{tab === 'cash' ? 'Sana' : 'To‘lov'}</span>
                <span className="r">{tab === 'cash' ? 'Narxi' : 'Qoldiq'}</span>
                <span className="r">Holat</span>
              </div>
              {list.map((s) => (
                <ClientRow key={s.id} sale={s} summary={summaryOf(s)} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ClientRow({ sale, summary }: { sale: Sale; summary: SaleSummary }) {
  const nav = useNavigate();
  const st = saleStatusLabel(sale, summary);
  const plan = isPlan(sale);
  return (
    <button type="button" className="client-row card clickable" onClick={() => nav(`/clients/${sale.id}`)}>
      <div className="row gap center-y min0 c-name">
        <Avatar name={sale.buyerName} tone={summary.isOverdue ? 'bad' : summary.isClosed ? 'ok' : 'accent'} />
        <div className="min0 left">
          <b className="ellipsis">{sale.buyerName}</b>
          <span className="muted small">{sale.buyerPhone ? formatPhone(sale.buyerPhone) : 'Telefon kiritilmagan'}</span>
        </div>
      </div>
      <div className="min0 left c-car">
        <span className="ellipsis">{sale.car?.model ?? 'Mashina'}</span>
        <span className="muted small">{plateText(sale.car?.plate ?? '') || 'Raqamsiz'}</span>
      </div>
      <div className="left c-pay">
        {plan ? (
          <>
            <span className="small">
              {summary.paidMonths}/{sale.months} oy · har oy {formatMoney(sale.monthlyPayment)}
            </span>
            <Progress value={summary.progress} tone={summary.isOverdue ? 'bad' : summary.isClosed ? 'ok' : 'accent'} />
          </>
        ) : (
          <span className="small">{formatDate(sale.saleDate)}</span>
        )}
      </div>
      <div className="r c-sum">
        <b>{formatMoney(plan ? summary.remaining : sale.price)}</b>
        <span className="muted small">{plan ? `jami ${formatMoney(summary.total)}` : 'so‘m'}</span>
      </div>
      <div className="r c-status">
        <Pill tone={st.tone}>{st.text}</Pill>
        {plan && !summary.isClosed && summary.next && !summary.isOverdue && <span className="muted small">Keyingi: {formatDateShort(summary.next.dueDate)}</span>}
      </div>
    </button>
  );
}

function Debtors({ overdue, dueToday, total }: { overdue: Sale[]; dueToday: Sale[]; total: number }) {
  const { summaryOf } = useApp();
  const [sms, setSms] = useState<Sale | null>(null);
  if (overdue.length === 0 && dueToday.length === 0)
    return <Empty icon={<CheckCircle2 size={32} />} title="Qarzdor yo‘q" message="Hamma mijozlar o‘z vaqtida to‘layapti" />;

  return (
    <div className="stack">
      <div className="grid stats-2">
        <Stat label="Kechikkan to‘lovlar" value={`${formatMoney(total)} so‘m`} tone="bad" icon={<AlertTriangle size={18} />} sub={`${overdue.length} ta mijoz`} />
        <Stat label="Bugun to‘lov kuni" value={`${dueToday.length} ta`} tone="warn" icon={<CalendarClock size={18} />} sub={`${formatMoney(dueToday.reduce((a, s) => a + (summaryOf(s).next?.left ?? 0), 0))} so‘m`} />
      </div>
      {overdue.length > 0 && (
        <>
          <h3 className="section-title">Kechikkanlar</h3>
          <div className="grid debtors-grid">
            {overdue.map((s) => (
              <DebtorCard key={s.id} sale={s} summary={summaryOf(s)} onSms={() => setSms(s)} />
            ))}
          </div>
        </>
      )}
      {dueToday.length > 0 && (
        <>
          <h3 className="section-title">Bugun to‘lov kuni</h3>
          <div className="grid debtors-grid">
            {dueToday.map((s) => (
              <DebtorCard key={s.id} sale={s} summary={summaryOf(s)} onSms={() => setSms(s)} today />
            ))}
          </div>
        </>
      )}
      {sms && <ShareModal title="SMS eslatma" text={reminderSms(sms, summaryOf(sms))} phone={sms.buyerPhone} phoneLabel="Mijoz" onClose={() => setSms(null)} />}
    </div>
  );
}

function DebtorCard({ sale, summary, onSms, today: isToday }: { sale: Sale; summary: SaleSummary; onSms: () => void; today?: boolean }) {
  const nav = useNavigate();
  const amount = isToday ? (summary.next?.left ?? 0) : summary.overdueAmount;
  const promise = sale.promiseDate;
  return (
    <Card className={`debtor ${isToday ? 'warn' : 'bad'}`}>
      <button type="button" className="debtor-main" onClick={() => nav(`/clients/${sale.id}`)}>
        <Avatar name={sale.buyerName} tone={isToday ? 'warn' : 'bad'} />
        <div className="grow min0 left">
          <b className="ellipsis">{sale.buyerName}</b>
          <span className="muted small ellipsis">{[sale.car?.model ?? 'Mashina', plateText(sale.car?.plate ?? '')].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="r">
          <b className={isToday ? 't-warn' : 't-bad'}>{formatMoney(amount)}</b>
          <span className="muted small">{isToday ? 'bugun' : `${summary.overdueDays} kun kechikdi`}</span>
        </div>
      </button>
      {promise && (
        <div className={`promise ${promise < today() ? 'broken' : ''}`}>
          <CalendarClock size={14} /> Va’da: {formatDate(promise)}
          {sale.promiseNote && <span className="muted"> — {sale.promiseNote}</span>}
        </div>
      )}
      <div className="debtor-actions">
        {sale.buyerPhone ? (
          <a className="btn soft sm" href={telHref(sale.buyerPhone)}>
            <Phone size={16} />
            <span>Qo‘ng‘iroq</span>
          </a>
        ) : (
          <span className="muted small">Telefon kiritilmagan</span>
        )}
        <Button size="sm" variant="ghost" icon={<MessageSquare size={16} />} onClick={onSms}>
          SMS eslatma
        </Button>
      </div>
    </Card>
  );
}
