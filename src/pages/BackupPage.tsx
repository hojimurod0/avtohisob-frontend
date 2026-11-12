// Ma'lumotlarni saqlash: hujjat ko'rinishidagi hisobot (olingan va sotilgan mashinalar, kassaga tushgan pul, xarajatlar).
// Kun / hafta / oy / yil bo'yicha ko'rinadi, Word faylga saqlanadi yoki PDF qilib chop etiladi.
// Har bir mashina — nom bilan karta: bossangiz batafsil ma'lumot ochiladi (AvtoDiler'dagi kabi).
import { Fragment, useEffect, useMemo, useState } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ChevronDown, ChevronLeft, ChevronRight, FileText, Printer, Search } from 'lucide-react';
import type { Car, Expense, Payment, Sale } from '../api/types';
import { Button, IconButton, PageHeader, Segmented } from '../components/ui';
import { addMonthKey, formatDate, formatMonthYear, toDateStr, today } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import type { SaleSummary } from '../lib/installment';
import { useApp } from '../store/app';
import { useOverheads } from '../store/overheads';

type Mode = 'day' | 'week' | 'month' | 'year' | 'all';

const DASH = '—';
const fromStr = (s: string) => new Date(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
const addDays = (s: string, n: number) => {
  const d = fromStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
};
/** Hafta dushanbadan boshlanadi. */
const weekStart = (s: string) => addDays(s, -((fromStr(s).getDay() + 6) % 7));

interface Period {
  from: string;
  to: string;
  title: string;
  label: string;
}

function periodOf(mode: Mode, anchor: string, first: string): Period {
  if (mode === 'day') {
    const label = formatDate(anchor);
    return { from: anchor, to: anchor, label, title: anchor === today() ? 'Bugungi hisobot' : 'Kunlik hisobot' };
  }
  if (mode === 'week') {
    const from = weekStart(anchor);
    const to = addDays(from, 6);
    return { from, to, label: `${formatDate(from)} – ${formatDate(to)}`, title: 'Haftalik hisobot' };
  }
  if (mode === 'month') {
    const key = anchor.slice(0, 7);
    return { from: `${key}-01`, to: `${key}-31`, label: formatMonthYear(key), title: 'Oylik hisobot' };
  }
  if (mode === 'year') {
    const y = anchor.slice(0, 4);
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: `${y}-yil`, title: 'Yillik hisobot' };
  }
  return { from: first, to: today(), label: `${formatDate(first)} – ${formatDate(today())}`, title: 'Umumiy hisobot' };
}

function shift(mode: Mode, anchor: string, n: number): string {
  if (mode === 'day') return addDays(anchor, n);
  if (mode === 'week') return addDays(anchor, 7 * n);
  if (mode === 'month') return `${addMonthKey(anchor.slice(0, 7), n)}-01`;
  if (mode === 'year') return `${Number(anchor.slice(0, 4)) + n}-01-01`;
  return anchor;
}

const KIND: Record<string, string> = { down: 'Boshlang‘ich to‘lov', installment: 'Oylik to‘lov', cash: 'Naqd sotuv' };
const METHOD: Record<string, string> = { cash: 'Naqd', card: 'Karta', transfer: 'O‘tkazma' };
const STATE: Record<string, string> = { paid: 'To‘langan', overdue: 'Kechikkan', partial: 'Qisman', upcoming: 'Kutilmoqda' };
const txt = (s?: string | null) => s?.trim() || DASH;
const plateOf = (p?: string) => p?.trim() || 'Raqamsiz';

/** Hisobotdagi bitta mashina yozuvi. */
interface Entry {
  key: string;
  date: string;
  model: string;
  year: number | null;
  plate: string;
  car?: Car;
  sale?: Sale;
  summary?: SaleSummary;
  payments: Payment[];
  purchase: number;
  extra: number;
  profit: number | null;
}

interface ExpenseRow {
  id: string;
  date: string;
  car: string;
  title: string;
  note: string;
  amount: number;
}

interface Report {
  title: string;
  period: string;
  fileName: string;
  bought: Car[];
  sold: Sale[];
  entries: Entry[];
  payments: { payment: Payment; sale: Sale }[];
  expenses: ExpenseRow[];
  totals: { boughtSum: number; soldSum: number; cashCount: number; planCount: number; received: number; spent: number };
}

const sum = <T,>(rows: T[], get: (x: T) => number) => rows.reduce((a, r) => a + get(r), 0);
const carTitle = (e: { model: string; year: number | null }) => [e.model, e.year && `${e.year}-yil`].filter(Boolean).join(', ');

function Kv({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <table className="rd-kv">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <th>{k}</th>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Empty = ({ cols, children }: { cols: number; children: React.ReactNode }) => (
  <tr>
    <td colSpan={cols} className="rd-empty">
      {children}
    </td>
  </tr>
);

function EntryCard({ entry: e, index, open, onToggle, interactive }: { entry: Entry; index: number; open: boolean; onToggle?: () => void; interactive: boolean }) {
  const { car, sale, summary } = e;
  const title = `${index}. ${carTitle(e)} · ${plateOf(e.plate)}`;
  const isPlan = sale?.type === 'plan';
  return (
    <div className={`rd-page ${interactive ? 'rd-page-interactive' : ''}`} style={{ pageBreakBefore: 'always' }}>
      {interactive ? (
        <div
          className="rd-car-accordion-header"
          role="button"
          tabIndex={0}
          onClick={onToggle}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              onToggle?.();
            }
          }}
        >
          <div className="rd-car-accordion-info">
            <h2>{title}</h2>
            <div className="rd-car-badges">
              <span className={`rd-badge ${sale ? 'rd-badge-sold' : 'rd-badge-stock'}`}>{sale ? 'Sotilgan' : 'Omborda'}</span>
              {sale ? <span className="rd-price-tag">{formatMoney(sale.price)}</span> : car && car.price > 0 ? <span className="rd-price-tag">{formatMoney(car.price)}</span> : null}
            </div>
          </div>
          <button
            type="button"
            className="rd-car-accordion-btn"
            aria-expanded={open}
            onClick={(ev) => {
              ev.stopPropagation();
              onToggle?.();
            }}
          >
            <span>{open ? 'Yopish' : 'Batafsil'}</span>
            <ChevronDown size={18} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
          </button>
        </div>
      ) : (
        <h2>{title}</h2>
      )}

      <div className={`rd-car-accordion-content ${open ? 'open' : 'collapsed'}`}>
        <h3>Mashina</h3>
        <Kv
          rows={[
            ['Rusumi', txt(e.model)],
            ['Yili', e.year ?? DASH],
            ['Davlat raqami', plateOf(e.plate)],
            ['Holati', sale ? 'Sotilgan' : 'Omborda'],
            ['Omborga kelgan sana', sale?.legacy ? 'Avvalgi mashina (ilovadan oldin)' : formatDate(car?.createdAt)],
            ['Olingan narxi', e.purchase > 0 ? formatMoney(e.purchase) : DASH],
            ['Xarajatlar (ta’mir, hujjat...)', e.extra > 0 ? formatMoney(e.extra) : DASH],
            ['Sotish narxi (e’lon)', car && car.price > 0 ? formatMoney(car.price) : DASH],
          ]}
        />

        <h3>Kimdan olingan (sotuvchi)</h3>
        <Kv rows={[['Ism', txt(car?.sellerName)], ['Telefon', car?.sellerPhone ? formatPhone(car.sellerPhone) : DASH]]} />

        <h3>Kimga sotilgan (xaridor)</h3>
        {sale && summary ? (
          <Kv
            rows={[
              ['Xaridor', txt(sale.buyerName)],
              ['Telefon', sale.buyerPhone ? formatPhone(sale.buyerPhone) : DASH],
              ['Pasport / ID-karta', txt(sale.passportNumber)],
              ['JShShIR', txt(sale.passportPinfl)],
              ['Sotilgan sana', formatDate(sale.saleDate)],
              ['Shartnoma turi', `${isPlan ? 'Nasiya' : 'Naqd'}${sale.legacy ? ' (avvalgi)' : ''}`],
              ['Sotuv narxi', formatMoney(sale.price)],
              ...(isPlan
                ? ([
                    ['Boshlang‘ich to‘lov', formatMoney(sale.downPayment)],
                    ['Muddat', `${summary.schedule.length} oy`],
                    ['Oylik to‘lov', formatMoney(sale.monthlyPayment)],
                    ['Birinchi to‘lov sanasi', formatDate(sale.firstDueDate)],
                    ['Shartnoma jami', formatMoney(summary.total)],
                  ] as [string, React.ReactNode][])
                : []),
              ['To‘landi', <span className="rd-ok">{formatMoney(summary.paid)}</span>],
              ['Qoldiq qarz', <span className={summary.remaining ? 'rd-bad' : 'rd-ok'}>{formatMoney(summary.remaining)}</span>],
              ['Foyda (sotuv − tannarx)', e.profit === null ? 'Olingan narx kiritilmagan' : <span className={e.profit < 0 ? 'rd-bad' : 'rd-ok'}>{formatMoney(e.profit)}</span>],
              ...(sale.note.trim() ? ([['Izoh', sale.note.trim()]] as [string, React.ReactNode][]) : []),
            ]}
          />
        ) : (
          <p className="rd-empty">Hali sotilmagan — omborda turibdi.</p>
        )}

        {sale && summary && summary.schedule.length > 0 && (
          <>
            <h3>Oylik to‘lov jadvali</h3>
            <table>
              <thead>
                <tr>
                  <th>Oy</th>
                  <th>Sana</th>
                  <th className="num">Summa</th>
                  <th className="num">To‘langan</th>
                  <th className="num">Qolgan</th>
                  <th>Holati</th>
                </tr>
              </thead>
              <tbody>
                {summary.schedule.map((d) => (
                  <tr key={d.number}>
                    <td>{d.number}-oy</td>
                    <td>{formatDate(d.dueDate)}</td>
                    <td className="num">{formatMoney(d.amount)}</td>
                    <td className="num">{formatMoney(d.covered)}</td>
                    <td className="num">{formatMoney(d.left)}</td>
                    <td className={d.state === 'overdue' ? 'rd-bad' : d.state === 'paid' ? 'rd-ok' : undefined}>{STATE[d.state] ?? d.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {sale && (
          <>
            <h3>To‘lovlar tarixi</h3>
            <table>
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>To‘lov</th>
                  <th>Usul</th>
                  <th>Kvitansiya</th>
                  <th className="num">Summa</th>
                </tr>
              </thead>
              <tbody>
                {e.payments.length === 0 && <Empty cols={5}>To‘lov yo‘q</Empty>}
                {e.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.date)}</td>
                    <td>{KIND[p.kind] ?? p.kind}</td>
                    <td>{METHOD[p.method] ?? p.method}</td>
                    <td>{p.receiptNumber || DASH}</td>
                    <td className="num">{formatMoney(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

function ReportDoc({ report, dealer, interactive }: { report: Report; dealer: string; interactive: boolean }) {
  const { entries, payments, expenses, totals, bought, sold } = report;
  const years = [...new Set(entries.map((m) => m.date.slice(0, 4)))];
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!interactive || !q) return entries;
    return entries.filter((f) => f.model.toLowerCase().includes(q) || f.plate.toLowerCase().includes(q) || f.car?.sellerName?.toLowerCase().includes(q) || f.sale?.buyerName.toLowerCase().includes(q));
  }, [entries, query, interactive]);
  const allOpen = entries.length > 0 && entries.every((m) => openMap[m.key]);
  const toggleAll = () => setOpenMap(Object.fromEntries(entries.map((m) => [m.key, !allOpen])));

  return (
    <div className="report-doc">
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
      <table>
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
                    <td>{formatDate(f.date)}</td>
                    <td>{carTitle(f)}</td>
                    <td>{plateOf(f.plate)}</td>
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
      <table>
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
              <td>{formatDate(p.date)}</td>
              <td>{s.buyerName || DASH}</td>
              <td>{s.car ? `${s.car.model} ${s.car.plate}`.trim() : DASH}</td>
              <td>
                {KIND[p.kind] ?? p.kind} · {METHOD[p.method] ?? p.method}
              </td>
              <td>{p.receiptNumber || DASH}</td>
              <td className="num">{formatMoney(p.amount)}</td>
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
      <table>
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
              <td>{formatDate(x.date)}</td>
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
        <EntryCard key={m.key} entry={m} index={entries.indexOf(m) + 1} open={interactive ? !!openMap[m.key] : true} onToggle={interactive ? () => setOpenMap((o) => ({ ...o, [m.key]: !o[m.key] })) : undefined} interactive={interactive} />
      ))}
    </div>
  );
}

/** Word (.doc) uchun alohida (oq fonli) uslub. */
const WORD_CSS = `
.report-doc { background: #fff; color: #0f172a; font-family: Arial, sans-serif; font-size: 12pt; line-height: 1.45; }
.report-doc h1 { font-size: 18pt; margin: 0 0 2pt; }
.report-doc h2 { font-size: 13pt; margin: 18pt 0 6pt; }
.report-doc .rd-meta { color: #475569; margin: 0 0 12pt; }
.report-doc table { width: 100%; border-collapse: collapse; margin-bottom: 6pt; }
.report-doc th, .report-doc td { border: 1px solid #cbd5e1; padding: 4pt 6pt; text-align: left; vertical-align: top; }
.report-doc th { background: #f1f5f9; font-weight: 700; }
.report-doc td.num, .report-doc th.num { text-align: right; white-space: nowrap; }
.report-doc tr.rd-total td { font-weight: 700; background: #f8fafc; }
.report-doc .rd-empty { color: #64748b; font-style: italic; }
.report-doc .rd-summary td:first-child { width: 60%; }
.report-doc .rd-page { page-break-before: always; break-before: page; }
.report-doc h3 { font-size: 11.5pt; margin: 12pt 0 4pt; color: #047857; }
.report-doc table.rd-kv th { width: 38%; background: #f8fafc; font-weight: 600; }
.report-doc .rd-year td { background: #ecfdf5; font-weight: 700; }
.report-doc .rd-bad { color: #dc2626; font-weight: 700; }
.report-doc .rd-ok { color: #047857; font-weight: 700; }
.rd-car-accordion-content.collapsed { display: block; }
`;

function saveWord(bodyHtml: string, fileName: string) {
  const html = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${fileName.replace(/[<>&]/g, '')}</title><style>${WORD_CSS}</style></head><body>${bodyHtml}</body></html>`;
  const url = URL.createObjectURL(new Blob(['﻿', html], { type: 'application/msword' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName.replace(/[\\/:*?"<>|]/g, '-')}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BackupPage() {
  const { cars, sales, payments, settings, user, loadExpenses, expensesOf, costOf, summaryOf, profitOf } = useApp();
  const overheads = useOverheads(user?.id || user?.phone || '');
  const [mode, setMode] = useState<Mode>('month');
  const [anchor, setAnchor] = useState(today);

  // Xarajatlar mashina bo'yicha serverdan yuklanadi.
  const carKey = cars.map((c) => c.id).join(',');
  useEffect(() => {
    if (cars.length) void loadExpenses(cars.map((c) => c.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carKey]);

  const dealer = settings?.dealershipName || user?.dealershipName || 'AvtoHisob';
  const firstDate = useMemo(() => [...cars.map((c) => c.createdAt), ...sales.map((s) => s.saleDate), ...payments.map((p) => p.date)].reduce((m, d) => (d && d < m ? d : m), today()), [cars, sales, payments]);
  const p = periodOf(mode, anchor, firstDate);

  const report: Report = useMemo(() => {
    const inR = (d: string | null | undefined) => !!d && d.slice(0, 10) >= p.from && d.slice(0, 10) <= p.to;
    const saleById = new Map(sales.map((s) => [s.id, s]));
    const legacyCars = new Set(sales.filter((s) => s.legacy).map((s) => s.carId));
    const bought = cars.filter((c) => !legacyCars.has(c.id) && inR(c.createdAt)).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const sold = sales.filter((s) => s.status !== 'cancelled' && inR(s.saleDate)).sort((a, b) => a.saleDate.localeCompare(b.saleDate));
    const pays = payments
      .filter((x) => !x.isVoided && inR(x.date) && saleById.has(x.saleId))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((x) => ({ payment: x, sale: saleById.get(x.saleId)! }));
    const carMap = new Map(cars.map((c) => [c.id, c]));
    const saleOfCar = new Map(sales.filter((s) => s.status !== 'cancelled').map((s) => [s.carId, s]));
    const paysBySale = new Map<string, Payment[]>();
    for (const x of payments) if (!x.isVoided) paysBySale.set(x.saleId, [...(paysBySale.get(x.saleId) ?? []), x]);

    const entries: Entry[] = [...new Set([...bought.map((c) => c.id), ...sold.map((s) => s.carId)])]
      .map((id) => {
        const car = carMap.get(id);
        const sale = saleOfCar.get(id);
        const cost = costOf(car);
        const pr = sale ? profitOf(sale) : null;
        return {
          key: id,
          date: sale?.legacy ? sale.saleDate : car?.createdAt ?? sale?.saleDate ?? '',
          model: car?.model ?? sale?.car?.model ?? 'Mashina',
          year: car?.year ?? sale?.car?.year ?? null,
          plate: car?.plate ?? sale?.car?.plate ?? '',
          car,
          sale,
          summary: sale ? summaryOf(sale) : undefined,
          payments: sale ? (paysBySale.get(sale.id) ?? []).sort((a, b) => a.date.localeCompare(b.date)) : [],
          purchase: cost.purchase,
          extra: cost.extra,
          profit: pr ? pr.profit : null,
        } satisfies Entry;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.model.localeCompare(b.model));

    const name = (c: Car) => `${c.model} ${c.plate}`.trim();
    const expenses: ExpenseRow[] = [
      ...cars.flatMap((c) => (expensesOf(c.id) ?? []).filter((e: Expense) => !/olingan narxi/i.test(e.title)).map((e: Expense) => ({ id: e.id, date: e.date, car: name(c), title: e.title, note: '', amount: e.amount }))),
      ...overheads.list.map((o) => ({ id: o.id, date: o.date, car: 'Umumiy xarajat', title: o.category, note: o.note, amount: o.amount })),
    ]
      .filter((e) => inR(e.date))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      title: p.title,
      period: p.label,
      fileName: `${p.title} ${p.label}`,
      bought,
      sold,
      entries,
      payments: pays,
      expenses,
      totals: {
        boughtSum: sum(bought, (c) => costOf(c).purchase),
        soldSum: sum(sold, (s) => s.price),
        cashCount: sold.filter((s) => s.type === 'cash').length,
        planCount: sold.filter((s) => s.type === 'plan').length,
        received: sum(pays, (x) => x.payment.amount),
        spent: sum(expenses, (e) => e.amount),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.from, p.to, p.title, p.label, cars, sales, payments, overheads.list, carKey, expensesOf, costOf, summaryOf, profitOf]);

  const word = () => saveWord(renderToStaticMarkup(<ReportDoc report={report} dealer={dealer} interactive={false} />), report.fileName);
  const print = () => {
    const prev = document.title;
    document.title = report.fileName;
    window.print();
    document.title = prev;
  };
  const canNext = mode !== 'all' && periodOf(mode, shift(mode, anchor, 1), firstDate).from <= today();

  return (
    <div className="page">
      <PageHeader title="Ma’lumotlarni saqlash" subtitle="Olingan va sotilgan mashinalar, kassaga tushgan pul, xarajatlar — hujjat ko‘rinishida" />

      <div className="card export-controls no-print">
        <Segmented
          value={mode}
          onChange={setMode}
          items={[
            { value: 'day', label: 'Kunlik' },
            { value: 'week', label: 'Haftalik' },
            { value: 'month', label: 'Oylik' },
            { value: 'year', label: 'Yillik' },
            { value: 'all', label: 'Hammasi' },
          ]}
        />
        {mode !== 'all' ? (
          <div className="export-period month-stepper">
            <IconButton label="Oldingi" onClick={() => setAnchor(shift(mode, anchor, -1))}>
              <ChevronLeft size={20} />
            </IconButton>
            <b>{p.label}</b>
            <IconButton label="Keyingi" disabled={!canNext} onClick={() => setAnchor(shift(mode, anchor, 1))}>
              <ChevronRight size={20} />
            </IconButton>
          </div>
        ) : (
          <p className="muted small export-period">Davr: {p.label}</p>
        )}
        <div className="export-actions">
          <Button icon={<FileText size={18} />} onClick={word}>
            Word faylga saqlash
          </Button>
          <Button variant="ghost" icon={<Printer size={18} />} onClick={print}>
            PDF / Chop etish
          </Button>
        </div>
        <span className="muted small">Fayl nomi: {report.fileName}.doc</span>
      </div>

      <div className="report-paper">
        <ReportDoc report={report} dealer={dealer} interactive />
      </div>
    </div>
  );
}
