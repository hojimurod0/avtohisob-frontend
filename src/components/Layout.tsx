import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BellRing, Car, ChevronRight, Database, Handshake, History, Maximize2, Minimize2, Moon, RefreshCw, Sun, TrendingUp, Users, Wallet, WifiOff } from 'lucide-react';
import { BRAND } from '../lib/brand';
import { LogoFull } from './Logo';
import { useApp } from '../store/app';
import { useNotifications } from '../store/notifications';
import { useUi } from '../store/ui';
import { cx } from '../lib/format';
import { Button, IconButton, Spinner } from './ui';

// Pastki menyu (telefon) — 5 ta tugma; `short` — pastki menyudagi qisqa nom.
// Hisobot ikkiga bo'lingan: Nasiya va Naqd. "Avvalgi mashinalar" yon menyuda va Mashinalar sahifasida.
const NAV = [
  { to: '/cars', label: 'Mashinalar', short: 'Mashinalar', icon: Car },
  { to: '/sell', label: 'Sotish', short: 'Sotish', icon: Handshake },
  { to: '/clients', label: 'Mijozlar', short: 'Mijozlar', icon: Users },
  { to: '/hisobot', label: 'Hisobot (naqd, nasiya)', short: 'Hisobot', icon: Wallet },
  { to: '/foyda', label: 'Foyda va xarajat', short: 'Foyda', icon: TrendingUp },
] as const;

const SIDE_NAV = [...NAV, { to: '/legacy', label: 'Avvalgi mashinalar', short: 'Avvalgi', icon: History }, { to: '/saqlash', label: 'Ma‘lumotlarni saqlash', short: 'Saqlash', icon: Database }] as const;

/** To'liq ekran rejimi (brauzer qo'llasa). Esc bilan chiqilsa ham holat yangilanadi. */
function useFullscreen() {
  const [fullscreen, setFullscreen] = useState(() => typeof document !== 'undefined' && !!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const canFullscreen = typeof document !== 'undefined' && !!document.documentElement.requestFullscreen;
  const toggleFullscreen = () => {
    const req = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    req?.catch(() => undefined);
  };
  return { fullscreen, canFullscreen, toggleFullscreen };
}

export function Layout() {
  const { overdueSales, user, loadError, loading, reload } = useApp();
  const { isDark, setTheme } = useUi();
  const { unread } = useNotifications();
  const initial = (user?.name || 'A').slice(0, 1).toUpperCase();
  const nav = useNavigate();
  const loc = useLocation();
  const overdue = overdueSales.length;
  const { fullscreen, canFullscreen, toggleFullscreen } = useFullscreen();

  return (
    <div className="shell">
      <aside className="sidebar">
        <button className="brand side-brand" onClick={() => nav('/cars')} aria-label={BRAND}>
          <LogoFull width={196} />
        </button>
        <nav className="side-nav">
          {SIDE_NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cx('side-link', (isActive || (to === '/hisobot' && /^\/(nasiya|naqd)/.test(loc.pathname))) && 'active', to === '/sell' && 'sell')}>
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
          {canFullscreen && (
            <button className="side-link" onClick={toggleFullscreen}>
              {fullscreen ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
              <span>{fullscreen ? 'Ekrandan chiqish' : 'To‘liq ekran'}</span>
            </button>
          )}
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
            <LogoFull width={128} />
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
        {NAV.map(({ to, short, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('bottom-link', (isActive || (to === '/hisobot' && /^\/(nasiya|naqd)/.test(loc.pathname))) && 'active')}>
            <span className="bottom-icon">
              <Icon size={22} />
              {to === '/clients' && overdue > 0 && <span className="nav-badge dot">{overdue}</span>}
            </span>
            <span>{short}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
