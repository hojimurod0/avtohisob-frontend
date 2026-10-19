import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BellRing, Car, ChevronRight, Handshake, Moon, RefreshCw, Sun, Users, Wallet, WifiOff } from 'lucide-react';
import { IS_MOCK } from '../api';
import { useApp } from '../store/app';
import { useNotifications } from '../store/notifications';
import { useUi } from '../store/ui';
import { cx } from '../lib/format';
import { Button, IconButton, Spinner } from './ui';

const NAV = [
  { to: '/cars', label: 'Mashinalar', icon: Car },
  { to: '/sell', label: 'Sotish', icon: Handshake },
  { to: '/clients', label: 'Mijozlar', icon: Users },
  { to: '/report', label: 'Hisobot', icon: Wallet },
] as const;

export function Layout() {
  const { overdueSales, user, loadError, loading, reload, settings } = useApp();
  const { isDark, setTheme } = useUi();
  const { unread } = useNotifications();
  const initial = (user?.name || 'A').slice(0, 1).toUpperCase();
  const nav = useNavigate();
  const loc = useLocation();
  const overdue = overdueSales.length;
  const dealer = settings?.dealershipName || user?.dealershipName || 'AvtoDiler';

  return (
    <div className="shell">
      <aside className="sidebar">
        <button className="brand" onClick={() => nav('/cars')}>
          <img src="/logo.png" alt="" />
          <div className="min0">
            <strong>AvtoDiler</strong>
            <span className="ellipsis">{dealer}</span>
          </div>
        </button>
        <nav className="side-nav">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cx('side-link', isActive && 'active', to === '/sell' && 'sell')}>
              <Icon size={20} />
              <span>{label}</span>
              {to === '/clients' && overdue > 0 && <span className="nav-badge">{overdue}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="side-bottom">
          <NavLink to="/notifications" className={({ isActive }) => cx('side-link', isActive && 'active', unread > 0 && 'ringing')}>
            {unread > 0 ? <BellRing size={20} /> : <Bell size={20} />}
            <span>Bildirishnomalar</span>
            {unread > 0 && <span className="nav-badge">{unread}</span>}
          </NavLink>
          <button className="side-link" onClick={() => setTheme(isDark ? 'light' : 'dark')}>
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
            <span>{isDark ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}</span>
          </button>
          <NavLink to="/settings" className={({ isActive }) => cx('side-user', isActive && 'active')} title="Profil: diler ma’lumotlari, parol, chiqish">
            <div className="avatar accent sm">{initial}</div>
            <div className="min0 grow">
              <strong className="ellipsis">{user?.name || 'Profil'}</strong>
              <span>{user?.role === 'manager' ? 'Menejer' : 'Egasi'} · Profil</span>
            </div>
            <ChevronRight size={16} />
          </NavLink>
        </div>
      </aside>

      <div className="main">
        <div className="topbar">
          <button className="brand small" onClick={() => nav('/cars')}>
            <img src="/logo.png" alt="" />
            <strong>AvtoDiler</strong>
          </button>
          <div className="row gap-s">
            {loading && <Spinner />}
            <IconButton label="Bildirishnomalar" className={unread > 0 ? 'bell ringing' : 'bell'} onClick={() => nav('/notifications')}>
              {unread > 0 ? <BellRing size={20} /> : <Bell size={20} />}
              {unread > 0 && <span className="nav-badge dot">{unread}</span>}
            </IconButton>
            <IconButton label={isDark ? 'Yorug‘ rejim' : 'Qorong‘i rejim'} onClick={() => setTheme(isDark ? 'light' : 'dark')}>
              {isDark ? <Sun size={20} /> : <Moon size={20} />}
            </IconButton>
            <button type="button" className="avatar-btn" aria-label="Profil" title="Profil" onClick={() => nav('/settings')}>
              {initial}
            </button>
          </div>
        </div>
        {IS_MOCK && <div className="mock-strip">Sinov rejimi — ma’lumotlar faqat shu brauzerda, serverga yuborilmaydi</div>}
        {loadError && (
          <div className="load-error">
            <WifiOff size={18} />
            <span className="grow">{loadError}</span>
            <Button size="sm" variant="soft" icon={<RefreshCw size={16} />} loading={loading} onClick={() => void reload()}>
              Qayta urinish
            </Button>
          </div>
        )}
        <main className="content" key={loc.pathname.split('/')[1]}>
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('bottom-link', isActive && 'active')}>
            <span className="bottom-icon">
              <Icon size={22} />
              {to === '/clients' && overdue > 0 && <span className="nav-badge dot">{overdue}</span>}
            </span>
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
