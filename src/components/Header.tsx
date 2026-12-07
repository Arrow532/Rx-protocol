import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Sun,
  Moon,
  Home,
  FileText,
  Pill,
  Globe,
  Settings2,
  Search,
  Plus,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { AppSettings, ActiveTab } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { PWAInstallButton } from './PWAInstallButton';
import { triggerHaptic } from '../utils/haptics';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  SPRING_TAP,
  SPRING_GLIDE,
  SPRING_POP,
  TAP_BUTTON,
  TAP_ICON,
} from '../utils/springs';

const RxProtocolLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="3.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7.5 21.5V6.75h6.75c3.1 0 5.25 1.75 5.25 4.35s-2.15 4.4-5.25 4.4H7.5" />
    <path d="M13.5 15.5L24.5 25.5" />
    <path d="M24.5 16.7L14.9 25.5" />
  </svg>
);

export const VioletDotsLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 36 36"
    className={className}
    fill="currentColor"
    aria-hidden="true"
  >
    <circle cx="6" cy="6" r="4.25" />
    <circle cx="18" cy="6" r="1.75" />
    <circle cx="30" cy="6" r="4.25" />
    <circle cx="6" cy="18" r="1.75" />
    <circle cx="18" cy="18" r="4.25" />
    <circle cx="30" cy="18" r="1.75" />
    <circle cx="6" cy="30" r="4.25" />
    <circle cx="18" cy="30" r="1.75" />
    <circle cx="30" cy="30" r="4.25" />
  </svg>
);

interface HeaderProps {
  settings: AppSettings;
  activeTab: ActiveTab;
  onNavigate: (tab: ActiveTab) => void;
  onToggleTheme: () => void;
  isDark: boolean;
  isSidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
  totalProtocolsCount?: number;
  drugsCount?: number;
  guidelinesCount?: number;
  viewingProtocolTitle?: string | null;
  isEditingProtocol?: boolean;
  onOpenCommandPalette?: () => void;
  isCreateMenuOpen?: boolean;
  onCreateMenuOpenChange?: (open: boolean) => void;
  onNewProtocol?: () => void;
  onNewDrug?: () => void;
  onNewGuideline?: () => void;
}

const MOBILE_TAB_TITLES: Record<ActiveTab, string> = {
  home: '',
  search: 'Protocols',
  drugs: 'Drugs',
  guidelines: 'Guidelines',
  manage: 'Manage',
};

export const Header: React.FC<HeaderProps> = ({
  settings,
  activeTab,
  onNavigate,
  onToggleTheme,
  isDark,
  isSidebarCollapsed = false,
  onToggleSidebarCollapse,
  totalProtocolsCount,
  drugsCount,
  guidelinesCount,
  viewingProtocolTitle,
  isEditingProtocol,
  onOpenCommandPalette,
  isCreateMenuOpen: controlledCreateMenuOpen,
  onCreateMenuOpenChange,
  onNewProtocol,
  onNewDrug,
  onNewGuideline,
}) => {
  const [uncontrolledCreateMenuOpen, setUncontrolledCreateMenuOpen] = useState(false);
  const isCreateMenuOpen =
    controlledCreateMenuOpen !== undefined
      ? controlledCreateMenuOpen
      : uncontrolledCreateMenuOpen;
  const setCreateMenuOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved =
      typeof next === 'function' ? next(isCreateMenuOpen) : next;
    if (resolved && !isCreateMenuOpen) {
      triggerHaptic('light');
    }
    if (onCreateMenuOpenChange) {
      onCreateMenuOpenChange(resolved);
    } else {
      setUncontrolledCreateMenuOpen(resolved);
    }
  };

  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );
  const desktopCreateMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileViewport(mql.matches);
    update();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    mql.addListener(update);
    return () => mql.removeListener(update);
  }, []);

  useEffect(() => {
    if (!isCreateMenuOpen) return;
    const handleClickOutside = (e: MouseEvent | PointerEvent) => {
      const target = e.target as Node;
      const inDesktop =
        desktopCreateMenuRef.current &&
        desktopCreateMenuRef.current.contains(target);
      const inCreateTrigger =
        target instanceof Element &&
        Boolean(target.closest('[data-create-menu-trigger="true"]'));
      const inMobileSheet =
        mobileSheetRef.current && mobileSheetRef.current.contains(target);
      if (!inDesktop && !inCreateTrigger && !inMobileSheet) {
        setCreateMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCreateMenuOpen]);

  // Scroll-aware seamless mobile top bar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleScroll = () => {
      const scrolled = window.scrollY > 10;
      setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab]);

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const libraryItems: {
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Protocols', icon: FileText, count: totalProtocolsCount },
    { id: 'drugs', label: 'Drugs', icon: Pill, count: drugsCount },
    { id: 'guidelines', label: 'Guidelines', icon: Globe, count: guidelinesCount },
  ];

  const isDetailView = Boolean(viewingProtocolTitle || isEditingProtocol);
  const hasCreateActions = Boolean(onNewProtocol || onNewDrug || onNewGuideline);
  const isMobileSheetOpen = Boolean(
    isCreateMenuOpen && !isDetailView && hasCreateActions && isMobileViewport
  );

  const { sheetStyle, backdropStyle, dragHandleProps } = useBottomSheetDrag({
    isOpen: isMobileSheetOpen,
    onClose: () => setCreateMenuOpen(false),
  });

  const createActionItems = [
    onNewProtocol && {
      id: 'protocol',
      label: 'New Protocol',
      description: 'Structured dosing, tables & checklists',
      isContextMatch: activeTab === 'search',
      Icon: FileText,
      iconClass: `${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.12]`,
      onSelect: onNewProtocol,
    },
    onNewDrug && {
      id: 'drug',
      label: 'Add Drug',
      description: 'Formulations, brands & pricing',
      isContextMatch: activeTab === 'drugs',
      Icon: Pill,
      iconClass:
        'bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/16 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20',
      onSelect: onNewDrug,
    },
    onNewGuideline && {
      id: 'guideline',
      label: 'Add Guideline',
      description: 'Offline PDF or official web link',
      isContextMatch: activeTab === 'guidelines',
      Icon: Globe,
      iconClass:
        'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/22',
      onSelect: onNewGuideline,
    },
  ].filter(Boolean) as {
    id: string;
    label: string;
    description: string;
    isContextMatch: boolean;
    Icon: React.FC<{ className?: string }>;
    iconClass: string;
    onSelect: () => void;
  }[];

  const handleSelectCreateAction = (onSelect: () => void) => {
    triggerHaptic('light');
    setCreateMenuOpen(false);
    onSelect();
  };

  const renderSidebarItem = (item: {
    id: ActiveTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    count?: number;
  }) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id && !viewingProtocolTitle;

    if (isSidebarCollapsed) {
      return (
        <motion.button
          key={item.id}
          type="button"
          whileTap={TAP_ICON}
          transition={SPRING_TAP}
          onClick={() => onNavigate(item.id)}
          title={
            typeof item.count === 'number' && item.count > 0
              ? `${item.label} (${item.count})`
              : item.label
          }
          aria-label={item.label}
          aria-current={isActive ? 'page' : undefined}
          className={`group relative w-10 h-10 mx-auto flex items-center justify-center rounded-[12px] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
            isActive
              ? 'text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.06]'
          }`}
        >
          {isActive && (
            <motion.span
              layoutId="desktop-sidebar-active-collapsed"
              aria-hidden="true"
              transition={SPRING_GLIDE}
              className="pointer-events-none absolute inset-0 rounded-[12px] segmented-thumb"
            />
          )}
          <Icon
            className={`relative z-10 w-[18px] h-[18px] shrink-0 transition-colors duration-150 ${
              isActive
                ? `${accent.text} stroke-[2.15]`
                : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] stroke-[1.75]'
            }`}
          />
        </motion.button>
      );
    }

    return (
      <motion.button
        key={item.id}
        type="button"
        whileTap={TAP_BUTTON}
        transition={SPRING_TAP}
        onClick={() => onNavigate(item.id)}
        className={`group relative w-full flex items-center justify-between gap-2.5 px-3 h-[38px] rounded-[12px] text-[13.5px] transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
          isActive
            ? 'text-[var(--text-primary)] font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
        }`}
        aria-current={isActive ? 'page' : undefined}
      >
        {isActive && (
          <motion.span
            layoutId="desktop-sidebar-active-pill"
            aria-hidden="true"
            transition={SPRING_GLIDE}
            className="pointer-events-none absolute inset-0 rounded-[12px] segmented-thumb"
          />
        )}
        <span className="relative z-10 flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-[16.5px] h-[16.5px] shrink-0 transition-colors duration-150 ${
              isActive
                ? `${accent.text} stroke-[2.15]`
                : 'text-[var(--text-secondary)]/85 group-hover:text-[var(--text-primary)] stroke-[1.75]'
            }`}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {typeof item.count === 'number' && item.count > 0 && (
          <span
            className={`relative z-10 text-[11.5px] tabular-nums shrink-0 transition-colors duration-150 ${
              isActive
                ? 'text-[var(--text-secondary)] font-semibold'
                : 'text-[var(--text-tertiary)] group-hover:text-[var(--text-secondary)] font-medium'
            }`}
          >
            {item.count}
          </span>
        )}
      </motion.button>
    );
  };

  const mobileTitle = MOBILE_TAB_TITLES[activeTab] || settings.appName || 'Rx Protocol';

  return (
    <>
      {/* 2026 Collapsible Frosted Glass Desktop Sidebar */}
      <aside
        aria-label="Primary Sidebar"
        className={`hidden md:flex shrink-0 flex-col sticky top-0 h-screen glass-sidebar border-r border-[var(--separator)] py-4 select-none z-30 transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] print:hidden ${
          isSidebarCollapsed ? 'md:w-[72px] px-2.5' : 'md:w-[244px] lg:w-[252px] px-3.5'
        }`}
      >
        {/* Brand Identity + Collapse Toggle */}
        <div
          className={`pb-4 flex items-center ${
            isSidebarCollapsed ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1'
          }`}
        >
          <motion.button
            type="button"
            whileTap={TAP_BUTTON}
            transition={SPRING_TAP}
            onClick={() => onNavigate('home')}
            className={`flex items-center gap-2.5 text-left group rounded-xl p-1 transition-colors cursor-pointer min-w-0 focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
            aria-label={`${settings.appName || 'Rx Protocol'} Home`}
            title={isSidebarCollapsed ? settings.appName || 'Rx Protocol' : undefined}
          >
            <div
              className={`w-8 h-8 rounded-[10px] ${accent.button} jewel-badge ring-1 ring-inset ring-white/25 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.04]`}
            >
              <RxProtocolLogo className="w-[20px] h-[20px]" />
            </div>
            {!isSidebarCollapsed && (
              <span className="font-display font-extrabold text-[17px] tracking-[-0.025em] text-[var(--text-primary)] whitespace-nowrap truncate">
                {settings.appName || 'Rx Protocol'}
              </span>
            )}
          </motion.button>

          {onToggleSidebarCollapse && (
            <motion.button
              type="button"
              whileTap={TAP_ICON}
              transition={SPRING_TAP}
              onClick={onToggleSidebarCollapse}
              title={isSidebarCollapsed ? 'Expand sidebar (⌘\\)' : 'Collapse sidebar (⌘\\)'}
              aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!isSidebarCollapsed}
              className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--ink-primary)]/[0.05] transition-colors cursor-pointer shrink-0"
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 stroke-[1.85]" />
              ) : (
                <PanelLeftClose className="w-4 h-4 stroke-[1.85]" />
              )}
            </motion.button>
          )}
        </div>

        {/* Desktop Primary Action & Quick Search */}
        <div className="space-y-2 pb-4 border-b border-[var(--separator)]">
          {hasCreateActions && (
            <div className="relative" ref={desktopCreateMenuRef}>
              <motion.button
                type="button"
                whileTap={isSidebarCollapsed ? TAP_ICON : TAP_BUTTON}
                transition={SPRING_TAP}
                onClick={() => setCreateMenuOpen((prev) => !prev)}
                aria-expanded={isCreateMenuOpen}
                aria-haspopup="menu"
                title={isSidebarCollapsed ? 'Create new' : undefined}
                aria-label="Create new item"
                className={
                  isSidebarCollapsed
                    ? `w-10 h-10 mx-auto flex items-center justify-center rounded-[12px] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${accent.button} jewel-badge`
                    : `w-full flex items-center justify-between gap-2 px-3.5 h-[38px] rounded-[12px] text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${accent.button} jewel-badge`
                }
              >
                {isSidebarCollapsed ? (
                  <motion.span
                    animate={{ rotate: isCreateMenuOpen ? 45 : 0 }}
                    transition={SPRING_POP}
                    className="flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4 stroke-[2.4]" />
                  </motion.span>
                ) : (
                  <>
                    <span className="flex items-center gap-2">
                      <motion.span
                        animate={{ rotate: isCreateMenuOpen ? 45 : 0 }}
                        transition={SPRING_POP}
                        className="flex items-center justify-center"
                      >
                        <Plus className="w-4 h-4 stroke-[2.3]" />
                      </motion.span>
                      <span>New</span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 opacity-80 transition-transform duration-150 ${
                        isCreateMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </>
                )}
              </motion.button>

              <AnimatePresence>
                {isCreateMenuOpen && !isMobileViewport && (
                  <motion.div
                    key="desktop-create-popover"
                    role="menu"
                    aria-label="Create new item"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.12 } }}
                    transition={SPRING_POP}
                    className={`absolute z-50 w-[264px] rounded-[16px] glass-popover p-1.5 border border-[var(--separator)] origin-top-left ${
                      isSidebarCollapsed
                        ? 'left-[calc(100%+10px)] top-0'
                        : 'left-0 top-[calc(100%+8px)]'
                    }`}
                  >
                    <div className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-tertiary)]">
                      Quick Create
                    </div>
                    <div className="space-y-0.5">
                      {createActionItems.map((item) => {
                        const ItemIcon = item.Icon;
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            whileTap={TAP_BUTTON}
                            transition={SPRING_TAP}
                            onClick={() => handleSelectCreateAction(item.onSelect)}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[11px] text-left transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                              item.isContextMatch
                                ? 'bg-[var(--bg-secondary)]/85 hover:bg-[var(--bg-secondary)]'
                                : 'hover:bg-[var(--bg-secondary)]/70'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 squircle-icon ${item.iconClass}`}
                            >
                              <ItemIcon className="w-4 h-4 stroke-[2]" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                                  {item.label}
                                </span>
                                {item.isContextMatch && (
                                  <span className={`text-[10.5px] font-semibold ${accent.text} shrink-0`}>
                                    Here
                                  </span>
                                )}
                              </div>
                              <p className="text-[11.5px] text-[var(--text-tertiary)] truncate">
                                {item.description}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {onOpenCommandPalette && (
            <motion.button
              type="button"
              whileTap={isSidebarCollapsed ? TAP_ICON : TAP_BUTTON}
              transition={SPRING_TAP}
              onClick={onOpenCommandPalette}
              className={
                isSidebarCollapsed
                  ? `w-10 h-10 mx-auto flex items-center justify-center rounded-[12px] filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`
                  : `w-full flex items-center justify-between gap-2 px-3 h-[38px] rounded-[12px] filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer text-[13px] focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`
              }
              title="Quick search (⌘K or /)"
              aria-label="Quick search"
            >
              {isSidebarCollapsed ? (
                <Search className="w-4 h-4 text-[var(--text-tertiary)]" />
              ) : (
                <>
                  <span className="flex items-center gap-2 min-w-0">
                    <Search className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                    <span className="truncate font-medium">Search...</span>
                  </span>
                  <kbd className="px-1.5 py-0.5 rounded-[6px] bg-[var(--bg-secondary)] border border-[var(--separator)] font-mono text-[10px] font-semibold text-[var(--text-tertiary)] shrink-0">
                    ⌘K
                  </kbd>
                </>
              )}
            </motion.button>
          )}
        </div>

        {/* Navigation Source List */}
        <nav className="flex-1 space-y-5 overflow-y-auto no-scrollbar pt-3.5" aria-label="Main Navigation">
          <div className="space-y-1">
            {!isSidebarCollapsed && (
              <span className="block px-3 pb-1 text-[11px] font-semibold tracking-[0.04em] uppercase text-[var(--text-tertiary)]">
                Workspace
              </span>
            )}
            {libraryItems.map(renderSidebarItem)}
          </div>

          <div className="space-y-1 pt-3 border-t border-[var(--separator)]">
            {!isSidebarCollapsed && (
              <span className="block px-3 pb-1 text-[11px] font-semibold tracking-[0.04em] uppercase text-[var(--text-tertiary)]">
                Tools
              </span>
            )}
            {renderSidebarItem({ id: 'manage', label: 'Manage', icon: Settings2 })}
          </div>
        </nav>

        {/* Bottom Sidebar Utilities & Gliding Theme Switcher */}
        <div className="pt-3 mt-2 border-t border-[var(--separator)] space-y-2.5">
          {!isSidebarCollapsed && (
            <PWAInstallButton variant="sidebar" accentColor={settings.accentColor} />
          )}

          {isSidebarCollapsed ? (
            <motion.button
              type="button"
              whileTap={TAP_ICON}
              transition={SPRING_TAP}
              onClick={onToggleTheme}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Toggle Theme"
              className="w-10 h-10 mx-auto flex items-center justify-center rounded-[12px] filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-500" />
              )}
            </motion.button>
          ) : (
            <div
              className="p-1 rounded-[12px] segmented-track"
              role="group"
              aria-label="Theme Switcher"
            >
              <div className="relative grid grid-cols-2 items-center">
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => {
                    if (isDark) onToggleTheme();
                  }}
                  className={`relative z-10 flex items-center justify-center gap-1.5 h-7 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    !isDark
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  aria-pressed={!isDark}
                >
                  {!isDark && (
                    <motion.span
                      layoutId="sidebar-theme-pill"
                      aria-hidden="true"
                      transition={SPRING_GLIDE}
                      className="pointer-events-none absolute inset-0 rounded-[8px] segmented-thumb"
                    />
                  )}
                  <Sun className="relative z-10 w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span className="relative z-10">Light</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => {
                    if (!isDark) onToggleTheme();
                  }}
                  className={`relative z-10 flex items-center justify-center gap-1.5 h-7 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isDark
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  aria-pressed={isDark}
                >
                  {isDark && (
                    <motion.span
                      layoutId="sidebar-theme-pill"
                      aria-hidden="true"
                      transition={SPRING_GLIDE}
                      className="pointer-events-none absolute inset-0 rounded-[8px] segmented-thumb"
                    />
                  )}
                  <Moon className="relative z-10 w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span className="relative z-10">Dark</span>
                </motion.button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Scroll-Aware Seamless Minimal Mobile Top Bar */}
      {!isDetailView && (
        <header
          className={`md:hidden sticky top-0 z-40 safe-area-inset-top transition-[background-color,border-color,box-shadow,backdrop-filter] duration-200 print:hidden border-b ${
            isScrolled
              ? 'glass-header border-[var(--separator)]'
              : 'bg-transparent border-transparent'
          }`}
        >
          <div className="px-4 h-[54px] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              {activeTab === 'home' ? (
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-[30px] h-[30px] rounded-[9px] ${accent.button} jewel-badge ring-1 ring-inset ring-white/25 flex items-center justify-center shrink-0`}
                  >
                    <RxProtocolLogo className="w-[18px] h-[18px]" />
                  </div>
                  <span className="font-display font-extrabold text-[18px] tracking-[-0.03em] text-[var(--text-primary)] truncate">
                    {settings.appName || 'Rx Protocol'}
                  </span>
                </div>
              ) : (
                <span className="font-display font-extrabold text-[19px] tracking-[-0.03em] text-[var(--text-primary)] truncate">
                  {mobileTitle}
                </span>
              )}
            </div>

            {/* Decluttered Minimal Right Actions (Max 2 Controls) */}
            <div className="flex items-center gap-1.5 shrink-0">
              {activeTab === 'home' || activeTab === 'manage' ? (
                <motion.button
                  type="button"
                  whileTap={TAP_ICON}
                  transition={SPRING_TAP}
                  onClick={onToggleTheme}
                  className="w-10 h-10 flex items-center justify-center rounded-full glass-icon-btn text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  title="Toggle Theme"
                  aria-label="Toggle Theme"
                >
                  {isDark ? (
                    <Sun className="w-[17px] h-[17px] text-amber-400 stroke-[2]" />
                  ) : (
                    <Moon className="w-[17px] h-[17px] stroke-[1.9]" />
                  )}
                </motion.button>
              ) : (
                onOpenCommandPalette && (
                  <motion.button
                    type="button"
                    whileTap={TAP_ICON}
                    transition={SPRING_TAP}
                    onClick={onOpenCommandPalette}
                    className="w-10 h-10 flex items-center justify-center rounded-full glass-icon-btn text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    title="Search"
                    aria-label="Quick search"
                  >
                    <Search className="w-[17px] h-[17px] stroke-[1.9]" />
                  </motion.button>
                )
              )}

              <motion.button
                type="button"
                whileTap={TAP_ICON}
                transition={SPRING_TAP}
                onClick={() => {
                  triggerHaptic('light');
                  onNavigate('manage');
                }}
                aria-current={activeTab === 'manage' ? 'page' : undefined}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                  activeTab === 'manage'
                    ? `${accent.softBg} ${accent.text} border ${accent.border}`
                    : 'glass-icon-btn text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="Manage & Settings"
                aria-label="Manage & Settings"
              >
                <Settings2 className="w-[17px] h-[17px] stroke-[1.9]" />
              </motion.button>
            </div>
          </div>
        </header>
      )}

      {/* Mobile Thumb-Zone Bottom Action Sheet for Plus (+) Button */}
      {typeof document !== 'undefined' &&
        !isDetailView &&
        hasCreateActions &&
        createPortal(
          <AnimatePresence>
            {isMobileSheetOpen && (
              <motion.div
                key="mobile-create-sheet-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                style={backdropStyle}
                onClick={() => setCreateMenuOpen(false)}
                className="md:hidden fixed inset-0 z-[75] flex items-end justify-center glass-backdrop print:hidden"
              >
                <motion.div
                  ref={mobileSheetRef}
                  role="menu"
                  aria-label="Create clinical item"
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  exit={{ y: '100%' }}
                  transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.85 }}
                  style={sheetStyle}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg rounded-t-[26px] glass-layer-modal border-t overflow-hidden safe-area-inset-bottom"
                >
                  {/* Native Drag Handle */}
                  <div
                    {...dragHandleProps}
                    className="pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none"
                  >
                    <div className="w-10 h-1 rounded-full bg-[var(--separator-strong)]" />
                  </div>

                  {/* Sheet Header */}
                  <div
                    {...dragHandleProps}
                    className="flex items-center justify-between px-5 pt-1.5 pb-3 border-b border-[var(--separator)] touch-none"
                  >
                    <div>
                      <h2 className="font-display text-[16px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        Create New
                      </h2>
                      <p className="text-[12px] text-[var(--text-tertiary)]">
                        Add directly to your clinical library
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => setCreateMenuOpen(false)}
                      aria-label="Close create menu"
                      className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </motion.button>
                  </div>

                  {/* Generous Thumb-Zone Action Cards */}
                  <div className="p-3.5 pb-5 space-y-2">
                    {createActionItems.map((item) => {
                      const ItemIcon = item.Icon;
                      return (
                        <motion.button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          whileTap={TAP_BUTTON}
                          transition={SPRING_TAP}
                          onClick={() => handleSelectCreateAction(item.onSelect)}
                          className={`w-full flex items-center justify-between gap-3.5 px-3.5 py-3 min-h-[60px] rounded-[16px] text-left transition-colors cursor-pointer border ${
                            item.isContextMatch
                              ? `${accent.softBg} ${accent.border}`
                              : 'bg-[var(--bg-secondary)]/55 hover:bg-[var(--bg-secondary)] border-[var(--separator)]'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <span
                              className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 squircle-icon ${item.iconClass}`}
                            >
                              <ItemIcon className="w-[18px] h-[18px] stroke-[2]" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate">
                                  {item.label}
                                </span>
                                {item.isContextMatch && (
                                  <span
                                    className={`text-[11px] font-semibold ${accent.text} shrink-0`}
                                  >
                                    · Current tab
                                  </span>
                                )}
                              </div>
                              <p className="text-[12.5px] text-[var(--text-secondary)] truncate">
                                {item.description}
                              </p>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
};

