import { Camera, TrendingUp, X } from "lucide-react";
import { formatDate } from "../lib/dates";
import { formatMoney } from "../lib/format";

type Side = "front" | "back";

/** Bitta pasport rasmi uyasi: ichida faqat nomi ("Pasport / ID oldi"); tanlansa — rasm va o'chirish tugmasi. */
function PassportSlot({ side, title, preview, onSelect }: { side: Side; title: string; preview: string | null; onSelect: (side: Side, file: File | null) => void }) {
  return (
    <div className="passport-upload-card">
      {preview ? (
        <div className="passport-preview-wrap">
          <img src={preview} alt={title} className="passport-preview-img" />
          <button type="button" className="passport-remove-btn" onClick={() => onSelect(side, null)} title="O‘chirish" aria-label={`${title} rasmini o‘chirish`}>
            <X size={14} />
          </button>
        </div>
      ) : (
        <label className="passport-dropzone" title={`${title} rasmini tanlash (JPEG, PNG, WEBP, 8 MB gacha)`}>
          <Camera size={20} className="muted" />
          <span>{title}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} onChange={(e) => onSelect(side, e.target.files?.[0] ?? null)} />
        </label>
      )}
    </div>
  );
}

/** Pasport / ID-karta rasmi: old va orqa tomoni. */
export function PassportPhotoSlots({ previewFront, previewBack, onSelect }: { previewFront: string | null; previewBack: string | null; onSelect: (side: Side, file: File | null) => void }) {
  return (
    <div className="passport-upload-grid">
      <PassportSlot side="front" title="Pasport / ID oldi" preview={previewFront} onSelect={onSelect} />
      <PassportSlot side="back" title="Pasport / ID orqasi" preview={previewBack} onSelect={onSelect} />
    </div>
  );
}

/** Tanlangan narxda foyda yoki zarar (olingan narx + xarajatlar ma'lum bo'lsa). */
export function MarginPreview({ margin, total }: { margin: number | null; total: number }) {
  if (margin === null) return null;
  return (
    <div className="margin-preview">
      <span className={margin >= 0 ? "list-icon ok" : "list-icon bad"}>
        <TrendingUp size={18} />
      </span>
      <div className="grow">
        <span className="muted small">
          Olindi + xarajatlar: {formatMoney(total)} · {margin >= 0 ? "shu narxda foyda" : "shu narxda zarar"}
        </span>
        <b className={margin >= 0 ? "big t-ok" : "big t-bad"}>
          {margin >= 0 ? "+" : ""}
          {formatMoney(margin)}
        </b>
      </div>
    </div>
  );
}

/** Nasiya: har oylik to'lov va muddat xulosasi. */
export function PlanHero({ monthly, financed, months, firstDue, last }: { monthly: number; financed: number; months: number; firstDue: string; last: number }) {
  return (
    <div className="plan-hero">
      <span>Har oy to‘laydi</span>
      <strong>{formatMoney(monthly)}</strong>
      <small>
        Qoldiq {formatMoney(financed)} · {months} oyga
      </small>
      <small>Birinchi to‘lov: {formatDate(firstDue)}</small>
      {months > 1 && last !== monthly && <small>Oxirgi oy: {formatMoney(last)}</small>}
    </div>
  );
}
