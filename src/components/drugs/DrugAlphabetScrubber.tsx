import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { AccentColorClasses } from '../../utils/theme';
import { triggerHaptic } from '../../utils/haptics';

const BASE_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

interface DrugAlphabetScrubberProps {
  availableLetters: Set<string>;
  activeLetter: string | null;
  accent: AccentColorClasses;
  onJumpToLetter: (letter: string, isScrubbing: boolean) => void;
}

export const DrugAlphabetScrubber: React.FC<DrugAlphabetScrubberProps> = ({
  availableLetters,
  activeLetter,
  accent,
  onJumpToLetter,
}) => {
  const letters = useMemo(
    () => (availableLetters.has('#') ? [...BASE_LETTERS, '#'] : BASE_LETTERS),
    [availableLetters]
  );

  const railRef = useRef<HTMLDivElement>(null);
  const isPointerDownRef = useRef(false);
  const lastDispatchedRef = useRef<string | null>(null);
  const hudTimerRef = useRef<number | null>(null);

  const [isScrubbing, setIsScrubbing] = useState(false);
  const [hudLetter, setHudLetter] = useState<string | null>(null);
  const [hudTopPx, setHudTopPx] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, []);

  const resolveNearestAvailable = useCallback(
    (index: number): string | null => {
      const direct = letters[index];
      if (direct && availableLetters.has(direct)) return direct;

      // Search outward for the closest letter present in the current list
      for (let offset = 1; offset < letters.length; offset += 1) {
        const down = letters[index + offset];
        if (down && availableLetters.has(down)) return down;
        const up = letters[index - offset];
        if (up && availableLetters.has(up)) return up;
      }
      return null;
    },
    [letters, availableLetters]
  );

  const scheduleHudDismiss = useCallback((delayMs: number) => {
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudLetter(null);
      hudTimerRef.current = null;
    }, delayMs);
  }, []);

  const handlePointerAtY = useCallback(
    (clientY: number, scrubbing: boolean) => {
      const rail = railRef.current;
      if (!rail) return;
      const rect = rail.getBoundingClientRect();
      if (rect.height <= 0) return;

      const ratio = Math.max(
        0,
        Math.min(0.9999, (clientY - rect.top) / rect.height)
      );
      const idx = Math.floor(ratio * letters.length);
      const resolved = resolveNearestAvailable(idx);
      if (!resolved) return;

      // Keep floating HUD aligned beside the pointer within rail bounds
      const clampedY = Math.max(
        rect.top + 20,
        Math.min(rect.bottom - 20, clientY)
      );
      setHudTopPx(clampedY);
      setHudLetter(resolved);

      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
        hudTimerRef.current = null;
      }

      if (lastDispatchedRef.current !== resolved || !scrubbing) {
        if (lastDispatchedRef.current !== resolved) {
          triggerHaptic('light');
        }
        lastDispatchedRef.current = resolved;
        onJumpToLetter(resolved, scrubbing);
      }
    },
    [letters, resolveNearestAvailable, onJumpToLetter]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    isPointerDownRef.current = true;
    lastDispatchedRef.current = null;
    setIsScrubbing(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture restrictions
    }
    handlePointerAtY(e.clientY, false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return;
    e.preventDefault();
    handlePointerAtY(e.clientY, true);
  };

  const finishScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;
    setIsScrubbing(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    scheduleHudDismiss(520);
  };

  const highlightedLetter = isScrubbing ? hudLetter : activeLetter;

  return (
    <>
      {/* Sculpted Floating Active-Letter HUD */}
      {hudLetter && hudTopPx !== null && (
        <div
          aria-hidden="true"
          style={{
            top: `${hudTopPx}px`,
            transform: 'translate3d(0, -50%, 0)',
          }}
          className={`fixed right-11 sm:right-14 z-40 w-[52px] h-[52px] sm:w-[56px] sm:h-[56px] rounded-[18px] bg-[var(--bg-elevated)] md:bg-[var(--bg-elevated)]/95 md:backdrop-blur-2xl border border-[var(--separator-strong)] shadow-[var(--shadow-modal)] flex items-center justify-center pointer-events-none select-none print:hidden transition-opacity duration-150 ${
            isScrubbing ? 'opacity-100 scale-100' : 'opacity-95'
          }`}
        >
          <span
            className={`font-display text-[24px] sm:text-[26px] font-extrabold tracking-[-0.03em] leading-none ${accent.text}`}
          >
            {hudLetter}
          </span>
        </div>
      )}

      {/* Right-Edge A–Z Fast Index Rail */}
      <nav
        aria-label="Alphabetical drug index"
        className="fixed right-1 sm:right-2.5 top-1/2 -translate-y-1/2 z-30 print:hidden select-none"
      >
        <div
          ref={railRef}
          role="slider"
          aria-label="Jump to drug section by letter"
          aria-orientation="vertical"
          aria-valuemin={0}
          aria-valuemax={letters.length - 1}
          aria-valuetext={highlightedLetter || 'A'}
          tabIndex={-1}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishScrub}
          onPointerCancel={finishScrub}
          className={`flex flex-col items-center py-1.5 px-0.5 sm:px-1 rounded-full border md:backdrop-blur-xl touch-none cursor-ns-resize transition-colors duration-150 ${
            isScrubbing
              ? 'bg-[var(--bg-elevated)] border-[var(--separator-strong)] shadow-[var(--shadow-card)]'
              : 'bg-[var(--bg-elevated)]/92 md:bg-[var(--bg-elevated)]/78 border-[var(--separator)] shadow-[var(--shadow-xs)] hover:bg-[var(--bg-elevated)]/92'
          }`}
        >
          {letters.map((letter) => {
            const isAvailable = availableLetters.has(letter);
            const isCurrent = highlightedLetter === letter;
            return (
              <span
                key={letter}
                aria-hidden="true"
                className={`w-[18px] sm:w-[20px] h-[14.5px] sm:h-[16px] flex items-center justify-center rounded-full font-mono text-[9.5px] sm:text-[10px] font-bold leading-none transition-transform duration-100 ${
                  isCurrent
                    ? `${accent.softBg} ${accent.text} scale-[1.18]`
                    : isAvailable
                    ? 'text-[var(--text-secondary)]'
                    : 'text-[var(--text-tertiary)] opacity-28'
                }`}
              >
                {letter}
              </span>
            );
          })}
        </div>
      </nav>
    </>
  );
};
