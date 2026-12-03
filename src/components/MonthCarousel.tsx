// Oylar karuseli: chapga-o'ngga suriladigan oy kartalari (CSS scroll-snap, kutubxonasiz).
// Nasiya va Naqd hisobotda bir xil ko'rinadi — karta mazmunini sahifa `describe` orqali beradi.
// Faol oy — markazga eng yaqin karta; u o'zgarganda onActive chaqiriladi.
import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import { formatMonthYear } from '../lib/dates';
import { compactMoney } from '../lib/format';
import type { MonthInfo, MonthReceived } from '../lib/kassa';
import { IconButton, Pill } from './ui';

/** Karusel oyi: kalit ("2026-10") va joriy oyga nisbatan o'rni (<0 o'tgan, 0 bu oy, >0 kelgusi). */
export interface CarouselMonth {
  key: string;
  kind: number;
}

/** Bitta oy kartasining mazmuni. */
export interface SlideView {
  head: string;
  /** Foiz (null — ko'rsatilmaydi). */
  pct: number | null;
  /** Chiziq to'liqligi, 0..1. */
  fraction: number;
  tone: 'ok' | 'bad' | 'accent';
  nums: { label: string; value: string; cls?: string }[];
  note: string;
  button: string;
}

const tagOf = (kind: number) => (kind === 0 ? 'Bu oy' : kind === -1 ? 'O‘tgan oy' : kind < -1 ? 'O‘tgan oylar' : kind === 1 ? 'Keyingi oy' : 'Kelgusi oylar');
const pillOf = (kind: number) => (kind === 0 ? 'Bu oy' : kind < 0 ? 'O‘tgan' : kind === 1 ? 'Keyingi' : 'Kelgusi');

/**
 * Nasiya oyi: reja / tushdi / qoldi.
 * "Reja" va "Tushdi" — muddati shu oyga to'g'ri kelgan oylik to'lovlar va ularning to'langan qismi.
 * "Kassaga" — shu oyda amalda olingan barcha nasiya puli (boshlang'ich to'lov va boshqa oylar uchun berilgani ham).
 */
export function planSlide(m: MonthInfo, received: MonthReceived = { total: 0, down: 0 }): SlideView {
  const { due, left } = m;
  const paid = Math.max(0, Math.min(due, due - left));
  const note =
    due === 0
      ? m.kind === 0
        ? 'Bu oyda oylik to‘lov yo‘q'
        : 'To‘lov rejalashtirilmagan'
      : m.kind < 0
        ? left > 0
          ? `${m.clients} mijoz to‘lamagan`
          : 'Hammasi o‘z vaqtida yopildi'
        : m.kind === 0
          ? left > 0
            ? `${m.clients} mijoz hali to‘lamagan`
            : 'Hammasi to‘landi'
          : left === 0
            ? 'Hammasi oldindan to‘langan ✓'
            : `${m.clients} mijoz to‘laydi`;
  return {
    head: m.kind < 0 ? 'Natija' : m.kind === 0 ? 'Reja va tushum' : 'Kutilmoqda',
    pct: due ? Math.round((paid / due) * 100) : null,
    fraction: due ? paid / due : 0,
    tone: m.kind < 0 && left > 0 ? 'bad' : due > 0 && left === 0 ? 'ok' : 'accent',
    nums: [
      { label: 'Reja', value: due ? compactMoney(due) : '—' },
      { label: 'Tushdi', value: compactMoney(paid), cls: 't-ok' },
      { label: 'Qoldi', value: due === 0 || left === 0 ? 'Yo‘q' : compactMoney(left), cls: left ? (m.kind < 0 ? 't-bad' : 't-warn') : '' },
    ],
    note: received.total > 0 ? `${note} · Kassaga jami: ${compactMoney(received.total)}${received.down > 0 ? ` (shundan boshlang‘ich ${compactMoney(received.down)})` : ''}` : note,
    button: 'Shu oy kim to‘lashini ko‘rish ↓',
  };
}

export function MonthCarousel<T extends CarouselMonth>({
  months,
  active,
  describe,
  onActive,
  onOpen,
  label = 'Oylar bo‘yicha to‘lovlar',
}: {
  months: T[];
  /** Tanlangan oy kaliti ("2026-10"). */
  active: string;
  describe: (m: T) => SlideView;
  onActive: (key: string) => void;
  onOpen: (key: string) => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  /** Dastur o'zi surayotganda (ochilish, o'lcham o'zgarishi) scroll faol oyni o'zgartirmasin. */
  const quiet = useRef(false);
  const index = Math.max(0, months.findIndex((m) => m.key === active));
  const indexRef = useRef(index);
  indexRef.current = index;
  const current = months.find((m) => m.kind === 0);
  const sel = months[index];

  const scrollTo = useCallback((i: number, smooth: boolean) => {
    const box = ref.current;
    const slide = box?.children[i] as HTMLElement | undefined;
    if (!box || !slide) return;
    box.scrollTo({ left: slide.offsetLeft - (box.clientWidth - slide.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  const center = useCallback(() => {
    quiet.current = true;
    scrollTo(indexRef.current, false);
    window.setTimeout(() => (quiet.current = false), 150);
  }, [scrollTo]);

  // Ochilganda (va oylar soni o'zgarsa) — tanlangan oy markazda, animatsiyasiz.
  useLayoutEffect(center, [months.length, center]);

  // Oyna kengligi o'zgarsa ham tanlangan oy markazda qoladi.
  useEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(center);
    ro.observe(box);
    return () => ro.disconnect();
  }, [center]);

  // Scroll paytida markazga eng yaqin kartani faol qilamiz.
  const onScroll = () => {
    if (quiet.current) return;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const box = ref.current;
      if (!box) return;
      const mid = box.scrollLeft + box.clientWidth / 2;
      let best = 0;
      let dist = Infinity;
      Array.from(box.children).forEach((el, i) => {
        const c = (el as HTMLElement).offsetLeft + (el as HTMLElement).clientWidth / 2;
        if (Math.abs(c - mid) < dist) {
          dist = Math.abs(c - mid);
          best = i;
        }
      });
      const key = months[best]?.key;
      if (key && key !== active) onActive(key);
    });
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const go = (i: number) => {
    const n = Math.min(months.length - 1, Math.max(0, i));
    onActive(months[n].key);
    scrollTo(n, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(index + 1);
    }
  };

  if (!sel) return null;
  return (
    <div className="month-block">
      <div className="month-nav">
        <IconButton label="Oldingi oy" onClick={() => go(index - 1)} disabled={index === 0}>
          <ChevronLeft size={20} />
        </IconButton>
        <button type="button" className="month-nav-title" onClick={() => current && go(months.indexOf(current))} disabled={sel.kind === 0} title={sel.kind === 0 ? undefined : 'Bu oyga qaytish'}>
          <b>{formatMonthYear(sel.key)}</b>
          <span className={sel.kind === 0 ? 't-accent' : 'muted'}>
            {tagOf(sel.kind)}
            {sel.kind !== 0 && <RotateCcw size={12} />}
          </span>
        </button>
        <IconButton label="Keyingi oy" onClick={() => go(index + 1)} disabled={index === months.length - 1}>
          <ChevronRight size={20} />
        </IconButton>
      </div>

      <div ref={ref} className="month-carousel" role="region" aria-roledescription="karusel" aria-label={label} tabIndex={0} onScroll={onScroll} onKeyDown={onKey}>
        {months.map((m, i) => (
          <Slide key={m.key} m={m} v={describe(m)} activeSlide={i === index} onClick={() => (i === index ? onOpen(m.key) : go(i))} onOpen={() => onOpen(m.key)} />
        ))}
      </div>
    </div>
  );
}

function Slide({ m, v, activeSlide, onClick, onOpen }: { m: CarouselMonth; v: SlideView; activeSlide: boolean; onClick: () => void; onOpen: () => void }) {
  return (
    <div
      className={`month-slide ${v.tone}${activeSlide ? ' active' : ''}${m.kind === 0 ? ' now' : ''}`}
      role="button"
      tabIndex={-1}
      onClick={onClick}
      aria-label={`${formatMonthYear(m.key)}: ${v.nums.map((n) => `${n.label} ${n.value}`).join(', ')}`}
    >
      <div className="row between center-y">
        <b className="month-slide-title">{formatMonthYear(m.key)}</b>
        <Pill tone={m.kind === 0 ? 'ok' : 'muted'}>{pillOf(m.kind)}</Pill>
      </div>
      <div className="row between center-y month-slide-head">
        <span className="muted small">{v.head}</span>
        {v.pct !== null && <span className={`small t-${v.tone}`}>{v.pct}%</span>}
      </div>
      <div className="month-bar">
        <i className={v.tone} style={{ width: `${Math.max(0, Math.min(1, v.fraction)) * 100}%` }} />
      </div>
      <div className="month-nums">
        {v.nums.map((n) => (
          <div key={n.label}>
            <span>{n.label}</span>
            <b className={n.cls}>{n.value}</b>
          </div>
        ))}
      </div>
      <span className="muted small month-note">{v.note}</span>
      <button
        type="button"
        className="month-open"
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
      >
        {v.button}
      </button>
    </div>
  );
}
