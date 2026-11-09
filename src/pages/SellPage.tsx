import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Banknote,
  Car as CarIcon,
  CheckCircle2,
  ChevronRight,
  Printer,
  RefreshCw,
  TrendingUp,
  Wallet,
  Camera,
  X,
} from "lucide-react";
import { AppError, errorText } from "../api/http";
import type { Car, SaleType } from "../api/types";
import { PlateBadge } from "../components/CarCard";
import { ContractDoc } from "../components/ContractDoc";
import {
  Banner,
  Button,
  DateField,
  Empty,
  Field,
  IconButton,
  Modal,
  MoneyField,
  NumberField,
  PageHeader,
  PhoneField,
  SearchBox,
  Segmented,
  TextField,
} from "../components/ui";
import { addMonths, formatDate, today } from "../lib/dates";
import { formatMoney, isValidPhone, phoneDigits } from "../lib/format";
import { calculatePlan, plannedSchedule } from "../lib/installment";
import {
  cleanDocNumber,
  cleanPinfl,
  DOC_NUMBER_LENGTH,
  PINFL_LENGTH,
  validateDocNumber,
  validatePinfl,
} from "../lib/passport";
import { normalizePlate } from "../lib/plate";
import { BRAND } from "../lib/brand";
import { useApp } from "../store/app";
import { useUi } from "../store/ui";

const MAX_MONTHS = 120;

function validateBuyer(name: string): string | null {
  const n = name.trim();
  if (!n) return "Xaridor ismini kiriting";
  if ((n.match(/\p{L}/gu) ?? []).length < 3)
    return "Xaridor ismini to‘liq kiriting (kamida 3 ta harf)";
  return null;
}

export default function SellPage() {
  const { stock, carById, repo, reload, settings, user, costOf, loadExpenses } = useApp();
  const { toast } = useUi();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const carId = params.get("car") ?? "";
  const car = carId ? carById(carId) : undefined;

  const [buyerName, setBuyerName] = useState("");
  const [phone, setPhone] = useState("");
  const [docNumber, setDocNumber] = useState("");
  const [pinfl, setPinfl] = useState("");
  const [photoFront, setPhotoFront] = useState<File | null>(null);
  const [photoBack, setPhotoBack] = useState<File | null>(null);
  // Pasport qismi yig'ilgan holda turadi; xato bo'lsa o'zi ochiladi.
  const [passportOpen, setShowPassport] = useState(false);
  const [previewFront, setPreviewFront] = useState<string | null>(null);
  const [previewBack, setPreviewBack] = useState<string | null>(null);
  const [type, setType] = useState<SaleType>("plan");
  const [price, setPrice] = useState(car?.price ?? 0);
  // Sahifa havola orqali yoki yangilanib ochilganda mashina ma'lumoti keyinroq yuklanadi — narxni o'shanda to'ldiramiz.
  const prefilledFor = useRef(car ? carId : "");
  useEffect(() => {
    if (!car || prefilledFor.current === car.id) return;
    prefilledFor.current = car.id;
    if (car.price > 0) setPrice((p) => p || car.price);
  }, [car]);
  useEffect(() => {
    if (car) void loadExpenses([car.id]);
  }, [car, loadExpenses]);
  const carCostNow = costOf(car);
  const margin = carCostNow.known && price > 0 ? price - carCostNow.total : null;
  const [down, setDown] = useState(0);
  const [months, setMonths] = useState(0);
  const [saleDate, setSaleDate] = useState(today());
  const [firstDueRaw, setFirstDue] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [picker, setPicker] = useState(false);
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSelectPhoto(side: 'front' | 'back', file: File | null) {
    if (!file) {
      if (side === 'front') {
        if (previewFront) URL.revokeObjectURL(previewFront);
        setPhotoFront(null);
        setPreviewFront(null);
      } else {
        if (previewBack) URL.revokeObjectURL(previewBack);
        setPhotoBack(null);
        setPreviewBack(null);
      }
      return;
    }

    const valid = ['image/jpeg', 'image/png', 'image/webp'];
    if (!valid.includes(file.type)) {
      toast('Faqat JPEG, PNG yoki WEBP formatidagi rasm yuklash mumkin', true);
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast('Rasm hajmi 8 MB dan oshmasligi kerak', true);
      return;
    }

    const url = URL.createObjectURL(file);
    if (side === 'front') {
      if (previewFront) URL.revokeObjectURL(previewFront);
      setPhotoFront(file);
      setPreviewFront(url);
    } else {
      if (previewBack) URL.revokeObjectURL(previewBack);
      setPhotoBack(file);
      setPreviewBack(url);
    }
  }

  const isPlan = type === "plan";
  const firstDue = firstDueRaw ?? addMonths(saleDate, 1);
  const plan = useMemo(
    () => calculatePlan(price, isPlan ? down : price, isPlan ? months : 0),
    [price, down, months, isPlan],
  );

  const schedule = useMemo(
    () => (isPlan ? plannedSchedule(plan, months, firstDue) : []),
    [plan, months, firstDue, isPlan],
  );

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    const b = validateBuyer(buyerName);
    if (b) e.buyer = b;
    if (phoneDigits(phone) && !isValidPhone(phone))
      e.phone = "Telefon raqamini to‘liq kiriting";
    const docErr = validateDocNumber(docNumber);
    if (docErr) e.docNumber = docErr;
    const pinflErr = validatePinfl(pinfl);
    if (pinflErr) e.pinfl = pinflErr;
    if (!car) e.car = "Ombordan mashina tanlang";
    else if (car.status !== "stock") e.car = "Bu mashina allaqachon sotilgan";
    if (price <= 0) e.price = "Sotuv narxini kiriting";
    if (saleDate > today())
      e.saleDate = "Sotuv sanasi kelajakda bo‘lishi mumkin emas";
    if (isPlan) {
      if (down < 0 || (price > 0 && down >= price))
        e.down = "Boshlang‘ich to‘lov sotuv narxidan kam bo‘lishi kerak";
      if (months < 1 || months > MAX_MONTHS)
        e.months = `Muddat 1 oydan ${MAX_MONTHS} oygacha bo‘lishi kerak`;
      if (firstDue <= saleDate)
        e.firstDue =
          "Birinchi to‘lov sanasi sotuv kunidan keyin bo‘lishi kerak";
      else if (firstDue > addMonths(saleDate, 3))
        e.firstDue = "Birinchi to‘lov sotuvdan 3 oy ichida bo‘lishi kerak";
    }
    return e;
  }, [
    buyerName,
    phone,
    docNumber,
    pinfl,
    car,
    price,
    saleDate,
    isPlan,
    down,
    months,
    firstDue,
  ]);

  const err = (k: string) => (touched ? errors[k] : undefined);
  const showPassport = passportOpen || !!err("docNumber") || !!err("pinfl") || !!photoFront || !!photoBack;
  const dealer =
    settings?.dealershipName || user?.dealershipName || BRAND;

  function pickCar(c: Car) {
    setParams({ car: c.id }, { replace: true });
    if (c.price > 0 && !price) setPrice(c.price);
    setPicker(false);
  }

  function next() {
    setTouched(true);
    if (Object.keys(errors).length) {
      setError("Belgilangan maydonlarni to‘g‘rilang");
      return;
    }

    setError(null);
    setStep("confirm");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function confirmSale() {
    if (!car) return;
    setBusy(true);
    setError(null);
    try {
      const id = await repo.createSale({
        carId: car.id,
        buyerName,
        buyerPhone: phone,
        passportNumber: docNumber,
        passportPinfl: pinfl,
        passportPhotoFile: photoFront,
        passportPhotoBackFile: photoBack,
        type,
        saleDate,
        price,
        downPayment: isPlan ? down : price,
        months: isPlan ? months : 0,
        firstDueDate: firstDue,
        note,
      });
      await reload();
      toast("Mashina sotildi!");
      nav(id ? `/sold/${id}` : "/clients", { replace: true });
    } catch (e) {
      setError(errorText(e));
      // 409: mashina boshqa joyda (telefonda) sotilgan — ombor ro'yxati serverdan yangilansin.
      if (e instanceof AppError && e.status === 409) void reload();
    } finally {
      setBusy(false);
    }
  }

  if (stock.length === 0 && !car)
    return (
      <div className="page">
        <PageHeader title="Sotish" />
        <Empty
          icon={<CarIcon size={32} />}
          title="Omborda mashina yo‘q"
          message="Sotish uchun avval omborga mashina qo‘shing"
          action={
            <Button onClick={() => nav("/cars/new")}>Mashina olish</Button>
          }
        />
      </div>
    );

  const doc = (
    <ContractDoc
      dealer={dealer}
      date={saleDate}
      buyerName={buyerName}
      buyerPhone={phone}
      passportNumber={docNumber}
      passportPinfl={pinfl}
      car={car}
      isPlan={isPlan}
      price={price}
      downPayment={down}
      months={months}
      monthly={plan.monthly}
      last={plan.lastMonthly}
      schedule={schedule}
    />
  );

  if (step === "confirm")
    return (
      <div className="page narrow">
        <PageHeader
          title="Tekshirib tasdiqlang"
          subtitle="Ma’lumotlarni tekshirib, pastdagi tugma bilan tasdiqlang"
          back={
            <IconButton label="Orqaga" onClick={() => setStep("form")}>
              <ArrowLeft size={20} />
            </IconButton>
          }
          actions={
            <Button
              variant="ghost"
              icon={<Printer size={16} />}
              onClick={() => window.print()}
            >
              Chop etish
            </Button>
          }
        />
        <div className="card doc-card printable">{doc}</div>
        {error && <Banner tone="bad">{error}</Banner>}
        <div className="sticky-actions">
          <Button variant="ghost" onClick={() => setStep("form")}>
            O‘zgartirish
          </Button>
          
          <Button
            size="lg"
            icon={<CheckCircle2 size={20} />}
            loading={busy}
            onClick={() => void confirmSale()}
          >
            Sotuvni tasdiqlash
          </Button>
        </div>
      </div>
    );

  return (
    <div className="page">
      <PageHeader
        title="Mashina sotish"
        subtitle="Mashina → narx va to‘lov → xaridor"
      />
      <div className="split sell-split">
        <div className="stack">

          <section className="card form-card">
            <h3 className="section-title">Mashina</h3>
            {car ? (
              <div className="picked-car">
                <div className="car-thumb sm">
                  <CarIcon size={22} />
                </div>
                <div className="grow min0">
                  <span className="muted small">Tanlangan mashina</span>
                  <b className="ellipsis">{car.model}</b>
                  <div className="row gap-s center-y">
                    <PlateBadge plate={car.plate} />
                    {car.year && (
                      <span className="muted small">{car.year}-yil</span>
                    )}
                  </div>
                </div>
                <Button
                  variant="soft"
                  size="sm"
                  icon={<RefreshCw size={14} />}
                  onClick={() => setPicker(true)}
                >
                  Boshqa mashina
                </Button>
              </div>
            ) : (
              <button
                type="button"
                className={`pick-car${err("car") ? " invalid" : ""}`}
                onClick={() => setPicker(true)}
              >
                <CarIcon size={22} />
                <span className="grow">Ombordan mashina tanlash</span>
                <ChevronRight size={20} />
              </button>
            )}
            {err("car") && <div className="field-error">{err("car")}</div>}
          </section>

          <section className="card form-card">
            <h3 className="section-title">To‘lov</h3>
            <Field label="To‘lov turi">
              <Segmented
                value={type}
                onChange={setType}
                items={[
                  {
                    value: "cash",
                    label: "Naqd",
                    icon: <Banknote size={18} />,
                  },
                  {
                    value: "plan",
                    label: "Nasiya",
                    icon: <Wallet size={18} />,
                  },
                ]}
              />
            </Field>
            <MoneyField
              label="Narxi"
              required
              value={price}
              onChange={setPrice}
              error={err("price")}
            />
            {margin !== null && (
              <div className="margin-preview">
                <span className={margin >= 0 ? "list-icon ok" : "list-icon bad"}>
                  <TrendingUp size={18} />
                </span>
                <div className="grow">
                  <span className="muted small">
                    Olindi + xarajatlar: {formatMoney(carCostNow.total)} · {margin >= 0 ? "shu narxda foyda" : "shu narxda zarar"}
                  </span>
                  <b className={margin >= 0 ? "big t-ok" : "big t-bad"}>
                    {margin >= 0 ? "+" : ""}
                    {formatMoney(margin)}
                  </b>
                </div>
              </div>
            )}
            {isPlan && (
              <>
                <MoneyField
                  label="Boshlang‘ich to‘lov"
                  value={down}
                  onChange={setDown}
                  error={err("down")}
                  hint="Bo‘lmasa 0 qoldiring"
                />
                <div className="form-row">
                  <NumberField
                    label="Muddat (oy)"
                    required
                    value={months}
                    onChange={setMonths}
                    max={MAX_MONTHS}
                    error={err("months")}
                    placeholder="Masalan: 6"
                  />
                  <DateField
                    label="Birinchi to‘lov kuni"
                    value={firstDue}
                    min={saleDate}
                    max={addMonths(saleDate, 3)}
                    error={err("firstDue")}
                    onChange={setFirstDue}
                  />
                </div>
                {months > 0 && price > 0 && price > down && (
                  <div className="plan-hero">
                    <span>Har oy to‘laydi</span>
                    <strong>{formatMoney(plan.monthly)}</strong>
                    <small>
                      Qoldiq {formatMoney(plan.financed)} · {months} oyga
                    </small>
                    <small>Birinchi to‘lov: {formatDate(firstDue)}</small>
                    {months > 1 && plan.lastMonthly !== plan.monthly && (
                      <small>Oxirgi oy: {formatMoney(plan.lastMonthly)}</small>
                    )}
                  </div>
                )}
              </>
            )}
            <DateField
              label="Sotuv sanasi"
              value={saleDate}
              max={today()}
              error={err("saleDate")}
              onChange={(v) => {
                setSaleDate(v);
                setFirstDue(null);
              }}
            />
            <TextField
              label="Izoh"
              value={note}
              onChange={setNote}
              placeholder="Ixtiyoriy"
            />
          </section>

          <section className="card form-card">
            <h3 className="section-title">Xaridor</h3>
            <div className="form-row">
              <TextField
                label="Xaridor ismi"
                required
                value={buyerName}
                onChange={setBuyerName}
                error={err("buyer")}
                placeholder="Ism, familiya"
                autoComplete="off"
              />
              <PhoneField
                label="Telefon raqami"
                value={phone}
                onChange={setPhone}
                error={err("phone")}
                hint="SMS va eslatma uchun"
              />
            </div>
            <button
              type="button"
              className="passport-toggle"
              aria-expanded={showPassport}
              onClick={() => setShowPassport((v) => !v)}
            >
              <span className="grow">
                <b>Pasport ma’lumotlari</b>
                <span className="muted small"> · ixtiyoriy: ID-karta, JShShIR, rasm</span>
              </span>
              <ChevronRight size={18} className={showPassport ? "rot90" : undefined} />
            </button>
            {showPassport && (
            <>
            <div className="form-row">
              <TextField
                label="ID-karta / pasport raqami"
                value={docNumber}
                onChange={(v) => setDocNumber(cleanDocNumber(v))}
                error={err("docNumber")}
                hint={
                  docNumber
                    ? `${docNumber.length} / ${DOC_NUMBER_LENGTH}`
                    : "Ixtiyoriy · 2 harf + 7 raqam"
                }
                placeholder="AD1234567"
                autoComplete="off"
                spellCheck={false}
                className="mono upper"
              />
              <TextField
                label="JShShIR (shaxsiy raqam)"
                value={pinfl}
                onChange={(v) => setPinfl(cleanPinfl(v))}
                error={err("pinfl")}
                hint={
                  pinfl
                    ? `${pinfl.length} / ${PINFL_LENGTH}`
                    : "Ixtiyoriy · 14 ta raqam"
                }
                placeholder="50208037340059"
                inputMode="numeric"
                autoComplete="off"
                className="mono"
              />
            </div>
            <div className="field">
              <label className="row between center-y">
                <span>Pasport / ID-karta rasmi (oldi va orqasi)</span>
                <span className="muted small">Ixtiyoriy</span>
              </label>
              <div className="passport-upload-grid">
                <div className="passport-upload-card">
                  <span className="passport-slot-title">Old tomoni</span>
                  {previewFront ? (
                    <div className="passport-preview-wrap">
                      <img src={previewFront} alt="Old tomoni" className="passport-preview-img" />
                      <button
                        type="button"
                        className="passport-remove-btn"
                        onClick={() => handleSelectPhoto('front', null)}
                        title="O‘chirish"
                        aria-label="Old tomoni rasmini o‘chirish"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <label className="passport-dropzone" title="Pasport old tomoni rasmini tanlash">
                      <Camera size={20} className="muted" />
                      <span>Rasm yuklash</span>
                      <small className="muted">JPEG, PNG, WEBP (8 MB gacha)</small>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => handleSelectPhoto('front', e.target.files?.[0] ?? null)}
                      />
                    </label>
                  )}
                </div>

                <div className="passport-upload-card">
                  <span className="passport-slot-title">Orqa tomoni</span>
                  {previewBack ? (
                    <div className="passport-preview-wrap">
                      <img src={previewBack} alt="Orqa tomoni" className="passport-preview-img" />
                      <button
                        type="button"
                        className="passport-remove-btn"
                        onClick={() => handleSelectPhoto('back', null)}
                        title="O‘chirish"
                        aria-label="Orqa tomoni rasmini o‘chirish"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ) : (
                    <label className="passport-dropzone" title="Pasport orqa tomoni rasmini tanlash">
                      <Camera size={20} className="muted" />
                      <span>Rasm yuklash</span>
                      <small className="muted">JPEG, PNG, WEBP (8 MB gacha)</small>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: 'none' }}
                        onChange={(e) => handleSelectPhoto('back', e.target.files?.[0] ?? null)}
                      />
                    </label>
                  )}
                </div>
              </div>
            </div>
            </>
            )}
          </section>

          {error && <Banner tone="bad">{error}</Banner>}
          <div className="sticky-actions">
            <Button
              size="lg"
              block
              onClick={next}
              icon={<ChevronRight size={20} />}
            >
              Davom etish
            </Button>
          </div>
        </div>

        <aside className="side-col sticky-col">
          <div className="card doc-card">{doc}</div>
        </aside>
      </div>

      {picker && (
        <CarPicker
          cars={stock}
          onPick={pickCar}
          onClose={() => setPicker(false)}
          selected={carId}
        />
      )}
    </div>
  );
}

function CarPicker({
  cars,
  onPick,
  onClose,
  selected,
}: {
  cars: Car[];
  onPick: (c: Car) => void;
  onClose: () => void;
  selected: string;
}) {
  const [q, setQ] = useState("");
  const list = cars.filter((c) => {
    const s = q.trim().toLowerCase();
    return (
      !s ||
      c.model.toLowerCase().includes(s) ||
      normalizePlate(c.plate).includes(normalizePlate(s)) ||
      String(c.year ?? "").includes(s)
    );
  });
  return (
    <Modal title="Ombordagi mashinalar" onClose={onClose}>
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder="Nomi, yili yoki raqami"
      />
      {list.length === 0 ? (
        <Empty
          icon={<CarIcon size={28} />}
          title={cars.length ? "Hech narsa topilmadi" : "Omborda mashina yo‘q"}
        />
      ) : (
        <ul className="pick-list">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={c.id === selected ? "active" : ""}
                onClick={() => onPick(c)}
              >
                <div className="car-thumb sm">
                  <CarIcon size={20} />
                </div>
                <div className="grow min0 left">
                  <b className="ellipsis">{c.model}</b>
                  <div className="row gap-s center-y">
                    <PlateBadge plate={c.plate} />
                    {c.year && (
                      <span className="muted small">{c.year}-yil</span>
                    )}
                  </div>
                </div>
                {c.price > 0 && (
                  <span className="muted small">{formatMoney(c.price)}</span>
                )}
                <ChevronRight size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
