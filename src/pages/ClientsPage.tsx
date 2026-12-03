import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Banknote, CalendarClock, CheckCircle2, HandCoins, MessageSquare, Phone, Users, type LucideIcon } from 'lucide-react';
import type { Sale } from '../api/types';
import { ShareModal } from '../components/ShareModal';
import { Avatar, Button, Card, ClientListSkeleton, Empty, PageHeader, Pill, Progress, SearchBox, Segmented, Stat, StatsGroupSkeleton } from '../components/ui';
import { formatDate, formatDateShort } from '../lib/dates';
import { compactMoney, formatMoney, formatPhone } from '../lib/format';
import { isPlan, matchesSale, saleCarTitle, saleStatusLabel, type SaleSummary } from '../lib/installment';
import { isCashLike } from '../lib/legacy';
import { plateText } from '../lib/plate';
import { publicDebtUrl, reminderSms, telHref } from '../lib/texts';
import { useApp } from '../store/app';


type Tab = 'plan' | 'cash' | 'debtors';
type PlanFilter = 'active' | 'closed' | 'all';

export default function ClientsPage() {
  const { sales, summaryOf, overdueSales, dueTodaySales, paymentsOf, loading, lastLoaded } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = (['plan', 'cash', 'debtors'].includes(params.get('tab') ?? '') ? params.get('tab') : 'plan') as Tab;
  const [q, setQ] = useState('');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('active');

  // Pul to'liq berilgan — Naqd, oy kiritilgan (1 oy bo'lsa ham) — Nasiya.
  const planSales = sales.filter((s) => !isCashLike(s));
  const cashSales = sales.filter(isCashLike);

  // Oxirgi faollik: oxirgi bekor qilinmagan to'lov sanasi, bo'lmasa sotuv sanasi.
  const lastActivity = (s: Sale) => paymentsOf(s.id).find((p) => !p.isVoided)?.date ?? s.saleDate;

  const list = useMemo(() => {
    let base = tab === 'cash' ? cashSales : planSales;
    if (tab === 'plan' && planFilter !== 'all') base = base.filter((s) => (planFilter === 'closed') === summaryOf(s).isClosed);
    if (q.trim()) {
      base = base.filter((s) => matchesSale(s, q));
    }

    // Nasiyada kechikkanlar (qarzdorlar) doim tepada, eng ko'p kechikkani birinchi.
    return [...base].sort((a, b) => {
      // To'liq yopilgan nasiyalar — eng pastda.
      const ca = isPlan(a) && summaryOf(a).isClosed ? 1 : 0;
      const cb = isPlan(b) && summaryOf(b).isClosed ? 1 : 0;
      if (ca !== cb) return ca - cb;
      if (tab === 'plan') {
        const la = summaryOf(a).overdueDays;
        const lb = summaryOf(b).overdueDays;
        if (la !== lb && (la > 0 || lb > 0)) return lb - la;
      }
      return lastActivity(b).localeCompare(lastActivity(a));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, q, planFilter, sales, summaryOf]);

  const overdueTotal = overdueSales.reduce((a, s) => a + summaryOf(s).overdueAmount, 0);
  const planDebt = planSales.reduce((a, s) => a + summaryOf(s).remaining, 0);
  const cashSum = cashSales.reduce((a, s) => a + summaryOf(s).total, 0);
  const lateInList = tab === 'plan' ? list.filter((s) => summaryOf(s).isOverdue) : [];
  const closedInList = list.filter((s) => isPlan(s) && summaryOf(s).isClosed);
  const restInList = list.filter((s) => !(tab === 'plan' && summaryOf(s).isOverdue) && !(isPlan(s) && summaryOf(s).isClosed));
  const setTab = (v: Tab) => setParams({ tab: v }, { replace: true });

  return (
    <div className="page">
      <PageHeader
        title="Mijozlar"
        subtitle={
          <>
            Jami <b>{sales.length} ta</b> mijoz (sotilgan mashina)
          </>
        }
      />
      {/* Nasiya va Naqd — alohida; Qarzdorlar — o'ng tomonda, ajratilgan. */}
      <div className="client-tabs" role="tablist">
        <TypeTab active={tab === 'plan'} tone="warn" icon={HandCoins} title="Nasiya" count={planSales.length} sub={'Qolgan qarz: ' + compactMoney(planDebt)} onClick={() => setTab('plan')} />
        <TypeTab active={tab === 'cash'} tone="ok" icon={Banknote} title="Naqd" count={cashSales.length} sub={'Jami: ' + compactMoney(cashSum)} onClick={() => setTab('cash')} />
        <div className="client-tabs-sep" aria-hidden />
        <TypeTab active={tab === 'debtors'} tone="bad" icon={AlertTriangle} title="Qarzdorlar" count={overdueSales.length} sub={overdueSales.length ? 'Kechikkan: ' + compactMoney(overdueTotal) : 'Kechikkan yo‘q'} onClick={() => setTab('debtors')} />
      </div>
      {tab !== 'debtors' && (
        <p className="muted small" style={{ margin: '-6px 2px 0' }}>
          {tab === 'plan' ? 'Nasiya — oyma-oy bo‘lib to‘lanadigan sotuvlar (1 oylik bo‘lsa ham). Kechikkanlar tepada.' : 'Naqd — pul to‘liq bir yo‘la berilgan sotuvlar.'}
        </p>
      )}

      {loading && !lastLoaded ? (
        tab === 'debtors' ? (
          <div className="stack">
            <StatsGroupSkeleton count={2} />
            <ClientListSkeleton count={4} />
          </div>
        ) : (
          <ClientListSkeleton count={6} />
        )
      ) : tab === 'debtors' ? (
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
              {lateInList.length > 0 && (
                <div className="client-group bad">
                  <AlertTriangle size={16} /> Kechikkanlar — {lateInList.length} ta
                </div>
              )}
              {lateInList.map((s) => (
                <ClientRow key={s.id} sale={s} summary={summaryOf(s)} />
              ))}
              {lateInList.length > 0 && restInList.length > 0 && <div className="client-group">O‘z vaqtida to‘layotganlar — {restInList.length} ta</div>}
              {restInList.map((s) => (
                <ClientRow key={s.id} sale={s} summary={summaryOf(s)} />
              ))}
              {closedInList.length > 0 && <div className="client-group closed">To‘lovni yopganlar — {closedInList.length} ta</div>}
              {closedInList.map((s) => (
                <ClientRow key={s.id} sale={s} summary={summaryOf(s)} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TypeTab({ active, tone, icon: Icon, title, count, sub, onClick }: { active: boolean; tone: 'ok' | 'warn' | 'bad'; icon: LucideIcon; title: string; count: number; sub: string; onClick: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={active} className={'type-tab ' + tone + (active ? ' active' : '')} onClick={onClick}>
      <span className="type-tab-icon">
        <Icon size={20} />
      </span>
      <span className="type-tab-body">
        <span className="type-tab-title">
          {title} <b>{count}</b>
        </span>
        <span className="type-tab-sub">{sub}</span>
      </span>
    </button>
  );
}

function ClientRow({ sale, summary }: { sale: Sale; summary: SaleSummary }) {
  const nav = useNavigate();
  const st = saleStatusLabel(sale, summary);
  const plan = isPlan(sale);
  return (
    <button type="button" className={`client-row card clickable${plan && summary.isClosed ? ' is-closed' : ''}`} onClick={() => nav(`/clients/${sale.id}`)}>
      <div className="row gap center-y min0 c-name">
        <Avatar name={sale.buyerName} tone={summary.isOverdue ? 'bad' : summary.isClosed ? (plan ? 'closed' : 'ok') : 'accent'} />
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
              {summary.paidMonths}/{summary.schedule.length} oy · {sale.customSchedule?.length ? 'qo‘lda reja' : `har oy ${formatMoney(sale.monthlyPayment)}`}
            </span>
            <Progress value={summary.progress} tone={summary.isOverdue ? 'bad' : summary.isClosed ? 'closed' : 'accent'} />
          </>
        ) : (
          <span className="small">{formatDate(sale.saleDate)}</span>
        )}
      </div>
      <div className="r c-sum">
        <b>{formatMoney(plan ? summary.remaining : sale.price)}</b>
        <span className="muted small">{plan ? `jami ${formatMoney(summary.total)}` : 'to‘liq to‘langan'}</span>
      </div>
      <div className="r c-status">
        <Pill tone={st.tone}>{st.text}</Pill>
        {sale.legacy && <span className="muted small">Avvalgi mashina</span>}
        {plan && !summary.isClosed && summary.next && !summary.isOverdue && <span className="muted small">Keyingi: {formatDateShort(summary.next.dueDate)}</span>}
      </div>
    </button>
  );
}

function Debtors({ overdue, dueToday, total }: { overdue: Sale[]; dueToday: Sale[]; total: number }) {
  const { summaryOf, settings, user } = useApp();
  const [sms, setSms] = useState<Sale | null>(null);
  const dealership = settings?.dealershipName || user?.dealershipName || '';
  if (overdue.length === 0 && dueToday.length === 0)
    return <Empty icon={<CheckCircle2 size={32} />} title="Qarzdor yo‘q" message="Hamma mijozlar o‘z vaqtida to‘layapti" />;

  return (
    <div className="stack">
      <div className="grid stats-2">
        <Stat label="Kechikkan to‘lovlar" value={`${formatMoney(total)}`} tone="bad" icon={<AlertTriangle size={18} />} sub={`${overdue.length} ta mijoz`} />
        <Stat label="Bugun to‘lov kuni" value={`${dueToday.length} ta`} tone="warn" icon={<CalendarClock size={18} />} sub={`${formatMoney(dueToday.reduce((a, s) => a + (summaryOf(s).next?.left ?? 0), 0))}`} />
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
      {sms && (
        <ShareModal
          title="Eslatma yuborish"
          text={reminderSms(sms, summaryOf(sms), null, { dealership, link: sms.publicLink ? publicDebtUrl(sms.publicLink.token) : null })}
          phone={sms.buyerPhone}
          phoneLabel="Mijoz"
          onClose={() => setSms(null)}
        />
      )}
    </div>
  );
}

function DebtorCard({ sale, summary, onSms, today: isToday }: { sale: Sale; summary: SaleSummary; onSms: () => void; today?: boolean }) {
  const nav = useNavigate();
  const amount = isToday ? (summary.next?.left ?? 0) : summary.overdueAmount;
  return (
    <Card className={`debtor ${isToday ? 'warn' : 'bad'}`}>
      <button type="button" className="debtor-main" onClick={() => nav(`/clients/${sale.id}`)}>
        <Avatar name={sale.buyerName} tone={isToday ? 'warn' : 'bad'} />
        <div className="grow min0 left">
          <b className="ellipsis">{sale.buyerName}</b>
          <span className="muted small ellipsis">{saleCarTitle(sale)}</span>
        </div>
        <div className="r">
          <b className={isToday ? 't-warn' : 't-bad'}>{formatMoney(amount)}</b>
          <span className="muted small">{isToday ? 'bugun' : `${summary.overdueDays} kun kechikdi`}</span>
        </div>
      </button>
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
          Eslatma yuborish
        </Button>
      </div>
    </Card>
  );
}
