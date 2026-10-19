import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, ListX } from 'lucide-react';
import { Avatar, Card, Empty, IconButton, PageHeader, Pill } from '../components/ui';
import { formatDate, formatMonthYear, monthKey, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { isPlan, METHOD_LABEL } from '../lib/installment';
import { computeCash } from '../lib/kassa';
import { plateText } from '../lib/plate';
import { useApp } from '../store/app';

interface Row {
  key: string;
  saleId: string;
  name: string;
  car: string;
  date: string;
  amount: number;
  sub?: string;
  tone?: 'ok' | 'warn' | 'bad' | 'muted';
  pill?: string;
}

export default function ReportListPage() {
  const { kind = '' } = useParams();
  const { sales, summaryOf, paymentsOf, cashReport } = useApp();
  const nav = useNavigate();
  const t = today();
  const cash = useMemo(() => computeCash(sales, summaryOf, paymentsOf, cashReport, t), [sales, summaryOf, paymentsOf, cashReport, t]);
  const carText = (s: (typeof sales)[number]) => [s.car?.model ?? 'Mashina', plateText(s.car?.plate ?? '')].filter(Boolean).join(' · ');

  const { title, subtitle, rows, total } = useMemo(() => {
    let title = '';
    let rows: Row[] = [];
    if (kind === 'today' || kind === 'paid') {
      const list = kind === 'today' ? cash.today : cash.thisMonthPaid;
      title = kind === 'today' ? 'Bugungi tushum' : `${formatMonthYear(monthKey(t))} — tushgan pul`;
      rows = list
        .map((r) => ({
          key: r.payment.id,
          saleId: r.sale.id,
          name: r.sale.buyerName,
          car: carText(r.sale),
          date: r.payment.date,
          amount: r.amount,
          sub: `${METHOD_LABEL[r.payment.method]}${r.payment.receiptNumber ? ` · ${r.payment.receiptNumber}` : ''}`,
          tone: 'ok' as const,
          pill: r.payment.kind === 'down' ? 'Boshlang‘ich' : r.payment.kind === 'cash' ? 'Naqd sotuv' : 'Oylik',
        }))
        .sort((a, b) => b.date.localeCompare(a.date));
    } else if (kind === 'street') {
      title = 'Nasiyadagi pullar';
      rows = sales
        .filter((s) => !summaryOf(s).isClosed)
        .map((s) => {
          const sum = summaryOf(s);
          return {
            key: s.id,
            saleId: s.id,
            name: s.buyerName,
            car: carText(s),
            date: sum.next?.dueDate ?? s.saleDate,
            amount: sum.remaining,
            sub: isPlan(s) ? `${sum.paidMonths}/${s.months} oy to‘langan` : 'Naqd',
            tone: sum.isOverdue ? ('bad' as const) : ('muted' as const),
            pill: sum.isOverdue ? `${sum.overdueDays} kun kechikdi` : sum.next ? `Keyingi: ${formatDate(sum.next.dueDate)}` : undefined,
          };
        })
        .sort((a, b) => b.amount - a.amount);
    } else if (kind === 'overdue') {
      title = 'Kechikkan to‘lovlar';
      rows = cash.overdueRows.map((r) => ({
        key: `${r.sale.id}-${r.due}`,
        saleId: r.sale.id,
        name: r.sale.buyerName,
        car: carText(r.sale),
        date: r.due,
        amount: r.left,
        sub: r.left < r.amount ? `${formatMoney(r.amount)} dan qolgani` : undefined,
        tone: 'bad' as const,
        pill: 'Kechikdi',
      }));
    } else if (/^(month|left)-\d{4}-\d{2}$/.test(kind)) {
      const key = kind.slice(-7);
      const onlyLeft = kind.startsWith('left');
      const info = cash.timeline.find((m) => m.key === key);
      title = `${formatMonthYear(key)}${onlyLeft ? ' — kimda qoldi' : ' — kim to‘lashi kerak'}`;
      rows = (info?.rows ?? [])
        .filter((r) => !onlyLeft || r.left > 0)
        .map((r) => ({
          key: `${r.sale.id}-${r.due}`,
          saleId: r.sale.id,
          name: r.sale.buyerName,
          car: carText(r.sale),
          date: r.due,
          amount: onlyLeft ? r.left : r.amount,
          sub: r.left === 0 ? 'To‘landi ✓' : r.left < r.amount ? `Qoldi: ${formatMoney(r.left)}` : undefined,
          tone: r.left === 0 ? ('ok' as const) : r.overdue ? ('bad' as const) : r.due === t ? ('warn' as const) : ('muted' as const),
          pill: r.left === 0 ? 'To‘landi' : r.overdue ? 'Kechikdi' : r.due === t ? 'Bugun' : 'Kutilmoqda',
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    }
    return { title, subtitle: `${rows.length} ta yozuv`, rows, total: rows.reduce((a, r) => a + r.amount, 0) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, cash, sales, summaryOf, t]);

  return (
    <div className="page narrow">
      <PageHeader
        title={title || 'Hisobot'}
        subtitle={subtitle}
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
      />
      {rows.length > 0 && (
        <Card className="total-card">
          <span>Jami</span>
          <b>{formatMoney(total)} so‘m</b>
        </Card>
      )}
      {rows.length === 0 ? (
        <Empty icon={<ListX size={32} />} title="Ro‘yxat bo‘sh" message="Bu bo‘limda hozircha yozuv yo‘q" />
      ) : (
        <div className="stack-s">
          {rows.map((r) => (
            <button type="button" key={r.key} className="card clickable report-row" onClick={() => nav(`/clients/${r.saleId}`)}>
              <Avatar name={r.name} tone={r.tone === 'muted' ? 'accent' : r.tone} />
              <div className="grow min0 left">
                <b className="ellipsis">{r.name}</b>
                <span className="muted small ellipsis">{r.car}</span>
                <span className="muted small">
                  {formatDate(r.date)}
                  {r.sub && ` · ${r.sub}`}
                </span>
              </div>
              <div className="r">
                <b className={r.tone && r.tone !== 'muted' ? `t-${r.tone}` : ''}>{formatMoney(r.amount)}</b>
                {r.pill && <Pill tone={r.tone ?? 'muted'}>{r.pill}</Pill>}
              </div>
              <ChevronRight size={16} className="muted" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
