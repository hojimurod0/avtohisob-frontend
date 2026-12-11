// Naqd hisobot — Nasiya hisobot bilan bir xil tartibda:
// tepada asosiy karta va 3 ta ko'rsatkich, o'rtada oylar karuseli, ostida tanlangan oyning tushumlari.
// Naqd: pul to'liq bir yo'la berilgan sotuvlar (isCashLike). Oy kiritilganlari — NasiyaReportPage.
// BL-01: tushum summalari (jami, oyma-oy, shu oy) va "sotildi" soni serverdan (`GET /reports/profit`:
// `cash.cash_sales`, `by_month[].cash_received`). To'lovlar ro'yxati (va uning summasi), to'lovlar soni (oyma-oy) va
// kechikkanlar — ilovadagi ma'lumotdan. Server javob bermasa (offline/xato) — hammasi avvalgidek ilovada hisoblanadi (zaxira).
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Banknote, Car as CarIcon, ChevronRight, Coins, HandCoins, Wallet } from 'lucide-react';
import type { Payment, Sale } from '../api/types';
import { MonthCarousel, type CarouselMonth, type SlideView } from '../components/MonthCarousel';
import { ReportTabs } from '../components/ReportTabs';
import { SimpleBars } from '../components/SimpleBars';
import { Avatar, Button, Card, PageHeader, Pill, ReportPageSkeleton, SearchBox, Segmented, Stat } from '../components/ui';
import { addMonthKey, formatDate, formatMonthYear, monthDiff, monthKey, monthShort, today } from '../lib/dates';
import { compactMoney, formatMoney, som } from '../lib/format';
import { refundsByMonth } from '../lib/saleCancel';
import { effectiveAmount, isPlan, KIND_LABEL, matchesSale, saleCarTitle } from '../lib/installment';
import { isCashLike } from '../lib/legacy';
import { monthRange } from '../lib/profitReport';
import { useApp } from '../store/app';
import { rowsDifferFromServer, rowsVsServerNote, useProfitReport } from '../store/profitReport';

type Filter = 'all' | 'cash' | 'short';

interface Row {
  sale: Sale;
  payment: Payment;
  amount: number;
}

interface CashMonth extends CarouselMonth {
  received: number;
  payments: number;
  sold: number;
}

const PAGE = 30;


export default function IncomePage() {
  const { sales, cancelledSales, stock, paymentsOf, summaryOf, loading, lastLoaded } = useApp();

  const nav = useNavigate();
  const t = today();
  const current = monthKey(t);
  const [month, setMonth] = useState(current);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(PAGE);
  const tableRef = useRef<HTMLDivElement>(null);

  const own = useMemo(() => sales.filter(isCashLike), [sales]);
  // M-1: bekor qilingan naqd sotuvlar — to'lovlari tarixda (kassada), qaytarilgani bekor qilingan oyda chiqim.
  const ownCancelled = useMemo(() => cancelledSales.filter(isCashLike), [cancelledSales]);
  const refunds = useMemo(() => refundsByMonth(ownCancelled), [ownCancelled]);

  // Server hisoboti: butun davr (jami va oylar) + shu oy (sotildi soni). null — zaxira (ilovadagi hisob).
  const allTime = useProfitReport({});
  const thisMonth = useProfitReport(monthRange(current));
  const srvAll = allTime.source === 'server' ? allTime.report : null;
  const srvMonth = thisMonth.source === 'server' && !thisMonth.stale ? thisMonth.report : null;
  const srvReceived = useMemo(() => (srvAll ? new Map(srvAll.byMonth.map((m) => [m.month, m.cashReceived])) : null), [srvAll]);

  // Barcha naqd tushumlar (void qilingan to'lovlarsiz; bekor qilingan sotuvlarniki ham — M-1).
  const rows = useMemo(() => {
    const list: Row[] = [];
    for (const sale of [...own, ...ownCancelled]) for (const payment of paymentsOf(sale.id)) if (!payment.isVoided) list.push({ sale, payment, amount: effectiveAmount(payment) });
    return list.sort((a, b) => b.payment.date.localeCompare(a.payment.date));
  }, [own, ownCancelled, paymentsOf]);

  // Oylar: birinchi sotuv/tushum oyidan bu oygacha, ketma-ket.
  const months = useMemo<CashMonth[]>(() => {
    const keys = [...rows.map((r) => monthKey(r.payment.date)), ...own.map((s) => monthKey(s.saleDate)), current].sort();
    const out: CashMonth[] = [];
    for (let k = keys[0]; k <= current; k = addMonthKey(k, 1)) {
      const inMonth = rows.filter((r) => monthKey(r.payment.date) === k);
      const received = srvReceived ? (srvReceived.get(k) ?? 0) : inMonth.reduce((a, r) => a + r.amount, 0) - (refunds.get(k) ?? 0);
      out.push({ key: k, kind: monthDiff(current, k), received, payments: inMonth.length, sold: own.filter((s) => monthKey(s.saleDate) === k).length });
    }
    return out;
  }, [rows, own, current, srvReceived, refunds]);
  const maxReceived = Math.max(1, ...months.map((m) => m.received));
  const describe = (m: CashMonth): SlideView => ({
    head: m.kind === 0 ? 'Bu oy tushumi' : 'Natija',
    pct: null,
    fraction: m.received / maxReceived,
    tone: m.received > 0 ? 'ok' : 'accent',
    nums: [
      { label: 'Tushdi', value: m.received ? compactMoney(m.received) : '—', cls: 't-ok' },
      { label: 'Sotildi', value: `${m.sold} ta` },
      { label: 'To‘lovlar', value: `${m.payments} ta` },
    ],
    note: m.received ? `${m.sold} ta mashina naqdga sotildi` : m.kind === 0 ? 'Bu oyda hali naqd tushum yo‘q' : 'Bu oyda naqd tushum bo‘lmagan',
    button: 'Shu oy tushgan pullarni ko‘rish ↓',
  });

  const totals = useMemo(() => {
    const todayRows = rows.filter((r) => r.payment.date === t);
    const monthRows = rows.filter((r) => monthKey(r.payment.date) === current);
    const late = own.filter((s) => summaryOf(s).isOverdue);
    return {
      all: srvAll ? srvAll.cash.cashSales.received : rows.reduce((a, r) => a + r.amount, 0) - [...refunds.values()].reduce((a, x) => a + x, 0),
      allSold: srvAll ? srvAll.cash.cashSales.soldCount : own.length,
      today: todayRows.reduce((a, r) => a + r.amount, 0),
      todayCount: todayRows.length,
      month: srvMonth ? srvMonth.cash.cashSales.received : monthRows.reduce((a, r) => a + r.amount, 0) - (refunds.get(current) ?? 0),
      monthCount: srvMonth ? srvMonth.cash.cashSales.paymentsCount : monthRows.length,
      overdue: late.reduce((a, s) => a + summaryOf(s).overdueAmount, 0),
      overdueClients: late.length,
      soldThisMonth: srvMonth ? srvMonth.cash.cashSales.soldCount : own.filter((s) => monthKey(s.saleDate) === current).length,
    };
  }, [rows, own, refunds, summaryOf, t, current, srvAll, srvMonth]);

  const selectMonth = (key: string) => {
    if (key === month) return;
    setMonth(key);
    setShown(PAGE);
  };
  const openTable = (key: string) => {
    selectMonth(key);
    requestAnimationFrame(() => tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const monthRows = rows.filter((r) => monthKey(r.payment.date) === month);
  const shortCount = monthRows.filter((r) => isPlan(r.sale)).length;
  const list = monthRows.filter((r) => (filter === 'all' ? true : filter === 'short' ? isPlan(r.sale) : !isPlan(r.sale)) && matchesSale(r.sale, q));
  // Ro'yxat sarlavhasidagi summa — ro'yxatdagi to'lovlar yig'indisi; server oy jami farq qilsa — ro'yxat ostida izoh.
  const monthRefund = refunds.get(month) ?? 0;
  const monthSum = monthRows.reduce((a, r) => a + r.amount, 0) - monthRefund;
  const monthDiffers = rowsDifferFromServer(srvReceived ? (srvReceived.get(month) ?? 0) : null, monthSum);


  if (loading && !lastLoaded) return <ReportPageSkeleton />;

  return (
    <div className="page">
      <PageHeader title="Hisobot" subtitle="Naqd — pul to‘liq bir yo‘la berilgan sotuvlar. Oyma-oy to‘lanadiganlari — “Nasiya” bo‘limida" />
      <ReportTabs active="naqd" />
      <div className="hero-cash card">
        <div>
          <span className="hero-label">Naqd tushgan pullar (jami)</span>
          <strong className="hero-value">{formatMoney(totals.all)}</strong>
          <span className="hero-sub">{totals.allSold} ta naqd sotuv</span>
        </div>
        <button type="button" className="hero-link" onClick={() => nav('/clients?tab=cash')}>
          Naqd mijozlarni ko‘rish <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid stats-3">
        <Stat label="Bugungi tushum" value={som(totals.today)} sub={totals.todayCount ? `${totals.todayCount} ta to‘lov` : 'Hali to‘lov yo‘q'} tone="ok" icon={<Banknote size={18} />} />
        <Stat label="Shu oy tushdi" value={som(totals.month)} sub={`${totals.monthCount} ta to‘lov`} tone="ok" icon={<Coins size={18} />} />
        <Stat
          label="Kechikkan to‘lovlar"
          value={som(totals.overdue)}
          sub={totals.overdueClients ? `${totals.overdueClients} ta mijoz` : 'Kechikkan to‘lov yo‘q'}
          tone={totals.overdue ? 'bad' : 'ok'}
          icon={<AlertTriangle size={18} />}
          onClick={totals.overdue ? () => nav('/clients?tab=debtors') : undefined}
        />
      </div>

      <Card>
        <div className="card-head">
          <h3 className="section-title">Oyma-oy naqd tushum</h3>
        </div>
        <SimpleBars
          series={[{ name: 'Tushgan pul', color: 'var(--ok)' }]}
          items={months.slice(-8).map((m) => ({
            key: m.key,
            label: monthShort(m.key),
            values: [m.received],
            active: m.key === month,
            title: `${formatMonthYear(m.key)}: ${formatMoney(m.received)} · ${m.sold} ta sotuv`,
          }))}
          onPick={openTable}
        />
        <p className="chart-hint">Har bir ustun — o‘sha oyda naqd tushgan pul. Ustunni bossangiz, o‘sha oy ro‘yxati ochiladi.</p>
      </Card>

      <div className="split">
        <div className="stack min0">
          <MonthCarousel months={months} active={month} describe={describe} onActive={selectMonth} onOpen={openTable} label="Oylar bo‘yicha naqd tushum" />

          <Card>
            <div ref={tableRef} className="row between center-y wrap gap-s" style={{ scrollMarginTop: 80 }}>
              <h3 className="section-title" style={{ margin: 0 }}>
                {formatMonthYear(month)} — tushgan pullar
              </h3>
              <span className="muted small">
                {monthRows.length} ta to‘lov{monthRefund > 0 && <> · mijozga qaytarildi <b className="t-bad">−{formatMoney(monthRefund)}</b></>} · <b className="t-ok">{formatMoney(monthSum)}</b>
              </span>
            </div>
            {monthRows.length === 0 ? (
              <p className="muted" style={{ padding: '14px 2px 4px' }}>
                {formatMonthYear(month)} oyida naqd pul tushmagan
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
                  {shortCount > 0 && (
                  <Segmented
                    value={filter}
                    onChange={(v) => {
                      setFilter(v);
                      setShown(PAGE);
                    }}
                    items={[
                      { value: 'all', label: `Hammasi (${monthRows.length})` },
                      { value: 'cash', label: `Naqd sotuv (${monthRows.length - shortCount})` },
                      { value: 'short', label: `Oylik (${shortCount})` },
                    ]}
                  />
                  )}
                </div>
                {list.length === 0 ? (
                  <p className="muted small" style={{ padding: '12px 2px' }}>
                    Hech kim topilmadi
                  </p>
                ) : (
                  list.slice(0, shown).map(({ sale, payment, amount }) => (
                    <button type="button" key={payment.id} className="list-row clickable n-line" onClick={() => nav(`/clients/${sale.id}`)}>
                      <Avatar name={sale.buyerName} tone="ok" />
                      <div className="grow min0">
                        <b className="ellipsis">{sale.buyerName}</b>
                        <span className="muted small ellipsis">
                          {saleCarTitle(sale)} · {formatDate(payment.date)}
                        </span>
                      </div>
                      <b className="n-amount">{formatMoney(amount)}</b>
                      <Pill tone={isPlan(sale) ? 'accent' : 'ok'}>{KIND_LABEL[payment.kind] ?? 'To‘lov'}</Pill>
                    </button>
                  ))
                )}
                {list.length > shown && (
                  <Button variant="ghost" block onClick={() => setShown((n) => n + PAGE * 2)}>
                    Yana ko‘rsatish — qolgan {list.length - shown} ta
                  </Button>
                )}
              </>
            )}
            {monthDiffers && (
              <p className="muted small" style={{ padding: '10px 2px 0', margin: 0 }}>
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
              <button type="button" onClick={() => nav('/clients?tab=cash')}>
                <HandCoins size={18} />
                <span>Shu oy naqdga sotildi</span>
                <b>{totals.soldThisMonth}</b>
              </button>
              <button type="button" onClick={() => nav('/clients?tab=cash')}>
                <Wallet size={18} />
                <span>Jami naqd sotuv</span>
                <b>{totals.allSold}</b>
              </button>
            </div>
          </Card>
          <Card onClick={() => nav('/nasiya')}>
            <div className="row gap center-y">
              <span className="list-icon accent">
                <Wallet size={18} />
              </span>
              <div className="grow left">
                <b>Nasiya hisobot</b>
                <span className="muted small">Ko‘chadagi pul va oyma-oy to‘lovlar</span>
              </div>
              <ChevronRight size={18} />
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
