import { useEffect, useState } from 'react';

export interface VisualViewportBounds {
  top: number;
  height: number | null;
}

/**
 * Tracks window.visualViewport bounds while enabled so modals and sheets
 * stay sized and positioned cleanly above the on-screen mobile keyboard.
 */
export function useVisualViewport(enabled: boolean): VisualViewportBounds {
  const [bounds, setBounds] = useState<VisualViewportBounds>({
    top: 0,
    height: null,
  });

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setBounds({ top: 0, height: null });
      return;
    }

    const update = () => {
      const vv = window.visualViewport;
      if (vv) {
        const top = Math.max(0, Math.round(vv.offsetTop));
        const height = Math.max(220, Math.round(vv.height));
        setBounds((prev) =>
          prev.top === top && prev.height === height ? prev : { top, height }
        );
      } else {
        const height = Math.max(220, Math.round(window.innerHeight));
        setBounds((prev) =>
          prev.top === 0 && prev.height === height ? prev : { top: 0, height }
        );
      }
    };

    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);

    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [enabled]);

  return bounds;
}
