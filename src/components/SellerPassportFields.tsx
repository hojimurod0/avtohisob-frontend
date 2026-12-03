// Mashina formasi: sotuvchi (mashina kimdan olingan) pasporti — ixtiyoriy, yig'iladigan qism.
// Ko'rinishi va tekshiruvi sotish formasidagi xaridor pasporti bilan bir xil.
import { ChevronRight } from "lucide-react";
import { cleanDocNumber, DOC_NUMBER_LENGTH } from "../lib/passport";
import type { PassportSide } from "../lib/usePassportPhotos";
import { PassportPhotoSlots } from "./SellFormParts";
import { TextField } from "./ui";

export interface SellerPassportFieldsProps {
  open: boolean;
  toggle: () => void;
  docNumber: string;
  setDocNumber: (v: string) => void;
  previewFront: string | null;
  previewBack: string | null;
  onSelectPhoto: (side: PassportSide, file: File | null) => void;
  /** Tahrirda: serverda allaqachon rasm bor (yangisi tanlansa almashtiriladi). */
  savedPhotos: boolean;
  err: (k: string) => string | undefined;
}

export function SellerPassportFields(p: SellerPassportFieldsProps) {
  return (
    <>
      <button type="button" className="passport-toggle" aria-expanded={p.open} onClick={p.toggle}>
        <span className="grow">
          <b>Sotuvchi pasporti</b>
          <span className="muted small"> · ixtiyoriy</span>
        </span>
        <ChevronRight size={18} className={p.open ? "rot90" : undefined} />
      </button>
      {p.open && (
        <>
          <div className="field">
            <PassportPhotoSlots previewFront={p.previewFront} previewBack={p.previewBack} onSelect={p.onSelectPhoto} />
            {p.savedPhotos && <span className="muted small">Saqlangan rasm bor — yangisini tanlasangiz, u almashtiriladi.</span>}
          </div>
          <TextField
            label="ID"
            value={p.docNumber}
            onChange={(v) => p.setDocNumber(cleanDocNumber(v))}
            error={p.err("sellerDoc")}
            hint={p.docNumber ? `${p.docNumber.length} / ${DOC_NUMBER_LENGTH}` : "Ixtiyoriy · 2 harf + 7 raqam"}
            placeholder="AD1234567"
            autoComplete="off"
            spellCheck={false}
            className="mono upper"
          />
        </>
      )}
    </>
  );
}
