import React, { useMemo, useState } from 'react';
import {
  Star,
  ChevronRight,
  Plus,
  FileText,
  Pill,
  Globe,
  ArrowUpRight,
} from 'lucide-react';
import {
  Protocol,
  Department,
  Specialty,
  Drug,
  Guideline,
  AppSettings,
  ActiveTab,
} from '../types';
import { ACCENT_COLOR_CLASSES, getDepartmentIcon } from '../utils/theme';
import { triggerHaptic } from '../utils/haptics';
import { PWAInstallButton } from './PWAInstallButton';
import { HomeLivingSpotlight } from './HomeLivingSpotlight';

interface HomePageProps {
  protocols: Protocol[];
  drugs?: Drug[];
  guidelines?: Guideline[];
  departments: Department[];
  specialties: Specialty[];
  settings: AppSettings;
  favorites: string[];
  onSelectProtocol: (protocol: Protocol) => void;
  onSelectDrug?: (drug: Drug) => void;
  onOpenPdfGuideline?: (guideline: Guideline) => void;
  onToggleFavorite: (id: string) => void;
  onNavigateToTab: (tab: ActiveTab) => void;
  onOpenCommandPalette?: () => void;
  onNewProtocol?: () => void;
  onCopySuccess?: (msg: string) => void;
}

function formatShortDate(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

interface PinnedProtocolRowProps {
  protocol: Protocol;
  dept?: Department;
  spec?: Specialty;
  isFav: boolean;
  accentSoftBg: string;
  accentText: string;
  variant: 'list' | 'card';
  onSelect: (protocol: Protocol) => void;
  onToggleFavorite: (id: string) => void;
}

const PinnedProtocolItem = React.memo<PinnedProtocolRowProps>(({
  protocol: p,
  dept,
  spec,
  isFav,
  accentSoftBg,
  accentText,
  variant,
  onSelect,
  onToggleFavorite,
}) => {
  const [isStarPopping, setIsStarPopping] = useState(false);
  const DeptIcon = getDepartmentIcon(dept?.icon);
  const updatedDate = formatShortDate(p.updatedAt || p.createdAt);
  const sectionCount = p.sections?.length || 0;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(p)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(p);
        }
      }}
      className={
        variant === 'card'
          ? 'list-row-perf home-glass-card-interactive px-4 py-4 text-left cursor-pointer flex items-center justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset rounded-[20px] active:scale-[0.988] transition-transform duration-100'
          : 'list-row-perf w-full px-4 py-3.5 text-left cursor-pointer flex items-center justify-between gap-3 hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset min-h-[64px]'
      }
    >
      <div className="flex items-center gap-3.5 min-w-0 flex-1">
        <span
          className={`w-10 h-10 rounded-[12px] ${accentSoftBg} ${accentText} ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.08] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.05]`}
        >
          <DeptIcon className="w-[18px] h-[18px] stroke-[1.9]" />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <span className="font-display text-[15px] font-semibold text-[var(--text-primary)] block truncate leading-snug tracking-[-0.015em]">
            {p.title}
          </span>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] min-w-0">
            <span className="truncate font-medium">
              {dept ? dept.name : 'General'}
              {spec ? ` / ${spec.name}` : ''}
            </span>
            {sectionCount > 0 && (
              <>
                <span aria-hidden="true" className="text-[var(--text-tertiary)] shrink-0">
                  ·
                </span>
                <span className="tabular-nums text-[var(--text-tertiary)] shrink-0">
                  {sectionCount} {sectionCount === 1 ? 'sec' : 'secs'}
                </span>
              </>
            )}
            {updatedDate && (
              <>
                <span aria-hidden="true" className="text-[var(--text-tertiary)] shrink-0 hidden sm:inline">
                  ·
                </span>
                <span className="tabular-nums text-[var(--text-tertiary)] shrink-0 hidden sm:inline">
                  {updatedDate}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic('light');
            setIsStarPopping(true);
            setTimeout(() => setIsStarPopping(false), 360);
            onToggleFavorite(p.id);
          }}
          title={isFav ? 'Remove bookmark' : 'Bookmark protocol'}
          aria-label={
            isFav
              ? `Remove ${p.title} from bookmarks`
              : `Bookmark ${p.title}`
          }
          className="min-w-[44px] min-h-[44px] -my-2 sm:my-0 sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-full text-amber-500 hover:bg-amber-500/10 active:scale-90 transition-all duration-100 cursor-pointer"
        >
          <span
            className={`inline-flex items-center justify-center ${
              isStarPopping ? 'star-pop' : ''
            }`}
          >
            <Star
              className={`w-[15px] h-[15px] transition-colors duration-200 ${
                isFav
                  ? 'fill-amber-400 text-amber-500 drop-shadow-[0_0_6px_rgba(245,158,11,0.4)]'
                  : 'text-[var(--text-tertiary)]'
              }`}
            />
          </span>
        </button>
        <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] opacity-55 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)] transition-all shrink-0" />
      </div>
    </div>
  );
});

export const HomePage: React.FC<HomePageProps> = ({
  protocols,
  drugs = [],
  guidelines = [],
  departments,
  specialties,
  settings,
  favorites,
  onSelectProtocol,
  onSelectDrug,
  onOpenPdfGuideline,
  onToggleFavorite,
  onNavigateToTab,
  onOpenCommandPalette,
  onNewProtocol,
  onCopySuccess,
}) => {
  const [spotlightQuery, setSpotlightQuery] = useState('');
  const isSpotlightActive = spotlightQuery.trim().length > 0;

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const { todayLabel, greeting } = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();
    const greet =
      hour < 12
        ? 'Good morning'
        : hour < 18
          ? 'Good afternoon'
          : 'Good evening';
    const label = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    return { todayLabel: label, greeting: greet };
  }, []);

  const protocolById = useMemo(() => {
    const map = new Map<string, Protocol>();
    protocols.forEach((p) => map.set(p.id, p));
    return map;
  }, [protocols]);

  const deptById = useMemo(() => {
    const map = new Map<string, Department>();
    departments.forEach((d) => map.set(d.id, d));
    return map;
  }, [departments]);

  const specById = useMemo(() => {
    const map = new Map<string, Specialty>();
    specialties.forEach((s) => map.set(s.id, s));
    return map;
  }, [specialties]);

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const bookmarkedProtocols = useMemo(
    () =>
      [...favorites]
        .reverse()
        .map((id) => protocolById.get(id))
        .filter((p): p is Protocol => Boolean(p)),
    [favorites, protocolById]
  );

  const libraryTiles = [
    {
      id: 'protocols' as const,
      label: 'Protocols',
      value: protocols.length,
      icon: FileText,
      tileModifier: 'home-bento-tile--protocols',
      iconClass:
        'bg-[#007AFF]/12 text-[#006EE6] ring-[#007AFF]/20 dark:bg-[#38BDF8]/16 dark:text-[#60A5FA] dark:ring-[#38BDF8]/25',
      action: () => onNavigateToTab('search'),
    },
    {
      id: 'drugs' as const,
      label: 'Drugs',
      value: drugs.length,
      icon: Pill,
      tileModifier: 'home-bento-tile--drugs',
      iconClass:
        'bg-emerald-500/12 text-emerald-600 ring-emerald-500/20 dark:bg-emerald-400/16 dark:text-emerald-300 dark:ring-emerald-400/25',
      action: () => onNavigateToTab('drugs'),
    },
    {
      id: 'guidelines' as const,
      label: 'Guidelines',
      value: guidelines.length,
      icon: Globe,
      tileModifier: 'home-bento-tile--guidelines',
      iconClass:
        'bg-indigo-500/12 text-indigo-600 ring-indigo-500/20 dark:bg-indigo-400/16 dark:text-indigo-300 dark:ring-indigo-400/25',
      action: () => onNavigateToTab('guidelines'),
    },
  ];

  const renderPinnedItem = (p: Protocol, variant: 'list' | 'card') => {
    const dept = p.departmentId ? deptById.get(p.departmentId) : undefined;
    const specId = p.specialtyId || p.categoryId;
    const spec = specId ? specById.get(specId) : undefined;

    return (
      <PinnedProtocolItem
        key={`${variant}-${p.id}`}
        protocol={p}
        dept={dept}
        spec={spec}
        isFav={favoritesSet.has(p.id)}
        accentSoftBg={accent.softBg}
        accentText={accent.text}
        variant={variant}
        onSelect={onSelectProtocol}
        onToggleFavorite={onToggleFavorite}
      />
    );
  };

  return (
    <div className="min-h-full bg-transparent relative overflow-x-clip">
      <div className="relative z-10 page-shell space-y-7 sm:space-y-8">
        <PWAInstallButton variant="banner" accentColor={settings.accentColor} />

        {/* 1. Editorial Hero Greeting + Sculpted Spotlight Search */}
        <header className="space-y-5">
          <div className="home-stagger flex items-end justify-between gap-4 px-0.5">
            <div className="space-y-1.5 min-w-0">
              <p className="text-[12.5px] font-medium text-[var(--text-tertiary)] tracking-[-0.005em]">
                {todayLabel}
              </p>
              <h1 className="font-display text-[var(--text-primary)] text-[clamp(1.85rem,3.6vw,2.45rem)] font-extrabold tracking-[-0.04em] leading-[1.04]">
                {greeting}
                <span className={accent.text} aria-hidden="true">
                  .
                </span>
              </h1>
            </div>

            {onNewProtocol && (
              <button
                type="button"
                onClick={onNewProtocol}
                className={`hidden sm:inline-flex items-center gap-1.5 px-4 h-[40px] rounded-full ${accent.button} text-[13px] font-semibold active:scale-95 transition-all duration-100 cursor-pointer shrink-0 whitespace-nowrap`}
              >
                <Plus className="w-4 h-4 stroke-[2.3]" />
                <span>New Protocol</span>
              </button>
            )}
          </div>

          <div className="home-stagger [animation-delay:35ms]">
            <HomeLivingSpotlight
              query={spotlightQuery}
              onQueryChange={setSpotlightQuery}
              protocols={protocols}
              drugs={drugs}
              guidelines={guidelines}
              departments={departments}
              specialties={specialties}
              settings={settings}
              onSelectProtocol={onSelectProtocol}
              onSelectDrug={onSelectDrug}
              onOpenPdfGuideline={onOpenPdfGuideline}
              onOpenCommandPalette={onOpenCommandPalette}
              onCopySuccess={onCopySuccess}
            />
          </div>
        </header>

        {!isSpotlightActive && (
          <>
            {/* 2. Sculpted 3-Column Library Bento */}
            <section
              aria-label="Library overview"
              className="home-stagger [animation-delay:75ms]"
            >
              {/* Mobile: Airy Unified 3-Column Bento Bar */}
              <div className="sm:hidden home-glass-card rounded-[20px] grid grid-cols-3 divide-x divide-[var(--separator)] overflow-hidden">
                {libraryTiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        tile.action();
                      }}
                      className="flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 text-center hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer min-h-[88px]"
                    >
                      <span
                        className={`w-7 h-7 rounded-[9px] ring-1 ring-inset ${tile.iconClass} flex items-center justify-center shrink-0`}
                      >
                        <Icon className="w-[15px] h-[15px] stroke-[2]" />
                      </span>
                      <span className="font-display text-[20px] font-extrabold tracking-[-0.035em] text-[var(--text-primary)] tabular-nums leading-none mt-0.5">
                        {tile.value}
                      </span>
                      <span className="text-[11.5px] font-medium text-[var(--text-secondary)] truncate max-w-full leading-none">
                        {tile.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Tablet & Desktop: Sculpted Domain-Tinted Bento Tiles */}
              <div className="hidden sm:grid sm:grid-cols-3 gap-4">
                {libraryTiles.map((tile) => {
                  const Icon = tile.icon;
                  return (
                    <button
                      key={tile.id}
                      type="button"
                      onClick={tile.action}
                      className={`home-bento-tile ${tile.tileModifier} p-5 text-left flex flex-col justify-between gap-5 cursor-pointer group active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-10 h-10 rounded-[12px] ring-1 ring-inset ${tile.iconClass} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.06]`}
                        >
                          <Icon className="w-[18px] h-[18px] stroke-[1.9]" />
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-[var(--text-tertiary)] opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--text-primary)] transition-all shrink-0" />
                      </div>

                      <div className="flex items-baseline justify-between gap-2 min-w-0">
                        <span className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate tracking-[-0.015em]">
                          {tile.label}
                        </span>
                        <span className="font-display text-[30px] font-extrabold tracking-[-0.045em] text-[var(--text-primary)] tabular-nums leading-none shrink-0">
                          {tile.value}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Pinned Protocols */}
            <section
              aria-label="Pinned Protocols"
              className="home-stagger [animation-delay:120ms] space-y-3"
            >
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2 tracking-[-0.01em]">
                  <span className="w-5 h-5 rounded-[6px] bg-amber-500/14 text-amber-500 flex items-center justify-center">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  </span>
                  <span>Pinned Protocols</span>
                  {bookmarkedProtocols.length > 0 && (
                    <span className="text-[12px] font-medium text-[var(--text-tertiary)] tabular-nums">
                      · {bookmarkedProtocols.length}
                    </span>
                  )}
                </h2>
                {protocols.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigateToTab('search')}
                    className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <span>All protocols</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {bookmarkedProtocols.length > 0 ? (
                <>
                  {/* Mobile: Unified Hairline List */}
                  <div className="md:hidden home-glass-card rounded-[20px] divide-y divide-[var(--separator)] overflow-hidden">
                    {bookmarkedProtocols.map((p) => renderPinnedItem(p, 'list'))}
                  </div>

                  {/* Tablet & Desktop: Balanced 2-Column Card Grid */}
                  <div
                    className={`hidden md:grid gap-3 ${
                      bookmarkedProtocols.length > 1
                        ? 'md:grid-cols-2'
                        : 'md:grid-cols-1'
                    }`}
                  >
                    {bookmarkedProtocols.map((p) => renderPinnedItem(p, 'card'))}
                  </div>
                </>
              ) : (
                <div className="home-glass-card empty-state-card rounded-[20px] px-5 py-6 sm:px-6 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span className="w-11 h-11 rounded-[14px] bg-amber-500/12 text-amber-500 ring-1 ring-inset ring-amber-500/20 flex items-center justify-center shrink-0">
                      <Star className="w-5 h-5 fill-amber-400/25" />
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-display text-[15px] font-semibold text-[var(--text-primary)] leading-snug">
                        No pinned protocols yet
                      </p>
                      <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                        Star any protocol while reading for instant one-tap access here.
                      </p>
                    </div>
                  </div>
                  {protocols.length === 0 && onNewProtocol ? (
                    <button
                      type="button"
                      onClick={onNewProtocol}
                      className={`inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-full ${accent.button} text-[13px] font-semibold active:scale-95 transition-all duration-100 cursor-pointer whitespace-nowrap shrink-0`}
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.2]" />
                      <span>New Protocol</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigateToTab('search')}
                      className="inline-flex items-center justify-center gap-1 px-4 h-9 rounded-full border border-[var(--separator-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-secondary)] active:scale-95 text-[12.5px] font-semibold text-[var(--text-primary)] transition-all duration-100 cursor-pointer whitespace-nowrap shrink-0 shadow-[var(--shadow-xs)]"
                    >
                      <span>Browse Protocols</span>
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                    </button>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
