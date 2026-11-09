import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car as CarIcon, Pencil, Tag, Trash2, User } from 'lucide-react';
import { errorText } from '../api/http';
import { CarCosts } from '../components/CarCosts';
import { Button, Card, CarDetailSkeleton, Empty, IconButton, KV, PageHeader, Pill, PlateBadge } from '../components/ui';
import { daysBetween, formatDate, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

export default function CarDetailPage() {
  const { id = '' } = useParams();
  const { carById, saleOfCar, summaryOf, repo, reload, isOwner, loading, lastLoaded } = useApp();
  const { confirm, toast } = useUi();
  const nav = useNavigate();
  const car = carById(id);
  const sale = saleOfCar(id);

  if (!car) {
    if (loading && !lastLoaded) return <CarDetailSkeleton />;
    return (
      <div className="page">
        <Empty icon={<CarIcon size={32} />} title="Mashina topilmadi" action={<Button onClick={() => nav('/cars')}>Mashinalarga qaytish</Button>} />
      </div>
    );
  }


  const summary = sale ? summaryOf(sale) : null;
  const sold = car.status === 'sold';

  async function removeCar() {
    if (!car) return;
    if (!(await confirm({ title: 'Mashinani o‘chirish', message: `“${car.model}” ombordan o‘chiriladi.`, confirmLabel: 'O‘chirish', danger: true }))) return;
    try {
      await repo.deleteCar(car.id);
      await reload();
      toast('Mashina o‘chirildi');
      nav('/cars', { replace: true });
    } catch (err) {
      toast(errorText(err), true);
    }
  }

  return (
    <div className="page">
      <PageHeader
        title={car.model}
        subtitle={
          <span className="row gap-s center-y wrap">
            <PlateBadge plate={car.plate} />
            {car.year && <span>{car.year}-yil</span>}
            {sold ? <Pill tone="ok">Sotilgan</Pill> : <Pill tone="accent">Omborda</Pill>}
          </span>
        }
        back={
          <IconButton label="Orqaga" onClick={() => nav(-1)}>
            <ArrowLeft size={20} />
          </IconButton>
        }
        actions={
          !sold && (
            <>
              <Button variant="outline" icon={<Pencil size={16} />} onClick={() => nav(`/cars/${car.id}/edit`)}>
                Tahrirlash
              </Button>
              <Button icon={<Tag size={16} />} onClick={() => nav(`/sell?car=${car.id}`)}>
                Shu mashinani sotish
              </Button>
            </>
          )
        }
      />

      <div className="split">
        <div className="stack">
          <Card>
            <h3 className="section-title">Mashina</h3>
            <div className="kv-list">
              <KV k="Nomi" v={car.model} />
              <KV k="Yili" v={car.year ? `${car.year}-yil` : '—'} />
              <KV k="Davlat raqami" v={car.plate || '—'} />
              {car.sellerName && <KV k="Kimdan olindi" v={car.sellerName} />}
              {car.sellerPhone && <KV k="Sotuvchi telefoni" v={car.sellerPhone} />}
              <KV k="Omborga kelgan" v={`${formatDate(car.createdAt)}${!sold ? ` · ${daysBetween(car.createdAt, today())} kun` : ''}`} />
              {car.price > 0 && <KV k="Sotish narxi" v={`${formatMoney(car.price)}`} />}
            </div>
          </Card>
        </div>

        <aside className="side-col">
          <CarCosts car={car} sale={sale} />
          {sale && summary && (
            <Card onClick={() => nav(`/clients/${sale.id}`)} className="sale-link">
              <div className="row gap center-y">
                <span className="list-icon accent">
                  <User size={18} />
                </span>
                <div className="grow min0 left">
                  <span className="muted small">Kimga sotildi</span>
                  <b className="ellipsis">{sale.buyerName}</b>
                  <span className="muted small">
                    {formatDate(sale.saleDate)} · {sale.type === 'plan' ? `Nasiya, ${sale.months} oy` : 'Naqd'}
                  </span>
                </div>
              </div>
              {sale.type === 'plan' && <KV k="Qoldiq qarz" v={`${formatMoney(summary.remaining)}`} tone={summary.isOverdue ? 'bad' : summary.isClosed ? 'ok' : 'warn'} />}
              <span className="link">Mijoz sahifasi →</span>
            </Card>
          )}

          {!sold && isOwner && (
            <Button variant="outline" className="danger-text" icon={<Trash2 size={16} />} onClick={() => void removeCar()}>
              Mashinani ombordan o‘chirish
            </Button>
          )}
        </aside>
      </div>
    </div>
  );
}
