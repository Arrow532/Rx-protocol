import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { registerPdfBackgroundSync } from './services/pdfSyncService';
import './index.css';

declare global {
  interface Window {
    __rxApplyPwaUpdate?: (reloadPage?: boolean) => Promise<void>;
    __rxPwaUpdatePending?: boolean;
  }
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW() {
      // Trigger Background Sync check on startup so any pending/interrupted PDF uploads complete off-thread
      void registerPdfBackgroundSync();
    },
    onOfflineReady() {
      // App shell cached for offline clinical use
    },
    onNeedRefresh() {
      // Notify the running app that a new service worker is waiting so the user can reload when ready
      window.__rxApplyPwaUpdate = updateSW;
      window.__rxPwaUpdatePending = true;
      window.dispatchEvent(new CustomEvent('rx-pwa-update-available'));
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>
);
