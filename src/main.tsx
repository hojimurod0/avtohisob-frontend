import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './store/app';
import { NotificationsProvider } from './store/notifications';
import { UiProvider } from './store/ui';
import './styles.css';

createRoot(document.getElementById('root')!).render(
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
  </StrictMode>,
);
