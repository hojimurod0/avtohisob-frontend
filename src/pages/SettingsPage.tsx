import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, ChevronRight, KeyRound, LogOut, RotateCcw, Save, Users } from 'lucide-react';
import { APP_VERSION, IS_MOCK } from '../api';
import { errorText } from '../api/http';
import { resetMock } from '../api/mock';
import { Avatar, Banner, Button, Card, IconButton, PageHeader, PhoneField, TextField } from '../components/ui';
import { formatPhone, isValidPhone, phoneDigits } from '../lib/format';
import { BRAND } from '../lib/brand';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

/** Profil: diler ma'lumotlari, parolni o'zgartirish va tizimdan chiqish. */
export default function SettingsPage() {
  const { settings, setSettings, repo, isOwner, user, logout } = useApp();
  const { toast, confirm } = useUi();
  const nav = useNavigate();

  const [dealer, setDealer] = useState(settings?.dealershipName ?? '');
  const [accountant, setAccountant] = useState(phoneDigits(settings?.accountantPhone ?? ''));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setDealer(settings.dealershipName);
    setAccountant(phoneDigits(settings.accountantPhone));
  }, [settings]);

  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);

  async function saveDealer() {
    if (accountant && !isValidPhone(accountant)) return toast('Hisobchi telefonini to‘liq kiriting', true);
    setSaving(true);
    try {
      setSettings(await repo.saveSettings({ dealershipName: dealer, accountantPhone: accountant }));
      toast('Diler ma’lumotlari saqlandi');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setSaving(false);
    }
  }

  async function changePin() {
    setPinError(null);
    if (!/^\d{4}$/.test(oldPin)) return setPinError('Joriy parolni kiriting (4 xonali)');
    if (!/^\d{4}$/.test(newPin)) return setPinError('Yangi parol aynan 4 xonali raqam bo‘lishi kerak');
    if (newPin !== newPin2) return setPinError('Yangi parollar bir xil emas');
    if (newPin === oldPin) return setPinError('Yangi parol eskisidan farq qilishi kerak');
    setPinBusy(true);
    try {
      await repo.changePassword(oldPin, newPin);
      setOldPin('');
      setNewPin('');
      setNewPin2('');
      toast('Yangi parol saqlandi');
    } catch (e) {
      setPinError(errorText(e));
    } finally {
      setPinBusy(false);
    }
  }

  async function doLogout() {
    if (await confirm({ title: 'Tizimdan chiqish', message: 'Qayta kirish uchun telefon va parol kerak bo‘ladi.', confirmLabel: 'Chiqish', danger: true })) await logout();
  }

  const pinInput = (label: string, v: string, set: (s: string) => void, auto: string) => (
    <TextField label={label} value={v} onChange={(x) => set(x.replace(/\D/g, '').slice(0, 4))} type="password" inputMode="numeric" maxLength={4} placeholder="••••" autoComplete={auto} />
  );

  return (
    <div className="page narrow-lg">
      <PageHeader
        title="Profil"
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
      />

      <Card className="profile-card">
        <Avatar name={user?.name || 'A D'} />
        <div className="grow min0">
          <b className="ellipsis">{user?.name || 'Foydalanuvchi'}</b>
          <span className="muted small">
            {user?.phone ? formatPhone(user.phone) : ''} · {isOwner ? 'Diler egasi' : `${user?.position || 'Xodim'}${user?.dealershipName ? ` · ${user.dealershipName}` : ''}`}
          </span>
        </div>
        <Button variant="outline" className="danger-text" icon={<LogOut size={16} />} onClick={() => void doLogout()}>
          Tizimdan chiqish
        </Button>
      </Card>

      {isOwner && (
        <Card as="button" className="profile-card link-card" onClick={() => nav('/xodimlar')}>
          <Users size={22} />
          <div className="grow min0">
            <b>Xodimlar</b>
            <span className="muted small">Menejer va sotuvchilar: qo‘shish, PIN, bloklash</span>
          </div>
          <ChevronRight size={18} />
        </Card>
      )}

      <div className="grid settings-grid">
        {/* Salon sozlamalari faqat egasida (xodimga server 403 qaytaradi). */}
        {isOwner && (
          <Card>
            <h3 className="section-title row gap-s center-y">
              <Building2 size={18} /> Diler ma’lumotlari
            </h3>
            <TextField label="Avtosalon nomi" value={dealer} onChange={setDealer} placeholder="Masalan: Avto Lux" />
            <PhoneField label="Hisobchi telefoni" value={accountant} onChange={setAccountant} hint="Sotuv va to‘lov ma’lumoti shu raqamga yuboriladi" />
            <Button icon={<Save size={16} />} loading={saving} onClick={() => void saveDealer()}>
              Saqlash
            </Button>
          </Card>
        )}

        <Card>
          <h3 className="section-title row gap-s center-y">
            <KeyRound size={18} /> Yangi parol qo‘yish
          </h3>
          {pinInput('Joriy parol', oldPin, setOldPin, 'current-password')}
          <div className="form-row">
            {pinInput('Yangi parol', newPin, setNewPin, 'new-password')}
            {pinInput('Yangi parol (takror)', newPin2, setNewPin2, 'new-password')}
          </div>
          {pinError && <Banner tone="bad">{pinError}</Banner>}
          <Button variant="outline" loading={pinBusy} onClick={() => void changePin()}>
            Parolni o‘zgartirish
          </Button>
        </Card>
      </div>

      <p className="muted small center">
        {BRAND} · versiya {APP_VERSION}

      </p>
      {IS_MOCK && (
        <Button
          variant="ghost"
          icon={<RotateCcw size={16} />}
          onClick={() => {
            resetMock();
            location.reload();
          }}
        >
          Sinov ma’lumotlarini qayta tiklash
        </Button>
      )}
    </div>
  );
}
