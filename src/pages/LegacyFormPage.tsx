// Avvalgi mashinani kiritish: oluvchi → mashina → shartnoma → oylik reja (qo'lda).
// Saqlash bitta so'rovda (POST /sales/legacy, server tranzaksiyasi): mashina, tarixiy sotuv, jadval va "To'landi" oylar.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Info, Save, Shuffle } from 'lucide-react';
import { errorText } from '../api/http';
import type { DateStr } from '../api/types';
import { Banner, Button, DateField, IconButton, MoneyField, NumberField, PageHeader, PhoneField, PlateField, TextField, useDateErrors } from '../components/ui';
import { addMonths, formatDate, formatMonthYear, monthDayClamped, monthKey, paymentDayOf, today } from '../lib/dates';
import { formatMoney, isValidPhone, phoneDigits } from '../lib/format';
import { splitEvenly } from '../lib/legacy';
import { COLOR_MAX, MILEAGE_DIGITS, mileageInput, parseMileage, validateColor, validateMileage } from '../lib/carExtras';
import { isSpecialPlate, normalizePlate, plateForApi, validateUzPlate } from '../lib/plate';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

const MAX_YEAR = new Date().getFullYear() + 1;
const MAX_MONTHS = 120;

interface Row {
  amount: number;
  paid: boolean;
}

export default function LegacyFormPage() {
  const { cars, repo, reload } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();
  const t = today();

  const [buyerName, setBuyerName] = useState('');
  const [phone, setPhone] = useState('');
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState(0);
  const [color, setColor] = useState('');
  const [mileage, setMileage] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [saleDate, setSaleDate] = useState<DateStr>(t);
  const [price, setPrice] = useState(0);
  const [down, setDown] = useState(0);
  const [months, setMonths] = useState(0);
  const [firstDueRaw, setFirstDue] = useState<DateStr | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const remainder = Math.max(0, price - down);
  const isPlan = months > 0 && remainder > 0;
  const firstDue = firstDueRaw ?? addMonths(saleDate, 1);
  // Har oy shartnomaning to'lov kuni bilan (31.01 → 28.02, 31.03 …), backend bilan bir xil (O-7).
  const dueOf = (i: number) => monthDayClamped(firstDue, i, paymentDayOf(saleDate, firstDue));

  // Muddat yoki qoldiq o'zgarsa — oylar qayta teng bo'linadi (qo'lda o'zgartirish mumkin).
  useEffect(() => {
    if (!isPlan) return setRows([]);
    const amounts = splitEvenly(remainder, months);
    setRows((old) => amounts.map((amount, i) => ({ amount, paid: old[i]?.paid ?? false })));
  }, [months, remainder, isPlan]);

  const scheduleSum = rows.reduce((a, r) => a + r.amount, 0);
  const paidSum = rows.reduce((a, r) => a + (r.paid ? r.amount : 0), 0);

  // Sana maydonida noto'g'ri sana yozilgan bo'lsa (31.02.2026), eski sana bilan saqlanib ketmasin.
  const dates = useDateErrors();
  const errors = useMemo(() => {
    const e: Record<string, string> = { ...dates.errors };
    const letters = (buyerName.match(/\p{L}/gu) ?? []).length;
    if (!buyerName.trim()) e.buyer = 'Oluvchi ismini kiriting';
    else if (letters < 3) e.buyer = 'Ismni to‘liq kiriting (kamida 3 ta harf)';
    if (phoneDigits(phone) && !isValidPhone(phone)) e.phone = 'Telefon raqamini to‘liq kiriting';
    const pe = validateUzPlate(plate);
    if (pe) e.plate = pe;
    else if (!isSpecialPlate(plateForApi(plate)) && cars.some((c) => c.status === 'stock' && normalizePlate(c.plate) === normalizePlate(plate)))
      e.plate = 'Bu davlat raqamli mashina omborda turibdi';
    if (!model.trim() || model.trim().length < 2) e.model = 'Mashina rusumini kiriting';
    if (!year) e.year = 'Mashina yilini kiriting';
    else if (year < 1980 || year > MAX_YEAR) e.year = `Yil 1980 dan ${MAX_YEAR} gacha`;
    const ce = validateColor(color);
    if (ce) e.color = ce;
    const me = validateMileage(mileage);
    if (me) e.mileage = me;
    if (phoneDigits(sellerPhone) && !isValidPhone(sellerPhone)) e.sellerPhone = 'Telefon raqamini to‘liq kiriting';
    if (saleDate > t) e.saleDate = 'Sana kelajakda bo‘lishi mumkin emas';
    if (price <= 0) e.price = 'Kelishilgan summani kiriting';
    if (down < 0 || down > price) e.down = 'Boshlang‘ich to‘lov kelishilgan summadan oshmasin';
    if (remainder > 0) {
      if (months < 1 || months > MAX_MONTHS) e.months = `Qoldiq bor: muddatni kiriting (1–${MAX_MONTHS} oy)`;
      if (firstDue <= saleDate) e.firstDue = 'Birinchi to‘lov sotuv kunidan keyin bo‘lsin';
      else if (firstDue > addMonths(saleDate, 3)) e.firstDue = 'Birinchi to‘lov sotuvdan 3 oy ichida bo‘lsin';
      if (rows.some((r) => r.amount <= 0)) e.schedule = 'Har bir oy uchun summa kiriting';
      else if (isPlan && scheduleSum !== remainder) e.schedule = `Oylar yig‘indisi qoldiqqa teng bo‘lishi kerak: farq ${formatMoney(scheduleSum - remainder)}`;
    }
    return e;
  }, [dates.errors, buyerName, phone, plate, cars, model, year, color, mileage, sellerPhone, saleDate, t, price, down, remainder, months, firstDue, rows, isPlan, scheduleSum]);

  const err = (k: string) => (touched ? errors[k] : undefined);
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) {
      setError('Belgilangan maydonlarni to‘g‘rilang');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setProgress('Saqlanmoqda…');
      // To'langan oylar o'sha oy sanasi bilan yoziladi; kelajakdagi oy "to'landi" bo'lmaydi.
      await repo.createLegacySale({
        buyerName,
        buyerPhone: phone,
        plate,
        model,
        year,
        color: color.trim(),
        mileage: parseMileage(mileage),
        sellerName,
        sellerPhone,
        saleDate,
        price,
        downPayment: isPlan ? down : price,
        months: isPlan ? months : 0,
        firstDueDate: isPlan ? firstDue : null,
        schedule: isPlan ? rows.map((r, i) => ({ dueDate: dueOf(i), amount: r.amount, paid: r.paid && dueOf(i) <= t })) : [],
      });
      await reload();
      toast('Avvalgi mashina qo‘shildi');
      nav('/legacy', { replace: true });
    } catch (e2) {
      setError(`Mashina qo‘shilmadi: ${errorText(e2)}`);
      void reload();
    } finally {
      setBusy(false);
      setProgress('');
    }
  }

  return (
    <div className="page narrow-lg">
      <PageHeader
        title="Avvalgi mashina qo‘shish"
        subtitle="Ilovadan oldin sotilgan mashina — tarixi bilan"
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
      />
      <form className="stack" onSubmit={submit} noValidate>
        <div className="card form-card">
          <h3 className="section-title">1. Oluvchi</h3>
          <div className="form-row">
            <TextField label="Oluvchining ismi" required value={buyerName} onChange={setBuyerName} error={err('buyer')} placeholder="Masalan: Azizbek Karimov" maxLength={60} autoFocus />
            <PhoneField label="Telefon raqami" value={phone} onChange={setPhone} error={err('phone')} />
          </div>
        </div>

        <div className="card form-card">
          <h3 className="section-title">2. Mashina</h3>
          <PlateField value={plate} onChange={setPlate} error={err('plate')} />
          <div className="form-row">
            <TextField label="Rusumi (nomi)" required value={model} onChange={setModel} error={err('model')} placeholder="Masalan: Cobalt" />
            <NumberField label="Yili" required value={year} onChange={setYear} max={MAX_YEAR} error={err('year')} placeholder="2020" />
          </div>
          <div className="form-row">
            <TextField label="Rangi" value={color} onChange={setColor} error={err('color')} placeholder="Masalan: Oq" maxLength={COLOR_MAX} />
            <TextField label="Probegi (km)" value={mileage} onChange={(v) => setMileage(mileageInput(v))} error={err('mileage')} placeholder="Masalan: 45000" inputMode="numeric" maxLength={MILEAGE_DIGITS} />
          </div>
          <div className="form-row">
            <TextField label="Kimdan olingan (ism)" value={sellerName} onChange={setSellerName} placeholder="Masalan: Azizbek" maxLength={60} />
            <PhoneField label="Uning telefon raqami" value={sellerPhone} onChange={setSellerPhone} error={err('sellerPhone')} />
          </div>
        </div>

        <div className="card form-card">
          <h3 className="section-title">3. Shartnoma</h3>
          <div className="form-row">
            <DateField label="Sotilgan sana" required value={saleDate} onChange={setSaleDate} max={t} error={err('saleDate')} onInvalid={dates.report('saleDate')} />
            <MoneyField label="Kelishilgan summa (jami)" required value={price} onChange={setPrice} error={err('price')} placeholder="Masalan: 8 000" />
          </div>
          <div className="form-row">
            <MoneyField label="Boshlang‘ich to‘lov" value={down} onChange={setDown} error={err('down')} hint="Sotuv kuni bergan pul" />
            <div className="field">
              <label>Qoldiq</label>
              <div className="input" style={{ display: 'flex', alignItems: 'center', fontWeight: 700 }}>
                {formatMoney(remainder)}
              </div>
              <div className="field-hint">{remainder === 0 && price > 0 ? 'To‘liq to‘langan — naqd sotuv sifatida yoziladi' : 'Oylarga bo‘lib to‘lanadi'}</div>
            </div>
          </div>
          {remainder > 0 && (
            <div className="form-row">
              <NumberField label="Muddat (necha oy)" required value={months} onChange={setMonths} max={MAX_MONTHS} error={err('months')} placeholder="Masalan: 10" />
              <DateField label="Birinchi oylik to‘lov sanasi" required value={firstDue} onChange={setFirstDue} min={saleDate} error={err('firstDue')} onInvalid={dates.report('firstDue')} />
            </div>
          )}
        </div>

        {isPlan && rows.length > 0 && (
          <div className="card form-card">
            <div className="row between center-y wrap gap-s">
              <div className="left">
                <h3 className="section-title">4. Oylik reja (qo‘lda)</h3>
                <span className="muted small">Har oy qancha to‘lashi kerakligini yozing. Mijoz to‘lab bo‘lgan oylarni “To‘landi” deb belgilang.</span>
              </div>
              <Button type="button" size="sm" variant="ghost" icon={<Shuffle size={16} />} onClick={() => setRows((rs) => splitEvenly(remainder, months).map((amount, i) => ({ amount, paid: rs[i]?.paid ?? false })))}>
                Teng bo‘lish
              </Button>
            </div>
            <div>
              {rows.map((r, i) => {
                const due = dueOf(i);
                const future = due > t;
                return (
                  <div key={i} className="list-row" style={{ flexWrap: 'wrap' }}>
                    <div className="grow" style={{ minWidth: 150 }}>
                      <b>
                        {i + 1}-oy · {formatMonthYear(monthKey(due))}
                      </b>
                      <span className="muted small">{formatDate(due)}</span>
                    </div>
                    <div style={{ width: 210 }}>
                      <MoneyField label="Summa" value={r.amount} onChange={(v) => setRow(i, { amount: v })} />
                    </div>
                    <label className={`switch${future ? ' disabled' : ''}`} title={future ? 'Bu oy hali kelmagan' : undefined} style={future ? { opacity: 0.45 } : undefined}>
                      <input type="checkbox" checked={r.paid && !future} disabled={future} onChange={(ev) => setRow(i, { paid: ev.target.checked })} />
                      <span />
                      To‘landi
                    </label>
                  </div>
                );
              })}
              <div className="list-row total">
                <span className="grow">Jami reja</span>
                <span className={scheduleSum === remainder ? 't-ok' : 't-bad'}>
                  {formatMoney(scheduleSum)} / {formatMoney(remainder)}
                </span>
              </div>
              <div className="list-row">
                <span className="grow muted">To‘langan oylar</span>
                <b>{formatMoney(paidSum)}</b>
              </div>
              <div className="list-row">
                <span className="grow muted">Hozirgi qarz</span>
                <b className="t-warn">{formatMoney(Math.max(0, remainder - paidSum))}</b>
              </div>
            </div>
            {err('schedule') && <Banner tone="bad">{err('schedule')}</Banner>}
          </div>
        )}

        <div className="card tip">
          <Info size={18} />
          <div>
            <b>Qayerda ko‘rinadi?</b>
            <p className="muted small">Mashina ombordan tashqarida, “Avvalgi mashinalar” ro‘yxatida turadi. Mijoz “Mijozlar” bo‘limida (oy kiritilgan bo‘lsa — Nasiya, to‘liq to‘langan bo‘lsa — Naqd), to‘lovlari esa hisobotda ko‘rinadi.</p>
          </div>
        </div>

        {error && <Banner tone="bad">{error}</Banner>}
        <div className="form-actions">
          {progress && <span className="muted small">{progress}</span>}
          <Button type="button" variant="ghost" onClick={() => nav(-1)}>
            Bekor qilish
          </Button>
          <Button type="submit" icon={<Save size={18} />} loading={busy}>
            Saqlash
          </Button>
        </div>
      </form>
    </div>
  );
}
