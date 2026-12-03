import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { Spinner } from './components/ui';
import { AppProvider } from './store/app';
import { NotificationsProvider } from './store/notifications';
import { UiProvider } from './store/ui';
import { publicTokenFromPath } from './public/types';
import './styles.css';

// Mijozga ochiq qarz sahifasi odatda alohida q.html dan ochiladi; server sozlanmagan bo'lsa — shu yerda, alohida chunk.
const PublicDebtPage = lazy(() => import('./public/PublicDebtPage'));
const publicToken = /^\/q\/[^/]+/.test(window.location.pathname) ? publicTokenFromPath(window.location.pathname) : null;

const splash = (
  <div className="splash">
    <Spinner size={24} />
  </div>
);

createRoot(document.getElementById('root')!).render(
  publicToken !== null ? (
    <StrictMode>
      <Suspense fallback={splash}>
        <PublicDebtPage token={publicToken} />
      </Suspense>
    </StrictMode>
  ) : (
  <StrictMode>
    <BrowserRouter>
      <UiProvider>
        <AppProvider>
          <NotificationsProvider>
            <App />
          </NotificationsProvider>
        </AppProvider>
      </UiProvider>
    </BrowserRouter>
  </StrictMode>
  ),
);

// Ilova qobig'i internetsiz ham ochilishi uchun (faqat ishlab chiqarishda): public/sw.js
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
