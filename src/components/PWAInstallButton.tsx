import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, PlusSquare, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AccentColor } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'banner';
  accentColor?: AccentColor;
}

const DISMISS_KEY = 'rx_protocol_install_banner_dismissed';

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  accentColor = 'violet',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const accent =
    ACCENT_COLOR_CLASSES[accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !isIOS) {
    return null;
  }

  const iosGuideModal =
    showIOSGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            onClick={() => setShowIOSGuide(false)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 glass-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm max-h-[88dvh] overflow-y-auto rounded-t-[24px] sm:rounded-[20px] glass-layer-modal border-t sm:border p-5 space-y-4 safe-area-inset-bottom apple-sheet-enter sm:apple-modal-enter"
            >
              <div className="w-10 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-1 sm:hidden" />
              <div className="flex items-center justify-between gap-3">
                <h3
                  id="ios-install-title"
                  className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--text-primary)]"
                >
                  Install on iPhone &amp; iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                Install Rx Protocol on your Home Screen for full-screen native access and full offline use.
              </p>

              <ol className="space-y-3 text-[13.5px] text-[var(--text-primary)]">
                <li className="flex items-start gap-3">
                  <span
                    className={`w-7 h-7 rounded-[9px] ${accent.badgeBg} ${accent.badgeText} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    <Share className="w-3.5 h-3.5" />
                  </span>
                  <span className="leading-snug text-[var(--text-secondary)]">
                    Tap the <strong className="text-[var(--text-primary)] font-semibold">Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span
                    className={`w-7 h-7 rounded-[9px] ${accent.badgeBg} ${accent.badgeText} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    <PlusSquare className="w-3.5 h-3.5" />
                  </span>
                  <span className="leading-snug text-[var(--text-secondary)]">
                    Scroll down and tap <strong className="text-[var(--text-primary)] font-semibold">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span
                    className={`w-7 h-7 rounded-[9px] ${accent.badgeBg} ${accent.badgeText} flex items-center justify-center shrink-0 mt-0.5 font-mono text-[12px] font-bold`}
                  >
                    3
                  </span>
                  <span className="leading-snug text-[var(--text-secondary)]">
                    Tap <strong className="text-[var(--text-primary)] font-semibold">Add</strong> — then open from your Home Screen.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className={`w-full h-11 rounded-[12px] text-[14px] font-semibold transition-colors cursor-pointer ${accent.button}`}
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'banner') {
    if (dismissed) return null;

    return (
      <>
        <div className="md:hidden surface-card px-3.5 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-[10px] ${accent.badgeBg} ${accent.badgeText} flex items-center justify-center shrink-0`}
            >
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[13.5px] font-semibold text-[var(--text-primary)] leading-tight truncate">
                Install as App
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] leading-snug truncate mt-0.5">
                {isIOS ? 'Full-screen & offline on iOS' : 'Full-screen & offline access'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={isInstallable ? install : () => setShowIOSGuide(true)}
              className={`px-3.5 h-9 rounded-[10px] text-[12.5px] font-semibold whitespace-nowrap cursor-pointer active:scale-[0.97] transition-all ${accent.button}`}
            >
              {isInstallable ? 'Install' : 'How to'}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss install banner"
              className="w-8 h-8 flex items-center justify-center rounded-[9px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        {iosGuideModal}
      </>
    );
  }

  // Sidebar button variant
  return (
    <>
      <button
        type="button"
        onClick={isInstallable ? install : () => setShowIOSGuide(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] border border-[var(--separator)] bg-[var(--bg-surface)] hover:border-[var(--separator-strong)] px-3 h-[36px] text-[12.5px] font-medium text-[var(--text-primary)] shadow-[var(--shadow-xs)] transition-all cursor-pointer whitespace-nowrap active:scale-[0.98]"
      >
        {isInstallable ? (
          <>
            <Download className={`w-3.5 h-3.5 ${accent.text} shrink-0`} />
            <span>Install Offline App</span>
          </>
        ) : (
          <>
            <Smartphone className={`w-3.5 h-3.5 ${accent.text} shrink-0`} />
            <span>Install on iOS</span>
          </>
        )}
      </button>
      {iosGuideModal}
    </>
  );
};
