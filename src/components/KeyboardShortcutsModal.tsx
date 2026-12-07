import React, { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Keyboard, X } from 'lucide-react';
import { AccentColor } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { useSpatialDepth } from '../utils/spatialDepth';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  accentColor?: AccentColor;
}

interface ShortcutRow {
  label: string;
  keys: string[][];
}

interface ShortcutGroup {
  title: string;
  items: ShortcutRow[];
}

function detectApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  return /Mac|iPhone|iPad|iPod/i.test(platform) || /Mac OS X/i.test(ua);
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  accentColor = 'blue',
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[accentColor] || ACCENT_COLOR_CLASSES.blue;

  useSpatialDepth(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const groups = useMemo<ShortcutGroup[]>(() => {
    const mod = detectApplePlatform() ? '⌘' : 'Ctrl';
    return [
      {
        title: 'Workspace & Navigation',
        items: [
          { label: 'Open Command Palette', keys: [[mod, 'K']] },
          { label: 'Quick Spotlight Search', keys: [['/']] },
          { label: 'Toggle Desktop Sidebar', keys: [[mod, '\\']] },
          { label: 'Keyboard Shortcuts Guide', keys: [['?']] },
          { label: 'Close Modal or Go Back', keys: [['Esc']] },
        ],
      },
      {
        title: 'Spotlight & Search Results',
        items: [
          { label: 'Move Through Results', keys: [['↑'], ['↓']] },
          { label: 'Open Selected Result', keys: [['Enter']] },
          { label: 'Clear Active Search Query', keys: [['Esc']] },
        ],
      },
      {
        title: 'Offline PDF Guidelines',
        items: [
          { label: 'Find Keyword Inside PDF', keys: [[mod, 'F']] },
          { label: 'Next / Previous Match', keys: [['Enter'], ['Shift', 'Enter']] },
          { label: 'Previous / Next Page', keys: [['←'], ['→']] },
          { label: 'Zoom In, Out, or Fit Width', keys: [['+'], ['-'], ['0']] },
        ],
      },
    ];
  }, []);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 sm:p-6 glass-backdrop print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="keyboard-shortcuts-title"
        className="w-full max-w-[540px] max-h-[86dvh] flex flex-col rounded-[24px] glass-layer-modal border overflow-hidden apple-modal-enter"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--separator)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}
            >
              <Keyboard className="w-[18px] h-[18px] stroke-[2]" />
            </div>
            <div className="min-w-0">
              <h2
                id="keyboard-shortcuts-title"
                className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--text-primary)] leading-tight"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                Fast keyboard navigation across protocols, drugs &amp; PDFs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Shortcut Groups */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {groups.map((group) => (
            <section key={group.title} className="space-y-2">
              <h3 className="apple-section-label px-0.5">{group.title}</h3>
              <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5"
                  >
                    <span className="text-[13px] font-medium text-[var(--text-primary)]">
                      {item.label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.keys.map((combo, comboIdx) => (
                        <React.Fragment key={comboIdx}>
                          {comboIdx > 0 && (
                            <span
                              aria-hidden="true"
                              className="text-[11px] text-[var(--text-tertiary)] px-0.5"
                            >
                              /
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            {combo.map((keyLabel) => (
                              <kbd
                                key={keyLabel}
                                className="inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 rounded-[7px] bg-[var(--bg-secondary)] border border-[var(--separator-strong)] shadow-[0_1px_0_var(--separator-strong)] font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] leading-none"
                              >
                                {keyLabel}
                              </kbd>
                            ))}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer Hint */}
        <div className="px-5 py-3 border-t border-[var(--separator)] bg-[var(--bg-secondary)]/45 flex items-center justify-between gap-3 text-[12px] text-[var(--text-secondary)] shrink-0">
          <span>
            Press{' '}
            <kbd className="inline-flex items-center justify-center min-w-[20px] h-[20px] px-1 mx-0.5 rounded-[5px] bg-[var(--bg-surface)] border border-[var(--separator-strong)] font-mono text-[10.5px] font-semibold text-[var(--text-primary)]">
              ?
            </kbd>{' '}
            anywhere outside text fields to toggle this guide
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`font-semibold ${accent.text} hover:underline cursor-pointer shrink-0`}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
