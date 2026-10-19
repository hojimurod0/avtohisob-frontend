import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Car as CarIcon, MoreVertical, Pencil, Receipt, Tag, Trash2 } from 'lucide-react';
import type { Car } from '../api/types';
import { daysBetween, formatDate, today } from '../lib/dates';
import { formatMoney } from '../lib/format';
import { plateText } from '../lib/plate';
import { Pill } from './ui';

export function PlateBadge({ plate }: { plate: string }) {
  if (!plateText(plate)) return <span className="plate-badge none">Raqamsiz</span>;
  return (
    <span className="plate-badge">
      <i aria-hidden />
      {plate}
    </span>
  );
}

export function CarCard({ car, onDelete, canDelete, soldTo }: { car: Car; onDelete?: () => void; canDelete: boolean; soldTo?: string }) {
  const nav = useNavigate();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const days = daysBetween(car.createdAt, today());

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const sold = car.status === 'sold';
  return (
    <article className="car-card card">
      <button type="button" className="car-card-main" onClick={() => nav(`/cars/${car.id}`)}>
        <div className="car-thumb">
          <CarIcon size={30} />
        </div>
        <div className="min0 grow">
          <h3 className="ellipsis">{car.model}</h3>
          <div className="row gap-s wrap center-y">
            <PlateBadge plate={car.plate} />
            {car.year && <span className="muted small">{car.year}-yil</span>}
          </div>
        </div>
      </button>
      <div className="car-meta">
        {sold ? (
          <Pill tone="ok">Sotilgan{soldTo ? ` · ${soldTo}` : ''}</Pill>
        ) : (
          <span className="muted small row gap-xs center-y">
            <CalendarDays size={14} /> {days === 0 ? 'Bugun keldi' : `${days} kun omborda`} · {formatDate(car.createdAt)}
          </span>
        )}
        {car.totalExpenses > 0 && (
          <span className="muted small row gap-xs center-y">
            <Receipt size={14} /> Xarajat: {formatMoney(car.totalExpenses)} so‘m
          </span>
        )}
      </div>
      {!sold && (
        <div className="car-actions">
          <button type="button" className="btn primary sm" onClick={() => nav(`/sell?car=${car.id}`)}>
            <Tag size={16} />
            <span>Sotish</span>
          </button>
          <div className="menu-wrap" ref={ref}>
            <button type="button" className="icon-btn" aria-label="Amallar" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <MoreVertical size={18} />
            </button>
            {menu && (
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => nav(`/cars/${car.id}/edit`)}>
                  <Pencil size={16} /> Tahrirlash
                </button>
                <button role="menuitem" onClick={() => nav(`/cars/${car.id}`)}>
                  <Receipt size={16} /> Xarajatlar
                </button>
                {canDelete && (
                  <button
                    role="menuitem"
                    className="danger"
                    onClick={() => {
                      setMenu(false);
                      onDelete?.();
                    }}
                  >
                    <Trash2 size={16} /> O‘chirish
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
