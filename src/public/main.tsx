// Ochiq qarz sahifasining alohida kirish nuqtasi (q.html): diler ilovasining kodi va uslublari yuklanmaydi.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import PublicDebtPage from './PublicDebtPage';
import { publicTokenFromPath } from './types';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicDebtPage token={publicTokenFromPath(window.location.pathname)} />
  </StrictMode>,
);
