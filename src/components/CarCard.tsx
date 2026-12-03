import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarDays, Car as CarIcon, MoreVertical, Pencil, Tag, Trash2 } from 'lucide-react';
import type { Car } from '../api/types';
import { daysBetween, formatDate, today } from '../lib/dates';
import { useFirstPhoto } from '../lib/carPhotos';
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
  const toggle = useRef<HTMLButtonElement>(null);
  const days = daysBetween(car.createdAt, today());
  const photo = useFirstPhoto(car.id, car.coverPhotoId);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    // Escape — menyu yopiladi va fokus "⋮" tugmasiga qaytadi (klaviatura bilan ishlash uchun).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setMenu(false);
      toggle.current?.focus();
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const sold = car.status === 'sold';
  return (
    <article className="car-card card">
      <button type="button" className="car-card-main" onClick={() => nav(`/cars/${car.id}`)}>
        <div className={photo ? 'car-thumb has-photo' : 'car-thumb'}>{photo ? <img src={photo} alt="" loading="lazy" /> : <CarIcon size={30} />}</div>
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
      </div>
      {!sold && (
        <div className="car-actions">
          <button type="button" className="btn primary sm" onClick={() => nav(`/sell?car=${car.id}`)}>
            <Tag size={16} />
            <span>Sotish</span>
          </button>
          <div className="menu-wrap" ref={ref}>
            <button ref={toggle} type="button" className="icon-btn" aria-label="Amallar" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <MoreVertical size={18} />
            </button>
            {menu && (
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => nav(`/cars/${car.id}/edit`)}>
                  <Pencil size={16} /> Tahrirlash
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
