import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Car as CarIcon, History, Pencil, Tag, Trash2, User } from 'lucide-react';
import { errorText } from '../api/http';
import { CarCosts } from '../components/CarCosts';
import { CarPhotos } from '../components/CarPhotos';
import { SellerPassportCard } from '../components/PassportCard';
import { Button, Card, CarDetailSkeleton, Empty, IconButton, KV, PageHeader, Pill, PlateBadge } from '../components/ui';
import { carHistory } from '../lib/carHistory';
import { formatMileage } from '../lib/carExtras';
import { daysBetween, formatDate, today } from '../lib/dates';
import { formatMoney, formatPhone } from '../lib/format';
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
  const history = carHistory(car, sale, summary?.isClosed ?? false);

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
          {/* Mashina rasmi qo'shilmaydi (foydalanuvchi talabi): faqat avval yuklangan rasmlar ko'rinadi, bo'lmasa bo'lim yo'q. */}
          <CarPhotos carId={car.id} canEdit={false} />
          <Card>
            <h3 className="section-title">Mashina</h3>
            <div className="kv-list">
              <KV k="Nomi" v={car.model} />
              <KV k="Yili" v={car.year ? `${car.year}-yil` : '—'} />
              <KV k="Davlat raqami" v={car.plate || '—'} />
              {car.color && <KV k="Rangi" v={car.color} />}
              {car.mileage != null && <KV k="Probegi" v={formatMileage(car.mileage)} />}
              {car.sellerName && <KV k="Kimdan olindi" v={car.sellerName} />}
              {car.sellerPhone && <KV k="Sotuvchi telefoni" v={formatPhone(car.sellerPhone) || car.sellerPhone} />}
              <KV k="Omborga kelgan" v={`${formatDate(car.createdAt)}${!sold ? ` · ${daysBetween(car.createdAt, today())} kun` : ''}`} />
              {/* Sotilgan mashinada e'lon narxi ko'rsatilmaydi — haqiqiy "Sotilgan narxi" pastdagi kartada. */}
              {!sold && car.price > 0 && <KV k="Sotish narxi" v={`${formatMoney(car.price)}`} />}
            </div>
          </Card>
          {/* Ixcham: chapda — kim olgan, o'ngda — kim sotgan; pastda sotuv tafsilotlari 2 ustunda. */}
          <Card className="who-card">
            <h3 className="section-title row gap-s center-y">
              <History size={16} className="t-accent" /> Kim olgan va kim sotgan
            </h3>
            <div className="who-grid">
              <div className="who-cell">
                <span className="who-k">Mashinani olgan</span>
                <b className="ellipsis">{history.bought.by}</b>
                <span className="who-sub">{formatDate(history.bought.date)}</span>
              </div>
              <div className="who-cell">
                <span className="who-k">Mashinani sotgan</span>
                {history.sold ? (
                  <>
                    <b className="ellipsis">{history.sold.by}</b>
                    <span className="who-sub">{formatDate(history.sold.date)}</span>
                  </>
                ) : (
                  <span className="who-sub">Hali sotilmagan</span>
                )}
              </div>
            </div>
            {history.sold && (
              <div className="who-meta">
                <KV k="Sotilgan narxi" v={formatMoney(history.sold.price)} />
                <KV k="Xaridor" v={history.sold.buyer || '—'} />
                <KV k="To‘lov turi" v={history.sold.type === 'plan' ? `Nasiya, ${history.sold.months} oy` : 'Naqd'} />
                <KV k="Holati" v={history.sold.closed ? 'Yopilgan' : 'Faol'} tone={history.sold.closed ? 'ok' : 'warn'} />
              </div>
            )}
          </Card>
          <SellerPassportCard car={car} canEdit={isOwner || !sold} />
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
