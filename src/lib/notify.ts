import { BRAND } from './brand';
// Yangi bildirishnoma kelganda: ovoz, brauzer xabari (oyna yopiq/fon bo'lsa) va sarlavhadagi son.

export interface NotifyPrefs {
  /** Bildirishnomalar yoqilgan (yangi xabarlarni tekshirish va ko'rsatish). */
  enabled: boolean;
  /** Ovoz bilan. */
  sound: boolean;
  /** Brauzer (tizim) xabari — boshqa oynada ishlayotganda ham ko'rinadi. */
  desktop: boolean;
}

const KEY = 'avtohisob.notify.v1';
const DEFAULTS: NotifyPrefs = { enabled: true, sound: true, desktop: false };

export function readPrefs(): NotifyPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<NotifyPrefs>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export function writePrefs(p: NotifyPrefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private rejim */
  }
}

// ---------- Ovoz (fayl kerak emas: Web Audio bilan ikki notali "ding") ----------
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

/** Brauzer ovozni faqat foydalanuvchi bir marta bosgandan keyin ruxsat beradi — birinchi bosishda tayyorlaymiz. */
export function unlockAudioOnFirstGesture() {
  const unlock = () => {
    const a = audio();
    if (a?.state === 'suspended') void a.resume();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
}

export function playChime() {
  const a = audio();
  if (!a) return;
  if (a.state === 'suspended') void a.resume();
  const start = a.currentTime + 0.02;
  [
    [880, 0],
    [1318.5, 0.16],
  ].forEach(([freq, offset]) => {
    const osc = a.createOscillator();
    const gain = a.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const t = start + offset;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
    osc.connect(gain).connect(a.destination);
    osc.start(t);
    osc.stop(t + 0.6);
  });
}

// ---------- Brauzer xabari ----------
export const desktopSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const desktopPermission = (): NotificationPermission | 'unsupported' => (desktopSupported() ? Notification.permission : 'unsupported');

export async function requestDesktopPermission(): Promise<boolean> {
  if (!desktopSupported()) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  return (await Notification.requestPermission()) === 'granted';
}

export function showDesktop(title: string, body: string, onClick: () => void) {
  if (!desktopSupported() || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, { body, icon: '/logo.svg', tag: `avtohisob-${title}` });
    n.onclick = () => {
      window.focus();
      onClick();
      n.close();
    };
  } catch {
    /* ba'zi brauzerlarda faqat service worker orqali */
  }
}

/** Sarlavhada o'qilmaganlar soni: "(3) AvtoHisob". */
export function setTitleBadge(count: number) {
  document.title = count > 0 ? `(${count}) ${BRAND}` : BRAND;
}
