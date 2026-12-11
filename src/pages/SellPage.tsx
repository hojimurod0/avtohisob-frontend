import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Car as CarIcon, ChevronRight } from "lucide-react";
import { AppError, errorText } from "../api/http";
import type { Car, SaleType } from "../api/types";
import { ContractDoc } from "../components/ContractDoc";
import { SellCarPicker } from "../components/SellCarPicker";
import { SellBuyerSection, SellCarSection, SellConfirmView, SellPaymentSection } from "../components/SellSections";
import { Banner, Button, Empty, PageHeader, useDateErrors } from "../components/ui";
import { BRAND } from "../lib/brand";
import { addMonths, today } from "../lib/dates";
import { calculatePlan, plannedSchedule } from "../lib/installment";
import { liveSaleErrors, validateSale } from "../lib/sellValidation";
import { usePassportPhotos } from "../lib/usePassportPhotos";
import { useApp } from "../store/app";
import { useUi } from "../store/ui";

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
  const photos = usePassportPhotos();
  const { photoFront, photoBack } = photos;
  // Pasport qismi yig'ilgan holda turadi; xato bo'lsa o'zi ochiladi.
  const [passportOpen, setShowPassport] = useState(false);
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
  // v3: xodim ham individual tannarx va "shu narxda foyda"ni ko'radi.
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

  const isPlan = type === "plan";
  const firstDue = firstDueRaw ?? addMonths(saleDate, 1);
  const plan = useMemo(
    () => calculatePlan(price, isPlan ? down : price, isPlan ? months : 0),
    [price, down, months, isPlan],
  );

  const schedule = useMemo(
    () => (isPlan ? plannedSchedule(plan, months, firstDue, saleDate) : []),
    [plan, months, firstDue, saleDate, isPlan],
  );

  // Sana maydonida noto'g'ri sana yozilgan bo'lsa (masalan 31.02.2026), forma eski sana bilan ketib qolmasin.
  const dates = useDateErrors();
  const errors = useMemo(
    () => ({
      ...dates.errors,
      ...validateSale({ buyerName, phone, docNumber, car, price, saleDate, isPlan, down, months, firstDue }),
    }),
    [dates.errors, buyerName, phone, docNumber, car, price, saleDate, isPlan, down, months, firstDue],
  );
  const live = liveSaleErrors({ isPlan, price, down });

  const err = (k: string) => (touched ? errors[k] : live[k]);
  // Shartnoma ko'rinishi noto'g'ri raqam/sanani to'g'ridek ko'rsatmasin.
  const docWarning = live.down
    ? "Boshlang‘ich to‘lov sotuv narxidan katta yoki teng — qoldiq qarzni hisoblab bo‘lmaydi. Summani to‘g‘rilang."
    : dates.first
      ? `Sana noto‘g‘ri: ${dates.first}. Shartnomada oldingi sana turibdi.`
      : null;
  const showPassport = passportOpen || !!err("docNumber") || !!photoFront || !!photoBack;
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
      passportPinfl=""
      car={car}
      isPlan={isPlan}
      price={price}
      downPayment={down}
      months={months}
      monthly={plan.monthly}
      last={plan.lastMonthly}
      schedule={schedule}
      warning={docWarning}
    />
  );


  if (step === "confirm")
    return <SellConfirmView doc={doc} error={error} busy={busy} onBack={() => setStep("form")} onConfirm={() => void confirmSale()} />;

  return (
    <div className="page">
      <PageHeader title="Mashina sotish" subtitle="Mashina → narx va to‘lov → xaridor" />
      <div className="split sell-split">
        <div className="stack">
          <SellCarSection car={car} error={err("car")} onPick={() => setPicker(true)} />
          <SellPaymentSection
            type={type}
            setType={setType}
            price={price}
            setPrice={setPrice}
            margin={margin}
            costTotal={carCostNow.total}
            down={down}
            setDown={setDown}
            months={months}
            setMonths={setMonths}
            firstDue={firstDue}
            setFirstDue={setFirstDue}
            saleDate={saleDate}
            setSaleDate={setSaleDate}
            note={note}
            setNote={setNote}
            plan={plan}
            err={err}
            onDateInvalid={dates.report}
          />
          <SellBuyerSection
            buyerName={buyerName}
            setBuyerName={setBuyerName}
            phone={phone}
            setPhone={setPhone}
            docNumber={docNumber}
            setDocNumber={setDocNumber}
            showPassport={showPassport}
            togglePassport={() => setShowPassport((v) => !v)}
            previewFront={photos.previewFront}
            previewBack={photos.previewBack}
            onSelectPhoto={photos.select}
            err={err}
          />

          {error && <Banner tone="bad">{error}</Banner>}
          <div className="sticky-actions">
            <Button size="lg" block onClick={next} icon={<ChevronRight size={20} />}>
              Davom etish
            </Button>
          </div>
        </div>

        <aside className="side-col sticky-col">
          <div className="card doc-card">{doc}</div>
        </aside>
      </div>

      {picker && <SellCarPicker cars={stock} onPick={pickCar} onClose={() => setPicker(false)} selected={carId} />}
    </div>
  );
}
