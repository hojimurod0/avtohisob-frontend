import type { ReactNode } from "react";
import { ArrowLeft, Banknote, Car as CarIcon, CheckCircle2, ChevronRight, Printer, RefreshCw, Wallet } from "lucide-react";
import type { Car, SaleType } from "../api/types";
import { addMonths, today } from "../lib/dates";
import type { PlanResult } from "../lib/installment";
import { cleanDocNumber, DOC_NUMBER_LENGTH } from "../lib/passport";
import type { PassportSide } from "../lib/usePassportPhotos";
import { MAX_MONTHS } from "../lib/sellValidation";
import { PlateBadge } from "./CarCard";
import { MarginPreview, PassportPhotoSlots, PlanHero } from "./SellFormParts";
import { Banner, Button, DateField, Field, IconButton, MoneyField, NumberField, PageHeader, PhoneField, Segmented, TextField } from "./ui";

type Err = (key: string) => string | undefined;

/** "Mashina" kartasi: tanlangan mashina yoki ombordan tanlash tugmasi. */
export function SellCarSection({ car, error, onPick }: { car?: Car; error?: string; onPick: () => void }) {
  return (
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
              {car.year && <span className="muted small">{car.year}-yil</span>}
            </div>
          </div>
          <Button variant="soft" size="sm" icon={<RefreshCw size={14} />} onClick={onPick}>
            Boshqa mashina
          </Button>
        </div>
      ) : (
        <button type="button" className={`pick-car${error ? " invalid" : ""}`} onClick={onPick}>
          <CarIcon size={22} />
          <span className="grow">Ombordan mashina tanlash</span>
          <ChevronRight size={20} />
        </button>
      )}
      {error && <div className="field-error">{error}</div>}
    </section>
  );
}

export interface PaymentProps {
  type: SaleType;
  setType: (v: SaleType) => void;
  price: number;
  setPrice: (v: number) => void;
  margin: number | null;
  costTotal: number;
  down: number;
  setDown: (v: number) => void;
  months: number;
  setMonths: (v: number) => void;
  firstDue: string;
  setFirstDue: (v: string | null) => void;
  saleDate: string;
  setSaleDate: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  plan: PlanResult;
  err: Err;
  /** Sana maydonidagi noto'g'ri matn haqida formaga xabar (kalit: "firstDue" / "saleDate"). */
  onDateInvalid?: (key: string) => (msg: string | null) => void;
}

/** "To'lov" kartasi: turi, narx, foyda, nasiya shartlari, sana va izoh. */
export function SellPaymentSection(p: PaymentProps) {
  const isPlan = p.type === "plan";
  return (
    <section className="card form-card">
      <h3 className="section-title">To‘lov</h3>
      <Field label="To‘lov turi">
        <Segmented
          value={p.type}
          onChange={p.setType}
          items={[
            { value: "cash", label: "Naqd", icon: <Banknote size={18} /> },
            { value: "plan", label: "Nasiya", icon: <Wallet size={18} /> },
          ]}
        />
      </Field>
      <MoneyField label="Narxi" required value={p.price} onChange={p.setPrice} error={p.err("price")} />
      {p.margin !== null && <MarginPreview margin={p.margin} total={p.costTotal} />}
      {isPlan && (
        <>
          <MoneyField label="Boshlang‘ich to‘lov" value={p.down} onChange={p.setDown} error={p.err("down")} hint="Bo‘lmasa 0 qoldiring" />
          <div className="form-row">
            <NumberField label="Muddat (oy)" required value={p.months} onChange={p.setMonths} max={MAX_MONTHS} error={p.err("months")} placeholder="Masalan: 6" />
            <DateField
              label="Birinchi to‘lov kuni"
              value={p.firstDue}
              min={p.saleDate}
              max={addMonths(p.saleDate, 3)}
              error={p.err("firstDue")}
              onChange={p.setFirstDue}
              onInvalid={p.onDateInvalid?.("firstDue")}
            />
          </div>
          {p.months > 0 && p.price > 0 && p.price > p.down && (
            <PlanHero monthly={p.plan.monthly} financed={p.plan.financed} months={p.months} firstDue={p.firstDue} last={p.plan.lastMonthly} />
          )}
        </>
      )}
      <DateField
        label="Sotuv sanasi"
        value={p.saleDate}
        max={today()}
        error={p.err("saleDate")}
        onInvalid={p.onDateInvalid?.("saleDate")}
        onChange={(v) => {
          p.setSaleDate(v);
          p.setFirstDue(null);
        }}
      />
      <TextField label="Izoh" value={p.note} onChange={p.setNote} placeholder="Ixtiyoriy" />
    </section>
  );
}

export interface BuyerProps {
  buyerName: string;
  setBuyerName: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  docNumber: string;
  setDocNumber: (v: string) => void;
  showPassport: boolean;
  togglePassport: () => void;
  previewFront: string | null;
  previewBack: string | null;
  onSelectPhoto: (side: PassportSide, file: File | null) => void;
  err: Err;
}

/** "Xaridor" kartasi: ism, telefon va yig'iladigan pasport qismi. */
export function SellBuyerSection(p: BuyerProps) {
  return (
    <section className="card form-card">
      <h3 className="section-title">Xaridor</h3>
      <div className="form-row">
        <TextField label="Xaridor ismi" required value={p.buyerName} onChange={p.setBuyerName} error={p.err("buyer")} placeholder="Ism, familiya" autoComplete="off" />
        <PhoneField label="Telefon raqami" value={p.phone} onChange={p.setPhone} error={p.err("phone")} hint="SMS va eslatma uchun" />
      </div>
      <button type="button" className="passport-toggle" aria-expanded={p.showPassport} onClick={p.togglePassport}>
        <span className="grow">
          <b>Pasport ma’lumotlari</b>
          <span className="muted small"> · ixtiyoriy</span>
        </span>
        <ChevronRight size={18} className={p.showPassport ? "rot90" : undefined} />
      </button>
      {p.showPassport && (
        <>
          <div className="field">
            <PassportPhotoSlots previewFront={p.previewFront} previewBack={p.previewBack} onSelect={p.onSelectPhoto} />
          </div>
          <TextField
            label="ID"
            value={p.docNumber}
            onChange={(v) => p.setDocNumber(cleanDocNumber(v))}
            error={p.err("docNumber")}
            hint={p.docNumber ? `${p.docNumber.length} / ${DOC_NUMBER_LENGTH}` : "Ixtiyoriy · 2 harf + 7 raqam"}
            placeholder="AD1234567"
            autoComplete="off"
            spellCheck={false}
            className="mono upper"
          />
        </>
      )}
    </section>
  );
}

/** Tasdiqlash bosqichi: shartnomani ko'rsatib, sotuvni tasdiqlatadi. */
export function SellConfirmView({ doc, error, busy, onBack, onConfirm }: { doc: ReactNode; error: string | null; busy: boolean; onBack: () => void; onConfirm: () => void }) {
  return (
    <div className="page narrow">
      <PageHeader
        title="Tekshirib tasdiqlang"
        subtitle="Ma’lumotlarni tekshirib, pastdagi tugma bilan tasdiqlang"
        back={
          <IconButton label="Orqaga" onClick={onBack}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          <Button variant="ghost" icon={<Printer size={16} />} onClick={() => window.print()}>
            Chop etish
          </Button>
        }
      />
      <div className="card doc-card printable">{doc}</div>
      {error && <Banner tone="bad">{error}</Banner>}
      <div className="sticky-actions">
        <Button variant="ghost" onClick={onBack}>
          O‘zgartirish
        </Button>
        <Button size="lg" icon={<CheckCircle2 size={20} />} loading={busy} onClick={onConfirm}>
          Sotuvni tasdiqlash
        </Button>
      </div>
    </div>
  );
}
