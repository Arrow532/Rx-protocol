import { useEffect } from 'react';

let activeDepthCount = 0;
let settleTimer: number | null = null;

function applyDepthState() {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (settleTimer !== null) {
    window.clearTimeout(settleTimer);
    settleTimer = null;
  }

  if (activeDepthCount > 0) {
    root.dataset.spatialDepth = 'active';
  } else if (root.dataset.spatialDepth === 'active') {
    root.style.setProperty('--spatial-drag', '0');
    root.dataset.spatialDepth = 'settling';
    settleTimer = window.setTimeout(() => {
      if (activeDepthCount === 0) {
        delete root.dataset.spatialDepth;
        root.style.removeProperty('--spatial-drag');
      }
      settleTimer = null;
    }, 340);
  }
}

function acquireSpatialDepth(): () => void {
  activeDepthCount += 1;
  applyDepthState();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeDepthCount = Math.max(0, activeDepthCount - 1);
    applyDepthState();
  };
}

/**
 * Updates how far a bottom sheet has been dragged downward (0 = open, 1 = dismissed).
 * The underlying app stage live-interpolates back toward scale(1) as the user drags.
 */
export function setSpatialDragProgress(progress: number) {
  if (typeof document === 'undefined') return;
  const clamped = Math.max(0, Math.min(1, progress));
  document.documentElement.style.setProperty('--spatial-drag', clamped.toFixed(3));
}

export function useSpatialDepth(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const release = acquireSpatialDepth();
    return () => {
      release();
    };
  }, [active]);
}
