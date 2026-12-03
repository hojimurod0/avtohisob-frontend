import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car as CarIcon, Info, Save } from 'lucide-react';
import { errorText } from '../api/http';
import type { Car } from '../api/types';
import { PlateBadge } from '../components/CarCard';
import { SellerPassportFields } from '../components/SellerPassportFields';
import { setPurchasePrice } from '../components/CarCosts';
import { carCost, isPurchase } from '../lib/costs';
import { today } from '../lib/dates';
import { Banner, Button, CarDetailSkeleton, Empty, IconButton, MoneyField, NumberField, PageHeader, PhoneField, PlateField, TextField } from '../components/ui';
import { formatMoney, formatPhone, phoneDigits } from '../lib/format';
import { validateDocNumber } from '../lib/passport';
import { COLOR_MAX, MILEAGE_DIGITS, carExtrasPatch, mileageInput, validateColor, validateMileage } from '../lib/carExtras';
import { usePassportPhotos } from '../lib/usePassportPhotos';
import { formatUzPlate, isSpecialPlate, newNoPlateValue, normalizePlate, plateForApi, validateUzPlate } from '../lib/plate';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

const MAX_YEAR = new Date().getFullYear() + 1;
const MODELS = ['Cobalt', 'Gentra', 'Nexia 3', 'Spark', 'Onix', 'Malibu', 'Tracker', 'Damas', 'Lacetti', 'Captiva', 'Equinox'];

export default function CarFormPage() {
  const { id } = useParams();
  const { carById, loading, lastLoaded } = useApp();
  const nav = useNavigate();
  const existing = id ? carById(id) : undefined;
  // Havola orqali ochilganda ma'lumot hali yuklanmagan bo'ladi: forma bo'sh qolmasin.
  if (id && !existing && loading && !lastLoaded) return <CarDetailSkeleton />;
  if (id && !existing)
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Mashina topilmadi" action={<Button onClick={() => nav('/cars')}>Mashinalarga qaytish</Button>} />
      </div>
    );
  return <CarForm key={id ?? 'new'} id={id} existing={existing} />;
}

function CarForm({ id, existing }: { id?: string; existing?: Car }) {
  const { cars, repo, reload, expensesOf, loadExpenses, isOwner } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();

  const [model, setModel] = useState(existing?.model ?? '');
  const [year, setYear] = useState<number>(existing?.year ?? 0);
  const [plate, setPlate] = useState(existing?.plate ?? '');
  const [price, setPrice] = useState(existing?.price ?? 0);
  const [color, setColor] = useState(existing?.color ?? '');
  const [mileage, setMileage] = useState(existing?.mileage != null ? String(existing.mileage) : '');
  const [purchase, setPurchase] = useState(0);
  const [purchaseTouched, setPurchaseTouched] = useState(false);
  const existingExpenses = id ? expensesOf(id) : undefined;
  useEffect(() => {
    if (id) void loadExpenses([id], true);
  }, [id, loadExpenses]);
  // Tahrirda: serverdagi olingan narx maydonga bir marta qo'yiladi.
  useEffect(() => {
    if (existing && existingExpenses && !purchaseTouched) setPurchase(carCost(existing, existingExpenses).purchase);
  }, [existing, existingExpenses, purchaseTouched]);
  const extra = existing && existingExpenses ? carCost(existing, existingExpenses).extra : 0;
  // v3: xodim ham olingan narx, tannarx va kutilgan foydani ko'radi. Lekin xarajatni o'chirish faqat egasiga —
  // shuning uchun xodim tahrirda olingan narxni faqat hali kiritilmagan bo'lsa qo'yadi (almashtirish = eski yozuvni o'chirish).
  const showPurchase = isOwner || !id || (!!existingExpenses && !existingExpenses.some(isPurchase));
  const [sellerName, setSellerName] = useState(existing?.sellerName ?? '');
  const [sellerPhone, setSellerPhone] = useState(phoneDigits(existing?.sellerPhone ?? ''));
  // Sotuvchi pasporti — ixtiyoriy. Tahrirda kiritilgan bo'lsa qism ochiq turadi.
  const [sellerDoc, setSellerDoc] = useState(existing?.sellerPassport ?? '');
  const passportPhotos = usePassportPhotos();
  const hasSavedPassport = !!(existing?.sellerPassport || existing?.sellerPinfl || existing?.sellerPassportPhoto || existing?.sellerPassportPhotoBack);
  const [passportOpen, setPassportOpen] = useState(hasSavedPassport);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!model.trim()) e.model = 'Mashina nomini kiriting';
    else if (model.trim().length < 2) e.model = 'Nomi juda qisqa';
    if (sellerPhone && sellerPhone.length !== 9) e.sellerPhone = 'Telefon raqamini to‘liq kiriting';
    // Pasport ixtiyoriy: bo'sh — xato emas, to'ldirilgan bo'lsa to'liq bo'lishi kerak.
    const docErr = validateDocNumber(sellerDoc);
    if (docErr) e.sellerDoc = docErr;
    if (!year) e.year = 'Yilini kiriting';
    else if (year < 1980 || year > MAX_YEAR) e.year = `Yil 1980 dan ${MAX_YEAR} gacha bo‘lishi kerak`;
    const ce = validateColor(color);
    if (ce) e.color = ce;
    const me = validateMileage(mileage);
    if (me) e.mileage = me;
    const pe = validateUzPlate(plate);
    if (pe) e.plate = pe;
    else if (!isSpecialPlate(plateForApi(plate))) {
      const np = normalizePlate(plate);
      if (cars.some((c) => c.id !== id && c.status === 'stock' && normalizePlate(c.plate) === np)) e.plate = 'Bu davlat raqamli mashina omborda bor';
    }
    return e;
  }, [model, year, plate, sellerPhone, sellerDoc, color, mileage, cars, id]);

  if (existing?.status === 'sold')
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Sotilgan mashinani tahrirlab bo‘lmaydi" action={<Button onClick={() => nav(`/cars/${existing.id}`)}>Mashina sahifasi</Button>} />
      </div>
    );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) {
      if (errors.sellerDoc) setPassportOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Tahrirda oddiy raqamdan "Raqamsiz" ga o'tkazilsa — noyob raqamsiz qiymat beriladi.
      const switchedToNoPlate = !!existing && existing.plate !== 'Raqamsiz' && plate === 'Raqamsiz';
      const saved = await repo.saveCar({ id, model, year, plate: switchedToNoPlate ? newNoPlateValue() : plate, price, sellerName, sellerPhone: sellerPhone ? formatPhone(sellerPhone) : '', sellerPassport: sellerDoc, ...carExtrasPatch(color, mileage, existing) });
      const carId = id ?? saved.id;
      // Pasport rasmlari — mashina saqlangandan keyin; yuklanmasa ham mashina saqlangan bo'ladi.
      const photoJobs: [('front' | 'back'), File | null][] = [['front', passportPhotos.photoFront], ['back', passportPhotos.photoBack]];
      for (const [side, file] of photoJobs) {
        if (!carId || !file) continue;
        try {
          await repo.uploadCarPassportPhoto(carId, side, file);
        } catch (pe) {
          toast(`Mashina saqlandi, lekin pasport rasmi (${side === 'front' ? 'old' : 'orqa'} tomoni) yuklanmadi: ${errorText(pe)}`, true);
        }
      }
      // Tahrirda xarajatlar hali yuklanmagan bo'lsa — eski olingan narx ikki marta yozilmasin.
      const current = id ? (existingExpenses ?? (await repo.getExpenses(id).catch(() => []))) : [];
      const before = existing ? carCost(existing, current).purchase : 0;
      if (carId && purchase !== before) {
        try {
          await setPurchasePrice(repo, carId, current, purchase, existing?.createdAt ?? today());
        } catch (pe) {
          toast(`Mashina saqlandi, lekin olingan narxi saqlanmadi: ${errorText(pe)}`, true);
        }
        void loadExpenses([carId], true);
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
          {/* Birinchi — davlat raqami, keyin nomi va kimdan olingani. */}
          <PlateField value={plate} onChange={setPlate} error={err('plate')} />
          <TextField label="Mashina nomi" required value={model} onChange={setModel} error={err('model')} placeholder="Masalan: Cobalt" list="models" />
          <datalist id="models">
            {MODELS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="form-row">
            <TextField label="Kimdan olindi (ism)" value={sellerName} onChange={setSellerName} placeholder="Masalan: Azizbek" maxLength={60} />
            <PhoneField label="Uning telefon raqami" value={sellerPhone} onChange={setSellerPhone} error={err('sellerPhone')} />
          </div>
          <SellerPassportFields
            open={passportOpen || !!err('sellerDoc') || !!passportPhotos.photoFront || !!passportPhotos.photoBack}
            toggle={() => setPassportOpen((v) => !v)}
            docNumber={sellerDoc}
            setDocNumber={setSellerDoc}
            previewFront={passportPhotos.previewFront}
            previewBack={passportPhotos.previewBack}
            onSelectPhoto={passportPhotos.select}
            savedPhotos={!!(existing?.sellerPassportPhoto || existing?.sellerPassportPhotoBack)}
            err={err}
          />
          <NumberField label="Yili" required value={year} onChange={setYear} max={MAX_YEAR} error={err('year')} placeholder={String(MAX_YEAR - 1)} />
          <div className="form-row">
            <TextField label="Rangi" value={color} onChange={setColor} error={err('color')} placeholder="Masalan: Oq" maxLength={COLOR_MAX} />
            <TextField label="Probegi (km)" value={mileage} onChange={(v) => setMileage(mileageInput(v))} error={err('mileage')} placeholder="Masalan: 45000" inputMode="numeric" maxLength={MILEAGE_DIGITS} />
          </div>
          <div className="form-section">Narx va tannarx</div>
          <div className="form-row">
            {showPurchase && (
            <MoneyField
              label="Olingan narxi"
              value={purchase}
              onChange={(v) => {
                setPurchase(v);
                setPurchaseTouched(true);
              }}
              hint="Foyda hisobi uchun — necha pulga olindi"
            />
            )}
            <MoneyField label="Sotish narxi" value={price} onChange={setPrice} hint="Ixtiyoriy — narx sotishda kelishiladi" />
          </div>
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
            {(price > 0 || purchase > 0) && (
              <div className="kv-list">
                {purchase > 0 && (
                  <div className="kv">
                    <span className="k">Tannarx{extra > 0 ? ' (xarajatlar bilan)' : ''}</span>
                    <span className="v">{formatMoney(purchase + extra)}</span>
                  </div>
                )}
                {price > 0 && (
                  <div className="kv">
                    <span className="k">Sotish narxi</span>
                    <span className="v">{formatMoney(price)}</span>
                  </div>
                )}
                {price > 0 && purchase > 0 && (
                  <div className="kv strong">
                    <span className="k">Kutilgan foyda</span>
                    <span className={price - purchase - extra >= 0 ? 'v t-ok' : 'v t-bad'}>
                      {formatMoney(price - purchase - extra)}
                    </span>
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
