// Mijoz hujjati: ID-karta raqami, JShShIR va pasport rasmlari (oldi va orqasi).
import { useEffect, useState, type ChangeEvent } from "react";
import { IdCard, ImageOff, Pencil, Upload } from "lucide-react";
import { API_URL } from "../api";
import { errorText, resolveMediaUrl, tokenStore } from "../api/http";
import type { Sale } from "../api/types";
import {
  API_PASSPORT,
  cleanDocNumber,
  cleanPinfl,
  DOC_NUMBER_LENGTH,
  formatDocNumber,
  PINFL_LENGTH,
  validateDocNumber,
  validatePinfl,
} from "../lib/passport";
import { useApp } from "../store/app";
import { useUi } from "../store/ui";
import { Banner, Button, Card, KV, Modal, Skeleton, Spinner, TextField } from "./ui";

interface PhotoState {
  url: string | null;
  loading: boolean;
  failed: boolean;
  is404: boolean;
}

/** Rasm token bilan yuklanadi (server uni ochiq bermaydi). */
function usePassportImage(
  saleId: string,
  photoPath: string,
  endpoint: string,
): PhotoState {
  const effectivePath = photoPath || (API_PASSPORT ? endpoint : "");
  const [state, setState] = useState<PhotoState>({
    url: null,
    loading: !!effectivePath,
    failed: false,
    is404: !effectivePath,
  });

  useEffect(() => {
    if (!effectivePath) {
      setState({ url: null, loading: false, failed: false, is404: true });
      return;
    }

    if (effectivePath.startsWith("blob:")) {
      setState({ url: effectivePath, loading: false, failed: false, is404: false });
      return;
    }

    let objectUrl: string | null = null;
    let cancelled = false;

    const src = resolveMediaUrl(effectivePath, API_URL);


    setState({ url: null, loading: true, failed: false, is404: false });
    const token = tokenStore.get()?.accessToken;

    fetch(src, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => {
        if (r.status === 404) {
          if (!cancelled)
            setState({ url: null, loading: false, failed: false, is404: true });
          return null;
        }
        if (!r.ok) {
          throw new Error(String(r.status));
        }
        return r.blob();
      })
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({
          url: objectUrl,
          loading: false,
          failed: false,
          is404: false,
        });
      })
      .catch(() => {
        if (!cancelled)
          setState({ url: null, loading: false, failed: true, is404: false });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [saleId, photoPath, endpoint]);

  return state;
}

export function PassportCard({ sale }: { sale: Sale }) {
  const { repo, reload } = useApp();
  const { toast } = useUi();

  const frontState = usePassportImage(
    sale.id,
    sale.passportPhoto,
    `sales/${encodeURIComponent(sale.id)}/passport-photo`,
  );
  const backState = usePassportImage(
    sale.id,
    sale.passportPhotoBack,
    `sales/${encodeURIComponent(sale.id)}/passport-photo-back`,
  );

  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [uploadingSide, setUploadingSide] = useState<"front" | "back" | null>(
    null,
  );

  const hasIds = !!(sale.passportNumber || sale.passportPinfl);
  const hasAny = hasIds || !!sale.passportPhoto || !!sale.passportPhotoBack;
  if (!hasAny) return null;

  async function handleFileUpload(
    side: "front" | "back",
    e: ChangeEvent<HTMLInputElement>,
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      toast("Faqat JPEG, PNG yoki WEBP formatidagi rasm yuklash mumkin", true);
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast("Rasm hajmi 8 MB dan oshmasligi kerak", true);
      return;
    }

    setUploadingSide(side);
    try {
      await repo.uploadPassportPhoto(sale.id, side, file);
      await reload();
      toast("Pasport rasmi yuklandi");
    } catch (err) {
      toast(errorText(err), true);
    } finally {
      setUploadingSide(null);
    }
  }

  return (
    <Card className="passport-card">
      <div className="row between center-y">
        <h3
          className="section-title row gap-s center-y"
          style={{ marginBottom: 0 }}
        >
          <IdCard size={18} /> Pasport
        </h3>
        {API_PASSPORT && (
          <Button
            variant="ghost"
            size="sm"
            icon={<Pencil size={14} />}
            onClick={() => setEditOpen(true)}
          >
            Tahrirlash
          </Button>
        )}
      </div>

      {/* Rasmlar: oldi va orqasi 2 ustunli yonma-yon grid */}
      <div className="passport-grid">
        <PassportPhotoSlot
          title="Old tomoni"
          state={frontState}
          uploading={uploadingSide === "front"}
          onZoom={(u) => setZoomUrl(u)}
          onUpload={(e) => void handleFileUpload("front", e)}
        />

        <PassportPhotoSlot
          title="Orqa tomoni"
          state={backState}
          uploading={uploadingSide === "back"}
          onZoom={(u) => setZoomUrl(u)}
          onUpload={(e) => void handleFileUpload("back", e)}
        />
      </div>

      {hasIds && (
        <div className="kv-list">
          {sale.passportNumber && (
            <KV
              k="Karta raqami"
              v={
                <span className="mono">
                  {formatDocNumber(sale.passportNumber)}
                </span>
              }
            />
          )}
          {sale.passportPinfl && (
            <KV
              k="JShShIR"
              v={<span className="mono">{sale.passportPinfl}</span>}
            />
          )}
        </div>
      )}

      {/* Rasm kattalashtirilgan modal */}
      {zoomUrl && (
        <Modal title="Pasport rasmi" onClose={() => setZoomUrl(null)} wide>
          <img src={zoomUrl} alt="Pasport rasmi" className="passport-full" />
        </Modal>
      )}

      {/* Tahrirlash modali */}
      {editOpen && (
        <PassportEditModal
          saleId={sale.id}
          initialDoc={sale.passportNumber}
          initialPinfl={sale.passportPinfl}
          onClose={() => setEditOpen(false)}
        />
      )}
    </Card>
  );
}

function PassportPhotoSlot({
  title,
  state,
  uploading,
  onZoom,
  onUpload,
}: {
  title: string;
  state: PhotoState;
  uploading: boolean;
  onZoom: (url: string) => void;
  onUpload: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  const { url, loading, failed, is404 } = state;

  return (
    <div className="passport-slot">
      <span className="passport-slot-title">{title}</span>
      <div className="passport-box">
        {loading ? (
          <div className="passport-thumb status-box" style={{ position: "relative", overflow: "hidden" }}>
            <Skeleton width="100%" height="100%" style={{ position: "absolute", inset: 0, borderRadius: 0 }} />
          </div>
        ) : url ? (
          <button
            type="button"
            className="passport-thumb"
            onClick={() => onZoom(url)}
            aria-label={`${title} rasmini kattalashtirish`}
            title="Kattalashtirish uchun bosing"
          >
            <img src={url} alt={title} />
          </button>
        ) : failed ? (
          <div className="passport-thumb status-box error">
            <ImageOff size={18} className="muted" />
            <span className="small muted">Rasm ochilmadi</span>
          </div>
        ) : is404 ? (
          <div className="passport-thumb status-box empty">
            <ImageOff size={20} className="muted" />
            <span className="small muted">Rasm yo‘q</span>
            <span className="tiny-sub muted">Telefondagi ilovada olinadi</span>
          </div>
        ) : null}
      </div>

      {API_PASSPORT && (
        <label
          className={`passport-upload-btn btn sm outline${uploading ? " disabled" : ""}`}
          title="Kompyuterdan yuklash"
        >
          {uploading ? (
            <span className="row gap-xs center-y">
              <Spinner size={13} /> Yuklanmoqda
            </span>
          ) : (
            <span className="row gap-xs center-y">
              <Upload size={13} />
              <span>Yuklash</span>
            </span>
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            style={{ display: "none" }}
            disabled={uploading}
            onChange={onUpload}
          />
        </label>
      )}
    </div>
  );
}

function PassportEditModal({
  saleId,
  initialDoc,
  initialPinfl,
  onClose,
}: {
  saleId: string;
  initialDoc: string;
  initialPinfl: string;
  onClose: () => void;
}) {
  const { repo, reload } = useApp();
  const { toast } = useUi();

  const [docNumber, setDocNumber] = useState(initialDoc);
  const [pinfl, setPinfl] = useState(initialPinfl);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const docErr = validateDocNumber(docNumber);
  const pinflErr = validatePinfl(pinfl);

  async function handleSave() {
    setTouched(true);
    setServerError(null);

    if (docErr || pinflErr) return;

    setBusy(true);
    try {
      await repo.updatePassport(saleId, docNumber, pinfl);
      await reload();
      toast("Pasport ma’lumotlari saqlandi");
      onClose();
    } catch (e) {
      setServerError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Pasport ma’lumotlarini tahrirlash"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Bekor qilish
          </Button>

          <Button loading={busy} onClick={() => void handleSave()}>
            Saqlash
          </Button>
        </>
      }
    >
      <div className="stack-s">
        <TextField
          label="ID-karta / pasport raqami"
          value={docNumber}
          onChange={(v) => setDocNumber(cleanDocNumber(v))}
          error={touched ? (docErr ?? undefined) : undefined}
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
          error={touched ? (pinflErr ?? undefined) : undefined}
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
        {serverError && <Banner tone="bad">{serverError}</Banner>}
      </div>
    </Modal>
  );
}
