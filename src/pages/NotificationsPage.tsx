import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Bell, BellOff, BellRing, CalendarClock, CheckCheck, CheckCircle2, ChevronRight, HandCoins, RefreshCw, Tag, Undo2, User, Volume2 } from 'lucide-react';
import { errorText } from '../api/http';
import type { AppNotification } from '../api/types';
import { Banner, Button, Card, Empty, IconButton, Modal, NotificationListSkeleton, PageHeader, Segmented } from '../components/ui';
import { daysBetween, formatDate, formatDateTime, today } from '../lib/dates';
import { groupNotifications, type NotificationGroup } from '../lib/notifyGroups';
import { desktopPermission, desktopSupported, playChime, requestDesktopPermission } from '../lib/notify';
import { useApp } from '../store/app';
import { useNotifications } from '../store/notifications';
import { useUi } from '../store/ui';

function kindOf(type: string) {
  const t = type.toLowerCase();
  if (t.includes('overdue')) return { icon: <AlertTriangle size={18} />, tone: 'bad' };
  if (t.includes('void')) return { icon: <Undo2 size={18} />, tone: 'bad' };
  if (t.includes('due') || t.includes('promise')) return { icon: <CalendarClock size={18} />, tone: 'warn' };
  if (t.includes('payment')) return { icon: <HandCoins size={18} />, tone: 'ok' };
  if (t.includes('closed')) return { icon: <CheckCircle2 size={18} />, tone: 'ok' };
  if (t.includes('sale')) return { icon: <Tag size={18} />, tone: 'accent' };
  return { icon: <Bell size={18} />, tone: 'accent' };
}

function dayTitle(iso: string | null): string {
  if (!iso) return 'Boshqa';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const ds = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const diff = daysBetween(ds, today());
  return diff === 0 ? 'Bugun' : diff === 1 ? 'Kecha' : formatDate(ds);
}

export default function NotificationsPage() {
  const { overdueSales, dueTodaySales, saleById } = useApp();
  const { items, unread, error, loading, refresh, markRead, markAllRead, openTarget, prefs } = useNotifications();
  const nav = useNavigate();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [openGroup, setOpenGroup] = useState<NotificationGroup | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const list = (items ?? []).filter((n) => filter === 'all' || !n.isRead);
  // Kunlar bo'yicha; bir mijozning shu kundagi to'lovlari — bitta kartada.
  const groups: { title: string; items: NotificationGroup[] }[] = [];
  for (const g of groupNotifications(list)) {
    const title = dayTitle(g.items[0].createdAt);
    if (groups[groups.length - 1]?.title !== title) groups.push({ title, items: [] });
    groups[groups.length - 1].items.push(g);
  }

  return (
    <div className="page">
      <PageHeader
        title="Bildirishnomalar"
        subtitle={unread ? `${unread} ta o‘qilmagan` : 'Hammasi o‘qilgan'}
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          <>
            {unread > 0 && (
              <Button variant="ghost" icon={<CheckCheck size={16} />} onClick={() => void markAllRead()}>
                Hammasi o‘qildi
              </Button>
            )}
            <Button variant="ghost" icon={<RefreshCw size={16} />} loading={loading} onClick={() => void refresh()}>
              Yangilash
            </Button>
          </>
        }
      />

      <div className="split">
        <div className="stack">
          {(overdueSales.length > 0 || dueTodaySales.length > 0) && (
            <button type="button" className="card clickable today-digest" onClick={() => nav('/clients?tab=debtors')}>
              <AlertTriangle size={20} />
              <div className="grow left">
                <b>Bugungi holat</b>
                <span className="small">
                  {dueTodaySales.length > 0 && `${dueTodaySales.length} kishi bugun to‘lashi kerak. `}
                  {overdueSales.length > 0 && `${overdueSales.length} kishining to‘lovi kechikyapti.`}
                </span>
              </div>
            </button>
          )}

          {!prefs.enabled && (
            <Banner tone="warn" icon={<BellOff size={18} />}>
              Bildirishnomalar o‘chirilgan — yangi xabarlar avtomatik tekshirilmaydi
            </Banner>
          )}
          {error && items && items.length > 0 && <Banner tone="bad">{error}</Banner>}

          {items && items.length > 0 && (
            <Segmented
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', label: 'Hammasi' },
                { value: 'unread', label: unread ? `O‘qilmagan (${unread})` : 'O‘qilmagan' },
              ]}
            />
          )}

          {items === null ? (
            <NotificationListSkeleton count={5} />
          ) : list.length === 0 ? (
            <Empty
              icon={<BellOff size={32} />}
              title={error ?? (filter === 'unread' ? 'O‘qilmagan xabar yo‘q' : 'Bildirishnoma yo‘q')}
              message={error ? 'Qayta urinib ko‘ring' : 'To‘lov eslatmalari, yangi sotuv va to‘lovlar haqida xabarlar shu yerda chiqadi'}
            />
          ) : (
            groups.map((g) => (
              <section key={g.title} className="stack-s">
                <h4 className="group-title">{g.title}</h4>
                {g.items.map((group) => {
                  const n = group.items[0];
                  if (group.items.length > 1) {
                    const buyer = n.saleId ? saleById(n.saleId)?.buyerName : undefined;
                    const hasUnread = group.items.some((x) => !x.isRead);
                    return (
                      <button
                        type="button"
                        key={`g-${n.id}`}
                        className={`card clickable notif${hasUnread ? ' unread' : ''}`}
                        onClick={() => {
                          group.items.forEach(markRead);
                          setOpenGroup(group);
                        }}
                      >
                        <span className="list-icon ok notif-count-wrap">
                          <HandCoins size={18} />
                          <span className="notif-count">{group.items.length}</span>
                        </span>
                        <div className="grow min0 left">
                          <b>
                            {buyer ?? 'Mijoz'}: {group.items.length} ta to‘lov
                          </b>
                          <span className="small pre">{n.body || n.title}</span>
                          <span className="small t-accent row gap-xs center-y">
                            Ketma-ketligini ko‘rish <ChevronRight size={14} />
                          </span>
                        </div>
                        {hasUnread && <span className="dot" aria-label="O‘qilmagan" />}
                      </button>
                    );
                  }
                  const k = kindOf(n.type);
                  return (
                    <button
                      type="button"
                      key={n.id}
                      className={`card clickable notif${n.isRead ? '' : ' unread'}`}
                      onClick={() => {
                        markRead(n);
                        openTarget(n);
                      }}
                    >
                      <span className={`list-icon ${k.tone}`}>{k.icon}</span>
                      <div className="grow min0 left">
                        <b>{n.title}</b>
                        {n.body && <span className="small pre">{n.body}</span>}
                        {n.createdAt && <span className="muted small">{formatDateTime(n.createdAt)}</span>}
                      </div>
                      {!n.isRead && <span className="dot" aria-label="O‘qilmagan" />}
                    </button>
                  );
                })}
              </section>
            ))
          )}
        </div>

        <aside className="side-col">
          <NotifySettings />
        </aside>
      </div>

      {openGroup && (
        <PaymentSequence
          group={openGroup}
          buyer={openGroup.items[0].saleId ? saleById(openGroup.items[0].saleId)?.buyerName : undefined}
          onClose={() => setOpenGroup(null)}
          onOpenClient={() => {
            const first = openGroup.items[0];
            setOpenGroup(null);
            openTarget(first);
          }}
        />
      )}
    </div>
  );
}

/** Bir mijozning ketma-ket to'lovlari (eskisidan yangisiga) va pastda "Mijoz kartasi". */
function PaymentSequence({ group, buyer, onClose, onOpenClient }: { group: NotificationGroup; buyer?: string; onClose: () => void; onOpenClient: () => void }) {
  const list: AppNotification[] = [...group.items].reverse();
  return (
    <Modal
      title={buyer ? `${buyer} · ${list.length} ta to‘lov` : `${list.length} ta to‘lov`}
      onClose={onClose}
      footer={
        <Button block icon={<User size={18} />} onClick={onOpenClient} disabled={!list[0]?.saleId}>
          Mijoz kartasi
        </Button>
      }
    >
      <ol className="pay-seq">
        {list.map((n, i) => (
          <li key={n.id}>
            <span className="pay-seq-num">{i + 1}</span>
            <div className="card pay-seq-card">
              <div className="row between gap-s">
                <b>{n.title}</b>
                {n.createdAt && <span className="muted small">{formatDateTime(n.createdAt)}</span>}
              </div>
              {n.body && <span className="small pre">{n.body}</span>}
            </div>
          </li>
        ))}
      </ol>
    </Modal>
  );
}

/** Bildirishnoma sozlamalari: shu yerda yoqiladi (Sozlamalardan ko'chirildi). */
function NotifySettings() {
  const { prefs, setPrefs } = useNotifications();
  const { settings, setSettings, repo, isOwner } = useApp();
  const { toast } = useUi();
  const [perm, setPerm] = useState(desktopPermission());
  const [reminderEnabled, setReminderEnabled] = useState(settings?.reminderEnabled ?? true);
  const [reminderTime, setReminderTime] = useState(settings?.reminderTime ?? '09:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setReminderEnabled(settings.reminderEnabled);
    setReminderTime(settings.reminderTime);
  }, [settings]);

  async function toggleDesktop(on: boolean) {
    if (on && !(await requestDesktopPermission())) {
      setPerm(desktopPermission());
      toast('Brauzer ruxsat bermadi. Manzil satridagi qulf belgisidan bildirishnomalarga ruxsat bering', true);
      return;
    }
    setPerm(desktopPermission());
    setPrefs({ ...prefs, desktop: on });
  }

  async function saveReminder() {
    setSaving(true);
    try {
      setSettings(await repo.saveSettings({ reminderEnabled, reminderTime }));
      toast('Kunlik eslatma saqlandi');
    } catch (e) {
      toast(errorText(e), true);
    } finally {
      setSaving(false);
    }
  }

  const sw = (checked: boolean, onChange: (v: boolean) => void, label: string, hint: string, disabled = false) => (
    <label className={`switch-row${disabled ? ' disabled' : ''}`}>
      <div className="grow">
        <b>{label}</b>
        <span className="muted small">{hint}</span>
      </div>
      <span className="switch">
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </label>
  );

  return (
    <>
      <Card>
        <h3 className="section-title row gap-s center-y">
          <BellRing size={18} /> Bildirishnomalar
        </h3>
        {sw(prefs.enabled, (v) => setPrefs({ ...prefs, enabled: v }), 'Bildirishnomalarni yoqish', 'Har daqiqada yangi xabarlar tekshiriladi')}
        {sw(prefs.sound, (v) => setPrefs({ ...prefs, sound: v }), 'Ovoz bilan', 'Yangi xabar kelganda signal chalinadi', !prefs.enabled)}
        {desktopSupported() &&
          sw(
            prefs.desktop && perm === 'granted',
            (v) => void toggleDesktop(v),
            'Kompyuter xabari',
            perm === 'denied' ? 'Brauzerda taqiqlangan — sayt sozlamalaridan ruxsat bering' : 'Boshqa oynada ishlayotganda ham ekranda chiqadi',
            !prefs.enabled,
          )}
        <Button variant="soft" size="sm" icon={<Volume2 size={16} />} onClick={playChime}>
          Ovozni sinash
        </Button>
      </Card>

      {isOwner && (
        <Card>
          <h3 className="section-title row gap-s center-y">
            <CalendarClock size={18} /> Kunlik eslatma
          </h3>
          <p className="muted small">Har kuni shu vaqtda server kim to‘lashi kerakligi va kechikkanlar haqida xabar yuboradi.</p>
          {sw(reminderEnabled, setReminderEnabled, 'Kunlik eslatma', reminderEnabled ? `Har kuni ${reminderTime} da` : 'O‘chirilgan')}
          <div className="row gap center-y">
            <input type="time" className="input time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} disabled={!reminderEnabled} aria-label="Eslatma vaqti" />
            <Button size="sm" loading={saving} onClick={() => void saveReminder()}>
              Saqlash
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}
