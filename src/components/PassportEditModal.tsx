// Pasport ma'lumotlarini (ID-karta raqami, JShShIR) tahrirlash oynasi.
import { useState } from "react";
import { errorText } from "../api/http";
import { cleanDocNumber, DOC_NUMBER_LENGTH, validateDocNumber } from "../lib/passport";
import { useApp } from "../store/app";
import { useUi } from "../store/ui";
import { Banner, Button, Modal, TextField } from "./ui";

export function PassportEditModal({
  initialDoc,
  initialPinfl,
  onSave,
  onClose,
  title = "Pasport ma’lumotlarini tahrirlash",
}: {
  initialDoc: string;
  initialPinfl: string;
  /** Saqlash: mijoz (sotuv) yoki sotuvchi (mashina) pasporti. */
  onSave: (docNumber: string, pinfl: string) => Promise<void>;
  onClose: () => void;
  title?: string;
}) {
  const { reload } = useApp();
  const { toast } = useUi();

  const [docNumber, setDocNumber] = useState(initialDoc);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const docErr = validateDocNumber(docNumber);

  async function handleSave() {
    setTouched(true);
    setServerError(null);

    if (docErr) return;

    setBusy(true);
    try {
      // JShShIR so'ralmaydi: avval kiritilgani o'zgarmay qoladi.
      await onSave(docNumber, initialPinfl);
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
      title={title}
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
          label="ID"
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
        {serverError && <Banner tone="bad">{serverError}</Banner>}
      </div>
    </Modal>
  );
}
