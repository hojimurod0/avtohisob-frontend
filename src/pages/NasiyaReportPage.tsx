// Nasiya hisobot (mobil ilovadagi kassa ko'rinishida):
// tepada — nasiyadagi pul (ko'chada) va 3 ta ko'rsatkich, o'rtada — oylar karuseli,
// karta ostida — tanlangan oyning to'lovlar jadvali (shu sahifaning o'zida, boshqa sahifa ochilmaydi).
// 200+ mijoz bo'lsa ham chalkashmasin: qidiruv, holat bo'yicha filtr, ro'yxat qismlab ochiladi.
// Nasiya: oy kiritilgan barcha shartnomalar (1 oylik bo'lsa ham). Naqd — Naqd hisobotda.
// BL-01: kassaga tushgan nasiya pullari (oyma-oy, shu oy) va "sotildi" soni serverdan (`GET /reports/profit`:
// `by_month[].plan_received`, `cash.plan_sales`). Reja/qoldiq, ko'chadagi pul, kechikkanlar va boshlang'ich to'lov
// ulushi — ilovadagi ma'lumotdan (BL-02/BL-03 doirasi). Tanlangan oy to'lovlari ro'yxati va uning summasi ham
// ilovadan (serverdagi oy jamidan farq qilsa — izoh). Server javob bermasa — hammasi ilovada (zaxira).
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Banknote, Car as CarIcon, ChevronDown, ChevronRight, ChevronUp, Coins, HandCoins, Wallet } from 'lucide-react';

import { MonthCarousel, planSlide } from '../components/MonthCarousel';
import { ReportTabs } from '../components/ReportTabs';
import { SimpleBars, type BarItem } from '../components/SimpleBars';
import { Avatar, Button, Card, PageHeader, Pill, ReportPageSkeleton, SearchBox, Segmented, Stat } from '../components/ui';
import { formatDate, formatMonthYear, monthKey, monthShort, today } from '../lib/dates';
import { compactMoney, formatMoney, som } from '../lib/format';
import { refundsByMonth } from '../lib/saleCancel';
import { effectiveAmount, KIND_LABEL, matchesSale, saleCarTitle } from '../lib/installment';
import { computeCash, receivedByMonth as receivedPerMonth, reportWindow, type DueRow } from '../lib/kassa';
import { isCashLike } from '../lib/legacy';
import { monthRange } from '../lib/profitReport';
import { useApp } from '../store/app';
import { rowsDifferFromServer, rowsVsServerNote, useProfitReport } from '../store/profitReport';

type Status = 'late' | 'today' | 'wait' | 'paid' | 'closed';
type Filter = 'all' | 'unpaid' | 'paid';

const STATUS: Record<Status, { pill: string; tone: 'bad' | 'warn' | 'muted' | 'ok' | 'closed' }> = {
  late: { pill: 'Kechikdi', tone: 'bad' },
  today: { pill: 'Bugun', tone: 'warn' },
  wait: { pill: 'Kutilmoqda', tone: 'muted' },
  paid: { pill: 'To‘landi', tone: 'ok' },
  closed: { pill: 'Yopilgan ✓', tone: 'closed' },
};
// Yopilgan shartnomalar (qarz to'liq to'langan) — jadvalning eng pastida.
const ORDER: Record<Status, number> = { late: 0, today: 1, wait: 2, paid: 3, closed: 4 };
const PAGE = 30;


export default function NasiyaReportPage() {
  const { sales, cancelledSales, stock, summaryOf, paymentsOf, loading, lastLoaded } = useApp();

  const nav = useNavigate();
  const t = today();
  const current = monthKey(t);
  const [month, setMonth] = useState(current);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [showOlder, setShowOlder] = useState(false);
  const [showReceived, setShowReceived] = useState(false);
  const tableRef = useRef<HTMLDivElement>(null);

  const plan = useMemo(() => sales.filter((s) => !isCashLike(s)), [sales]);
  // M-1: bekor qilingan nasiyalar — to'lovlari kassa tarixida, qaytarilgani bekor qilingan oyda chiqim.
  const planCancelled = useMemo(() => cancelledSales.filter((s) => !isCashLike(s)), [cancelledSales]);
  const refunds = useMemo(() => refundsByMonth(planCancelled), [planCancelled]);
  // Server kassasi (hamma sotuv) aralashmasin — null: faqat nasiya shartnomalari bo'yicha hisob.
  const cash = useMemo(() => computeCash(plan, summaryOf, paymentsOf, null, t), [plan, summaryOf, paymentsOf, t]);
  // Server hisoboti: butun davr (oylar tushumi, jami nasiya soni) + shu oy (tushum, sotildi). null — zaxira (ilovadagi hisob).
  const allTime = useProfitReport({});
  const thisMonth = useProfitReport(monthRange(current));
  const srvAll = allTime.source === 'server' ? allTime.report : null;
  const srvMonth = thisMonth.source === 'server' && !thisMonth.stale ? thisMonth.report : null;
  const soldThisMonth = srvMonth ? srvMonth.cash.planSales.soldCount : plan.filter((s) => monthKey(s.saleDate) === current).length;
  const collectedThisMonth = srvMonth ? srvMonth.cash.planSales.received : cash.collectedThisMonth;
  const paidThisMonthCount = srvMonth ? srvMonth.cash.planSales.paymentsCount : cash.thisMonthPaid.length;

  // Har oy kassaga amalda tushgan nasiya puli (qaysi oy uchun bo'lishidan qat'i nazar): jami — serverdan,
  // shundan boshlang'ich to'lovlar ulushi — ilovadan (serverda bu bo'linish yo'q).
  const receivedByMonth = useMemo(() => {
    const local = receivedPerMonth(plan, paymentsOf);
    if (!srvAll) return local;
    const m = new Map<string, { total: number; down: number }>();
    for (const x of srvAll.byMonth) if (x.planReceived) m.set(x.month, { total: x.planReceived, down: Math.min(local.get(x.month)?.down ?? 0, x.planReceived) });
    return m;
  }, [plan, paymentsOf, srvAll]);

  // Karusel va diagramma bir xil oylarni ko'rsatadi: bu oydan 5 oy oldin — 6 oy keyin (bor oylar).
  const months = useMemo(() => reportWindow(cash.timeline, current), [cash, current]);

  // Diagramma: har oy qancha kelishi kerak, qanchasi to'landi.
  const chart = useMemo<BarItem[]>(
    () =>
      months.map((m) => {
        const paid = Math.max(0, m.due - m.left);
        const past = m.key < current;
        return {
          key: m.key,
          label: monthShort(m.key),
          values: [paid, past ? 0 : m.left, past ? m.left : 0],
          top: m.due ? compactMoney(m.due) : '—',
          active: m.key === month,
          title: `${formatMonthYear(m.key)}: kelishi kerak ${formatMoney(m.due)}, to‘landi ${formatMoney(paid)}, qoldi ${formatMoney(m.left)}`,
        };
      }),
    [months, current, month],
  );

  const selectMonth = (key: string) => {
    if (key === month) return;
    setMonth(key);
    setShown(PAGE);
    setShowOlder(false);
    setShowReceived(false);
  };
  const openTable = (key: string) => {
    selectMonth(key);
    requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const statusOf = (r: DueRow): Status =>
    summaryOf(r.sale).isClosed ? 'closed' : r.left === 0 ? 'paid' : r.due < t ? 'late' : r.due === t ? 'today' : 'wait';
  const rows = cash.timeline.find((m) => m.key === month)?.rows ?? [];
  const unpaidCount = rows.filter((r) => r.left > 0).length;

  const list = useMemo(
    () =>
      rows
        .filter((r) => (filter === 'all' ? true : filter === 'paid' ? r.left === 0 : r.left > 0) && matchesSale(r.sale, q))
        .sort((a, b) => ORDER[statusOf(a)] - ORDER[statusOf(b)] || a.due.localeCompare(b.due) || b.left - a.left),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, filter, q, t, summaryOf],
  );

  const received = useMemo(() => {
    const items = [...plan, ...planCancelled].flatMap((sale) => paymentsOf(sale.id).filter((p) => !p.isVoided && monthKey(p.date) === month).map((p) => ({ sale, p, amount: effectiveAmount(p) })));
    // Ro'yxat summasi — ro'yxatdagi to'lovlar yig'indisi; server oy jami farq qilsa — ro'yxat ostida izoh.
    const refund = refunds.get(month) ?? 0;
    const sum = items.reduce((a, x) => a + x.amount, 0) - refund;
    const differs = rowsDifferFromServer(srvAll ? (receivedByMonth.get(month)?.total ?? 0) : null, sum);
    return { items: items.sort((a, b) => b.p.date.localeCompare(a.p.date)), sum, refund, differs };
  }, [plan, planCancelled, refunds, paymentsOf, month, srvAll, receivedByMonth]);

  // Tanlangan oydan oldingi oylarda to'lanmay qolgan qarzlar.
  const older = useMemo(() => cash.overdueRows.filter((r) => monthKey(r.due) < month).sort((a, b) => a.due.localeCompare(b.due)), [cash, month]);
  const olderSum = older.reduce((a, r) => a + r.left, 0);
  const olderClients = new Set(older.map((r) => r.sale.id)).size;

  if (loading && !lastLoaded) return <ReportPageSkeleton />;

  return (
    <div className="page">
      <PageHeader title="Hisobot" subtitle="Nasiya — oyma-oy to‘lanadigan sotuvlar (1 oylik bo‘lsa ham). Pul to‘liq berilganlari — “Naqd” bo‘limida" />
      <ReportTabs active="nasiya" />
      <div className="hero-cash card">
        <div>
          <span className="hero-label">Nasiyadagi pullar (ko‘chada)</span>
          <strong className="hero-value">{formatMoney(cash.debt)}</strong>
          <span className="hero-sub">{cash.activeClients} ta mijozda qarz bor</span>
        </div>
        <button type="button" className="hero-link" onClick={() => nav('/clients?tab=plan')}>
          Nasiya mijozlarni ko‘rish <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid stats-3">
        <Stat label="Bugungi tushum" value={som(cash.collectedToday)} sub={cash.todayCount ? `${cash.todayCount} ta to‘lov` : 'Hali to‘lov yo‘q'} tone="ok" icon={<Banknote size={18} />} />
        <Stat label="Shu oy tushdi" value={som(collectedThisMonth)} sub={`${paidThisMonthCount} ta to‘lov`} tone="ok" icon={<Coins size={18} />} />
        <Stat
          label="Kechikkan to‘lovlar"
          value={som(cash.overdue)}
          sub={cash.overdueClients ? `${cash.overdueClients} ta mijoz` : 'Kechikkan to‘lov yo‘q'}
          tone={cash.overdue ? 'bad' : 'ok'}
          icon={<AlertTriangle size={18} />}
          onClick={cash.overdue ? () => nav('/clients?tab=debtors') : undefined}
        />
      </div>

      <Card>
        <div className="card-head">
          <h3 className="section-title">Oyma-oy nasiya to‘lovlari</h3>
        </div>
        <SimpleBars
          series={[
            { name: 'To‘landi', color: 'var(--ok)' },
            { name: 'Kutilmoqda', color: 'var(--accent)' },
            { name: 'To‘lanmagan (kechikkan)', color: 'var(--bad)' },
          ]}
          items={chart}
          onPick={openTable}
        />
        <p className="chart-hint">Ustun ustidagi summa — o‘sha oyda mijozlar to‘lashi kerak bo‘lgan pul. Yashil qismi to‘langan, ko‘k — hali muddati kelmagan, qizil — kechikkan. Ustunni bossangiz, o‘sha oy ro‘yxati ochiladi.</p>
      </Card>

      <div className="split">
        <div className="stack min0">
          <MonthCarousel months={months} active={month} describe={(m) => planSlide(m, receivedByMonth.get(m.key))} onActive={selectMonth} onOpen={openTable} />
          <p className="chart-hint" style={{ marginTop: -4 }}>
            <b>Reja / Tushdi</b> — muddati shu oyga to‘g‘ri kelgan oylik to‘lovlar va ularning to‘langan qismi. <b>Kassaga jami</b> — shu oyda amalda olingan
            barcha nasiya puli: boshlang‘ich to‘lovlar va boshqa oylar qarzi uchun berilgan pul ham. Shuning uchun u “Tushdi”dan katta bo‘lishi mumkin.
          </p>

          {/* Tanlangan oyning to'lovlar jadvali — shu yerda */}
          <Card>
            <div ref={tableRef} className="row between center-y wrap gap-s" style={{ scrollMarginTop: 80 }}>
              <h3 className="section-title" style={{ margin: 0 }}>
                {formatMonthYear(month)} — to‘lovlar jadvali
              </h3>
              <span className="muted small">
                {rows.length} ta mijoz · {unpaidCount ? `${unpaidCount} tasi to‘lamagan` : 'hammasi to‘lagan'}
              </span>
            </div>
            {rows.length === 0 ? (
              <p className="muted" style={{ padding: '14px 2px 4px' }}>
                {formatMonthYear(month)} oyida nasiya to‘lovi yo‘q
              </p>
            ) : (
              <>
                <div className="toolbar" style={{ marginTop: 12 }}>
                  <SearchBox
                    value={q}
                    onChange={(v) => {
                      setQ(v);
                      setShown(PAGE);
                    }}
                    placeholder="Ism, telefon, mashina yoki raqam"
                  />
                  <Segmented
                    value={filter}
                    onChange={(v) => {
                      setFilter(v);
                      setShown(PAGE);
                    }}
                    items={[
                      { value: 'all', label: `Hammasi (${rows.length})` },
                      { value: 'unpaid', label: `To‘lamagan (${unpaidCount})` },
                      { value: 'paid', label: `To‘lagan (${rows.length - unpaidCount})` },
                    ]}
                  />
                </div>
                {list.length === 0 ? (
                  <p className="muted small" style={{ padding: '12px 2px' }}>
                    Hech kim topilmadi
                  </p>
                ) : (
                  list.slice(0, shown).map((r) => <DueLine key={`${r.sale.id}-${r.due}`} r={r} st={statusOf(r)} onOpen={() => nav(`/clients/${r.sale.id}`)} />)
                )}
                {list.length > shown && (
                  <Button variant="ghost" block onClick={() => setShown((n) => n + PAGE * 2)}>
                    Yana ko‘rsatish — qolgan {list.length - shown} ta
                  </Button>
                )}
              </>
            )}
          </Card>

          {older.length > 0 && (
            <Card className="n-older">
              <Toggle open={showOlder} onClick={() => setShowOlder((v) => !v)} title={`Oldingi oylardan qolgan qarz — ${olderClients} ta mijoz`} hint={`${formatMonthYear(month)} dan oldin to‘lanmagan oylar`} value={`${formatMoney(olderSum)}`} tone="bad" />
              {showOlder && <Paged items={older} render={(r) => <DueLine key={`${r.sale.id}-${r.due}`} r={r} st="late" showMonth onOpen={() => nav(`/clients/${r.sale.id}`)} />} />}
            </Card>
          )}

          <Card>
            <Toggle open={showReceived} onClick={() => setShowReceived((v) => !v)} title={`${formatMonthYear(month)} — kassaga tushgan pullar`} hint={`Shu oyda olingan nasiya to‘lovlari (oldingi oylar qarzi uchun berilgani ham)${received.refund > 0 ? ` · mijozga qaytarildi −${formatMoney(received.refund)}` : ''}`} value={`${formatMoney(received.sum)}`} tone="ok" />
            {showReceived &&
              (received.items.length === 0 ? (
                <p className="muted small" style={{ paddingTop: 10 }}>
                  Bu oyda nasiyadan pul tushmagan
                </p>
              ) : (
                <Paged
                  items={received.items}
                  render={({ sale, p, amount }) => (
                    <button type="button" key={p.id} className="list-row clickable n-line" onClick={() => nav(`/clients/${sale.id}`)}>
                      <Avatar name={sale.buyerName} tone="ok" />
                      <div className="grow min0">
                        <b className="ellipsis">{sale.buyerName}</b>
                        <span className="muted small ellipsis">
                          {saleCarTitle(sale)} · {formatDate(p.date)}
                        </span>
                      </div>
                      <b className="n-amount">{formatMoney(amount)}</b>
                      <Pill tone="ok">{KIND_LABEL[p.kind] ?? 'To‘lov'}</Pill>
                    </button>
                  )}
                />
              ))}
            {received.differs && (
              <p className="muted small" style={{ paddingTop: 10, margin: 0 }}>
                {rowsVsServerNote('Ro‘yxat')}
              </p>
            )}
          </Card>
        </div>

        <aside className="side-col">
          <Card>
            <h3 className="section-title">Mashinalar</h3>
            <div className="mini-stats">
              <button type="button" onClick={() => nav('/cars')}>
                <CarIcon size={18} />
                <span>Omborda</span>
                <b>{stock.length}</b>
              </button>
              <button type="button" onClick={() => nav('/clients?tab=plan')}>
                <HandCoins size={18} />
                <span>Shu oy nasiyaga sotildi</span>
                <b>{soldThisMonth}</b>
              </button>
              <button type="button" onClick={() => nav('/clients?tab=plan')}>
                <Wallet size={18} />
                <span>Jami nasiya</span>
                <b>{srvAll ? srvAll.cash.planSales.soldCount : plan.length}</b>
              </button>
            </div>
          </Card>
          <Card onClick={() => nav('/clients?tab=debtors')}>
            <div className="row gap center-y">
              <span className="list-icon bad">
                <AlertTriangle size={18} />
              </span>
              <div className="grow left">
                <b>Qarzdorlar</b>
                <span className="muted small">Kechikkanlar va bugun to‘laydiganlar</span>
              </div>
              <ChevronRight size={18} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function Toggle({ open, onClick, title, hint, value, tone }: { open: boolean; onClick: () => void; title: string; hint: string; value: string; tone: 'ok' | 'bad' }) {
  return (
    <button type="button" className="n-toggle" onClick={onClick} aria-expanded={open}>
      <div className="left min0">
        <b className={tone === 'bad' ? 't-bad' : ''}>{title}</b>
        <span className="muted small">{hint}</span>
      </div>
      <span className="row gap-s center-y">
        <b className={`t-${tone}`}>{value}</b>
        {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </span>
    </button>
  );
}

function Paged<T>({ items, render }: { items: T[]; render: (item: T) => React.ReactNode }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      {items.slice(0, shown).map(render)}
      {items.length > shown && (
        <Button variant="ghost" block onClick={() => setShown((n) => n + PAGE * 2)}>
          Yana ko‘rsatish — qolgan {items.length - shown} ta
        </Button>
      )}
    </>
  );
}

function DueLine({ r, st, onOpen, showMonth }: { r: DueRow; st: Status; onOpen: () => void; showMonth?: boolean }) {
  const s = STATUS[st];
  const partial = r.left > 0 && r.left < r.amount;
  return (
    <button type="button" className={`list-row clickable n-line${st === 'closed' ? ' is-closed' : ''}`} onClick={onOpen}>
      <Avatar name={r.sale.buyerName} tone={s.tone === 'muted' ? 'accent' : s.tone} />
      <div className="grow min0">
        <b className="ellipsis">{r.sale.buyerName}</b>
        <span className="muted small ellipsis">
          {saleCarTitle(r.sale)} · {showMonth ? formatMonthYear(monthKey(r.due)) : formatDate(r.due)}
        </span>
      </div>
      <div className="n-amount">
        <b className={st === 'late' ? 't-bad' : st === 'closed' ? 't-closed' : ''}>{formatMoney(st === 'paid' || st === 'closed' ? r.amount : r.left)}</b>
        {partial && <span className="muted small">{formatMoney(r.amount - r.left)} to‘lagan</span>}
      </div>
      <Pill tone={s.tone}>{partial && st !== 'paid' && st !== 'closed' ? 'Qisman' : s.pill}</Pill>
    </button>
  );
}
