// Pasport rasmi: token bilan yuklash (hook) va bitta rasm uyasi (ko'rish / kattalashtirish / yuklash).
import { useEffect, useState, type ChangeEvent } from "react";
import { ImageOff, Upload } from "lucide-react";
import { API_URL } from "../api";
import { resolveMediaUrl, tokenStore } from "../api/http";
import { API_PASSPORT } from "../lib/passport";
import { Skeleton, Spinner } from "./ui";

export interface PhotoState {
  url: string | null;
  loading: boolean;
  failed: boolean;
  is404: boolean;
}

/** Rasm token bilan yuklanadi (server uni ochiq bermaydi). */
export function usePassportImage(saleId: string, photoPath: string): PhotoState {
  // Server rasm yuklanganda uning manzilini sotuvga yozadi; bo'sh bo'lsa — rasm yo'q (serverga so'rov yubormaymiz).
  const effectivePath = photoPath;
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
  }, [saleId, photoPath]);

  return state;
}

export function PassportPhotoSlot({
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
  /** Yo'q bo'lsa — "Yuklash" tugmasi ko'rsatilmaydi (faqat ko'rish). */
  onUpload?: (e: ChangeEvent<HTMLInputElement>) => void;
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

      {API_PASSPORT && onUpload && (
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
