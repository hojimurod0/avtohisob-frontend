import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Banknote, Car as CarIcon, ChevronDown, ChevronRight, ChevronUp, Coins, HandCoins, PiggyBank, RefreshCw, Wallet } from 'lucide-react';
import { Button, Card, PageHeader, Progress, Stat } from '../components/ui';
import { formatDate, formatMonthYear, monthKey, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { computeCash } from '../lib/kassa';
import { useApp } from '../store/app';

export default function ReportPage() {
  const { sales, stock, summaryOf, paymentsOf, cashReport, reload, loading } = useApp();
  const nav = useNavigate();
  const t = today();
  const cur = monthKey(t);
  const cash = useMemo(() => computeCash(sales, summaryOf, paymentsOf, cashReport, t), [sales, summaryOf, paymentsOf, cashReport, t]);
  const soldThisMonth = sales.filter((s) => monthKey(s.saleDate) === cur).length;
  const collectedPart = cash.dueThisMonth ? (cash.dueThisMonth - cash.leftThisMonth) / cash.dueThisMonth : 0;
  const [allMonths, setAllMonths] = useState(false);
    // Ixcham: faqat o'tgan oy va bu oy. "Barcha oylar" bosilganda keyingi va oldingi oylar ham ochiladi.
  const short = cash.timeline.filter((m) => m.kind === -1 || m.kind === 0);
  const months = allMonths ? cash.timeline : short;
  const hidden = cash.timeline.length - short.length;

  return (
    <div className="page">
      <PageHeader
        title="Hisobot"
        subtitle={`Kassa · ${formatDate(t)}`}
        actions={
          <Button variant="ghost" icon={<RefreshCw size={16} />} loading={loading} onClick={() => void reload()}>
            Yangilash
          </Button>
        }
      />

      <div className="hero-cash card">
        <div>
          <span className="hero-label">Nasiyadagi pullar (ko‘chada)</span>
          <strong className="hero-value">{formatMoney(cash.debt)} so‘m</strong>
          <span className="hero-sub">{cash.activeClients} ta mijozda qarz bor</span>
        </div>
        <button type="button" className="hero-link" onClick={() => nav('/report/street')}>
          Ko‘rish <ChevronRight size={16} />
        </button>
      </div>

      <div className="grid stats-3">
        <Stat label="Bugungi tushum" value={`${formatMoney(cash.collectedToday)}`} sub={cash.todayCount ? `${cash.todayCount} ta to‘lov` : 'Hali to‘lov yo‘q'} tone="ok" icon={<Banknote size={18} />} onClick={() => nav('/report/today')} />
        <Stat label="Shu oy tushdi" value={formatMoney(cash.collectedThisMonth)} sub={`${cash.thisMonthPaid.length} ta to‘lov`} tone="accent" icon={<Coins size={18} />} onClick={() => nav('/report/paid')} />
        <Stat
          label="Kechikkan to‘lovlar"
          value={formatMoney(cash.overdue)}
          sub={cash.overdueClients ? `${cash.overdueClients} ta mijoz` : 'Kechikkan to‘lov yo‘q'}
          tone={cash.overdue ? 'bad' : 'ok'}
          icon={<AlertTriangle size={18} />}
          onClick={() => nav('/report/overdue')}
        />
      </div>

      <div className="split">
        <div className="stack">
          <Card>
            <div className="row between center-y">
              <h3 className="section-title">{formatMonthYear(cur)} — oylik to‘lovlar</h3>
              <Button size="sm" variant="ghost" onClick={() => nav(`/report/month-${cur}`)}>
                Batafsil <ChevronRight size={16} />
              </Button>
            </div>
            <div className="month-now">
              <button type="button" onClick={() => nav(`/report/month-${cur}`)}>
                <span>Kelishi kerak</span>
                <b>{formatMoney(cash.dueThisMonth)}</b>
              </button>
              <button type="button" onClick={() => nav(`/report/left-${cur}`)}>
                <span>Qoldi</span>
                <b className={cash.leftThisMonth ? 't-warn' : 't-ok'}>{formatMoney(cash.leftThisMonth)}</b>
              </button>
              <div>
                <span>To‘landi</span>
                <b className="t-ok">{formatMoney(Math.max(0, cash.dueThisMonth - cash.leftThisMonth))}</b>
              </div>
            </div>
            <Progress value={collectedPart} tone="ok" />
          </Card>

          <Card>
            <h3 className="section-title">Oyma-oy kelishi kerak bo‘lgan pul</h3>
            <div className="timeline">
              {months.map((m) => (
                <button type="button" key={m.key} className={`tl-row${m.kind === 0 ? ' current' : m.kind < 0 ? ' past' : ''}`} onClick={() => nav(`/report/month-${m.key}`)}>
                  <div className="tl-month">
                    <b>{formatMonthYear(m.key)}</b>
                    <span className="muted small">{m.kind === 0 ? 'Bu oy' : m.kind < 0 ? 'O‘tgan oy' : m.kind === 1 ? 'Keyingi oy' : `${m.kind} oydan keyin`}</span>
                  </div>
                  <div className="tl-bar">
                    <Progress value={m.due ? (m.due - m.left) / m.due : 0} tone={m.kind < 0 && m.left > 0 ? 'bad' : 'ok'} />
                  </div>
                  <div className="r">
                    {m.due ? (
                      <>
                        <b>{formatMoney(m.kind < 0 ? m.left : m.kind === 0 ? m.due : m.left)}</b>
                        <span className="muted small">
                          {m.kind < 0 ? (m.left ? `${m.clients} kishi to‘lamadi` : 'Hammasi to‘landi ✓') : `${m.clients} kishi`}
                        </span>
                      </>
                    ) : (
                      <span className="muted small">Bu oyda oylik to‘lov yo‘q</span>
                    )}
                  </div>
                  <ChevronRight size={16} className="muted" />
                </button>
              ))}
            </div>
            {hidden > 0 && (
              <Button variant="ghost" block icon={allMonths ? <ChevronUp size={16} /> : <ChevronDown size={16} />} onClick={() => setAllMonths((v) => !v)}>
                {allMonths ? 'Yig‘ish' : `Barcha oylar (${hidden} ta)`}
              </Button>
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
              <button type="button" onClick={() => nav('/clients')}>
                <HandCoins size={18} />
                <span>Shu oy sotildi</span>
                <b>{soldThisMonth}</b>
              </button>
              <button type="button" onClick={() => nav('/clients')}>
                <Wallet size={18} />
                <span>Jami sotilgan</span>
                <b>{sales.length}</b>
              </button>
            </div>
          </Card>
          <Card onClick={() => nav('/report/profit')} className="profit-link">
            <div className="row gap center-y">
              <span className="list-icon ok">
                <PiggyBank size={18} />
              </span>
              <div className="grow left">
                <b>Foyda hisoboti</b>
                <span className="muted small">Sotuv summasi, tannarx va sof foyda oylar bo‘yicha</span>
              </div>
              <ChevronRight size={18} />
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
