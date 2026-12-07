import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Home, FileText, Pill, Globe, Plus } from 'lucide-react';
import { ActiveTab, AccentColor } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { triggerHaptic } from '../utils/haptics';
import { SPRING_TAP, SPRING_POP, TAP_ICON } from '../utils/springs';

interface NavigationProps {
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  accentColor: AccentColor;
  hiddenOnMobile?: boolean;
  isCreateMenuOpen?: boolean;
  onToggleCreateMenu?: () => void;
}

const DOCK_HEIGHT = 78;
const BAR_TOP = 16;
const BAR_BOTTOM = 77;
const PILL_RADIUS = (BAR_BOTTOM - BAR_TOP) / 2; // 30.5
const COLLAR_CENTER_Y = 32;
const COLLAR_RADIUS = 31;
const FILLET_RADIUS = 18;

function buildCradledDockPath(width: number): string {
  const w = Math.max(260, Math.round(width));
  const cx = w / 2;
  const r = PILL_RADIUS;
  const rc = COLLAR_RADIUS;
  const rf = FILLET_RADIUS;

  const filletCenterY = BAR_TOP - rf;
  const dy = COLLAR_CENTER_Y - filletCenterY;
  const sumR = rc + rf;
  const dx = Math.sqrt(Math.max(0, sumR * sumR - dy * dy));

  const xL0 = cx - dx;
  const xR0 = cx + dx;
  const xL1 = cx - dx * (rc / sumR);
  const xR1 = cx + dx * (rc / sumR);
  const y1 = filletCenterY + dy * (rf / sumR);

  return [
    `M ${r} ${BAR_TOP}`,
    `L ${xL0.toFixed(2)} ${BAR_TOP}`,
    `A ${rf} ${rf} 0 0 0 ${xL1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${rc} ${rc} 0 0 1 ${xR1.toFixed(2)} ${y1.toFixed(2)}`,
    `A ${rf} ${rf} 0 0 0 ${xR0.toFixed(2)} ${BAR_TOP}`,
    `L ${(w - r).toFixed(2)} ${BAR_TOP}`,
    `A ${r} ${r} 0 0 1 ${(w - r).toFixed(2)} ${BAR_BOTTOM}`,
    `L ${r} ${BAR_BOTTOM}`,
    `A ${r} ${r} 0 0 1 ${r} ${BAR_TOP}`,
    'Z',
  ].join(' ');
}

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onNavigate,
  accentColor,
  hiddenOnMobile = false,
  isCreateMenuOpen = false,
  onToggleCreateMenu,
}) => {
  const navRef = useRef<HTMLElement | null>(null);
  const [dockWidth, setDockWidth] = useState(390);
  const [isMobileInputFocused, setIsMobileInputFocused] = useState(false);

  const accent =
    ACCENT_COLOR_CLASSES[accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  useEffect(() => {
    if (hiddenOnMobile || typeof document === 'undefined') {
      setIsMobileInputFocused(false);
      return;
    }

    const isTextEditableElement = (el: EventTarget | null): boolean => {
      if (!el || !(el instanceof HTMLElement)) return false;
      if (el.isContentEditable) return true;
      const tag = el.tagName.toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return ![
          'button',
          'submit',
          'reset',
          'checkbox',
          'radio',
          'file',
          'range',
          'color',
          'hidden',
        ].includes(type);
      }
      return false;
    };

    let timer: number | null = null;
    const handleFocusIn = (e: FocusEvent) => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (isTextEditableElement(e.target)) {
        setIsMobileInputFocused(true);
      }
    };

    const handleFocusOut = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setIsMobileInputFocused(isTextEditableElement(document.activeElement));
        timer = null;
      }, 60);
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
    };
  }, [hiddenOnMobile]);

  useLayoutEffect(() => {
    if (hiddenOnMobile || isMobileInputFocused) return;
    const el = navRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) {
        setDockWidth((prev) => (prev === next ? prev : next));
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure, { passive: true });
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [hiddenOnMobile, isMobileInputFocused]);

  const leftItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Protocols', icon: FileText },
  ];

  const rightItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'drugs', label: 'Drugs', icon: Pill },
    { id: 'guidelines', label: 'Guidelines', icon: Globe },
  ];

  if (hiddenOnMobile || isMobileInputFocused) return null;

  const dockPath = buildCradledDockPath(dockWidth);

  const renderNavButton = (item: {
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          triggerHaptic('light');
          if (isActive && typeof window !== 'undefined' && window.scrollY > 24) {
            window.scrollTo(0, 0);
          }
          onNavigate(item.id);
        }}
        className={`group relative z-10 flex flex-col items-center justify-center h-[48px] px-1.5 rounded-full transition-[color,transform] duration-100 active:scale-90 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
          isActive
            ? accent.text
            : 'text-[var(--text-secondary)]/85 hover:text-[var(--text-primary)]'
        }`}
        aria-current={isActive ? 'page' : undefined}
        aria-label={item.label}
      >
        {/* Active tab background pill */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0.5 inset-y-0.5 rounded-full transition-opacity duration-150 ${
            isActive
              ? `${accent.softBg} border border-[var(--separator)] opacity-100`
              : 'bg-black/[0.045] dark:bg-white/[0.065] opacity-0 group-hover:opacity-100'
          }`}
        />

        <span
          className={`relative z-10 flex items-center justify-center transition-transform duration-150 ${
            isActive ? 'scale-[1.06] -translate-y-[0.5px]' : 'group-hover:-translate-y-[0.5px]'
          }`}
        >
          <Icon
            className={`w-[18.5px] h-[18.5px] transition-colors duration-150 ${
              isActive
                ? 'stroke-[2.25]'
                : 'stroke-[1.85] text-[var(--text-secondary)]/85 group-hover:text-[var(--text-primary)]'
            }`}
          />
        </span>
        <span
          className={`relative z-10 text-[10.5px] mt-1 tracking-[-0.01em] whitespace-nowrap leading-none transition-colors duration-150 ${
            isActive
              ? 'font-semibold'
              : 'font-medium text-[var(--text-secondary)]/85 group-hover:text-[var(--text-primary)]'
          }`}
        >
          {item.label}
        </span>
      </button>
    );
  };

  return (
    <>
      {/* Subtle Bottom Canvas Fade Mask behind the Floating Dock */}
      <div
        aria-hidden="true"
        className="md:hidden fixed bottom-0 left-0 right-0 h-28 pointer-events-none z-30 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/75 to-transparent print:hidden"
      />

      {/* Floating Pill Bottom Navigation with Centered Sculpted Plus (+) Cradle */}
      <nav
        ref={navRef}
        id="mobile-bottom-nav"
        style={{ height: DOCK_HEIGHT }}
        className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-3 right-3 mx-auto max-w-[420px] z-40 md:hidden print:hidden"
        aria-label="Mobile Bottom Navigation"
      >
        {/* Continuous SVG Stadium Pill + Center Upward Cradle Collar */}
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${Math.max(260, dockWidth)} ${DOCK_HEIGHT}`}
          className="pointer-events-none absolute inset-0 w-full h-full overflow-visible dock-svg-shadow"
        >
          <path
            d={dockPath}
            fill="var(--glass-bg-4)"
            stroke="var(--glass-border-4)"
            strokeWidth="1"
          />
        </svg>

        {/* Centered Circular Plus (+) Action Button (wrapped so Framer Motion transforms never clobber -translate-x-1/2) */}
        {onToggleCreateMenu && (
          <div
            style={{ top: COLLAR_CENTER_Y - 25 }}
            className="absolute left-1/2 -translate-x-1/2 z-20"
          >
            <motion.button
              type="button"
              data-create-menu-trigger="true"
              whileHover={{ scale: 1.05 }}
              whileTap={TAP_ICON}
              transition={SPRING_TAP}
              onClick={() => {
                triggerHaptic('light');
                onToggleCreateMenu();
              }}
              aria-expanded={isCreateMenuOpen}
              aria-haspopup="menu"
              title={isCreateMenuOpen ? 'Close create menu' : 'Create new'}
              aria-label={isCreateMenuOpen ? 'Close create menu' : 'Create new item'}
              className={`w-[50px] h-[50px] rounded-full ${accent.button} jewel-badge ring-1 ring-inset ring-white/25 flex items-center justify-center transition-shadow cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
            >
              <motion.span
                animate={{ rotate: isCreateMenuOpen ? 45 : 0 }}
                transition={SPRING_POP}
                className="flex items-center justify-center"
              >
                <Plus className="w-[22px] h-[22px] stroke-[2.35]" />
              </motion.span>
            </motion.button>
          </div>
        )}

        {/* Symmetric 2-Wing Layout around Center Cradle Notch */}
        <div
          className="relative z-10 flex items-center px-2.5"
          style={{ paddingTop: BAR_TOP, height: DOCK_HEIGHT }}
        >
          <div className="flex-1 grid grid-cols-2 items-center gap-0.5 min-w-0">
            {leftItems.map(renderNavButton)}
          </div>
          <div
            aria-hidden="true"
            className="w-[72px] xs:w-[78px] sm:w-[84px] shrink-0 pointer-events-none"
          />
          <div className="flex-1 grid grid-cols-2 items-center gap-0.5 min-w-0">
            {rightItems.map(renderNavButton)}
          </div>
        </div>
      </nav>
    </>
  );
};
