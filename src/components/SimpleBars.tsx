// Sodda ustunli diagramma: har ustun ustida summa, ostida oy nomi, rangli izoh.
import { compactMoney, cx } from '../lib/format';

export interface BarSeries {
  name: string;
  color: string;
}

export interface BarItem {
  key: string;
  /** Ostidagi yozuv (masalan, "Noy"). */
  label: string;
  /** Har bir seriya uchun qiymat (ustma-ust qo'yiladi). */
  values: number[];
  /** Ustidagi yozuv (bo'lmasa — qiymatlar yig'indisi). */
  top?: string;
  /** Telefonda ko'rinadigan qisqa yozuv (bo'lmasa — "$3k"). */
  topShort?: string;
  /** Ustunga sichqoncha olib borilganda chiqadigan izoh. */
  title?: string;
  active?: boolean;
  /** Bitta qiymatli diagrammada manfiy bo'lsa — qizil. */
  negative?: boolean;
}

/** Juda qisqa summa: 3000 → "$3k", 1516 → "$1.5k", 758 → "$758". */
export function shortMoney(v: number): string {
  const a = Math.abs(v);
  const s = v < 0 ? '−' : '';
  if (a >= 1000) return `${s}$${(Math.round(a / 100) / 10).toString()}k`;
  return `${s}$${Math.round(a)}`;
}

export function SimpleBars({ series, items, onPick, height = 200 }: { series: BarSeries[]; items: BarItem[]; onPick?: (key: string) => void; height?: number }) {
  const totals = items.map((i) => i.values.reduce((a, v) => a + Math.abs(v), 0));
  const max = Math.max(1, ...totals);
  return (
    <div className="sbars">
      <div className="sbars-legend">
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
      <div className="sbars-plot" style={{ height }}>
        {items.map((it, idx) => {
          const total = totals[idx];
          const sum = it.values.reduce((a, v) => a + v, 0);
          return (
            <button
              type="button"
              key={it.key}
              className={cx('sbar', it.active && 'active', !onPick && 'static')}
              title={it.title}
              onClick={onPick ? () => onPick(it.key) : undefined}
            >
              <span className={cx('sbar-top', it.negative && 't-bad')}>
                <span className="full">{it.top ?? (total ? compactMoney(sum) : '—')}</span>
                <span className="short">{it.topShort ?? (total ? shortMoney(sum) : '—')}</span>
              </span>
              <span className="sbar-stack" style={{ height: `${total ? Math.max(3, (total / max) * 100) : 1.5}%` }}>
                {it.values.map((v, i) =>
                  v ? <i key={i} style={{ flexGrow: Math.abs(v), background: it.negative ? 'var(--bad)' : series[i]?.color }} /> : null,
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="sbars-labels">
        {items.map((it) => (
          <span key={it.key} className={it.active ? 'active' : undefined}>
            {it.label}
          </span>
        ))}
      </div>
    </div>
  );
}
