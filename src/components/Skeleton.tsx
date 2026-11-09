import type { CSSProperties } from 'react';
import { cx } from '../lib/format';

export interface SkeletonProps {
  className?: string;
  width?: string | number;
  height?: string | number;
  circle?: boolean;
  pill?: boolean;
  style?: CSSProperties;
}

/** Asosiy Skeleton atomi: shaffof shimmer animatsiyasi bilan */
export function Skeleton({ className, width, height, circle, pill, style }: SkeletonProps) {
  return (
    <span
      className={cx('skeleton', circle && 'skeleton-circle', pill && 'skeleton-pill', className)}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        ...style,
      }}
      aria-hidden="true"
    />
  );
}

/** Mashina kartasi skeleti (CarCard o'lchamlariga 100% mos) */
export function CarCardSkeleton() {
  return (
    <article className="car-card card skeleton-card" aria-hidden="true">
      <div className="car-card-main">
        <Skeleton width={56} height={56} style={{ borderRadius: 16, flexShrink: 0 }} />
        <div className="min0 grow" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skeleton className="skeleton-title" width="70%" />
          <div className="row gap-s center-y">
            <Skeleton width={88} height={24} style={{ borderRadius: 6 }} />
            <Skeleton width={56} height={18} pill />
          </div>
        </div>
      </div>
      <div className="car-meta">
        <Skeleton width="55%" height={14} />
      </div>
      <div className="car-actions">
        <Skeleton className="skeleton-btn" style={{ flex: 1 }} />
        <Skeleton width={38} height={38} style={{ borderRadius: 10, flexShrink: 0 }} />
      </div>
    </article>
  );
}

/** Mashinalar to'ri skeleti (CarsPage va LegacyPage uchun) */
export function CarGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="grid cars-grid" aria-busy="true" aria-label="Yuklanmoqda...">
      {Array.from({ length: count }, (_, i) => (
        <CarCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Mijoz qatori skeleti (ClientsPage jadvali uchun) */
export function ClientRowSkeleton() {
  return (
    <div className="card client-row skeleton-card" aria-hidden="true">
      <div className="left c-name">
        <div className="row gap-s center-y">
          <Skeleton width={38} height={38} circle style={{ flexShrink: 0 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1, minWidth: 0 }}>
            <Skeleton width="65%" height={16} />
            <Skeleton width="45%" height={12} />
          </div>
        </div>
      </div>
      <div className="left c-car">
        <Skeleton width="70%" height={15} />
        <Skeleton width={80} height={20} style={{ borderRadius: 6, marginTop: 4 }} />
      </div>
      <div className="left c-pay">
        <Skeleton width="80%" height={14} />
        <Skeleton width="100%" height={6} pill style={{ marginTop: 6 }} />
      </div>
      <div className="r c-sum">
        <Skeleton width={90} height={18} />
        <Skeleton width={60} height={12} />
      </div>
      <div className="r c-status">
        <Skeleton width={80} height={26} pill />
      </div>
    </div>
  );
}

/** Mijozlar ro'yxati skeleti (ClientsPage uchun) */
export function ClientListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="client-list" aria-busy="true" aria-label="Yuklanmoqda...">
      <div className="client-head">
        <span>Mijoz</span>
        <span>Mashina</span>
        <span>To‘lov</span>
        <span className="r">Qoldiq</span>
        <span className="r">Holat</span>
      </div>
      {Array.from({ length: count }, (_, i) => (
        <ClientRowSkeleton key={i} />
      ))}
    </div>
  );
}

/** Bitta statistik ko'rsatkich kartasi skeleti */
export function StatCardSkeleton() {
  return (
    <div className="card stat skeleton-card" aria-hidden="true">
      <div className="stat-top">
        <Skeleton width={30} height={30} style={{ borderRadius: 9 }} />
        <Skeleton width="45%" height={14} />
      </div>
      <Skeleton width="60%" height={26} style={{ margin: '4px 0' }} />
      <Skeleton width="50%" height={13} />
    </div>
  );
}

/** Ko'rsatkichlar guruhi skeleti */
export function StatsGroupSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className={`grid stats-${count}`} aria-busy="true" aria-label="Yuklanmoqda...">
      {Array.from({ length: count }, (_, i) => (
        <StatCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Shartnoma sahifasi skeleti (ContractPage uchun) */
export function ContractSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Yuklanmoqda...">
      <div className="page-header">
        <div className="row gap center-y">
          <Skeleton width={38} height={38} style={{ borderRadius: 10 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width={220} height={28} />
            <div className="row gap-s center-y">
              <Skeleton width={130} height={16} />
              <Skeleton width={80} height={22} pill />
            </div>
          </div>
        </div>
        <div className="header-actions">
          <Skeleton width={110} height={42} style={{ borderRadius: 12 }} />
          <Skeleton width={160} height={42} style={{ borderRadius: 12 }} />
        </div>
      </div>

      <div className="split contract-split">
        <div className="stack" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Asosiy raqamlar qutisi */}
          <div className="card debt-hero skeleton-card">
            <div className="debt-grid">
              <div>
                <Skeleton width={40} height={13} />
                <Skeleton width="75%" height={26} style={{ marginTop: 4 }} />
              </div>
              <div>
                <Skeleton width={50} height={13} />
                <Skeleton width="75%" height={26} style={{ marginTop: 4 }} />
              </div>
              <div>
                <Skeleton width={40} height={13} />
                <Skeleton width="75%" height={26} style={{ marginTop: 4 }} />
              </div>
            </div>
            <Skeleton width="100%" height={8} pill style={{ margin: '10px 0 4px' }} />
            <div className="row between">
              <Skeleton width={140} height={14} />
              <Skeleton width={40} height={14} />
            </div>
          </div>

          {/* Jadval skeleti */}
          <div className="card skeleton-card">
            <div className="row between center-y" style={{ marginBottom: 14 }}>
              <Skeleton width={160} height={20} />
              <Skeleton width={120} height={32} pill />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="sched-row">
                  <Skeleton width={32} height={32} style={{ borderRadius: 10, flexShrink: 0 }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <Skeleton width="45%" height={14} />
                    <Skeleton width="30%" height={12} />
                  </div>
                  <Skeleton width={80} height={18} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Yon panel */}
        <div className="side-col">
          <div className="card skeleton-card">
            <Skeleton width={130} height={18} style={{ marginBottom: 12 }} />
            <div className="kv-list">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="kv">
                  <Skeleton width={90} height={14} />
                  <Skeleton width={110} height={14} />
                </div>
              ))}
            </div>
          </div>
          <div className="card skeleton-card">
            <Skeleton width={140} height={18} style={{ marginBottom: 12 }} />
            <div className="passport-grid">
              <Skeleton height={140} style={{ borderRadius: 12 }} />
              <Skeleton height={140} style={{ borderRadius: 12 }} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Mashina tafsilotlari sahifasi skeleti (CarDetailPage uchun) */
export function CarDetailSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Yuklanmoqda...">
      <div className="page-header">
        <div className="row gap center-y">
          <Skeleton width={38} height={38} style={{ borderRadius: 10 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width={180} height={28} />
            <div className="row gap-s center-y">
              <Skeleton width={90} height={24} style={{ borderRadius: 6 }} />
              <Skeleton width={60} height={18} pill />
            </div>
          </div>
        </div>
        <div className="header-actions">
          <Skeleton width={100} height={42} style={{ borderRadius: 12 }} />
        </div>
      </div>
      <div className="split">
        <div className="card skeleton-card">
          <Skeleton width={150} height={20} style={{ marginBottom: 16 }} />
          <div className="kv-list">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="kv">
                <Skeleton width={100} height={15} />
                <Skeleton width={130} height={15} />
              </div>
            ))}
          </div>
        </div>
        <div className="side-col">
          <div className="card skeleton-card">
            <Skeleton width={120} height={18} style={{ marginBottom: 12 }} />
            <Skeleton width="100%" height={80} style={{ borderRadius: 12 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Bildirishnomalar sahifasi skeleti (NotificationsPage uchun) */
export function NotificationListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Yuklanmoqda...">
      <Skeleton width={100} height={14} style={{ margin: '8px 4px 6px' }} />
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card notif skeleton-card" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Skeleton width={36} height={36} style={{ borderRadius: 11, flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <Skeleton width="45%" height={15} />
            <Skeleton width="80%" height={13} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Hisobot sahifalari skeleti (IncomePage va NasiyaReportPage uchun) */
export function ReportPageSkeleton() {
  return (
    <div className="page" aria-busy="true" aria-label="Yuklanmoqda...">
      <div className="page-header">
        <div>
          <Skeleton width={200} height={30} />
          <Skeleton width={280} height={16} style={{ marginTop: 6 }} />
        </div>
      </div>
      <div className="card hero-cash skeleton-card" style={{ minHeight: 120 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Skeleton width={160} height={16} />
          <Skeleton width={240} height={36} />
          <Skeleton width={130} height={14} />
        </div>
        <Skeleton width={160} height={40} style={{ borderRadius: 12 }} />
      </div>
      <StatsGroupSkeleton count={3} />
      <div className="card skeleton-card" style={{ height: 160, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Skeleton width="85%" height={100} style={{ borderRadius: 14 }} />
      </div>
      <div className="card skeleton-card">
        <Skeleton width={180} height={20} style={{ marginBottom: 14 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="row between center-y" style={{ padding: '8px 0', borderBottom: '1px solid var(--divider)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Skeleton width={32} height={32} circle />
                <Skeleton width={140} height={14} />
              </div>
              <Skeleton width={90} height={16} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
