// Hisobotdagi bitta mashina kartasi: ekranda ochiladigan, Word faylda hammasi ochiq.
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { formatDate } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import { effectiveAmount } from '../lib/installment';
import { carTitle, DASH, Empty, type Entry, KIND, Kv, METHOD, plateOf, STATE, txt } from './reportParts';

export function ReportEntryCard({ entry: e, index, open, onToggle, interactive }: { entry: Entry; index: number; open: boolean; onToggle?: () => void; interactive: boolean }) {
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

        <h3>Mashina xarajatlari</h3>
        <table className="rd-list">
          <thead>
            <tr>
              <th>Sana</th>
              <th>Nomi</th>
              <th className="num">Summa</th>
            </tr>
          </thead>
          <tbody>
            {e.expenses.length === 0 && <Empty cols={3}>Bu mashina uchun xarajat yozilmagan</Empty>}
            {e.expenses.map((x) => (
              <tr key={x.id}>
                <td className="nw">{formatDate(x.date)}</td>
                <td>{x.title}</td>
                <td className="num">{formatMoney(x.amount)}</td>
              </tr>
            ))}
            {e.expenses.length > 0 && (
              <tr className="rd-total">
                <td colSpan={2}>Jami xarajat</td>
                <td className="num">{formatMoney(e.extra)}</td>
              </tr>
            )}
          </tbody>
        </table>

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
                  ] as [string, ReactNode][])
                : []),
              ['To‘landi', <span className="rd-ok">{formatMoney(summary.paid)}</span>],
              ['Qoldiq qarz', <span className={summary.remaining ? 'rd-bad' : 'rd-ok'}>{formatMoney(summary.remaining)}</span>],
              ['Foyda (sotuv − tannarx)', e.profit === null ? 'Olingan narx kiritilmagan' : <span className={e.profit < 0 ? 'rd-bad' : 'rd-ok'}>{formatMoney(e.profit)}</span>],
              ...(sale.note.trim() ? ([['Izoh', sale.note.trim()]] as [string, ReactNode][]) : []),
            ]}
          />
        ) : (
          <p className="rd-empty">Hali sotilmagan — omborda turibdi.</p>
        )}

        {sale && summary && summary.schedule.length > 0 && (
          <>
            <h3>Oylik to‘lov jadvali</h3>
            <table className="rd-list">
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
                    <td className="nw">{d.number}-oy</td>
                    <td className="nw">{formatDate(d.dueDate)}</td>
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
            <table className="rd-list">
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
                    <td className="nw">{formatDate(p.date)}</td>
                    <td>{KIND[p.kind] ?? p.kind}</td>
                    <td>{METHOD[p.method] ?? p.method}</td>
                    <td>{p.receiptNumber || DASH}</td>
                    <td className="num">{formatMoney(effectiveAmount(p))}</td>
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
