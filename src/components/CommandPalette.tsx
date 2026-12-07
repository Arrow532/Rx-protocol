import React, { useState, useEffect, useRef, useMemo, useDeferredValue } from 'react';
import {
  Search,
  FileText,
  Folder,
  ChevronRight,
  X,
  Pill,
  Layers,
  Globe,
  Flag,
  MapPin,
  ExternalLink,
  History,
} from 'lucide-react';
import {
  Protocol,
  Department,
  Specialty,
  Drug,
  Guideline,
  ActiveTab,
  AccentColor,
} from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { masterSearch } from '../services/search';
import {
  loadRecentSearches,
  recordRecentSearch,
  clearRecentSearches,
} from '../services/storage';
import { isPdfGuideline, formatFileSize } from '../utils/guidelinePdf';
import { useSpatialDepth } from '../utils/spatialDepth';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { openExternalUrlAndroidSafe } from '../utils/androidRuntime';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  protocols: Protocol[];
  drugs?: Drug[];
  guidelines?: Guideline[];
  departments: Department[];
  specialties: Specialty[];
  accentColor?: AccentColor;
  onSelectProtocol: (protocol: Protocol) => void;
  onSelectDepartment: (deptId: string) => void;
  onSelectSpecialty?: (specId: string) => void;
  onSelectDrug?: (drug: Drug) => void;
  onOpenPdfGuideline?: (guideline: Guideline) => void;
  onNavigateToTab: (tab: ActiveTab) => void;
}

type PaletteScope = 'all' | 'protocols' | 'drugs' | 'guidelines' | 'sections';

interface PaletteActionItem {
  key: string;
  execute: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  protocols,
  drugs = [],
  guidelines = [],
  departments,
  specialties,
  accentColor = 'blue',
  onSelectProtocol,
  onSelectDepartment,
  onSelectSpecialty,
  onSelectDrug,
  onOpenPdfGuideline,
  onNavigateToTab,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[accentColor] ||
    ACCENT_COLOR_CLASSES.blue;

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [scope, setScope] = useState<PaletteScope>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(loadRecentSearches);
  const inputRef = useRef<HTMLInputElement>(null);

  useSpatialDepth(isOpen);
  const viewport = useVisualViewport(isOpen);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setScope('all');
      setActiveIndex(0);
      setRecentSearches(loadRecentSearches());
      setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
    }
  }, [isOpen]);

  const q = query.trim() ? deferredQuery.trim() : '';

  const searchResults = useMemo(() => {
    if (!q) {
      return {
        protocols: protocols.slice(0, 5).map((p) => ({
          protocol: p,
          score: 1,
          matchReasons: [] as string[],
          snippet: undefined,
        })),
        drugs: drugs.slice(0, 3).map((d) => ({
          drug: d,
          score: 1,
          matchReasons: [] as string[],
          snippet: undefined,
        })),
        guidelines: guidelines.slice(0, 2).map((g) => ({
          guideline: g,
          score: 1,
          matchReasons: [] as string[],
        })),
        departments: [],
        specialties: [],
      };
    }

    const res = masterSearch(q, protocols, drugs, departments, specialties, guidelines);
    return {
      protocols: res.protocols.slice(0, 8),
      drugs: (res.drugs || []).slice(0, 6),
      guidelines: (res.guidelines || []).slice(0, 5),
      departments: res.departments.slice(0, 4),
      specialties: res.specialties.slice(0, 4),
    };
  }, [q, protocols, drugs, departments, specialties, guidelines]);

  const showDrugs = (scope === 'all' || scope === 'drugs') && searchResults.drugs.length > 0;
  const showProtocols = (scope === 'all' || scope === 'protocols') && searchResults.protocols.length > 0;
  const showGuidelines = (scope === 'all' || scope === 'guidelines') && searchResults.guidelines.length > 0;
  const showDepartments = (scope === 'all' || scope === 'sections') && searchResults.departments.length > 0;
  const showSpecialties = (scope === 'all' || scope === 'sections') && searchResults.specialties.length > 0;

  const flatItems = useMemo<PaletteActionItem[]>(() => {
    const items: PaletteActionItem[] = [];
    const saveQuery = () => {
      if (q.length >= 2) recordRecentSearch(q);
    };

    if (showDrugs) {
      searchResults.drugs.forEach(({ drug }) => {
        items.push({
          key: `drug-${drug.id}`,
          execute: () => {
            saveQuery();
            if (onSelectDrug) onSelectDrug(drug);
            else onNavigateToTab('drugs');
            onClose();
          },
        });
      });
    }

    if (showProtocols) {
      searchResults.protocols.forEach(({ protocol }) => {
        items.push({
          key: `prot-${protocol.id}`,
          execute: () => {
            saveQuery();
            onSelectProtocol(protocol);
            onClose();
          },
        });
      });
    }

    if (showGuidelines) {
      searchResults.guidelines.forEach(({ guideline }) => {
        items.push({
          key: `gl-${guideline.id}`,
          execute: () => {
            saveQuery();
            if (isPdfGuideline(guideline) && onOpenPdfGuideline) {
              onOpenPdfGuideline(guideline);
            } else if (guideline.url) {
              const link = document.getElementById(
                `cmd-guide-link-${guideline.id}`
              ) as HTMLAnchorElement | null;
              if (link) {
                link.click();
              } else {
                const tempLink = document.createElement('a');
                tempLink.href = guideline.url;
                tempLink.target = '_blank';
                tempLink.rel = 'noopener noreferrer';
                document.body.appendChild(tempLink);
                tempLink.click();
                tempLink.remove();
              }
            }
            onClose();
          },
        });
      });
    }

    if (showDepartments) {
      searchResults.departments.forEach(({ department }) => {
        items.push({
          key: `dept-${department.id}`,
          execute: () => {
            saveQuery();
            onSelectDepartment(department.id);
            onClose();
          },
        });
      });
    }

    if (showSpecialties) {
      searchResults.specialties.forEach(({ specialty, department }) => {
        items.push({
          key: `spec-${specialty.id}`,
          execute: () => {
            saveQuery();
            if (onSelectSpecialty) onSelectSpecialty(specialty.id);
            else if (department) onSelectDepartment(department.id);
            onClose();
          },
        });
      });
    }

    return items;
  }, [
    q,
    showDrugs,
    showProtocols,
    showGuidelines,
    showDepartments,
    showSpecialties,
    searchResults,
    onSelectDrug,
    onOpenPdfGuideline,
    onNavigateToTab,
    onSelectProtocol,
    onSelectDepartment,
    onSelectSpecialty,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [q, scope]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        if (flatItems.length > 0) {
          e.preventDefault();
          setActiveIndex((prev) => (prev + 1) % flatItems.length);
        }
      } else if (e.key === 'ArrowUp') {
        if (flatItems.length > 0) {
          e.preventDefault();
          setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
        }
      } else if (e.key === 'Enter' && flatItems.length > 0) {
        const current = flatItems[activeIndex];
        if (current) {
          e.preventDefault();
          current.execute();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, flatItems, activeIndex]);

  if (!isOpen) return null;

  const totalCount =
    searchResults.protocols.length +
    searchResults.drugs.length +
    searchResults.guidelines.length +
    searchResults.departments.length +
    searchResults.specialties.length;

  const sectionsCount = searchResults.departments.length + searchResults.specialties.length;

  const hasAnyResults =
    showDrugs ||
    showProtocols ||
    showGuidelines ||
    showDepartments ||
    showSpecialties;

  const keyIndexMap = new Map<string, number>();
  flatItems.forEach((item, idx) => keyIndexMap.set(item.key, idx));

  const scopeBtnClass = (active: boolean) =>
    `relative px-2.5 h-[28px] rounded-[8px] text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer tabular-nums transition-all duration-100 active:scale-95 ${
      active
        ? 'segmented-thumb text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-50 flex items-stretch sm:items-start justify-center sm:pt-20 sm:px-4 glass-backdrop max-sm:!bg-[var(--bg-canvas)]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Master Spotlight Search"
        className="w-full sm:max-w-xl glass-layer-modal max-sm:!bg-[var(--bg-canvas)] max-sm:!shadow-none rounded-none sm:rounded-[22px] border-0 sm:border overflow-hidden flex flex-col h-full sm:h-auto sm:max-h-[82vh] safe-area-inset-top safe-area-inset-bottom apple-enter sm:apple-modal-enter"
      >
        {/* Spotlight / Native Mobile Search Input Row */}
        <div className="flex items-center gap-2 px-3.5 sm:px-4 py-2.5 sm:py-3 border-b border-[var(--separator)] shrink-0">
          <div className="flex-1 flex items-center gap-2.5 px-3 sm:px-0 h-11 sm:h-9 rounded-[14px] sm:rounded-none bg-[var(--bg-secondary)] sm:bg-transparent">
            <Search className="w-[18px] h-[18px] text-[var(--text-tertiary)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim()) setScope('all');
              }}
              placeholder="Search protocols, drugs, or guidelines..."
              className="w-full text-[16px] sm:text-[15px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] bg-transparent focus:outline-none h-full"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setScope('all');
                  inputRef.current?.focus();
                }}
                className="w-7 h-7 flex items-center justify-center rounded-full bg-[var(--bg-tertiary)] sm:bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-transform duration-100 active:scale-90 cursor-pointer shrink-0"
                aria-label="Clear query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`sm:hidden px-2 h-11 flex items-center justify-center text-[15px] font-semibold ${accent.text} transition-transform duration-100 active:scale-[0.97] cursor-pointer shrink-0`}
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={onClose}
            className="hidden sm:flex w-8 h-8 items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer shrink-0 transition-all duration-100 active:scale-90"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Scope Filter Bar when searching */}
        {q && totalCount > 0 && (
          <div className="px-3.5 py-2 border-b border-[var(--separator)]">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-[12px] segmented-track">
              {(
                [
                  { id: 'all' as PaletteScope, label: `All (${totalCount})`, show: true },
                  {
                    id: 'protocols' as PaletteScope,
                    label: `Protocols (${searchResults.protocols.length})`,
                    show: searchResults.protocols.length > 0,
                  },
                  {
                    id: 'drugs' as PaletteScope,
                    label: `Drugs (${searchResults.drugs.length})`,
                    show: searchResults.drugs.length > 0,
                  },
                  {
                    id: 'guidelines' as PaletteScope,
                    label: `Guidelines (${searchResults.guidelines.length})`,
                    show: searchResults.guidelines.length > 0,
                  },
                  {
                    id: 'sections' as PaletteScope,
                    label: `Sections (${sectionsCount})`,
                    show: sectionsCount > 0,
                  },
                ] as const
              )
                .filter((tab) => tab.show)
                .map((tab) => {
                  const isScopeActive = scope === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      className={scopeBtnClass(isScopeActive)}
                    >
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Recent Searches Strip when idle */}
        {!q && recentSearches.length > 0 && (
          <div className="px-4 py-2 border-b border-[var(--separator)] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[11.5px] font-medium text-[var(--text-tertiary)] flex items-center gap-1 shrink-0">
              <History className="w-3 h-3" />
              <span>Recent</span>
            </span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setQuery(term)}
                className="px-2.5 h-7 rounded-full filter-chip text-[12px] font-medium text-[var(--text-primary)] transition-transform duration-100 active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
              >
                {term}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setRecentSearches(clearRecentSearches())}
              className="text-[11.5px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)] px-2 h-7 shrink-0 transition-transform duration-100 active:scale-[0.97] cursor-pointer ml-auto"
            >
              Clear
            </button>
          </div>
        )}

        {/* Results List */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-4">
          {!hasAnyResults ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[13.5px] text-[var(--text-secondary)]">
                No matching protocols, drugs, or guidelines found for &ldquo;{query}&rdquo;.
              </p>
            </div>
          ) : (
            <>

              {/* Drugs Section */}
              {showDrugs && (
                <div className="space-y-1.5">
                  <span className="apple-section-label px-1 block">
                    {q ? `Drugs (${searchResults.drugs.length})` : 'Saved Drugs'}
                  </span>
                  <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                    {searchResults.drugs.map(({ drug, matchReasons, snippet }) => {
                      const idx = keyIndexMap.get(`drug-${drug.id}`);
                      const isSelected = idx === activeIndex;
                      return (
                        <button
                          key={drug.id}
                          type="button"
                          onMouseEnter={() => {
                            if (idx !== undefined) setActiveIndex(idx);
                          }}
                          onClick={() => {
                            if (q.length >= 2) recordRecentSearch(q);
                            if (onSelectDrug) {
                              onSelectDrug(drug);
                            } else {
                              onNavigateToTab('drugs');
                            }
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                            isSelected
                              ? 'bg-[var(--bg-secondary)]'
                              : 'hover:bg-[var(--bg-secondary)]/55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-emerald-500/12 text-emerald-600 dark:bg-emerald-400/16 dark:text-emerald-300 flex items-center justify-center shrink-0">
                              <Pill className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                {drug.name}
                              </span>
                              <span className="text-[12px] text-[var(--text-secondary)] block truncate">
                                {snippet || drug.therapeuticClass || matchReasons[0] || 'Drug Database'}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Protocols Section */}
              {showProtocols && (
                <div className="space-y-1.5">
                  <span className="apple-section-label px-1 block">
                    {q ? `Protocols (${searchResults.protocols.length})` : 'Protocols'}
                  </span>
                  <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                    {searchResults.protocols.map(({ protocol, matchReasons, snippet }) => {
                      const dept = departments.find((d) => d.id === protocol.departmentId);
                      const idx = keyIndexMap.get(`prot-${protocol.id}`);
                      const isSelected = idx === activeIndex;
                      return (
                        <button
                          key={protocol.id}
                          type="button"
                          onMouseEnter={() => {
                            if (idx !== undefined) setActiveIndex(idx);
                          }}
                          onClick={() => {
                            if (q.length >= 2) recordRecentSearch(q);
                            onSelectProtocol(protocol);
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                            isSelected
                              ? 'bg-[var(--bg-secondary)]'
                              : 'hover:bg-[var(--bg-secondary)]/55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-[#007AFF]/12 text-[#006EE6] dark:bg-[#38BDF8]/16 dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                {protocol.title}
                              </span>
                              <span className="text-[12px] text-[var(--text-secondary)] block truncate">
                                {[dept ? dept.name : 'General Protocol', matchReasons[0], snippet]
                                  .filter(Boolean)
                                  .slice(0, 2)
                                  .join(' · ')}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Guidelines Section */}
              {showGuidelines && (
                <div className="space-y-1.5">
                  <span className="apple-section-label px-1 block">
                    {q ? `Guidelines (${searchResults.guidelines.length})` : 'Saved Guidelines'}
                  </span>
                  <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                    {searchResults.guidelines.map(({ guideline }) => {
                      const idx = keyIndexMap.get(`gl-${guideline.id}`);
                      const isSelected = idx === activeIndex;
                      const isPdf = isPdfGuideline(guideline);

                      if (isPdf) {
                        return (
                          <button
                            key={guideline.id}
                            type="button"
                            onMouseEnter={() => {
                              if (idx !== undefined) setActiveIndex(idx);
                            }}
                            onClick={() => {
                              if (q.length >= 2) recordRecentSearch(q);
                              if (onOpenPdfGuideline) {
                                onOpenPdfGuideline(guideline);
                              } else {
                                onNavigateToTab('guidelines');
                              }
                              onClose();
                            }}
                            className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                              isSelected
                                ? 'bg-[var(--bg-secondary)]'
                                : 'hover:bg-[var(--bg-secondary)]/55'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-full bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300 flex items-center justify-center shrink-0">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                  {guideline.name}
                                </span>
                                <span className="text-[12px] text-[var(--text-secondary)] block truncate tabular-nums">
                                  {[
                                    guideline.category === 'national'
                                      ? 'National Guideline'
                                      : guideline.category === 'local'
                                      ? 'Local Guideline'
                                      : 'International Guideline',
                                    'Offline PDF',
                                    formatFileSize(guideline.pdfFileSize),
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                          </button>
                        );
                      }

                      return (
                        <a
                          key={guideline.id}
                          id={`cmd-guide-link-${guideline.id}`}
                          href={guideline.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onMouseEnter={() => {
                            if (idx !== undefined) setActiveIndex(idx);
                          }}
                          onClick={(e) => {
                            if (q.length >= 2) recordRecentSearch(q);
                            onClose();
                            if (
                              guideline.url &&
                              openExternalUrlAndroidSafe(guideline.url, { skipFallbackAnchor: true })
                            ) {
                              e.preventDefault();
                            }
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                            isSelected
                              ? 'bg-[var(--bg-secondary)]'
                              : 'hover:bg-[var(--bg-secondary)]/55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300 flex items-center justify-center shrink-0">
                              {guideline.category === 'national' ? (
                                <Flag className="w-4 h-4" />
                              ) : guideline.category === 'local' ? (
                                <MapPin className="w-4 h-4" />
                              ) : (
                                <Globe className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                {guideline.name}
                              </span>
                              <span className="text-[12px] text-[var(--text-secondary)] block truncate">
                                {guideline.category === 'national'
                                  ? 'National Guideline'
                                  : guideline.category === 'local'
                                  ? 'Local Guideline'
                                  : 'International Guideline'}
                              </span>
                            </div>
                          </div>
                          <ExternalLink className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Departments Section */}
              {showDepartments && (
                <div className="space-y-1.5">
                  <span className="apple-section-label px-1 block">
                    Departments
                  </span>
                  <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                    {searchResults.departments.map(({ department, protocolCount }) => {
                      const idx = keyIndexMap.get(`dept-${department.id}`);
                      const isSelected = idx === activeIndex;
                      return (
                        <button
                          key={department.id}
                          type="button"
                          onMouseEnter={() => {
                            if (idx !== undefined) setActiveIndex(idx);
                          }}
                          onClick={() => {
                            if (q.length >= 2) recordRecentSearch(q);
                            onSelectDepartment(department.id);
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                            isSelected
                              ? 'bg-[var(--bg-secondary)]'
                              : 'hover:bg-[var(--bg-secondary)]/55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-8 h-8 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}>
                              <Folder className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                {department.name}
                              </span>
                              <span className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                                {protocolCount} {protocolCount === 1 ? 'protocol' : 'protocols'}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Specialties Section */}
              {showSpecialties && (
                <div className="space-y-1.5">
                  <span className="apple-section-label px-1 block">
                    Specialties
                  </span>
                  <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
                    {searchResults.specialties.map(({ specialty, department, protocolCount }) => {
                      const idx = keyIndexMap.get(`spec-${specialty.id}`);
                      const isSelected = idx === activeIndex;
                      return (
                        <button
                          key={specialty.id}
                          type="button"
                          onMouseEnter={() => {
                            if (idx !== undefined) setActiveIndex(idx);
                          }}
                          onClick={() => {
                            if (q.length >= 2) recordRecentSearch(q);
                            if (onSelectSpecialty) {
                              onSelectSpecialty(specialty.id);
                            } else if (department) {
                              onSelectDepartment(department.id);
                            }
                            onClose();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 text-left transition-colors cursor-pointer group ${
                            isSelected
                              ? 'bg-[var(--bg-secondary)]'
                              : 'hover:bg-[var(--bg-secondary)]/55'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-8 h-8 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}>
                              <Layers className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <span className="text-[13.5px] font-medium text-[var(--text-primary)] block truncate">
                                {specialty.name}
                              </span>
                              <span className="text-[12px] text-[var(--text-secondary)] block truncate tabular-nums">
                                {department ? `${department.name} · ` : ''}
                                {protocolCount} {protocolCount === 1 ? 'protocol' : 'protocols'}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            </>
          )}
        </div>

        {/* Desktop-Only Keyboard Hints Footer */}
        <div className="hidden sm:flex px-4 py-2.5 bg-[var(--bg-secondary)]/55 border-t border-[var(--separator)] items-center justify-between text-[11.5px] text-[var(--text-tertiary)]">
          <span>↑↓ Navigate · Enter Open · Esc Close</span>
          <span>Master Search</span>
        </div>
      </div>
    </div>
  );
};
