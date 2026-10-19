import type { Car } from '../api/types';
import { formatDate } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import type { PlannedPayment } from '../lib/installment';
import { plateText } from '../lib/plate';

/** "Sotuv shartnomasi" hujjat ko'rinishi (sotishdan oldin tekshirish uchun). */
export function ContractDoc({
  dealer,
  date,
  buyerName,
  buyerPhone,
  car,
  isPlan,
  price,
  downPayment,
  months,
  monthly,
  last,
  schedule,
}: {
  dealer: string;
  date: string;
  buyerName: string;
  buyerPhone: string;
  car: Car | undefined;
  isPlan: boolean;
  price: number;
  downPayment: number;
  months: number;
  monthly: number;
  last: number;
  schedule: PlannedPayment[];
}) {
  const row = (k: string, v: string) => (
    <div className="doc-row">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
  return (
    <div className="doc">
      <div className="doc-head">
        <span className="muted small">{dealer}</span>
        <h3>SOTUV SHARTNOMASI</h3>
        <span className="muted small">Sana: {formatDate(date)}</span>
      </div>
      <div className="doc-section">
        <h4>Xaridor</h4>
        {row('Ism, familiya', buyerName.trim() || '—')}
        {row('Telefon', buyerPhone ? formatPhone(buyerPhone) : '—')}
      </div>
      <div className="doc-section">
        <h4>Mashina</h4>
        {row('Nomi', car?.model ?? '—')}
        {row('Yili', car?.year ? `${car.year}-yil` : '—')}
        {row('Davlat raqami', plateText(car?.plate ?? '') || '—')}
      </div>
      <div className="doc-section">
        <h4>To‘lov shartlari</h4>
        {row('To‘lov turi', isPlan ? 'Nasiya (foizsiz)' : 'Naqd')}
        {row('Mashina narxi', price ? `${formatMoney(price)} so‘m` : '—')}
        {isPlan && (
          <>
            {row('Boshlang‘ich to‘lov', `${formatMoney(downPayment)} so‘m`)}
            {row('Qoldiq qarz', `${formatMoney(Math.max(0, price - downPayment))} so‘m`)}
            {row('Muddat', months ? `${months} oy` : '—')}
            {row('Har oy', monthly ? `${formatMoney(monthly)} so‘m` : '—')}
            {months > 1 && last !== monthly && row('Oxirgi oy', `${formatMoney(last)} so‘m`)}
          </>
        )}
      </div>
      {isPlan && schedule.length > 0 && (
        <div className="doc-section">
          <h4>To‘lov jadvali</h4>
          <table className="doc-table">
            <thead>
              <tr>
                <th>Oy</th>
                <th>Sana</th>
                <th className="r">Summa</th>
                <th className="r">Qoldiq</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((p) => (
                <tr key={p.number}>
                  <td>{p.number}</td>
                  <td>{formatDate(p.dueDate)}</td>
                  <td className="r">{formatMoney(p.amount)}</td>
                  <td className="r muted">{formatMoney(p.balanceAfter)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="doc-sign">
        <div>
          <span />
          Sotuvchi
        </div>
        <div>
          <span />
          Xaridor
        </div>
      </div>
    </div>
  );
}
