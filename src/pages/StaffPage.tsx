// Profil → Xodimlar (faqat salon egasi): qo'shish (cheklovsiz), tahrirlash, PIN tiklash, bloklash/faollashtirish, o'chirish.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, KeyRound, Lock, Pencil, Trash2, Unlock, UserPlus, Users } from 'lucide-react';
import type { StaffMember } from '../api/types';
import { errorText } from '../api/http';
import { ResetPinModal, StaffFormModal } from '../components/StaffModals';
import { Avatar, Banner, Button, Card, Empty, IconButton, PageHeader, Pill, Spinner } from '../components/ui';
import { formatDateTime } from '../lib/dates';
import { formatPhone } from '../lib/format';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

type Dialog = { kind: 'add' } | { kind: 'edit' | 'pin'; staff: StaffMember } | null;

export default function StaffPage() {
  const { repo } = useApp();
  const { toast, confirm } = useUi();
  const nav = useNavigate();
  const [list, setList] = useState<StaffMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await repo.getStaff());
    } catch (e) {
      setError(errorText(e));
    }
  }, [repo]);

  useEffect(() => void load(), [load]);

  const upsert = (s: StaffMember) => setList((prev) => (prev?.some((x) => x.id === s.id) ? prev.map((x) => (x.id === s.id ? s : x)) : [...(prev ?? []), s]));

  const activeCount = list?.filter((s) => s.isActive).length ?? 0;

  async function toggleActive(s: StaffMember) {
    const block = s.isActive;
    const ok = await confirm({
      title: block ? 'Xodimni bloklash' : 'Xodimni faollashtirish',
      message: block ? `${s.name} tizimga kira olmaydi, ochiq sessiyalari yopiladi.` : `${s.name} yana tizimga kira oladi.`,
      confirmLabel: block ? 'Bloklash' : 'Faollashtirish',
      danger: block,
    });
    if (!ok) return;
    setBusyId(s.id);
    try {
      upsert(await repo.updateStaff(s.id, { isActive: !block }));
      toast(block ? 'Xodim bloklandi' : 'Xodim faollashtirildi');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(s: StaffMember) {
    const ok = await confirm({
      title: 'Xodimni o‘chirish',
      message: `${s.name} butunlay o‘chiriladi va tizimga kira olmaydi. Mashina va sotuvlardagi "kim kiritgan" yozuvlarida ismi saqlanib qoladi.`,
      confirmLabel: 'O‘chirish',
      danger: true,
    });
    if (!ok) return;
    setBusyId(s.id);
    try {
      await repo.deleteStaff(s.id);
      setList((prev) => prev?.filter((x) => x.id !== s.id) ?? prev);
      toast('Xodim o‘chirildi');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page narrow-lg">
      <PageHeader
        title="Xodimlar"
        subtitle={list ? `Faol: ${activeCount} · xodim telefon va PIN bilan kiradi` : 'Xodim telefon va PIN bilan kiradi'}
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          <Button icon={<UserPlus size={18} />} onClick={() => setDialog({ kind: 'add' })}>
            Xodim qo‘shish
          </Button>
        }
      />

      <Banner tone="muted">
        Xodim mashinalar, sotish, to‘lov qabul qilish va mijozlar bilan ishlaydi, har bir mashinaning olingan narxi, xarajatlari va sotuv foydasini ko‘radi. Salonning umumiy
        foydasi, umumiy xarajatlar, kassa va oylik hisobotlar, sotuv yoki to‘lovni bekor qilish va sozlamalar unga ko‘rinmaydi.
      </Banner>

      {error && (
        <Banner tone="bad" action={<Button size="sm" variant="soft" onClick={() => void load()}>Qayta urinish</Button>}>
          {error}
        </Banner>
      )}

      {!list && !error && (
        <div className="center">
          <Spinner size={24} />
        </div>
      )}

      {list && list.length === 0 && (
        <Empty
          icon={<Users size={32} />}
          title="Hali xodim yo‘q"
          message="Menejer yoki sotuvchilarni qo‘shing — har biri o‘z telefoni va PIN bilan kiradi"
          action={
            <Button icon={<UserPlus size={18} />} onClick={() => setDialog({ kind: 'add' })}>
              Xodim qo‘shish
            </Button>
          }
        />
      )}

      {list && list.length > 0 && (
        <Card>
          <ul className="list">
            {list.map((s) => (
              <li key={s.id} className={`list-row${s.isActive ? '' : ' voided'}`}>
                <Avatar name={s.name} tone={s.isActive ? 'accent' : 'muted'} />
                <div className="grow min0">
                  <b className="ellipsis">
                    {s.name} {s.position && <span className="muted small">· {s.position}</span>}
                  </b>
                  <span className="muted small">
                    {formatPhone(s.phone)}
                    {s.lastLoginAt ? ` · oxirgi kirish: ${formatDateTime(s.lastLoginAt)}` : ' · hali kirmagan'}
                  </span>
                </div>
                <Pill tone={s.isActive ? 'ok' : 'bad'}>{s.isActive ? 'Faol' : 'Bloklangan'}</Pill>
                <IconButton label="Tahrirlash" onClick={() => setDialog({ kind: 'edit', staff: s })}>
                  <Pencil size={16} />
                </IconButton>
                <IconButton label="PIN ni tiklash" onClick={() => setDialog({ kind: 'pin', staff: s })}>
                  <KeyRound size={16} />
                </IconButton>
                <IconButton label={s.isActive ? 'Bloklash' : 'Faollashtirish'} disabled={busyId === s.id} onClick={() => void toggleActive(s)}>
                  {s.isActive ? <Lock size={16} /> : <Unlock size={16} />}
                </IconButton>
                <IconButton label="O‘chirish" disabled={busyId === s.id} onClick={() => void remove(s)}>
                  <Trash2 size={16} />
                </IconButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {dialog?.kind === 'add' && (
        <StaffFormModal
          onClose={() => setDialog(null)}
          onSaved={(s) => {
            upsert(s);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <StaffFormModal
          staff={dialog.staff}
          onClose={() => setDialog(null)}
          onSaved={(s) => {
            upsert(s);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'pin' && <ResetPinModal staff={dialog.staff} onClose={() => setDialog(null)} />}
    </div>
  );
}
