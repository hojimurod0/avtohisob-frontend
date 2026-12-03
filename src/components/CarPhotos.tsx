import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, ImagePlus, Trash2, X } from 'lucide-react';
import { MAX_PHOTOS, useCarPhotos, useProtectedImage } from '../lib/carPhotos';
import { useUi } from '../store/ui';
import { Button, Card } from './ui';

/** Mashina rasmlari: katta birinchi rasm + kichik rasmlar; bossangiz katta ko'rinadi; qo'shish va o'chirish. */
export function CarPhotos({ carId, canEdit = true }: { carId: string; canEdit?: boolean }) {
  const { photos, loading, add, remove } = useCarPhotos(carId);
  const { toast, confirm } = useUi();
  const input = useRef<HTMLInputElement>(null);
  const [view, setView] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const n = await add(Array.from(files));
      toast(n === 1 ? 'Rasm qo‘shildi' : `${n} ta rasm qo‘shildi`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Rasm qo‘shib bo‘lmadi', true);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const del = async (i: number) => {
    if (!(await confirm({ title: 'Rasmni o‘chirasizmi?', message: 'Bu rasm mashinadan olib tashlanadi.', confirmLabel: 'O‘chirish', danger: true }))) return;
    try {
      await remove(i);
      setView(null);
      toast('Rasm o‘chirildi');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Rasmni o‘chirib bo‘lmadi', true);
    }
  };

  // Kattalashtirilgan rasm: Esc — yopish, ← → — oldingi/keyingi.
  useEffect(() => {
    if (view === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView(null);
      else if (e.key === 'ArrowLeft') setView((v) => (v !== null && v > 0 ? v - 1 : v));
      else if (e.key === 'ArrowRight') setView((v) => (v !== null && v < photos.length - 1 ? v + 1 : v));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [view, photos.length]);

  const open = view !== null ? photos[view] : null;

  // Tahrirlab bo'lmaydigan (sotilgan) mashinada rasm bo'lmasa — "rasm qo'shing" bo'limi umuman ko'rsatilmaydi.
  if (!canEdit && !loading && photos.length === 0) return null;

  return (
    <Card>
      <div className="row between center-y gap-s">
        <h3 className="section-title">Rasmlar {photos.length > 0 && <span className="muted small">· {photos.length} ta</span>}</h3>
        {canEdit && photos.length > 0 && photos.length < MAX_PHOTOS && (
          <Button size="sm" variant="soft" icon={<ImagePlus size={16} />} loading={busy} onClick={() => input.current?.click()}>
            Qo‘shish
          </Button>
        )}
      </div>

      {loading ? (
        <div className="photo-grid">
          <div className="photo-tile skeleton" />
          <div className="photo-tile skeleton" />
        </div>
      ) : photos.length === 0 ? (
        <button type="button" className="photo-empty" disabled={!canEdit || busy} onClick={() => input.current?.click()}>
          <Camera size={28} />
          <b>Mashina rasmini qo‘shing</b>
          <span className="muted small">Oldi, orqasi, salon va hujjat rasmlari — eng ko‘pi bilan {MAX_PHOTOS} ta</span>
        </button>
      ) : (
        <div className="photo-grid">
          {photos.map((p, i) => (
            <button type="button" key={p.id} className={`photo-tile ${i === 0 ? 'main' : ''}`} onClick={() => setView(i)} aria-label={`${i + 1}-rasm`}>
              <ProtectedImg path={p.url} alt={`Mashina rasmi ${i + 1}`} />
              {i === 0 && <span className="photo-badge">Asosiy</span>}
            </button>
          ))}
        </div>
      )}

      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e.target.files)} />

      {open && view !== null && (
        <div className="lightbox" role="dialog" aria-modal="true" onClick={() => setView(null)}>
          <ProtectedImg path={open.url} alt={`Mashina rasmi ${view + 1}`} onClick={(e) => e.stopPropagation()} />
          <div className="lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <button type="button" disabled={view === 0} onClick={() => setView(view - 1)} aria-label="Oldingi">
              <ChevronLeft size={22} />
            </button>
            <span>
              {view + 1} / {photos.length}
            </span>
            <button type="button" disabled={view === photos.length - 1} onClick={() => setView(view + 1)} aria-label="Keyingi">
              <ChevronRight size={22} />
            </button>
            {canEdit && (
              <button type="button" className="danger" onClick={() => void del(view)} aria-label="O‘chirish">
                <Trash2 size={20} />
              </button>
            )}
            <button type="button" onClick={() => setView(null)} aria-label="Yopish">
              <X size={22} />
            </button>
          </div>
        </div>
      )}
    </Card>
  );
}

/** Serverdagi (token bilan olinadigan) rasm. */
function ProtectedImg({ path, alt, onClick }: { path: string; alt: string; onClick?: (e: React.MouseEvent) => void }) {
  const src = useProtectedImage(path);
  return src ? <img src={src} alt={alt} loading="lazy" onClick={onClick} /> : <span className="photo-loading skeleton" />;
}
