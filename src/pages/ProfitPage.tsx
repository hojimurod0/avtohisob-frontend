// Foyda: Sotildi − Olindi − Xarajatlar = Foyda. Oddiy va tushunarli, ortiqcha ko'rsatkichsiz.
// BL-01: raqamlar (plitkalar, diagramma) serverdan — `GET /reports/profit`. Klient hisobi (`localProfitReport`)
// faqat ZAXIRA: internet yo'q yoki server javob bermaganda (sahifada ogohlantirish bilan).
// Sotilgan mashinalar jadvalidagi har qator (individual foyda), jadval "Jami" qatori (qatorlar yig'indisi) va
// xarajatlar TAFSILOTI — ilovadagi ma'lumotdan; jami serverdan farq qilsa, jadval ostida izoh.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Car as CarIcon, ChevronLeft, ChevronRight, Info, Plus, Receipt, Trash2, TrendingUp, Wrench } from 'lucide-react';
import { PlateBadge } from '../components/CarCard';
import { OverheadModal } from '../components/OverheadModal';
import { shortMoney, SimpleBars, type BarItem } from '../components/SimpleBars';
import { Banner, Button, Card, Empty, IconButton, PageHeader, ReportPageSkeleton, Segmented } from '../components/ui';
import { inPeriod, isPurchase, totalsOf, type SaleProfit } from '../lib/costs';
import { addMonthKey, formatDate, formatMonthYear, monthKey, monthShort, today } from '../lib/dates';
import { compactMoney, cx, formatMoney } from '../lib/format';
import { fillMonths, localProfitReport, monthOf, monthsRange, yearRange, type DateRange } from '../lib/profitReport';
import { useApp } from '../store/app';
import { useOverheads } from '../store/overheads';
import { rowsDifferFromServer, rowsVsServerNote, useProfitReport } from '../store/profitReport';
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
  const { user, sales, cancelledSales, stock, profitOf, costOf, expensesOf, paymentsOf, loadExpenses, isOwner, loading, lastLoaded, offlineAt } = useApp();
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

  const period = mode === 'month' ? month : mode === 'year' ? String(year) : 'all';
  const periodLabel = mode === 'month' ? formatMonthYear(month) : mode === 'year' ? `${year}-yil` : 'Butun davr';

  // So'rovlar: oy rejimida — bitta (tanlangan oygacha 6 oy: diagramma + shu oy ko'rsatkichlari `by_month` dan),
  // yil rejimida — bitta (yil jami + oylari), "Hammasi" — ikkita (butun davr jami + oxirgi 12 oy diagrammasi).
  const nowKey = monthKey(t);
  const mainRange = useMemo<DateRange>(() => (mode === 'month' ? monthsRange(month, 6) : mode === 'year' ? yearRange(year) : {}), [mode, month, year]);
  const chartAllRange = useMemo<DateRange>(() => monthsRange(nowKey, 12), [nowKey]);

  // ZAXIRA (offline / server xatosi): ilovadagi ma'lumotdan, server qoidalari bilan bir xil.
  const fallback = useCallback(
    (range: DateRange) =>
      localProfitReport(
        {
          // M-1: bekor qilinganlar ham — ularning to'lovlari, qaytarilgani va ushlab qolingani kassa/sof foydada.
          sales: [...sales, ...cancelledSales],
          profitOf,
          paymentsOf,
          overheads: overheads.list,
          stockExpenses: { amount: stock.reduce((a, c) => a + costOf(c).extra, 0), carsCount: stock.filter((c) => costOf(c).extra > 0).length },
        },
        range,
      ),
    [sales, cancelledSales, profitOf, paymentsOf, overheads.list, stock, costOf],
  );
  const main = useProfitReport(mainRange, { refreshKey: overheads.rev, fallback });
  const allChart = useProfitReport(chartAllRange, { enabled: mode === 'all', refreshKey: overheads.rev, fallback });

  const view = useMemo(() => {
    // Ko'rsatkichlar — serverdan (yoki zaxira): oy rejimida `by_month` dagi tanlangan oy.
    const fig = mode === 'month' ? monthOf(main.report, month) : (main.report ?? monthOf(null, ''));
    const stockExpenses = main.report?.stockExpenses ?? { amount: 0, carsCount: 0 };

    // Jadval: davrda sotilgan mashinalar (har birining foydasi — mashina sahifasidagi kabi, `saleProfit`).
    const rows: SaleProfit[] = own
      .filter((s) => inPeriod(s.saleDate, period))
      .map(profitOf)
      .sort((a, b) => b.sale.saleDate.localeCompare(a.sale.saleDate));

    // Xarajatlar TAFSILOTI (qaysi xarajat): shu davrda sotilgan mashinalar xarajatlari + umumiy xarajatlar. Jami — serverdan.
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

    // Jadval "Jami" qatori — ko'rsatilgan qatorlar yig'indisi (tepadagi ko'rsatkichlar esa serverdan).
    const rowsTotal = totalsOf(rows);

    return { fig, rows, rowsTotal, lines, stockExtra: stockExpenses.amount, stockExtraCars: stockExpenses.carsCount };
  }, [mode, month, main.report, own, period, profitOf, expensesOf, overheads.list]);

  // P-6: tannarx va foyda serverdagi `cost_total`/`expenses_total` dan (GET /cars) — barcha mashina xarajatlarini
  // yuklash shart emas. Xarajatlar ro'yxati (tafsilot) uchun faqat shu davrda sotilgan, qo'shimcha xarajati bor mashinalar.
  const detailIds = view.rows
    .filter((r) => r.profit !== null && (r.car ? r.car.expensesTotal > 0 : true))
    .map((r) => r.sale.carId)
    .join(',');
  useEffect(() => {
    if (detailIds) void loadExpenses(detailIds.split(','));
  }, [detailIds, loadExpenses]);

  // Oyma-oy foyda diagrammasi (serverdan): oy rejimida — tanlangan oygacha 6 oy, yil rejimida — o'sha yil, hammasida — oxirgi 12 oy.
  // `by_month` da faoliyatsiz oylar yo'q — 0 bilan to'ldiriladi.
  const chartReport = mode === 'all' ? allChart.report : main.report;
  const chart = useMemo<BarItem[]>(() => {
    let keys: string[];
    if (mode === 'month') keys = Array.from({ length: 6 }, (_, i) => addMonthKey(month, i - 5));
    else if (mode === 'year') keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`).filter((k) => k <= nowKey);
    else keys = Array.from({ length: 12 }, (_, i) => addMonthKey(nowKey, i - 11));
    return fillMonths(chartReport, keys).map((m) => {
      const net = m.netProfit;
      return {
        key: m.month,
        label: monthShort(m.month),
        values: [net],
        negative: net < 0,
        top: net ? `${net < 0 ? '−' : '+'}${compactMoney(Math.abs(net))}` : '—',
        topShort: net ? `${net < 0 ? '' : '+'}${shortMoney(net)}` : '—',
        active: mode === 'month' && m.month === month,
        title: `${formatMonthYear(m.month)}: sotildi ${formatMoney(m.knownRevenue)}, olindi ${formatMoney(m.purchase)}, foyda ${formatMoney(net)}`,
      };
    });
  }, [mode, month, year, nowKey, chartReport]);

  const shift = (n: number) => (mode === 'month' ? setMonth((m) => addMonthKey(m, n)) : setYear((y) => y + n));
  const canNext = mode === 'month' ? month < monthKey(t) : year < Number(t.slice(0, 4));

  const closeAdd = () => {
    setAdding(false);
    if (params.get('add')) setParams({}, { replace: true });
  };

  if ((loading && !lastLoaded) || (!main.report && main.loading)) return <ReportPageSkeleton />;

  const { fig, rowsTotal } = view;
  const counted = fig.knownCount;
  const profit = fig.netProfit;
  const staleCls = main.stale ? 'is-stale' : undefined;
  // Server ko'rsatkichi (shu davrniki) bilan jadval jami farq qilsa — izoh.
  const srvFig = main.source === 'server' && !main.stale ? fig : null;
  const rowsDiffer =
    !!srvFig &&
    (rowsDifferFromServer(srvFig.purchase, rowsTotal.purchase) ||
      rowsDifferFromServer(srvFig.carExpenses, rowsTotal.extra) ||
      rowsDifferFromServer(srvFig.knownRevenue, rowsTotal.knownRevenue) ||
      rowsDifferFromServer(srvFig.grossProfit, rowsTotal.gross));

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
      {main.source === 'local' && (
        <Banner tone="warn" icon={<Info size={18} />}>
          {offlineAt !== null
            ? 'Internet yo‘q: raqamlar oxirgi saqlangan ma’lumotdan hisoblandi (taxminiy).'
            : `Server hisobotini olib bo‘lmadi${main.error ? ` (${main.error})` : ''} — raqamlar ilovadagi ma’lumotdan hisoblandi (taxminiy).`}
        </Banner>
      )}

      <div className={cx('formula', staleCls)} aria-busy={main.stale || undefined}>
        <div className="f-box">
          <span>1. Olingan narxi</span>
          <b>{formatMoney(fig.purchase)}</b>
          <small>{counted} ta mashina olingan narxi</small>
        </div>
        <i className="f-op">+</i>
        <div className="f-box warn">
          <span>2. Qilingan xarajatlar</span>
          <b>{formatMoney(fig.expensesTotal)}</b>
          <small>
            mashinaga {formatMoney(fig.carExpenses)} · umumiy {formatMoney(fig.overheads)}
          </small>
        </div>
        <i className="f-op">→</i>
        <div className="f-box">
          <span>3. Sotilgan narxi</span>
          <b>{formatMoney(fig.knownRevenue)}</b>
          <small>{counted} ta mashina sotildi</small>
        </div>
        <i className="f-op">=</i>
        <div className={cx('f-box', 'result', profit < 0 && 'neg')}>
          <span>4. {profit < 0 ? 'Zarar' : 'Foyda'}</span>
          <b>{formatMoney(profit)}</b>
          <small>
            {periodLabel}
            {/* M-1: bekor qilingan sotuvlardan ushlab qolingan pul sof foydaga qo'shiladi. */}
            {fig.cancelKept > 0 && ` · bekor qilinganlardan ushlab qolindi +${formatMoney(fig.cancelKept)}`}
          </small>
        </div>
      </div>

      <p className="chart-hint">
        Mashinaga ketgan xarajat (ta’mir, hujjat va h.k.) o‘sha mashina <b>sotilgandan keyin</b> foyda hisobiga qo‘shiladi.
        Bu yerdagi foydadan <b>umumiy xarajatlar</b> (ijara, xodimlar oyligi va h.k.) ham ayrilgan, shuning uchun u mashina sahifasidagi foydalar yig‘indisidan kam bo‘lishi mumkin.
        {view.stockExtra > 0 && (
          <>
            {' '}
            Omborda turgan {view.stockExtraCars} ta mashinaga hozircha <b>{formatMoney(view.stockExtra)}</b> xarajat qilingan — ular sotilgach hisobga kiradi.
          </>
        )}
      </p>

      {fig.unknownCount > 0 && (
        <Banner tone="warn" icon={<Info size={18} />}>
          {fig.unknownCount} ta sotilgan mashinaning olingan narxi kiritilmagan, shuning uchun ular hisobga qo‘shilmadi. Jadvaldagi mashinani bosib, olingan narxini kiriting.
        </Banner>
      )}

      <Card className={mode === 'all' ? (allChart.stale ? 'is-stale' : undefined) : staleCls}>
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
                        <td className="r" data-label="Olingan narxi">{formatMoney(r.cost.purchase)}</td>
                        <td className="r" data-label="Xarajat">{r.cost.extra ? formatMoney(r.cost.extra) : <span className="muted">—</span>}</td>
                        <td className="r" data-label="Sotilgan narxi">
                          <b>{formatMoney(r.revenue)}</b>
                        </td>
                        <td className="r" data-label="Foyda">
                          <span className={cx('profit-tag', (r.profit ?? 0) >= 0 ? 'pos' : 'neg')}>{formatMoney(r.profit ?? 0)}</span>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="r" colSpan={2}>
                          <span className="t-warn small">Olingan narxi kiritilmagan →</span>
                        </td>
                        <td className="r" data-label="Sotilgan narxi">
                          <b>{formatMoney(r.revenue)}</b>
                        </td>
                        <td className="r" data-label="Foyda">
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
                  <td className="r">{formatMoney(rowsTotal.purchase)}</td>
                  <td className="r">{formatMoney(rowsTotal.extra)}</td>
                  <td className="r">{formatMoney(rowsTotal.knownRevenue)}</td>
                  <td className="r">
                    <span className={cx('profit-tag', rowsTotal.gross >= 0 ? 'pos' : 'neg')}>{formatMoney(rowsTotal.gross)}</span>
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
          {fig.overheads > 0 && view.rows.length > 0 && (
            <p className="muted small" style={{ padding: '10px 20px 16px', margin: 0 }}>
              Jadvaldagi foyda — mashinalar bo‘yicha. Umumiy xarajatlar ({formatMoney(fig.overheads)}) ayirilgach, yakuniy foyda: <b className={profit < 0 ? 't-bad' : 't-ok'}>{formatMoney(profit)}</b>
            </p>
          )}
          {rowsDiffer && (
            <p className="muted small" style={{ padding: fig.overheads > 0 && view.rows.length > 0 ? '0 20px 16px' : '10px 20px 16px', margin: 0 }}>
              {rowsVsServerNote('Jadval')}
            </p>
          )}
        </div>

        <aside className="side-col">
          <Card>
            <div className="card-head">
              <h3 className="section-title">Xarajatlar</h3>
              <b className="t-warn num">{formatMoney(fig.expensesTotal)}</b>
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
                            if (await overheads.remove(l.overheadId!)) toast('Xarajat o‘chirildi');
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
          onSave={async (o) => {
            await overheads.add(o);
            toast('Xarajat qo‘shildi');
            closeAdd();
          }}
        />
      )}
    </div>
  );
}
