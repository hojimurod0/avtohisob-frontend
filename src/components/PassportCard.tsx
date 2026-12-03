// Pasport kartasi: ID-karta raqami, JShShIR va pasport rasmlari (oldi va orqasi).
// Mijoz (sotuv) va sotuvchi (mashina kimdan olingan) uchun bitta ko'rinish.
import { useState, type ChangeEvent } from "react";
import { IdCard, Pencil, Plus } from "lucide-react";
import { errorText } from "../api/http";
import type { Car, Sale } from "../api/types";
import { API_PASSPORT, formatDocNumber } from "../lib/passport";
import { checkPassportFile, type PassportSide } from "../lib/usePassportPhotos";
import { useApp } from "../store/app";
import { useUi } from "../store/ui";
import { PassportEditModal } from "./PassportEditModal";
import { PassportPhotoSlot, usePassportImage } from "./PassportPhoto";
import { Button, Card, KV, Modal } from "./ui";

interface DocCardProps {
  title: string;
  /** Rasm so'rovlari shu egaga bog'lanadi (sotuv yoki mashina ID si). */
  ownerId: string;
  number: string;
  pinfl: string;
  photoFront: string;
  photoBack: string;
  canEdit: boolean;
  editTitle: string;
  onSaveIds: (docNumber: string, pinfl: string) => Promise<void>;
  onUpload: (side: PassportSide, file: File) => Promise<void>;
}

function PassportDocCard(p: DocCardProps) {
  const { reload } = useApp();
  const { toast } = useUi();

  const frontState = usePassportImage(p.ownerId, p.photoFront);
  const backState = usePassportImage(p.ownerId, p.photoBack);

  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [uploadingSide, setUploadingSide] = useState<PassportSide | null>(null);

  const hasIds = !!(p.number || p.pinfl);

  async function handleFileUpload(side: PassportSide, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const bad = checkPassportFile(file);
    if (bad) {
      toast(bad, true);
      return;
    }

    setUploadingSide(side);
    try {
      await p.onUpload(side, file);
      await reload();
      toast("Pasport rasmi yuklandi");
    } catch (err) {
      toast(errorText(err), true);
    } finally {
      setUploadingSide(null);
    }
  }

  const upload = p.canEdit ? (side: PassportSide) => (e: ChangeEvent<HTMLInputElement>) => void handleFileUpload(side, e) : null;

  return (
    <Card className="passport-card">
      <div className="row between center-y">
        <h3 className="section-title row gap-s center-y" style={{ marginBottom: 0 }}>
          <IdCard size={18} /> {p.title}
        </h3>
        {API_PASSPORT && p.canEdit && (
          <Button variant="ghost" size="sm" icon={<Pencil size={14} />} onClick={() => setEditOpen(true)}>
            Tahrirlash
          </Button>
        )}
      </div>

      {/* Rasmlar: oldi va orqasi 2 ustunli yonma-yon grid */}
      <div className="passport-grid">
        <PassportPhotoSlot
          title="Pasport / ID oldi"
          state={frontState}
          uploading={uploadingSide === "front"}
          onZoom={(u) => setZoomUrl(u)}
          onUpload={upload?.("front")}
        />
        <PassportPhotoSlot
          title="Pasport / ID orqasi"
          state={backState}
          uploading={uploadingSide === "back"}
          onZoom={(u) => setZoomUrl(u)}
          onUpload={upload?.("back")}
        />
      </div>

      {hasIds && (
        <div className="kv-list">
          {p.number && <KV k="ID" v={<span className="mono">{formatDocNumber(p.number)}</span>} />}
          {p.pinfl && <KV k="JShShIR" v={<span className="mono">{p.pinfl}</span>} />}
        </div>
      )}

      {zoomUrl && (
        <Modal title="Pasport rasmi" onClose={() => setZoomUrl(null)} wide>
          <img src={zoomUrl} alt="Pasport rasmi" className="passport-full" />
        </Modal>
      )}

      {editOpen && (
        <PassportEditModal
          title={p.editTitle}
          initialDoc={p.number}
          initialPinfl={p.pinfl}
          onSave={p.onSaveIds}
          onClose={() => setEditOpen(false)}
        />
      )}
    </Card>
  );
}

/** Mijoz (xaridor) pasporti — sotuv sahifasida. Hech narsa kiritilmagan bo'lsa ko'rsatilmaydi. */
export function PassportCard({ sale }: { sale: Sale }) {
  const { repo } = useApp();
  const hasAny = !!(sale.passportNumber || sale.passportPinfl || sale.passportPhoto || sale.passportPhotoBack);
  if (!hasAny) return null;
  return (
    <PassportDocCard
      title="Pasport"
      ownerId={sale.id}
      number={sale.passportNumber}
      pinfl={sale.passportPinfl}
      photoFront={sale.passportPhoto}
      photoBack={sale.passportPhotoBack}
      canEdit
      editTitle="Pasport ma’lumotlarini tahrirlash"
      onSaveIds={async (doc, pinfl) => {
        await repo.updatePassport(sale.id, doc, pinfl);
      }}
      onUpload={(side, file) => repo.uploadPassportPhoto(sale.id, side, file)}
    />
  );
}

/** Sotuvchi (mashina kimdan olingan) pasporti — mashina sahifasida. Ixtiyoriy: bo'sh bo'lsa "Qo'shish" tugmasi. */
export function SellerPassportCard({ car, canEdit }: { car: Car; canEdit: boolean }) {
  const { repo } = useApp();
  const [open, setOpen] = useState(false);
  const number = car.sellerPassport ?? "";
  const pinfl = car.sellerPinfl ?? "";
  const front = car.sellerPassportPhoto ?? "";
  const back = car.sellerPassportPhotoBack ?? "";
  const hasAny = !!(number || pinfl || front || back);

  if (!hasAny && !open) {
    if (!canEdit) return null;
    return (
      <Card className="passport-card">
        <div className="row between center-y gap">
          <div className="min0">
            <h3 className="section-title row gap-s center-y" style={{ marginBottom: 0 }}>
              <IdCard size={18} /> Sotuvchi pasporti
            </h3>
            <span className="muted small">Ixtiyoriy · kiritilmagan</span>
          </div>
          <Button variant="outline" size="sm" icon={<Plus size={14} />} onClick={() => setOpen(true)}>
            Qo‘shish
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <PassportDocCard
      title="Sotuvchi pasporti"
      ownerId={car.id}
      number={number}
      pinfl={pinfl}
      photoFront={front}
      photoBack={back}
      canEdit={canEdit}
      editTitle="Sotuvchi pasporti"
      onSaveIds={(doc, p) => repo.updateCarSellerPassport(car.id, doc, p)}
      onUpload={(side, file) => repo.uploadCarPassportPhoto(car.id, side, file)}
    />
  );
}
