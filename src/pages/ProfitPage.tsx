// Foyda: Sotildi − Olindi − Xarajatlar = Foyda. Oddiy va tushunarli, ortiqcha ko'rsatkichsiz.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Car as CarIcon, ChevronLeft, ChevronRight, Info, Plus, Receipt, Trash2, TrendingUp, Wrench } from 'lucide-react';
import { PlateBadge } from '../components/CarCard';
import { shortMoney, SimpleBars, type BarItem } from '../components/SimpleBars';
import { Banner, Button, Card, DateField, Empty, IconButton, Modal, MoneyField, PageHeader, ReportPageSkeleton, Segmented, TextField } from '../components/ui';
import { inPeriod, isPurchase, OVERHEAD_CATEGORIES, overheadTotal, totalsOf, type SaleProfit } from '../lib/costs';
import { addMonthKey, formatDate, formatMonthYear, monthKey, monthShort, today } from '../lib/dates';
import { compactMoney, cx, formatMoney } from '../lib/format';
import { useApp } from '../store/app';
import { useOverheads } from '../store/overheads';
import { useUi } from '../store/ui';

type Mode = 'month' | 'year' | 'all';

interface ExpenseLine {
  id: string;
  date: string;
  title: string;
  sub: string;
  amount: number;
  carId?: string;
  overheadId?: string;
}

export default function ProfitPage() {
  const { user, sales, stock, profitOf, costOf, expensesOf, loadExpenses, isOwner, loading, lastLoaded } = useApp();
  const { toast, confirm } = useUi();
  const overheads = useOverheads(user?.id || user?.phone || '');
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const t = today();
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(monthKey(t));
  const [year, setYear] = useState(Number(t.slice(0, 4)));
  const [adding, setAdding] = useState(params.get('add') === '1');

  // Avvalgi (tarixdan kiritilgan) shartnomalarda olingan narx yo'q — foydaga qo'shilmaydi.
  const own = useMemo(() => sales.filter((s) => !s.legacy), [sales]);
  useEffect(() => {
    void loadExpenses([...own.map((s) => s.carId), ...stock.map((c) => c.id)]);
  }, [own, stock, loadExpenses]);

  const period = mode === 'month' ? month : mode === 'year' ? String(year) : 'all';
  const periodLabel = mode === 'month' ? formatMonthYear(month) : mode === 'year' ? `${year}-yil` : 'Butun davr';

  const view = useMemo(() => {
    const rows: SaleProfit[] = own
      .filter((s) => inPeriod(s.saleDate, period))
      .map(profitOf)
      .sort((a, b) => b.sale.saleDate.localeCompare(a.sale.saleDate));
    const totals = totalsOf(rows);
    const overhead = overheadTotal(overheads.list, period);
    const expenses = totals.extra + overhead;
    const profit = totals.knownRevenue - totals.purchase - expenses;

    // Xarajatlar ro'yxati: shu davrda sotilgan mashinalar xarajatlari + umumiy xarajatlar.
    const lines: ExpenseLine[] = [];
    for (const r of rows) {
      if (r.profit === null) continue;
      for (const e of expensesOf(r.sale.carId) ?? []) {
        if (isPurchase(e)) continue;
        lines.push({ id: `e${e.id}`, date: e.date, title: e.title, sub: r.sale.car?.model ?? r.car?.model ?? 'Mashina', amount: e.amount, carId: r.sale.carId });
      }
    }
    for (const o of overheads.list)
      if (inPeriod(o.date, period)) lines.push({ id: `o${o.id}`, date: o.date, title: o.category, sub: o.note || 'Umumiy xarajat', amount: o.amount, overheadId: o.id });
    lines.sort((a, b) => b.date.localeCompare(a.date));

    // Ombordagi (hali sotilmagan) mashinalar xarajatlari — sotilgach foydaga qo'shiladi.
    const stockExtra = stock.reduce((a, c) => a + costOf(c).extra, 0);
    const stockExtraCars = stock.filter((c) => costOf(c).extra > 0).length;
    return { rows, totals, overhead, expenses, profit, lines, stockExtra, stockExtraCars };
  }, [own, period, profitOf, expensesOf, overheads.list, stock, costOf]);

  // Oyma-oy foyda diagrammasi: oy rejimida — tanlangan oygacha 6 oy, yil rejimida — o'sha yil, hammasida — oxirgi 12 oy.
  const chart = useMemo<BarItem[]>(() => {
    const now = monthKey(t);
    let keys: string[];
    if (mode === 'month') keys = Array.from({ length: 6 }, (_, i) => addMonthKey(month, i - 5));
    else if (mode === 'year') keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).filter((k) => k <= now);
    else keys = Array.from({ length: 12 }, (_, i) => addMonthKey(now, i - 11));
    return keys.map((k) => {
      const tt = totalsOf(own.filter((s) => monthKey(s.saleDate) === k).map(profitOf));
      const net = tt.knownRevenue - tt.purchase - tt.extra - overheadTotal(overheads.list, k);
      return {
        key: k,
        label: monthShort(k),
        values: [net],
        negative: net < 0,
        top: net ? `${net < 0 ? '−' : '+'}${compactMoney(Math.abs(net))}` : '—',
        topShort: net ? `${net < 0 ? '' : '+'}${shortMoney(net)}` : '—',
        active: mode === 'month' && k === month,
        title: `${formatMonthYear(k)}: sotildi ${formatMoney(tt.knownRevenue)}, olindi ${formatMoney(tt.purchase)}, foyda ${formatMoney(net)}`,
      };
    });
  }, [mode, month, year, t, own, profitOf, overheads.list]);

  const shift = (n: number) => (mode === 'month' ? setMonth((m) => addMonthKey(m, n)) : setYear((y) => y + n));
  const canNext = mode === 'month' ? month < monthKey(t) : year < Number(t.slice(0, 4));

  const closeAdd = () => {
    setAdding(false);
    if (params.get('add')) setParams({}, { replace: true });
  };

  if (loading && !lastLoaded) return <ReportPageSkeleton />;

  const { totals } = view;
  const counted = totals.knownCount;

  return (
    <div className="page">
      <PageHeader
        title="Foyda va xarajatlar"
        subtitle="Olingan narxi + xarajatlar → sotilgan narxi → foyda"
        actions={
          <Button icon={<Plus size={18} />} onClick={() => setAdding(true)}>
            Xarajat qo‘shish
          </Button>
        }
      />

      <div className="period-bar">
        <Segmented
          value={mode}
          onChange={setMode}
          items={[
            { value: 'month', label: 'Oy' },
            { value: 'year', label: 'Yil' },
            { value: 'all', label: 'Hammasi' },
          ]}
        />
        {mode !== 'all' && (
          <div className="period-nav">
            <IconButton label="Oldingi" onClick={() => shift(-1)}>
              <ChevronLeft size={18} />
            </IconButton>
            <b>{periodLabel}</b>
            <IconButton label="Keyingi" disabled={!canNext} onClick={() => shift(1)}>
              <ChevronRight size={18} />
            </IconButton>
          </div>
        )}
      </div>

      {/* Tartib: 1. Olingan narxi → 2. Xarajatlar → 3. Sotilgan narxi → 4. Foyda */}
      <div className="formula">
        <div className="f-box">
          <span>1. Olingan narxi</span>
          <b>{formatMoney(totals.purchase)}</b>
          <small>{counted} ta mashina olingan narxi</small>
        </div>
        <i className="f-op">+</i>
        <div className="f-box warn">
          <span>2. Qilingan xarajatlar</span>
          <b>{formatMoney(view.expenses)}</b>
          <small>
            mashinaga {formatMoney(totals.extra)} · umumiy {formatMoney(view.overhead)}
          </small>
        </div>
        <i className="f-op">→</i>
        <div className="f-box">
          <span>3. Sotilgan narxi</span>
          <b>{formatMoney(totals.knownRevenue)}</b>
          <small>{counted} ta mashina sotildi</small>
        </div>
        <i className="f-op">=</i>
        <div className={cx('f-box', 'result', view.profit < 0 && 'neg')}>
          <span>4. {view.profit < 0 ? 'Zarar' : 'Foyda'}</span>
          <b>{formatMoney(view.profit)}</b>
          <small>{periodLabel}</small>
        </div>
      </div>

      <p className="chart-hint">
        Mashinaga ketgan xarajat (ta’mir, hujjat va h.k.) o‘sha mashina <b>sotilgandan keyin</b> foyda hisobiga qo‘shiladi.
        {view.stockExtra > 0 && (
          <>
            {' '}
            Omborda turgan {view.stockExtraCars} ta mashinaga hozircha <b>{formatMoney(view.stockExtra)}</b> xarajat qilingan — ular sotilgach hisobga kiradi.
          </>
        )}
      </p>

      {totals.unknownCount > 0 && (
        <Banner tone="warn" icon={<Info size={18} />}>
          {totals.unknownCount} ta sotilgan mashinaning olingan narxi kiritilmagan, shuning uchun ular hisobga qo‘shilmadi. Jadvaldagi mashinani bosib, olingan narxini kiriting.
        </Banner>
      )}

      <Card>
        <div className="card-head">
          <h3 className="section-title">Oyma-oy foyda</h3>
        </div>
        <SimpleBars
          series={[
            { name: 'Foyda', color: 'var(--ok)' },
            { name: 'Zarar', color: 'var(--bad)' },
          ]}
          items={chart}
          onPick={(k) => {
            setMode('month');
            setMonth(k);
          }}
        />
        <p className="chart-hint">Ustunni bossangiz, o‘sha oy hisoboti ochiladi.</p>
      </Card>

      <div className="split">
        <div className="card table-card">
          <div className="card-head" style={{ padding: '18px 20px 6px' }}>
            <h3 className="section-title">Sotilgan mashinalar</h3>
            <span className="muted small">{view.rows.length} ta</span>
          </div>
          {view.rows.length === 0 ? (
            <Empty icon={<TrendingUp size={30} />} title="Bu davrda sotuv yo‘q" message="Boshqa oy yoki yilni tanlang" />
          ) : (
            <table className="table profit-table">
              <thead>
                <tr>
                  <th>Mashina</th>
                  <th className="r">Olingan narxi</th>
                  <th className="r">Xarajat</th>
                  <th className="r">Sotilgan narxi</th>
                  <th className="r">Foyda</th>
                </tr>
              </thead>
              <tbody>
                {view.rows.map((r) => (
                  <tr key={r.sale.id} className="clickable" onClick={() => nav(`/cars/${r.sale.carId}`)}>
                    <td>
                      <b className="ellipsis" style={{ maxWidth: 210 }}>
                        {r.sale.car?.model ?? r.car?.model ?? 'Mashina'}
                      </b>
                      <div className="row gap-s wrap" style={{ marginTop: 4 }}>
                        <PlateBadge plate={r.sale.car?.plate ?? r.car?.plate ?? ''} />
                        <span className="muted small">{formatDate(r.sale.saleDate)}</span>
                      </div>
                    </td>
                    {r.cost.known ? (
                      <>
                        <td className="r">{formatMoney(r.cost.purchase)}</td>
                        <td className="r">{r.cost.extra ? formatMoney(r.cost.extra) : <span className="muted">—</span>}</td>
                        <td className="r">
                          <b>{formatMoney(r.revenue)}</b>
                        </td>
                        <td className="r">
                          <span className={cx('profit-tag', (r.profit ?? 0) >= 0 ? 'pos' : 'neg')}>{formatMoney(r.profit ?? 0)}</span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="r" colSpan={2}>
                          <span className="t-warn small">Olingan narxi kiritilmagan →</span>
                        </td>
                        <td className="r">
                          <b>{formatMoney(r.revenue)}</b>
                        </td>
                        <td className="r">
                          <span className="muted">—</span>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Jami</td>
                  <td className="r">{formatMoney(totals.purchase)}</td>
                  <td className="r">{formatMoney(totals.extra)}</td>
                  <td className="r">{formatMoney(totals.knownRevenue)}</td>
                  <td className="r">
                    <span className={cx('profit-tag', totals.gross >= 0 ? 'pos' : 'neg')}>{formatMoney(totals.gross)}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
          {view.overhead > 0 && view.rows.length > 0 && (
            <p className="muted small" style={{ padding: '10px 20px 16px', margin: 0 }}>
              Jadvaldagi foyda — mashinalar bo‘yicha. Umumiy xarajatlar ({formatMoney(view.overhead)}) ayirilgach, yakuniy foyda: <b className={view.profit < 0 ? 't-bad' : 't-ok'}>{formatMoney(view.profit)}</b>
            </p>
          )}
        </div>

        <aside className="side-col">
          <Card>
            <div className="card-head">
              <h3 className="section-title">Xarajatlar</h3>
              <b className="t-warn num">{formatMoney(view.expenses)}</b>
            </div>
            <div>
              {view.lines.length === 0 && <p className="mini-empty">{periodLabel} uchun xarajat yo‘q</p>}
              {view.lines.slice(0, 20).map((l) => (
                <div className="overhead-row" key={l.id}>
                  <span className={l.carId ? 'list-icon accent' : 'list-icon warn'}>{l.carId ? <Wrench size={16} /> : <Receipt size={16} />}</span>
                  <div className="grow min0">
                    <b className="ellipsis">{l.title}</b>
                    <span className="muted small ellipsis">
                      {l.sub} · {formatDate(l.date)}
                    </span>
                  </div>
                  <b className="num">{formatMoney(l.amount)}</b>
                  {l.carId ? (
                    <IconButton label="Mashina sahifasi" onClick={() => nav(`/cars/${l.carId}`)}>
                      <CarIcon size={16} />
                    </IconButton>
                  ) : (
                    isOwner && (
                      <IconButton
                        label="O‘chirish"
                        onClick={async () => {
                          if (await confirm({ title: 'Xarajatni o‘chirish', message: `${l.title} — ${formatMoney(l.amount)}`, confirmLabel: 'O‘chirish', danger: true })) {
                            overheads.remove(l.overheadId!);
                            toast('Xarajat o‘chirildi');
                          }
                        }}
                      >
                        <Trash2 size={16} />
                      </IconButton>
                    )
                  )}
                </div>
              ))}
            </div>
            <Button variant="soft" block icon={<Plus size={16} />} onClick={() => setAdding(true)}>
              Xarajat qo‘shish
            </Button>
            <p className="muted small">Mashinaga oid xarajat (ta’mir, hujjat) — mashina sahifasida qo‘shiladi.</p>
          </Card>
        </aside>
      </div>

      {adding && (
        <OverheadModal
          onClose={closeAdd}
          onSave={(o) => {
            overheads.add(o);
            toast('Xarajat qo‘shildi');
            closeAdd();
          }}
        />
      )}
    </div>
  );
}

function OverheadModal({ onClose, onSave }: { onClose: () => void; onSave: (o: { date: string; category: string; amount: number; note: string }) => void }) {
  const [category, setCategory] = useState(OVERHEAD_CATEGORIES[0]);
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState(false);
  const err = touched && amount <= 0 ? 'Summani kiriting' : null;
  return (
    <Modal
      title="Umumiy xarajat"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Bekor qilish
          </Button>
          <Button
            icon={<Plus size={18} />}
            onClick={() => {
              setTouched(true);
              if (amount > 0) onSave({ date, category, amount, note: note.trim() });
            }}
          >
            Qo‘shish
          </Button>
        </>
      }
    >
      <div className="field">
        <label>Turi</label>
        <div className="preset-chips">
          {OVERHEAD_CATEGORIES.map((c) => (
            <button key={c} type="button" className={cx('chip', category === c && 'active')} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="form-row">
        <MoneyField label="Summa" required value={amount} onChange={setAmount} error={err} autoFocus />
        <DateField label="Sana" value={date} onChange={setDate} max={today()} />
      </div>
      <TextField label="Izoh" value={note} onChange={setNote} placeholder="Masalan: noyabr oyi ijarasi" maxLength={80} />
    </Modal>
  );
}
