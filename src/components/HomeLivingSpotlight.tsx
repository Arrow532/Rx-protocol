import React, { useMemo, useState, useRef, useEffect, useDeferredValue } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search,
  X,
  FileText,
  Pill,
  Globe,
  Copy,
  Check,
  ChevronRight,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import {
  Protocol,
  Department,
  Specialty,
  Drug,
  Guideline,
  AppSettings,
} from '../types';
import { ACCENT_COLOR_CLASSES, getDepartmentIcon } from '../utils/theme';
import { masterSearch } from '../services/search';
import {
  formatDrugHeaderLine,
  formatDrugDosageLine,
  formatDrugPlainText,
} from '../utils/drugFormat';
import { isPdfGuideline, formatFileSize } from '../utils/guidelinePdf';
import { recordRecentSearch } from '../services/storage';
import { HighlightMatch } from './HighlightMatch';
import { triggerHaptic } from '../utils/haptics';
import { useSpecularSpotlight } from '../hooks/useSpecularSpotlight';
import { useBackHandler } from '../contexts/BackNavigationContext';
import { SPRING_SHEET } from '../utils/springs';
import { openExternalUrlAndroidSafe } from '../utils/androidRuntime';

interface HomeLivingSpotlightProps {
  query: string;
  onQueryChange: (next: string) => void;
  protocols: Protocol[];
  drugs: Drug[];
  guidelines: Guideline[];
  departments: Department[];
  specialties: Specialty[];
  settings: AppSettings;
  onSelectProtocol: (protocol: Protocol) => void;
  onSelectDrug?: (drug: Drug) => void;
  onOpenPdfGuideline?: (guideline: Guideline) => void;
  onOpenCommandPalette?: () => void;
  onCopySuccess?: (msg: string) => void;
}

interface SpotlightAction {
  key: string;
  execute: () => void;
}

export const HomeLivingSpotlight: React.FC<HomeLivingSpotlightProps> = ({
  query,
  onQueryChange,
  protocols,
  drugs,
  guidelines,
  departments,
  specialties,
  settings,
  onSelectProtocol,
  onSelectDrug,
  onOpenPdfGuideline,
  onOpenCommandPalette,
  onCopySuccess,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const spotlight = useSpecularSpotlight();
  const [activeIndex, setActiveIndex] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const trimmed = query.trim();
  const deferredTrimmed = useDeferredValue(trimmed);
  const isActive = trimmed.length > 0;

  useBackHandler(
    isActive,
    () => {
      onQueryChange('');
      inputRef.current?.blur();
    },
    65
  );

  const searchResults = useMemo(() => {
    if (!deferredTrimmed) {
      return { protocols: [], drugs: [], guidelines: [] };
    }
    const res = masterSearch(
      deferredTrimmed,
      protocols,
      drugs,
      departments,
      specialties,
      guidelines
    );
    return {
      protocols: res.protocols.slice(0, 5),
      drugs: (res.drugs || []).slice(0, 4),
      guidelines: (res.guidelines || []).slice(0, 3),
    };
  }, [deferredTrimmed, protocols, drugs, departments, specialties, guidelines]);

  const handleCopyText = (id: string, text: string, toastMsg: string) => {
    triggerHaptic('light');
    try {
      navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 1600);
    onCopySuccess?.(toastMsg);
  };

  // Flat list of keyboard-selectable items
  const flatActions = useMemo<SpotlightAction[]>(() => {
    const items: SpotlightAction[] = [];

    searchResults.drugs.forEach(({ drug }) => {
      items.push({
        key: `drug-${drug.id}`,
        execute: () => {
          recordRecentSearch(trimmed);
          onQueryChange('');
          onSelectDrug?.(drug);
        },
      });
    });

    searchResults.protocols.forEach(({ protocol }) => {
      items.push({
        key: `prot-${protocol.id}`,
        execute: () => {
          recordRecentSearch(trimmed);
          onQueryChange('');
          onSelectProtocol(protocol);
        },
      });
    });

    searchResults.guidelines.forEach(({ guideline }) => {
      items.push({
        key: `guide-${guideline.id}`,
        execute: () => {
          recordRecentSearch(trimmed);
          onQueryChange('');
          if (isPdfGuideline(guideline)) {
            onOpenPdfGuideline?.(guideline);
          } else {
            const anchor = document.getElementById(`spotlight-guide-link-${guideline.id}`);
            if (anchor instanceof HTMLAnchorElement) {
              anchor.click();
            }
          }
        },
      });
    });

    return items;
  }, [
    searchResults,
    trimmed,
    onQueryChange,
    onSelectDrug,
    onSelectProtocol,
    onOpenPdfGuideline,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [trimmed]);

  const activeKey = flatActions[activeIndex]?.key;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (query) {
        e.preventDefault();
        onQueryChange('');
      } else {
        inputRef.current?.blur();
      }
      return;
    }

    if (!isActive || flatActions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatActions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatActions.length) % flatActions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      flatActions[activeIndex]?.execute();
    }
  };

  const hasAnyResults =
    searchResults.drugs.length > 0 ||
    searchResults.protocols.length > 0 ||
    searchResults.guidelines.length > 0;

  return (
    <div className="space-y-2.5">
      {/* Live In-Place Sculpted Specular Search Capsule */}
      <div
        {...spotlight}
        className={`specular-card home-spotlight-bar relative flex items-center gap-3.5 pl-3.5 pr-3 h-[54px] sm:h-[58px] rounded-[18px] sm:rounded-[20px] ${
          isActive
            ? `${accent.border} ring-2 ${accent.ring}`
            : 'focus-within:border-[var(--separator-strong)] focus-within:ring-2 focus-within:ring-[var(--separator-strong)]/35'
        }`}
      >
        <span
          aria-hidden="true"
          className={`relative z-10 w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
            isActive
              ? `${accent.softBg} ${accent.text}`
              : 'bg-[var(--bg-secondary)]/80 text-[var(--text-tertiary)]'
          }`}
        >
          <Search className="w-[16px] h-[16px] stroke-[2]" />
        </span>

        <input
          ref={inputRef}
          id="home-living-spotlight-input"
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search protocols, drugs, or guidelines..."
          aria-label="Instant search protocols, drugs, and guidelines"
          autoComplete="off"
          spellCheck={false}
          className="relative z-10 flex-1 min-w-0 h-full bg-transparent text-[16px] sm:text-[15px] font-medium text-[var(--text-primary)] placeholder:font-normal placeholder:text-[var(--text-tertiary)] focus:outline-none"
        />

        {isActive ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              onQueryChange('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="relative z-10 w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] active:scale-90 flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-all duration-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Open full Command Palette (⌘K)"
              aria-label="Open Command Palette"
              className="relative z-10 hidden sm:inline-flex items-center px-2.5 h-7 rounded-[9px] bg-[var(--bg-secondary)]/85 hover:bg-[var(--bg-tertiary)] active:scale-95 border border-[var(--separator)] font-mono text-[11px] font-semibold text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-all duration-100 cursor-pointer shrink-0"
            >
              ⌘K
            </button>
          )
        )}
      </div>

      {/* Zero-Click In-Place Living Results Canvas */}
      <AnimatePresence>
        {isActive && (
          <motion.div
            key="spotlight-results"
            role="region"
            aria-label="Instant Spotlight Results"
            initial={{ opacity: 0, y: 8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.99 }}
            transition={SPRING_SHEET}
            className="home-glass-card overflow-hidden divide-y divide-[var(--separator)]"
          >
          {/* Drugs (Zero-Click Primary Dose + 1-Tap Copy) */}
          {searchResults.drugs.length > 0 && (
            <section aria-label="Matching Drugs" className="divide-y divide-[var(--separator)]">
              <div className="px-4 py-2 bg-[var(--bg-secondary)]/45 flex items-center justify-between">
                <span className="apple-section-label">Drugs</span>
                <span className="text-[11.5px] text-[var(--text-tertiary)] tabular-nums">
                  1-tap dose copy
                </span>
              </div>
              {searchResults.drugs.map(({ drug }) => {
                const primaryForm = drug.formulations[0];
                const headerLine = primaryForm
                  ? formatDrugHeaderLine(drug.name, primaryForm)
                  : drug.name;
                const dosageLine = primaryForm ? formatDrugDosageLine(primaryForm) : '';
                const firstBrand = drug.brandPrices?.find((bp) => bp.brandName || bp.price);
                const copyKey = `drug-copy-${drug.id}`;
                const isCopied = copiedId === copyKey;
                const isHighlighted = activeKey === `drug-${drug.id}`;

                return (
                  <div
                    key={drug.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      recordRecentSearch(trimmed);
                      onQueryChange('');
                      onSelectDrug?.(drug);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        recordRecentSearch(trimmed);
                        onQueryChange('');
                        onSelectDrug?.(drug);
                      }
                    }}
                    className={`px-4 py-3 flex items-center justify-between gap-3 cursor-pointer transition-colors active:bg-[var(--bg-secondary)]/80 ${
                      isHighlighted
                        ? `${accent.softBg}`
                        : 'hover:bg-[var(--bg-secondary)]/55'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="w-10 h-10 rounded-[12px] bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/16 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5">
                        <Pill className="w-4 h-4 stroke-[1.9]" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline gap-2 min-w-0">
                          <span className="font-display text-[14.5px] font-semibold text-[var(--text-primary)] truncate">
                            <HighlightMatch text={drug.name} query={deferredTrimmed} />
                          </span>
                          {drug.therapeuticClass && (
                            <span className="text-[12px] text-[var(--text-tertiary)] truncate hidden sm:inline">
                              · {drug.therapeuticClass}
                            </span>
                          )}
                        </div>
                        {primaryForm && (
                          <p className="font-mono text-[12px] text-[var(--text-secondary)] truncate">
                            {headerLine}
                            {dosageLine ? ` — ${dosageLine}` : ''}
                          </p>
                        )}
                        {firstBrand && (
                          <p className="text-[11.5px] text-[var(--text-tertiary)] truncate tabular-nums">
                            {[firstBrand.brandName, firstBrand.price].filter(Boolean).join(' · ')}
                            {drug.formulations.length > 1
                              ? ` · +${drug.formulations.length - 1} more forms`
                              : ''}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {primaryForm && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCopyText(
                              copyKey,
                              formatDrugPlainText(drug.name, primaryForm),
                              `Copied ${headerLine}`
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[12px] font-semibold transition-all duration-100 active:scale-95 cursor-pointer whitespace-nowrap border ${
                            isCopied
                              ? 'bg-emerald-500/14 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[var(--bg-surface)] border-[var(--separator)] text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] shadow-[var(--shadow-xs)]'
                          }`}
                          aria-label={`Copy ${headerLine}`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      )}
                      <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] hidden sm:block" />
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* 3. Matching Protocols */}
          {searchResults.protocols.length > 0 && (
            <section aria-label="Matching Protocols" className="divide-y divide-[var(--separator)]">
              <div className="px-4 py-2 bg-[var(--bg-secondary)]/45 flex items-center justify-between">
                <span className="apple-section-label">Protocols</span>
                <span className="text-[11.5px] text-[var(--text-tertiary)] tabular-nums">
                  {searchResults.protocols.length} shown
                </span>
              </div>
              {searchResults.protocols.map(({ protocol, snippet }) => {
                const dept = departments.find((d) => d.id === protocol.departmentId);
                const specId = protocol.specialtyId || protocol.categoryId;
                const spec = specialties.find((s) => s.id === specId);
                const DeptIcon = getDepartmentIcon(dept?.icon);
                const isHighlighted = activeKey === `prot-${protocol.id}`;

                return (
                  <button
                    key={protocol.id}
                    type="button"
                    onClick={() => {
                      recordRecentSearch(trimmed);
                      onQueryChange('');
                      onSelectProtocol(protocol);
                    }}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors active:bg-[var(--bg-secondary)]/80 cursor-pointer ${
                      isHighlighted
                        ? `${accent.softBg}`
                        : 'hover:bg-[var(--bg-secondary)]/55'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span
                        className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] flex items-center justify-center shrink-0 mt-0.5`}
                      >
                        <DeptIcon className="w-[18px] h-[18px] stroke-[1.9]" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="block font-display text-[14.5px] font-semibold text-[var(--text-primary)] truncate">
                          <HighlightMatch text={protocol.title} query={deferredTrimmed} />
                        </span>
                        {snippet && snippet !== protocol.title && (
                          <span className="block text-[12.5px] text-[var(--text-secondary)] line-clamp-1">
                            <HighlightMatch text={snippet} query={deferredTrimmed} />
                          </span>
                        )}
                        <span className="block text-[12px] text-[var(--text-tertiary)] truncate">
                          {dept ? dept.name : 'General'}
                          {spec ? ` / ${spec.name}` : ''}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                  </button>
                );
              })}
            </section>
          )}

          {/* 4. Matching Clinical Guidelines */}
          {searchResults.guidelines.length > 0 && (
            <section aria-label="Matching Guidelines" className="divide-y divide-[var(--separator)]">
              <div className="px-4 py-2 bg-[var(--bg-secondary)]/45">
                <span className="apple-section-label">Guidelines</span>
              </div>
              {searchResults.guidelines.map(({ guideline }) => {
                const isPdf = isPdfGuideline(guideline);
                const isHighlighted = activeKey === `guide-${guideline.id}`;
                const rowClass = `w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  isHighlighted
                    ? `${accent.softBg}`
                    : 'hover:bg-[var(--bg-secondary)]/55'
                }`;
                const rowContent = (
                  <>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-10 h-10 rounded-[12px] bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/20 flex items-center justify-center shrink-0">
                        {isPdf ? (
                          <BookOpen className="w-4 h-4 stroke-[1.9]" />
                        ) : (
                          <Globe className="w-4 h-4 stroke-[1.9]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block font-display text-[14px] font-semibold text-[var(--text-primary)] truncate">
                          <HighlightMatch text={guideline.name} query={deferredTrimmed} />
                        </span>
                        <span className="block text-[12px] text-[var(--text-tertiary)] truncate tabular-nums">
                          {guideline.category === 'national'
                            ? 'National'
                            : guideline.category === 'local'
                            ? 'Local'
                            : 'International'}
                          <span aria-hidden="true" className="mx-1.5">
                            ·
                          </span>
                          {isPdf
                            ? `Offline PDF${
                                guideline.pdfFileSize
                                  ? ` · ${formatFileSize(guideline.pdfFileSize)}`
                                  : ''
                              }`
                            : 'Web Reference'}
                        </span>
                      </div>
                    </div>
                    {isPdf ? (
                      <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                    ) : (
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
                    )}
                  </>
                );

                if (isPdf) {
                  return (
                    <button
                      key={guideline.id}
                      type="button"
                      onClick={() => {
                        recordRecentSearch(trimmed);
                        onQueryChange('');
                        onOpenPdfGuideline?.(guideline);
                      }}
                      className={`${rowClass} active:bg-[var(--bg-secondary)]/80`}
                    >
                      {rowContent}
                    </button>
                  );
                }

                return (
                  <a
                    key={guideline.id}
                    id={`spotlight-guide-link-${guideline.id}`}
                    href={guideline.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      recordRecentSearch(trimmed);
                      onQueryChange('');
                      if (
                        guideline.url &&
                        openExternalUrlAndroidSafe(guideline.url, { skipFallbackAnchor: true })
                      ) {
                        e.preventDefault();
                      }
                    }}
                    className={`${rowClass} active:bg-[var(--bg-secondary)]/80`}
                  >
                    {rowContent}
                  </a>
                );
              })}
            </section>
          )}

          {/* Empty State */}
          {!hasAnyResults && (
            <div className="py-10 px-6 text-center space-y-3">
              <div className={`w-10 h-10 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center mx-auto`}>
                <FileText className="w-4 h-4" />
              </div>
              <div className="space-y-1 max-w-sm mx-auto">
                <p className="font-display text-[14.5px] font-semibold text-[var(--text-primary)]">
                  No direct matches for &ldquo;{trimmed}&rdquo;
                </p>
                <p className="text-[12.5px] text-[var(--text-secondary)]">
                  Try searching by protocol title, department, drug name, or clinical guideline.
                </p>
              </div>
            </div>
          )}

          {/* Subtle Living Footer Bar */}
          <div className="px-4 py-2.5 bg-[var(--bg-secondary)]/35 flex items-center justify-between gap-2 text-[12px] text-[var(--text-tertiary)]">
            <span className="hidden sm:inline">
              ↑↓ navigate · Enter select · Esc clear
            </span>
            <span className="sm:hidden truncate">
              Tap a drug, protocol, or guideline to open
            </span>
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className={`font-semibold ${accent.text} hover:underline active:scale-95 transition-transform cursor-pointer whitespace-nowrap shrink-0`}
              >
                All results<span className="hidden sm:inline"> (⌘K)</span>
              </button>
            )}
          </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
