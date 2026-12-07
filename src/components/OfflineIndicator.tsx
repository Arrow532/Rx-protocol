import React, { useState, useEffect } from 'react';
import { WifiOff, RefreshCw, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { triggerHaptic } from '../utils/haptics';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [offlineDismissed, setOfflineDismissed] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(() =>
    typeof window !== 'undefined' ? Boolean(window.__rxPwaUpdatePending) : false
  );
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setOfflineDismissed(false);
    }
  }, [isOnline]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.__rxPwaUpdatePending) {
      setUpdateAvailable(true);
    }
    const handleUpdateReady = () => {
      setUpdateAvailable(true);
    };
    window.addEventListener('rx-pwa-update-available', handleUpdateReady);
    return () => {
      window.removeEventListener('rx-pwa-update-available', handleUpdateReady);
    };
  }, []);

  const handleApplyUpdate = async () => {
    triggerHaptic('medium');
    setIsApplyingUpdate(true);
    try {
      if (typeof window !== 'undefined' && window.__rxApplyPwaUpdate) {
        await window.__rxApplyPwaUpdate(true);
      } else {
        window.location.reload();
      }
    } catch {
      window.location.reload();
    }
  };

  return (
    <>
      {/* Sleek Fixed Top Offline Status Pill */}
      {!isOnline && !offlineDismissed && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[max(12px,env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[85] max-w-[calc(100vw-2rem)] print:hidden apple-enter"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-[var(--bg-elevated)] md:bg-[var(--bg-elevated)]/95 pl-3 pr-1.5 py-1.5 shadow-[var(--shadow-modal)] md:backdrop-blur-xl text-[12px] font-medium text-amber-800 dark:text-amber-300">
            <WifiOff className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="truncate">
              Offline · Saved library ready locally
            </span>
            <button
              type="button"
              onClick={() => setOfflineDismissed(true)}
              aria-label="Dismiss offline notice"
              className="w-6 h-6 flex items-center justify-center rounded-full text-amber-700/70 dark:text-amber-300/70 hover:text-[var(--text-primary)] hover:bg-amber-500/15 cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Non-Intrusive Native PWA Update Prompt Banner */}
      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[104px] md:bottom-5 right-3.5 md:right-5 z-[85] max-w-[calc(100vw-1.75rem)] print:hidden apple-enter"
        >
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--separator-strong)] bg-[var(--bg-elevated)] md:bg-[var(--bg-elevated)]/95 px-3.5 py-2.5 shadow-[var(--shadow-modal)] md:backdrop-blur-xl">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <RefreshCw
                className={`w-4 h-4 ${isApplyingUpdate ? 'animate-spin' : ''}`}
              />
            </div>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--text-primary)] leading-tight">
                New app update ready
              </p>
              <p className="text-[11.5px] text-[var(--text-secondary)] truncate">
                Reload anytime to apply latest improvements
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyUpdate}
              disabled={isApplyingUpdate}
              className="px-3 h-8 rounded-[9px] bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              {isApplyingUpdate ? 'Updating...' : 'Reload'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.__rxPwaUpdatePending = false;
                }
                setUpdateAvailable(false);
              }}
              aria-label="Dismiss update notification"
              className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
