// Xodim qo'shish / tahrirlash va PIN tiklash oynalari (Profil → Xodimlar, faqat egasi).
import { useState } from 'react';
import type { StaffMember } from '../api/types';
import { errorText } from '../api/http';
import { isValidPhone } from '../lib/format';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';
import { Banner, Button, Modal, PhoneField, TextField } from './ui';

const POSITIONS = ['Menejer', 'Sotuvchi', 'Kassir'];
const isPin = (v: string) => /^\d{4}$/.test(v);

function PinField({ label, value, onChange, autoFocus }: { label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(x) => onChange(x.replace(/\D/g, '').slice(0, 4))}
      type="password"
      inputMode="numeric"
      maxLength={4}
      placeholder="••••"
      autoComplete="new-password"
      autoFocus={autoFocus}
    />
  );
}

/** Yangi xodim (staff = undefined) yoki ism/lavozimni tahrirlash. */
export function StaffFormModal({ staff, onClose, onSaved }: { staff?: StaffMember; onClose: () => void; onSaved: (s: StaffMember) => void }) {
  const { repo } = useApp();
  const { toast } = useUi();
  const [name, setName] = useState(staff?.name ?? '');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [position, setPosition] = useState(staff?.position ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (name.trim().length < 2) return setError('Xodim ismini kiriting');
    if (!staff && !isValidPhone(phone)) return setError('Telefon raqamini to‘liq kiriting');
    if (!staff && !isPin(pin)) return setError('PIN aynan 4 xonali raqam bo‘lishi kerak');
    setBusy(true);
    try {
      const saved = staff ? await repo.updateStaff(staff.id, { name, position }) : await repo.createStaff({ name, phone, pin, position });
      toast(staff ? 'Xodim ma’lumotlari saqlandi' : 'Xodim qo‘shildi');
      onSaved(saved);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={staff ? 'Xodimni tahrirlash' : 'Yangi xodim'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Saqlash
          </Button>
        </>
      }
    >
      <TextField label="Ism, familiya" value={name} onChange={setName} placeholder="Masalan: Jasur Karimov" autoFocus maxLength={120} />
      {!staff && (
        <>
          <PhoneField label="Telefon (login)" value={phone} onChange={setPhone} hint="Xodim shu raqam va PIN bilan kiradi" />
          <PinField label="PIN (4 xonali)" value={pin} onChange={setPin} />
        </>
      )}
      <TextField label="Lavozim (ixtiyoriy)" value={position} onChange={setPosition} placeholder="Menejer, Sotuvchi..." maxLength={60} list="staff-positions" />
      <datalist id="staff-positions">
        {POSITIONS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}

export function ResetPinModal({ staff, onClose }: { staff: StaffMember; onClose: () => void }) {
  const { repo } = useApp();
  const { toast } = useUi();
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!isPin(pin)) return setError('PIN aynan 4 xonali raqam bo‘lishi kerak');
    if (pin !== pin2) return setError('PIN lar bir xil emas');
    setBusy(true);
    try {
      await repo.resetStaffPin(staff.id, pin);
      toast('Yangi PIN saqlandi');
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="PIN ni tiklash"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            Saqlash
          </Button>
        </>
      }
    >
      <p className="muted small">
        <b>{staff.name}</b> uchun yangi PIN. Xodim boshqa qurilmalardan chiqariladi.
      </p>
      <div className="form-row">
        <PinField label="Yangi PIN" value={pin} onChange={setPin} autoFocus />
        <PinField label="Yangi PIN (takror)" value={pin2} onChange={setPin2} />
      </div>
      {error && <Banner tone="bad">{error}</Banner>}
    </Modal>
  );
}
