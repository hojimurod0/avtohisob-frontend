import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car as CarIcon, ChevronRight, History, Plus } from 'lucide-react';
import { Button, Card, CarGridSkeleton, Empty, PageHeader, Pill, PlateBadge, Progress, SearchBox } from '../components/ui';
import { formatDate } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
import { isPlan, matchesSale, saleStatusLabel } from '../lib/installment';
import { useApp } from '../store/app';

export default function LegacyPage() {
  const { sales, summaryOf, loading, lastLoaded } = useApp();
  const nav = useNavigate();
  const [q, setQ] = useState('');

  // Yopilganlari (qarz to'liq to'langan) — eng pastda.
  const legacy = useMemo(
    () =>
      sales
        .filter((s) => s.legacy)
        .sort((a, b) => Number(summaryOf(a).isClosed) - Number(summaryOf(b).isClosed) || b.saleDate.localeCompare(a.saleDate)),
    [sales, summaryOf],
  );
  const list = useMemo(() => {
    if (!q.trim()) return legacy;
    return legacy.filter((s) => matchesSale(s, q));
  }, [legacy, q]);
  const debt = legacy.reduce((a, s) => a + summaryOf(s).remaining, 0);


  return (
    <div className="page">
      <PageHeader
        title="Avvalgi mashinalar"
        subtitle={
          <>
            Ilovadan oldin sotilganlar · <b>{legacy.length} ta</b>
            {debt > 0 && <> · qoldiq qarz {formatMoney(debt)}</>}
          </>
        }
        actions={
          <Button icon={<Plus size={18} />} onClick={() => nav('/legacy/new')}>
            Avvalgi mashina qo‘shish
          </Button>
        }
      />
      {legacy.length > 3 && (
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Ism, telefon, mashina yoki raqam" />
        </div>
      )}

      {loading && !lastLoaded ? (
        <CarGridSkeleton count={6} />
      ) : list.length === 0 ? (
        <Empty
          icon={<History size={32} />}
          title={q ? 'Hech narsa topilmadi' : 'Avvalgi mashinalar hali kiritilmagan'}
          message={q ? undefined : 'Ilovadan oldin sotilgan mashinalarni shu yerga qo‘shing — ular mijozlar va hisobotda ham ko‘rinadi'}
          action={
            !q ? (
              <Button icon={<Plus size={18} />} onClick={() => nav('/legacy/new')}>
                Avvalgi mashina qo‘shish
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid cars-grid">
          {list.map((s) => {
            const sum = summaryOf(s);
            const st = saleStatusLabel(s, sum);
            return (
              <Card key={s.id} className={isPlan(s) && sum.isClosed ? 'is-closed' : undefined} onClick={() => nav(`/clients/${s.id}`)}>
                <div className="row gap center-y">
                  <div className="car-thumb">
                    <CarIcon size={26} />
                  </div>
                  <div className="grow min0 left">
                    <b className="ellipsis">{s.car?.model ?? 'Mashina'}</b>
                    <div className="row gap-s center-y wrap">
                      <PlateBadge plate={s.car?.plate ?? ''} />
                      {s.car?.year ? <span className="muted small">{s.car.year}-yil</span> : null}
                    </div>
                  </div>
                  <ChevronRight size={18} className="muted" />
                </div>
                <div className="kv-list">
                  <div className="kv">
                    <span className="k">Oluvchi</span>
                    <span className="v">
                      {s.buyerName}
                      {s.buyerPhone && <span className="muted small"> · {formatPhone(s.buyerPhone)}</span>}
                    </span>
                  </div>
                  <div className="kv">
                    <span className="k">Sotilgan</span>
                    <span className="v">{formatDate(s.saleDate)}</span>
                  </div>
                  <div className="kv">
                    <span className="k">Kelishilgan summa</span>
                    <span className="v">{formatMoney(sum.total)}</span>
                  </div>
                  {isPlan(s) && (
                    <div className="kv strong">
                      <span className="k">Qoldiq</span>
                      <span className={`v ${sum.isOverdue ? 't-bad' : sum.isClosed ? 't-closed' : ''}`}>{formatMoney(sum.remaining)}</span>
                    </div>
                  )}
                </div>
                {isPlan(s) && <Progress value={sum.progress} tone={sum.isOverdue ? 'bad' : sum.isClosed ? 'closed' : 'accent'} />}
                <div className="row between center-y">
                  <Pill tone={st.tone}>{st.text}</Pill>
                  {isPlan(s) && <span className="muted small">{sum.paidMonths}/{sum.schedule.length} oy to‘langan</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
