import { useState } from "react";
import { Car as CarIcon, ChevronRight } from "lucide-react";
import type { Car } from "../api/types";
import { formatMoney } from "../lib/format";
import { normalizePlate } from "../lib/plate";
import { PlateBadge } from "./CarCard";
import { Empty, Modal, SearchBox } from "./ui";

/** Sotish uchun ombordagi mashinani tanlash oynasi (qidiruv bilan). */
export function SellCarPicker({
  cars,
  onPick,
  onClose,
  selected,
}: {
  cars: Car[];
  onPick: (c: Car) => void;
  onClose: () => void;
  selected: string;
}) {
  const [q, setQ] = useState("");
  const list = cars.filter((c) => {
    const s = q.trim().toLowerCase();
    return (
      !s ||
      c.model.toLowerCase().includes(s) ||
      normalizePlate(c.plate).includes(normalizePlate(s)) ||
      String(c.year ?? "").includes(s)
    );
  });
  return (
    <Modal title="Ombordagi mashinalar" onClose={onClose}>
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder="Nomi, yili yoki raqami"
      />
      {list.length === 0 ? (
        <Empty
          icon={<CarIcon size={28} />}
          title={cars.length ? "Hech narsa topilmadi" : "Omborda mashina yo‘q"}
        />
      ) : (
        <ul className="pick-list">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={c.id === selected ? "active" : ""}
                onClick={() => onPick(c)}
              >
                <div className="car-thumb sm">
                  <CarIcon size={20} />
                </div>
                <div className="grow min0 left">
                  <b className="ellipsis">{c.model}</b>
                  <div className="row gap-s center-y">
                    <PlateBadge plate={c.plate} />
                    {c.year && (
                      <span className="muted small">{c.year}-yil</span>
                    )}
                  </div>
                </div>
                {c.price > 0 && (
                  <span className="muted small">{formatMoney(c.price)}</span>
                )}
                <ChevronRight size={18} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
