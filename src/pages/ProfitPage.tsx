import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronLeft, ChevronRight, Info, PiggyBank } from 'lucide-react';
import { Banner, Button, Card, Empty, IconButton, PageHeader, Pill, Stat } from '../components/ui';
import { addMonthKey, formatDate, formatMonthYear, monthKey, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { isPlan } from '../lib/installment';
import { plateText } from '../lib/plate';
import { profitForMonth } from '../lib/profit';
import { useApp } from '../store/app';

export default function ProfitPage() {
  const { sales, cars, summaryOf } = useApp();
  const nav = useNavigate();
  const [month, setMonth] = useState(monthKey(today()));
  const current = monthKey(today());
  const p = useMemo(
    () =>
      profitForMonth(
        sales,
        month,
        (id) => cars.find((c) => c.id === id)?.totalExpenses ?? 0,
        (s) => summaryOf(s).paid,
      ),
    [sales, cars, month, summaryOf],
  );

  return (
    <div className="page">
      <PageHeader
        title="Foyda"
        subtitle="Sotilgan mashinalar bo‘yicha sof foyda"
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
      />
      <div className="month-switch card">
        <IconButton label="Oldingi oy" onClick={() => setMonth(addMonthKey(month, -1))}>
          <ChevronLeft size={20} />
        </IconButton>
        <b>{formatMonthYear(month)}</b>
        <IconButton label="Keyingi oy" onClick={() => setMonth(addMonthKey(month, 1))} disabled={month >= current}>
          <ChevronRight size={20} />
        </IconButton>
      </div>

      <div className="grid stats-4">
        <Stat label="Sotuv summasi" value={formatMoney(p.revenue)} sub={`${p.items.length} ta mashina`} icon={<PiggyBank size={18} />} tone="accent" />
        <Stat label="Tannarx" value={formatMoney(p.cost)} sub="olingan narx + xarajatlar" />
        <Stat label="Sof foyda" value={formatMoney(p.profit)} sub={p.cost ? `${p.margin.toFixed(1)}% ustama` : undefined} tone={p.profit >= 0 ? 'ok' : 'bad'} />
        <Stat label="Qo‘lga tushgan foyda" value={formatMoney(p.realized)} sub={p.pending > 0 ? `Nasiyada (hali tushmagan): ${formatMoney(p.pending)}` : undefined} tone="ok" />
      </div>

      {p.missingCost.length > 0 && (
        <Banner tone="warn" icon={<Info size={18} />}>
          {p.missingCost.length} ta mashinaning olingan narxi yozilmagan — foyda hisobiga kirmadi. Mashinani bosib, “Xarajat qo‘shish” → “Mashina olingan narxi”.
        </Banner>
      )}

      {p.items.length === 0 ? (
        <Empty icon={<PiggyBank size={32} />} title="Bu oy mashina sotilmagan" action={<Button onClick={() => nav('/sell')}>Mashina sotish</Button>} />
      ) : (
        <Card className="table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Mashina</th>
                <th>Xaridor</th>
                <th>Sotildi</th>
                <th className="r">Sotuv summasi</th>
                <th className="r">Tannarx</th>
                <th className="r">Foyda</th>
              </tr>
            </thead>
            <tbody>
              {p.items.map((i) => (
                <tr key={i.sale.id} onClick={() => nav(`/cars/${i.sale.carId}`)} className="clickable">
                  <td>
                    <b>{i.sale.car?.model ?? 'Mashina'}</b>
                    <div className="muted small">{plateText(i.sale.car?.plate ?? '') || 'Raqamsiz'}</div>
                  </td>
                  <td>{i.sale.buyerName}</td>
                  <td>
                    {formatDate(i.sale.saleDate)}
                    <div>
                      <Pill tone={isPlan(i.sale) ? 'warn' : 'ok'}>{isPlan(i.sale) ? 'Nasiya' : 'Naqd'}</Pill>
                    </div>
                  </td>
                  <td className="r">{formatMoney(i.revenue)}</td>
                  <td className="r">{i.hasCost ? formatMoney(i.cost) : <span className="muted">Narx yozilmagan</span>}</td>
                  <td className={`r ${i.hasCost ? (i.profit >= 0 ? 't-ok' : 't-bad') : 'muted'}`}>
                    <b>{i.hasCost ? formatMoney(i.profit) : '—'}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
