// Umumiy hisobot: naqd va nasiya pullari bitta joyda — qancha tushdi, ko'chada qancha qoldi.
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Banknote, Coins, Wallet } from 'lucide-react';
import type { Payment, Sale } from '../api/types';
import { ReportTabs } from '../components/ReportTabs';
import { SimpleBars, type BarItem } from '../components/SimpleBars';
import { Avatar, Button, Card, PageHeader, Pill, ReportPageSkeleton, Stat } from '../components/ui';
import { addMonthKey, formatDate, formatMonthYear, monthKey, monthShort, today } from '../lib/dates';
import { compactMoney, formatMoney } from '../lib/format';
import { effectiveAmount, saleCarTitle } from '../lib/installment';
import { isCashLike } from '../lib/legacy';
import { useApp } from '../store/app';

interface Row {
  sale: Sale;
  payment: Payment;
  amount: number;
  cash: boolean;
}

const PAGE = 30;

export default function ReportAllPage() {
  const { sales, payments, saleById, summaryOf, loading, lastLoaded } = useApp();
  const nav = useNavigate();
  const t = today();
  const current = monthKey(t);
  const [month, setMonth] = useState(current);
  const [shown, setShown] = useState(PAGE);
  const listRef = useRef<HTMLDivElement>(null);

  // Barcha tushumlar (bekor qilingan to'lov va sotuvlarsiz): naqd yoki nasiya belgisi bilan.
  const rows = useMemo(() => {
    const list: Row[] = [];
    for (const p of payments) {
      if (p.isVoided) continue;
      const sale = saleById(p.saleId);
      if (!sale) continue;
      list.push({ sale, payment: p, amount: effectiveAmount(p), cash: isCashLike(sale) });
    }
    return list.sort((a, b) => b.payment.date.localeCompare(a.payment.date));
  }, [payments, saleById]);

  const totals = useMemo(() => {
    const sum = (f: (r: Row) => boolean) => rows.filter(f).reduce((a, r) => a + r.amount, 0);
    let street = 0;
    let overdue = 0;
    let overdueClients = 0;
    for (const s of sales) {
      const sm = summaryOf(s);
      street += sm.remaining;
      if (sm.isOverdue) {
        overdue += sm.overdueAmount;
        overdueClients++;
      }
    }
    const todayRows = rows.filter((r) => r.payment.date === t);
    return {
      all: sum(() => true),
      allCash: sum((r) => r.cash),
      allPlan: sum((r) => !r.cash),
      today: todayRows.reduce((a, r) => a + r.amount, 0),
      todayCount: todayRows.length,
      month: sum((r) => monthKey(r.payment.date) === current),
      monthCash: sum((r) => r.cash && monthKey(r.payment.date) === current),
      monthPlan: sum((r) => !r.cash && monthKey(r.payment.date) === current),
      street,
      overdue,
      overdueClients,
    };
  }, [rows, sales, summaryOf, t, current]);

  // Oxirgi 8 oy: har oy tushgan pul — naqd va nasiya qismi alohida rangda.
  const chart = useMemo<BarItem[]>(() => {
    return Array.from({ length: 8 }, (_, i) => addMonthKey(current, i - 7)).map((k) => {
      const inMonth = rows.filter((r) => monthKey(r.payment.date) === k);
      const cash = inMonth.filter((r) => r.cash).reduce((a, r) => a + r.amount, 0);
      const plan = inMonth.filter((r) => !r.cash).reduce((a, r) => a + r.amount, 0);
      return {
        key: k,
        label: monthShort(k),
        values: [cash, plan],
        top: cash + plan ? compactMoney(cash + plan) : '—',
        active: k === month,
        title: `${formatMonthYear(k)}: jami ${formatMoney(cash + plan)} (naqd ${formatMoney(cash)}, nasiya ${formatMoney(plan)})`,
      };
    });
  }, [rows, current, month]);

  const monthRows = rows.filter((r) => monthKey(r.payment.date) === month);
  const monthCash = monthRows.filter((r) => r.cash).reduce((a, r) => a + r.amount, 0);
  const monthPlan = monthRows.filter((r) => !r.cash).reduce((a, r) => a + r.amount, 0);

  const openMonth = (k: string) => {
    setMonth(k);
    setShown(PAGE);
    requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  if (loading && !lastLoaded) return <ReportPageSkeleton />;

  return (
    <div className="page">
      <PageHeader title="Hisobot" subtitle="Naqd va nasiya pullari birga — qancha tushdi va ko‘chada qancha qoldi" />
      <ReportTabs active="hisobot" />

      <div className="hero-cash card">
        <div>
          <span className="hero-label">Jami tushgan pul (naqd + nasiya)</span>
          <strong className="hero-value">{formatMoney(totals.all)}</strong>
          <span className="hero-sub">
            Naqd {formatMoney(totals.allCash)} · Nasiya {formatMoney(totals.allPlan)}
          </span>
        </div>
      </div>

      <div className="grid stats-4">
        <Stat label="Bugun tushdi" value={formatMoney(totals.today)} sub={totals.todayCount ? `${totals.todayCount} ta to‘lov` : 'Hali to‘lov yo‘q'} tone="ok" icon={<Banknote size={18} />} />
        <Stat
          label="Shu oy tushdi"
          value={formatMoney(totals.month)}
          sub={`Naqd ${formatMoney(totals.monthCash)} · Nasiya ${formatMoney(totals.monthPlan)}`}
          tone="ok"
          icon={<Coins size={18} />}
        />
        <Stat label="Ko‘chadagi pul" value={formatMoney(totals.street)} sub="Mijozlar hali to‘lashi kerak" tone="warn" icon={<Wallet size={18} />} onClick={() => nav('/nasiya')} />
        <Stat
          label="Kechikkan"
          value={formatMoney(totals.overdue)}
          sub={totals.overdueClients ? `${totals.overdueClients} ta mijoz` : 'Kechikkan to‘lov yo‘q'}
          tone={totals.overdue ? 'bad' : 'ok'}
          icon={<AlertTriangle size={18} />}
          onClick={totals.overdue ? () => nav('/clients?tab=debtors') : undefined}
        />
      </div>

      <Card>
        <div className="card-head">
          <h3 className="section-title">Oyma-oy tushgan pul</h3>
        </div>
        <SimpleBars
          series={[
            { name: 'Naqd', color: 'var(--ok)' },
            { name: 'Nasiya', color: 'var(--accent)' },
          ]}
          items={chart}
          onPick={openMonth}
        />
        <p className="chart-hint">Ustun ustidagi summa — o‘sha oyda tushgan jami pul. Yashil — naqd, ko‘k — nasiya to‘lovlari. Ustunni bossangiz, o‘sha oy ro‘yxati ochiladi.</p>
      </Card>

      <Card>
        <div ref={listRef} className="card-head" style={{ scrollMarginTop: 80 }}>
          <h3 className="section-title">{formatMonthYear(month)} — tushgan pullar</h3>
          <span className="muted small">
            {monthRows.length} ta · <b className="t-ok">{formatMoney(monthCash + monthPlan)}</b> (naqd {formatMoney(monthCash)}, nasiya {formatMoney(monthPlan)})
          </span>
        </div>
        {monthRows.length === 0 ? (
          <p className="mini-empty">{formatMonthYear(month)} oyida pul tushmagan</p>
        ) : (
          <div>
            {monthRows.slice(0, shown).map(({ sale, payment, amount, cash }) => (
              <button type="button" key={payment.id} className="list-row clickable n-line" onClick={() => nav(`/clients/${sale.id}`)}>
                <Avatar name={sale.buyerName} tone={cash ? 'ok' : 'accent'} />
                <div className="grow min0">
                  <b className="ellipsis">{sale.buyerName}</b>
                  <span className="muted small ellipsis">
                    {saleCarTitle(sale)} · {formatDate(payment.date)}
                  </span>
                </div>
                <b className="n-amount">{formatMoney(amount)}</b>
                <Pill tone={cash ? 'ok' : 'accent'}>{cash ? 'Naqd' : 'Nasiya'}</Pill>
              </button>
            ))}
            {monthRows.length > shown && (
              <Button variant="ghost" block onClick={() => setShown((n) => n + PAGE * 2)}>
                Yana ko‘rsatish — qolgan {monthRows.length - shown} ta
              </Button>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
