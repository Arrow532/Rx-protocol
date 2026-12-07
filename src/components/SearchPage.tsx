import React, { useState, useMemo, useEffect } from 'react';
import { Star, Plus } from 'lucide-react';
import {
  Protocol,
  Department,
  Specialty,
  AppSettings,
} from '../types';
import { ACCENT_COLOR_CLASSES, getDepartmentIcon } from '../utils/theme';
import { searchProtocols } from '../services/search';
import { ProtocolRowCard } from './search/ProtocolRowCard';
import { EmptyStateArtwork } from './EmptyStateArtwork';

interface SearchPageProps {
  protocols: Protocol[];
  departments: Department[];
  specialties: Specialty[];
  settings: AppSettings;
  favorites: string[];
  initialQuery?: string;
  initialDepartmentId?: string;
  initialSpecialtyId?: string;
  initialPinnedOnly?: boolean;
  selectedProtocolId?: string;
  splitPane?: boolean;
  resetViewSignal?: number;
  onDepartmentChange?: (deptId: string) => void;
  onSpecialtyChange?: (specId: string) => void;
  onPinnedOnlyChange?: (pinned: boolean) => void;
  onClearAllFilters?: () => void;
  onSelectProtocol: (protocol: Protocol) => void;
  onToggleFavorite: (id: string) => void;
  onNewProtocol?: () => void;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  protocols,
  departments,
  specialties,
  settings,
  favorites,
  initialQuery = '',
  initialDepartmentId = '',
  initialSpecialtyId = '',
  initialPinnedOnly = false,
  selectedProtocolId,
  splitPane = false,
  resetViewSignal = 0,
  onDepartmentChange,
  onSpecialtyChange,
  onPinnedOnlyChange,
  onClearAllFilters: onClearAllFiltersProp,
  onSelectProtocol,
  onToggleFavorite,
  onNewProtocol,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [selectedDeptId, setSelectedDeptId] = useState(initialDepartmentId);
  const [selectedSpecId, setSelectedSpecId] = useState(initialSpecialtyId);
  const [pinnedOnly, setPinnedOnly] = useState(initialPinnedOnly);

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  useEffect(() => {
    if (resetViewSignal > 0) {
      setSelectedDeptId('');
      setSelectedSpecId('');
      setQuery('');
      setPinnedOnly(false);
    }
  }, [resetViewSignal]);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setSelectedDeptId(initialDepartmentId);
  }, [initialDepartmentId]);

  useEffect(() => {
    setSelectedSpecId(initialSpecialtyId);
  }, [initialSpecialtyId]);

  useEffect(() => {
    setPinnedOnly(initialPinnedOnly);
  }, [initialPinnedOnly]);

  const availableSpecialties = useMemo(() => {
    if (!selectedDeptId) return specialties;
    return specialties.filter(
      (s) => !s.departmentId || s.departmentId === selectedDeptId
    );
  }, [specialties, selectedDeptId]);

  const deptProtocolCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    protocols.forEach((p) => {
      if (p.departmentId) {
        counts[p.departmentId] = (counts[p.departmentId] || 0) + 1;
      }
    });
    return counts;
  }, [protocols]);

  const favoritesSet = useMemo(() => new Set(favorites), [favorites]);

  const pinnedCount = useMemo(
    () => protocols.filter((p) => favoritesSet.has(p.id)).length,
    [protocols, favoritesSet]
  );

  const matchedProtocols = useMemo(() => {
    let results = searchProtocols(
      protocols,
      query,
      selectedDeptId || undefined,
      selectedSpecId || undefined,
      departments,
      specialties
    );

    if (pinnedOnly) {
      results = results.filter((r) => favoritesSet.has(r.protocol.id));
    }

    if (!query.trim()) {
      results = [...results].sort((a, b) =>
        a.protocol.title.localeCompare(b.protocol.title, undefined, {
          sensitivity: 'base',
        })
      );
    }

    return results;
  }, [
    protocols,
    query,
    departments,
    specialties,
    selectedDeptId,
    selectedSpecId,
    pinnedOnly,
    favoritesSet,
  ]);

  const handleClearAllFilters = () => {
    setQuery('');
    setSelectedDeptId('');
    setSelectedSpecId('');
    setPinnedOnly(false);
    onClearAllFiltersProp?.();
  };

  const handleSelectDepartment = (deptId: string) => {
    setSelectedDeptId(deptId);
    onDepartmentChange?.(deptId);
    if (deptId && selectedSpecId) {
      const stillValid = specialties.some(
        (s) =>
          s.id === selectedSpecId &&
          (!s.departmentId || s.departmentId === deptId)
      );
      if (!stillValid) {
        setSelectedSpecId('');
      }
    } else if (!deptId) {
      setSelectedSpecId('');
    }
  };

  const handleSelectSpecialty = (specId: string) => {
    const next = selectedSpecId === specId ? '' : specId;
    setSelectedSpecId(next);
    onSpecialtyChange?.(next);
  };

  const hasActiveFilters = Boolean(
    query.trim() || selectedDeptId || selectedSpecId || pinnedOnly
  );
  const totalResultsCount = matchedProtocols.length;

  const selectedDepartment = departments.find((d) => d.id === selectedDeptId);
  const selectedSpecialty = specialties.find((s) => s.id === selectedSpecId);

  const activeHeaderTitle = selectedSpecialty
    ? selectedSpecialty.name
    : selectedDepartment
    ? selectedDepartment.name
    : pinnedOnly
    ? 'Pinned Protocols'
    : 'Clinical Protocols';

  const showSpecialtyStrip =
    availableSpecialties.length > 0 &&
    Boolean(selectedDeptId || selectedSpecId || departments.length === 0);

  return (
    <div className="min-h-full bg-transparent">
      <div
        className={
          splitPane
            ? 'w-full px-4 sm:px-5 lg:px-4 pt-4 lg:pt-5 pb-32 lg:pb-10 space-y-4 apple-enter'
            : 'page-shell space-y-5 apple-enter'
        }
      >
        {/* Compact Native Header (Desktop always; Mobile when drilled into Department/Specialty or Pinned) */}
        <header
          className={`${
            selectedDepartment || selectedSpecialty || pinnedOnly || Boolean(query.trim())
              ? 'block'
              : 'hidden md:block'
          } space-y-1 min-w-0`}
        >
          {(selectedDepartment || selectedSpecialty) && (
            <nav
              aria-label="Protocol filter breadcrumb"
              className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-tertiary)] pb-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  handleSelectDepartment('');
                }}
                className="hover:text-[var(--text-primary)] hover:underline transition-colors cursor-pointer"
              >
                Protocols
              </button>
              {selectedDepartment && (
                <>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSpecId('');
                      onSpecialtyChange?.('');
                    }}
                    className={
                      selectedSpecialty
                        ? 'hover:text-[var(--text-primary)] hover:underline transition-colors cursor-pointer'
                        : 'text-[var(--text-secondary)] font-semibold'
                    }
                  >
                    {selectedDepartment.name}
                  </button>
                </>
              )}
              {selectedSpecialty && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="text-[var(--text-secondary)] font-semibold truncate">
                    {selectedSpecialty.name}
                  </span>
                </>
              )}
            </nav>
          )}

          <div className="flex items-center justify-between gap-3">
            <h1
              className={`font-display ${
                splitPane ? 'text-[23px] md:text-[25px]' : 'text-[26px] md:text-[29px]'
              } font-extrabold tracking-[-0.035em] text-[var(--text-primary)] leading-[1.12] truncate`}
            >
              {activeHeaderTitle}
            </h1>

            <div className="flex items-center gap-3 shrink-0">
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-snug flex items-center gap-x-2 shrink-0">
                {hasActiveFilters ? (
                  <>
                    <span className="tabular-nums">
                      {totalResultsCount}{' '}
                      {totalResultsCount === 1 ? 'protocol' : 'protocols'}
                    </span>
                    <span aria-hidden="true" className="text-[var(--text-tertiary)]">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={handleClearAllFilters}
                      className={`font-semibold ${accent.text} hover:underline cursor-pointer`}
                    >
                      Reset
                    </button>
                  </>
                ) : (
                  <span className="tabular-nums text-[var(--text-tertiary)]">
                    {protocols.length}{' '}
                    {protocols.length === 1 ? 'protocol' : 'protocols'}
                  </span>
                )}
              </p>

              {!splitPane && onNewProtocol && (
                <button
                  type="button"
                  onClick={onNewProtocol}
                  className={`hidden md:inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0`}
                >
                  <Plus className="w-4 h-4 stroke-[2.2] shrink-0" />
                  <span>New Protocol</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Department, Specialty & Sort Filter Strip */}
        {protocols.length > 0 && (
          <div className="space-y-2">
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
              role="group"
              aria-label="Filter and sort protocols"
            >
              {departments.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => handleSelectDepartment('')}
                    aria-pressed={!selectedDeptId}
                    className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                      !selectedDeptId
                        ? `${accent.button} jewel-badge font-semibold`
                        : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>All ({protocols.length})</span>
                  </button>

                  {departments.map((dept) => {
                    const isActive = selectedDeptId === dept.id;
                    const DeptIcon = getDepartmentIcon(dept.icon);
                    const count = deptProtocolCounts[dept.id] || 0;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() =>
                          handleSelectDepartment(isActive ? '' : dept.id)
                        }
                        aria-pressed={isActive}
                        className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                          isActive
                            ? `${accent.button} jewel-badge font-semibold`
                            : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <DeptIcon className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {dept.name}
                          {count > 0 ? ` (${count})` : ''}
                        </span>
                      </button>
                    );
                  })}

                  <span
                    aria-hidden="true"
                    className="w-px h-5 bg-[var(--separator)] shrink-0 mx-0.5"
                  />
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  const next = !pinnedOnly;
                  setPinnedOnly(next);
                  onPinnedOnlyChange?.(next);
                }}
                aria-pressed={pinnedOnly}
                className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                  pinnedOnly
                    ? `${accent.button} jewel-badge font-semibold`
                    : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 shrink-0 ${
                    pinnedOnly
                      ? 'fill-current'
                      : pinnedCount > 0
                      ? 'text-amber-500 fill-amber-400'
                      : ''
                  }`}
                />
                <span>Pinned{pinnedCount > 0 ? ` (${pinnedCount})` : ''}</span>
              </button>
            </div>

            {showSpecialtyStrip && (
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0"
                role="group"
                aria-label="Filter by specialty"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSpecId('');
                    onSpecialtyChange?.('');
                  }}
                  aria-pressed={!selectedSpecId}
                  className={`px-3 min-h-[34px] sm:min-h-[30px] rounded-full text-[12px] font-medium transition-all duration-100 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                    !selectedSpecId
                      ? `${accent.softBg} ${accent.text} font-semibold`
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                  }`}
                >
                  All specialties
                </button>
                {availableSpecialties.map((spec) => {
                  const active = selectedSpecId === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => handleSelectSpecialty(spec.id)}
                      aria-pressed={active}
                      className={`px-3 min-h-[34px] sm:min-h-[30px] rounded-full text-[12px] font-medium transition-all duration-100 active:scale-95 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                        active
                          ? `${accent.softBg} ${accent.text} font-semibold`
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                      }`}
                    >
                      {spec.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Empty State or Protocols List */}
        {totalResultsCount === 0 ? (
          <div className="surface-card empty-state-card py-14 px-6 text-center space-y-4 max-w-lg mx-auto my-6">
            <EmptyStateArtwork
              kind={protocols.length === 0 ? 'protocols' : 'search'}
              accentClass={accent.text}
            />
            <div className="space-y-1.5">
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-snug">
                {protocols.length === 0
                  ? 'Build Your Protocol Library'
                  : query.trim()
                  ? `No protocols matching "${query}"`
                  : pinnedOnly
                  ? 'No Pinned Protocols Yet'
                  : 'No protocols match these filters'}
              </h2>
              <p className="text-[13.5px] text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                {protocols.length === 0
                  ? 'Create clinical protocols with structured dosing tables, checklists, and linked drugs for fast bedside reference.'
                  : pinnedOnly
                  ? 'Star any protocol while browsing or reading to keep it pinned for instant access.'
                  : 'Try adjusting your search terms or clearing the department and specialty filters.'}
              </p>
            </div>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className={`inline-flex items-center justify-center h-9 px-4 rounded-full filter-chip text-[13px] font-semibold ${accent.text} transition-transform duration-100 active:scale-[0.97] cursor-pointer`}
              >
                Reset filters
              </button>
            ) : (
              onNewProtocol && (
                <button
                  type="button"
                  onClick={onNewProtocol}
                  className={`inline-flex items-center gap-1.5 px-4.5 h-10 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-all duration-100 active:scale-[0.97] cursor-pointer`}
                >
                  <Plus className="w-4 h-4 stroke-[2.2]" />
                  <span>New Protocol</span>
                </button>
              )
            )}
          </div>
        ) : (
          <section className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
            {matchedProtocols.map(({ protocol, matchReasons, snippet }) => (
              <ProtocolRowCard
                key={protocol.id}
                protocol={protocol}
                query={query}
                departments={departments}
                specialties={specialties}
                favorites={favorites}
                selectedProtocolId={selectedProtocolId}
                accent={accent}
                matchReasons={matchReasons}
                snippet={snippet}
                hideDept
                headingLevel="h2"
                onSelectProtocol={onSelectProtocol}
                onToggleFavorite={onToggleFavorite}
              />
            ))}
          </section>
        )}
      </div>
    </div>
  );
};
