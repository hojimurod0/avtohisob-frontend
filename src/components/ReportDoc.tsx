// Hisobot hujjati: xulosa, jadvallar va mashinalar bo'yicha ochiladigan batafsil kartalar.
// Ekranda interaktiv (kartani bossangiz ochiladi), Word fayl uchun — statik (hammasi ochiq).
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { formatDate, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { effectiveAmount } from '../lib/installment';
import { ReportEntryCard } from './ReportEntryCard';
import { carTitle, DASH, Empty, KIND, METHOD, plateOf, type Report, txt } from './reportParts';

export { carTitle, sum, type Entry, type ExpenseRow, type Report } from './reportParts';

export function ReportDoc({ report, dealer, interactive }: { report: Report; dealer: string; interactive: boolean }) {
  const { entries, payments, expenses, totals, bought, sold } = report;
  const years = [...new Set(entries.map((m) => m.date.slice(0, 4)))];
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!interactive || !q) return entries;
    return entries.filter((f) => f.model.toLowerCase().includes(q) || f.plate.toLowerCase().includes(q) || f.car?.sellerName?.toLowerCase().includes(q) || f.sale?.buyerName.toLowerCase().includes(q));
  }, [entries, query, interactive]);
  // Telefonda jadval qatorlari karta bo'ladi: har bir katakka ustun nomi (data-label) yoziladi.
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rootRef.current?.querySelectorAll('table.rd-list').forEach((table) => {
      const heads = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent ?? '');
      table.querySelectorAll('tbody tr').forEach((tr) => {
        Array.from(tr.children).forEach((td, i) => {
          if ((td as HTMLTableCellElement).colSpan > 1) td.removeAttribute('data-label');
          else if (heads[i] && heads[i] !== '№') td.setAttribute('data-label', heads[i]);
        });
      });
    });
  });
  const allOpen = entries.length > 0 && entries.every((m) => openMap[m.key]);
  const toggleAll = () => setOpenMap(Object.fromEntries(entries.map((m) => [m.key, !allOpen])));

  return (
    <div className="report-doc" ref={rootRef}>
      <h1>
        {report.title} — {report.period}
      </h1>
      <p className="rd-meta">
        {dealer} · Tuzilgan sana: {formatDate(today())} · Summalar AQSh dollarida
      </p>

      <table className="rd-summary">
        <tbody>
          <tr>
            <td>Sotib olingan mashinalar</td>
            <td className="num">
              {bought.length} ta · {formatMoney(totals.boughtSum)}
            </td>
          </tr>
          <tr>
            <td>
              Sotilgan mashinalar (naqd {totals.cashCount}, nasiya {totals.planCount})
            </td>
            <td className="num">
              {sold.length} ta · {formatMoney(totals.soldSum)}
            </td>
          </tr>
          <tr>
            <td>Xarajatlar</td>
            <td className="num">{formatMoney(totals.spent)}</td>
          </tr>
          <tr className="rd-total">
            <td>Kassaga tushgan pul</td>
            <td className="num">{formatMoney(totals.received)}</td>
          </tr>
        </tbody>
      </table>

      <h2>Mashinalar ro‘yxati</h2>
      <table className="rd-list">
        <thead>
          <tr>
            <th>№</th>
            <th>Sana</th>
            <th>Mashina</th>
            <th>Davlat raqami</th>
            <th>Kimdan olingan</th>
            <th>Kimga sotilgan</th>
            <th className="num">Sotuv narxi</th>
            <th className="num">Qoldiq</th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 && <Empty cols={8}>Bu davrda mashina olinmagan va sotilmagan</Empty>}
          {years.map((y) => (
            <Fragment key={y}>
              <tr className="rd-year">
                <td colSpan={8}>{y}-yil</td>
              </tr>
              {entries.map((f, i) =>
                f.date.startsWith(y) ? (
                  <tr key={f.key}>
                    <td>{i + 1}</td>
                    <td className="nw">{formatDate(f.date)}</td>
                    <td>{carTitle(f)}</td>
                    <td className="nw">{plateOf(f.plate)}</td>
                    <td>{txt(f.car?.sellerName)}</td>
                    <td>{f.sale ? txt(f.sale.buyerName) : 'Omborda'}</td>
                    <td className="num">{f.sale ? formatMoney(f.sale.price) : DASH}</td>
                    <td className="num">{f.summary ? formatMoney(f.summary.remaining) : DASH}</td>
                  </tr>
                ) : null,
              )}
            </Fragment>
          ))}
        </tbody>
      </table>

      <h2>Kassaga tushgan to‘lovlar</h2>
      <table className="rd-list">
        <thead>
          <tr>
            <th>№</th>
            <th>Sana</th>
            <th>Xaridor</th>
            <th>Mashina</th>
            <th>To‘lov</th>
            <th>Kvitansiya</th>
            <th className="num">Summa</th>
          </tr>
        </thead>
        <tbody>
          {payments.length === 0 && <Empty cols={7}>Bu davrda to‘lov tushmagan</Empty>}
          {payments.map(({ payment: p, sale: s }, i) => (
            <tr key={p.id}>
              <td>{i + 1}</td>
              <td className="nw">{formatDate(p.date)}</td>
              <td>{s.buyerName || DASH}</td>
              <td>{s.car ? `${s.car.model} ${s.car.plate}`.trim() : DASH}</td>
              <td>
                {KIND[p.kind] ?? p.kind} · {METHOD[p.method] ?? p.method}
              </td>
              <td>{p.receiptNumber || DASH}</td>
              <td className="num">{formatMoney(effectiveAmount(p))}</td>
            </tr>
          ))}
          {payments.length > 0 && (
            <tr className="rd-total">
              <td colSpan={6}>Jami</td>
              <td className="num">{formatMoney(totals.received)}</td>
            </tr>
          )}
        </tbody>
      </table>

      <h2>Xarajatlar</h2>
      <table className="rd-list">
        <thead>
          <tr>
            <th>№</th>
            <th>Sana</th>
            <th>Mashina</th>
            <th>Nomi</th>
            <th>Izoh</th>
            <th className="num">Summa</th>
          </tr>
        </thead>
        <tbody>
          {expenses.length === 0 && <Empty cols={6}>Bu davrda xarajat yo‘q</Empty>}
          {expenses.map((x, i) => (
            <tr key={x.id}>
              <td>{i + 1}</td>
              <td className="nw">{formatDate(x.date)}</td>
              <td>{x.car}</td>
              <td>{x.title}</td>
              <td>{x.note || DASH}</td>
              <td className="num">{formatMoney(x.amount)}</td>
            </tr>
          ))}
          {expenses.length > 0 && (
            <tr className="rd-total">
              <td colSpan={5}>Jami</td>
              <td className="num">{formatMoney(totals.spent)}</td>
            </tr>
          )}
        </tbody>
      </table>

      {entries.length > 0 && (
        <div className="rd-section-header">
          <h2>Mashinalar bo‘yicha batafsil ma’lumot ({entries.length} ta)</h2>
          {interactive && (
            <div className="rd-section-tools no-print">
              {entries.length > 5 && (
                <div className="rd-search-box">
                  <Search size={16} className="rd-search-icon" />
                  <input type="text" value={query} onChange={(ev) => setQuery(ev.target.value)} placeholder="Qidirish (nomi, davlat raqami)..." className="rd-search-input" />
                  {query && (
                    <button type="button" onClick={() => setQuery('')} className="rd-search-clear" aria-label="Tozalash">
                      ✕
                    </button>
                  )}
                </div>
              )}
              <button type="button" className="rd-toggle-all-btn" onClick={toggleAll}>
                {allOpen ? 'Barchasini yopish' : 'Barchasini ochish'}
              </button>
            </div>
          )}
        </div>
      )}
      {shown.map((m) => (
        <ReportEntryCard key={m.key} entry={m} index={entries.indexOf(m) + 1} open={interactive ? !!openMap[m.key] : true} onToggle={interactive ? () => setOpenMap((o) => ({ ...o, [m.key]: !o[m.key] })) : undefined} interactive={interactive} />
      ))}
    </div>
  );
}
