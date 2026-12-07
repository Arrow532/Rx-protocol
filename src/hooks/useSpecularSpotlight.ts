import React, { useCallback } from 'react';

interface SpecularHandlers {
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => void;
}

/**
 * Zero-re-render pointer tracking for physical iridescent glass rim, cursor spotlight,
 * and 3D spatial tilt + multi-layer parallax depth.
 * Updates CSS variables directly on the target element for 60fps desktop glass refraction.
 */
export function useSpecularSpotlight(): SpecularHandlers {
  const onPointerMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const nx = x / rect.width - 0.5;
    const ny = y / rect.height - 0.5;

    el.style.setProperty('--spot-x', `${x}px`);
    el.style.setProperty('--spot-y', `${y}px`);
    el.style.setProperty('--spot-opacity', '1');
    el.style.setProperty('--tilt-rx', `${(-ny * 7.5).toFixed(2)}deg`);
    el.style.setProperty('--tilt-ry', `${(nx * 7.5).toFixed(2)}deg`);
    el.style.setProperty('--parallax-x', `${(nx * 10).toFixed(2)}px`);
    el.style.setProperty('--parallax-y', `${(ny * 10).toFixed(2)}px`);
  }, []);

  const onPointerLeave = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--spot-opacity', '0');
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
    el.style.setProperty('--parallax-x', '0px');
    el.style.setProperty('--parallax-y', '0px');
  }, []);

  return { onPointerMove, onPointerLeave };
}
