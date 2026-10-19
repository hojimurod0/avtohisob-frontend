import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car as CarIcon, Info, Save } from 'lucide-react';
import { errorText } from '../api/http';
import { PlateBadge } from '../components/CarCard';
import { Banner, Button, Empty, IconButton, MoneyField, NumberField, PageHeader, PlateField, TextField } from '../components/ui';
import { today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { formatUzPlate, isSpecialPlate, normalizePlate, plateForApi, validateUzPlate } from '../lib/plate';
import { PURCHASE_EXPENSE_TITLE } from '../lib/profit';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

const MAX_YEAR = new Date().getFullYear() + 1;
const MODELS = ['Cobalt', 'Gentra', 'Nexia 3', 'Spark', 'Onix', 'Malibu', 'Tracker', 'Damas', 'Lacetti', 'Captiva', 'Equinox'];

export default function CarFormPage() {
  const { id } = useParams();
  const { carById, cars, repo, reload } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();
  const existing = id ? carById(id) : undefined;

  const [model, setModel] = useState(existing?.model ?? '');
  const [year, setYear] = useState<number>(existing?.year ?? 0);
  const [plate, setPlate] = useState(existing?.plate ?? '');
  const [price, setPrice] = useState(existing?.price ?? 0);
  const [cost, setCost] = useState(0);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!model.trim()) e.model = 'Mashina nomini kiriting';
    else if (model.trim().length < 2) e.model = 'Nomi juda qisqa';
    if (!year) e.year = 'Yilini kiriting';
    else if (year < 1980 || year > MAX_YEAR) e.year = `Yil 1980 dan ${MAX_YEAR} gacha bo‘lishi kerak`;
    const pe = validateUzPlate(plate);
    if (pe) e.plate = pe;
    else if (!isSpecialPlate(plateForApi(plate))) {
      const np = normalizePlate(plate);
      if (cars.some((c) => c.id !== id && c.status === 'stock' && normalizePlate(c.plate) === np)) e.plate = 'Bu davlat raqamli mashina omborda bor';
    }
    return e;
  }, [model, year, plate, cars, id]);

  if (id && !existing)
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Mashina topilmadi" action={<Button onClick={() => nav('/cars')}>Mashinalarga qaytish</Button>} />
      </div>
    );
  if (existing?.status === 'sold')
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Sotilgan mashinani tahrirlab bo‘lmaydi" action={<Button onClick={() => nav(`/cars/${existing.id}`)}>Mashina sahifasi</Button>} />
      </div>
    );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await repo.saveCar({ id, model, year, plate, price });
      if (!id && cost > 0 && saved.id) {
        try {
          await repo.addExpense(saved.id, { date: today(), title: PURCHASE_EXPENSE_TITLE, amount: cost });
        } catch {
          toast('Mashina qo‘shildi, lekin olingan narxi yozilmadi', true);
        }
      }
      await reload();
      toast(id ? 'O‘zgarishlar saqlandi' : 'Mashina omborga qo‘shildi');
      nav(id ? `/cars/${id}` : '/cars', { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  const err = (k: string) => (touched ? errors[k] : undefined);
  const previewPlate = plate ? formatUzPlate(plateForApi(plate)) : '';

  return (
    <div className="page narrow-lg">
      <PageHeader
        title={id ? 'Tahrirlash' : 'Yangi mashina'}
        subtitle={id ? existing?.model : 'Omborga mashina qo‘shish'}
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
      />
      <form className="split" onSubmit={submit} noValidate>
        <div className="card form-card">
          <h3 className="section-title">Mashina ma’lumotlari</h3>
          <TextField label="Mashina nomi" required value={model} onChange={setModel} error={err('model')} placeholder="Masalan: Cobalt" list="models" autoFocus />
          <datalist id="models">
            {MODELS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="form-row">
            <NumberField label="Yili" required value={year} onChange={setYear} max={MAX_YEAR} error={err('year')} placeholder={String(MAX_YEAR - 1)} />
            <MoneyField label="Sotish narxi" value={price} onChange={setPrice} hint="Ixtiyoriy — narx sotishda kelishiladi" />
          </div>
          <PlateField value={plate} onChange={setPlate} error={err('plate')} />
          {!id && (
            <MoneyField label="Olingan narxi" value={cost} onChange={setCost} hint="Ixtiyoriy — foydani hisoblash uchun (xarajat sifatida yoziladi)" placeholder="Masalan: 120 000 000" />
          )}
          {error && <Banner tone="bad">{error}</Banner>}
          <div className="form-actions">
            <Button type="button" variant="ghost" onClick={() => nav(-1)}>
              Bekor qilish
            </Button>
            <Button type="submit" icon={<Save size={18} />} loading={busy}>
              {id ? 'Saqlash' : 'Omborga qo‘shish'}
            </Button>
          </div>
        </div>

        <aside className="side-col">
          <div className="card preview-card">
            <span className="muted small">Ko‘rinishi</span>
            <div className="row gap center-y">
              <div className="car-thumb">
                <CarIcon size={30} />
              </div>
              <div className="min0">
                <h3 className="ellipsis">{model.trim() || 'Mashina nomi'}</h3>
                <div className="row gap-s center-y wrap">
                  <PlateBadge plate={previewPlate} />
                  {year > 0 && <span className="muted small">{year}-yil</span>}
                </div>
              </div>
            </div>
            {(price > 0 || cost > 0) && (
              <div className="kv-list">
                {price > 0 && (
                  <div className="kv">
                    <span className="k">Sotish narxi</span>
                    <span className="v">{formatMoney(price)} so‘m</span>
                  </div>
                )}
                {cost > 0 && (
                  <div className="kv">
                    <span className="k">Olingan narxi</span>
                    <span className="v">{formatMoney(cost)} so‘m</span>
                  </div>
                )}
                {price > 0 && cost > 0 && (
                  <div className="kv strong">
                    <span className="k">Kutilgan foyda</span>
                    <span className={`v ${price - cost >= 0 ? 't-ok' : 't-bad'}`}>{formatMoney(price - cost)} so‘m</span>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="card tip">
            <Info size={18} />
            <div>
              <b>Davlat raqami formati</b>
              <p className="muted small">Jismoniy shaxs: 01 A 123 BC. Yuridik shaxs: 01 123 ABC. Raqam hali olinmagan bo‘lsa — “Raqamsiz”.</p>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
