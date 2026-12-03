import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car as CarIcon, History, Plus } from 'lucide-react';
import { errorText } from '../api/http';
import { CarCard } from '../components/CarCard';
import { Button, CarGridSkeleton, Empty, PageHeader, SearchBox, Segmented } from '../components/ui';
import { normalizePlate } from '../lib/plate';
import { useApp } from '../store/app';
import { useUi } from '../store/ui';

type Filter = 'stock' | 'sold';

export default function CarsPage() {
  const { cars, stock, loading, lastLoaded, repo, reload, isOwner, saleOfCar } = useApp();
  const { confirm, toast } = useUi();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('stock');

  const list = useMemo(() => {
    const base = filter === 'stock' ? stock : cars.filter((c) => c.status === 'sold').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const s = q.trim().toLowerCase();
    if (!s) return base;
    const np = normalizePlate(s);
    return base.filter((c) => c.model.toLowerCase().includes(s) || String(c.year ?? '').includes(s) || normalizePlate(c.plate).includes(np));
  }, [cars, stock, filter, q]);

  async function remove(id: string, model: string) {
    const ok = await confirm({ title: 'Mashinani o‘chirish', message: `“${model}” ombordan o‘chiriladi. Bu amalni qaytarib bo‘lmaydi.`, confirmLabel: 'O‘chirish', danger: true });
    if (!ok) return;
    try {
      await repo.deleteCar(id);
      toast('Mashina o‘chirildi');
      await reload();
    } catch (e) {
      toast(errorText(e), true);
    }
  }

  const soldCount = cars.length - stock.length;

  return (
    <div className="page">
      {/* Mobil ilovadagidek: sarlavha, tugmalar, qidiruv va tablar joyida turadi — faqat kartalar aylanadi */}
      <div className="cars-head">
        <PageHeader
          title="Mashinalar"
          subtitle={
            <>
              Omborda <b>{stock.length} ta</b> mashina{soldCount > 0 && <> · sotilgan {soldCount} ta</>}
            </>
          }
          actions={
            <>
              {isOwner && (
                <Button variant="ghost" icon={<History size={18} />} onClick={() => nav('/legacy')}>
                  Avvalgi mashinalar
                </Button>
              )}
              <Button icon={<Plus size={18} />} onClick={() => nav('/cars/new')}>
                Mashina olish
              </Button>
            </>
          }
        />
        <div className="toolbar">
          <SearchBox value={q} onChange={setQ} placeholder="Nomi, yili yoki raqami" />
          <Segmented
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'stock', label: `Omborda (${stock.length})` },
              { value: 'sold', label: `Sotilgan (${soldCount})` },
            ]}
          />
        </div>
      </div>

      {loading && !lastLoaded ? (
        <CarGridSkeleton count={8} />
      ) : list.length === 0 ? (
        <Empty
          icon={<CarIcon size={32} />}
          title={q ? 'Hech narsa topilmadi' : filter === 'stock' ? 'Omborda mashina yo‘q' : 'Hali mashina sotilmagan'}
          message={!q && filter === 'stock' ? '“Mashina olish” tugmasini bosib omborga mashina qo‘shing' : undefined}
          action={
            !q && filter === 'stock' ? (
              <Button icon={<Plus size={18} />} onClick={() => nav('/cars/new')}>
                Mashina olish
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid cars-grid">
          {list.map((c) => (
            <CarCard key={c.id} car={c} canDelete={isOwner} onDelete={() => void remove(c.id, c.model)} soldTo={c.status === 'sold' ? saleOfCar(c.id)?.buyerName : undefined} />
          ))}
        </div>
      )}
    </div>
  );
}
