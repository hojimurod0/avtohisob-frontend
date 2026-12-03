import { useEffect, useRef, useState } from "react";
import { useUi } from "../store/ui";

export type PassportSide = "front" | "back";

const VALID_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 8 * 1024 * 1024;

/** Pasport rasmi faylini tekshiradi: xato matni yoki null. */
export function checkPassportFile(file: File): string | null {
  if (!VALID_TYPES.includes(file.type)) return "Faqat JPEG, PNG yoki WEBP formatidagi rasm yuklash mumkin";
  if (file.size > MAX_SIZE) return "Rasm hajmi 8 MB dan oshmasligi kerak";
  return null;
}

/** Pasport rasmlari (oldi va orqasi): fayl, oldindan ko'rish havolasi va tekshiruv. */
export function usePassportPhotos() {
  const { toast } = useUi();
  const [photoFront, setPhotoFront] = useState<File | null>(null);
  const [photoBack, setPhotoBack] = useState<File | null>(null);
  const [previewFront, setPreviewFront] = useState<string | null>(null);
  const [previewBack, setPreviewBack] = useState<string | null>(null);
  // Sahifadan chiqilganda brauzer xotirasidagi rasm nusxalari bo'shatilsin.
  const previews = useRef<(string | null)[]>([]);
  previews.current = [previewFront, previewBack];
  useEffect(() => () => previews.current.forEach((u) => u && URL.revokeObjectURL(u)), []);

  function set(side: PassportSide, file: File | null, url: string | null) {
    const old = side === "front" ? previewFront : previewBack;
    if (old) URL.revokeObjectURL(old);
    if (side === "front") {
      setPhotoFront(file);
      setPreviewFront(url);
    } else {
      setPhotoBack(file);
      setPreviewBack(url);
    }
  }

  function select(side: PassportSide, file: File | null) {
    if (!file) return set(side, null, null);
    const bad = checkPassportFile(file);
    if (bad) {
      toast(bad, true);
      return;
    }
    set(side, file, URL.createObjectURL(file));
  }

  return { photoFront, photoBack, previewFront, previewBack, select };
}
