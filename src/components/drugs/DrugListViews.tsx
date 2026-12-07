import React, { useState, useEffect } from 'react';
import { Pencil, Trash2, ChevronRight, Copy, Check } from 'lucide-react';
import { Drug, DrugFormulation, DrugSearchResult } from '../../types';
import { AccentColorClasses } from '../../utils/theme';
import {
  formatDrugHeaderLine,
  formatDrugDosageLine,
  formatDrugPlainText,
} from '../../utils/drugFormat';
import {
  getFormulationLabel,
  getBrandsForActiveFormulation,
} from './drugHelpers';
import { HighlightMatch } from '../HighlightMatch';
import { triggerHaptic } from '../../utils/haptics';

function useIsDesktopViewport(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return isDesktop;
}

export function getDrugIndexLetter(name: string): string {
  const first = (name || '').trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : '#';
}

interface DrugListViewsProps {
  drugResults: DrugSearchResult[];
  query: string;
  accent: AccentColorClasses;
  showLetterAnchors?: boolean;
  revealedFormulationIdByDrug: Record<string, string | null>;
  onInspectDrug: (drugId: string) => void;
  onEditDrug: (drug: Drug) => void;
  onRequestDeleteDrug: (drug: Drug) => void;
  onToggleRevealFormulation: (drugId: string, formulationId: string) => void;
  onCopyDose?: (text: string, label: string) => void;
}

function getMatchedFormulation(
  drug: Drug,
  query: string
): DrugFormulation | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;

  const matchedBrand = drug.brandPrices?.find(
    (bp) =>
      bp.formulationId &&
      ((bp.brandName || '').toLowerCase().includes(q) ||
        (bp.price || '').toLowerCase().includes(q))
  );
  if (matchedBrand?.formulationId) {
    const linked = drug.formulations.find(
      (f) => f.id === matchedBrand.formulationId
    );
    if (linked) return linked;
  }

  return drug.formulations.find((f) => {
    const text = [f.type, f.strength, f.dose, f.route, f.frequency]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return text.includes(q);
  });
}

function getSecondaryMatchHint(
  matchReasons: string[],
  snippet: string | undefined,
  query: string
): { reasonLabel: string; snippetText?: string } | null {
  if (!query.trim() || matchReasons.length === 0) return null;

  const interestingReasons = matchReasons.filter(
    (r) =>
      !r.startsWith('Exact Drug') &&
      !r.startsWith('Drug Name') &&
      !r.startsWith('Class:')
  );
  if (interestingReasons.length === 0) return null;

  return {
    reasonLabel: interestingReasons.slice(0, 2).join(', '),
    snippetText: snippet,
  };
}

export const DrugListViews: React.FC<DrugListViewsProps> = ({
  drugResults,
  query,
  accent,
  showLetterAnchors = false,
  revealedFormulationIdByDrug,
  onInspectDrug,
  onEditDrug,
  onRequestDeleteDrug,
  onToggleRevealFormulation,
  onCopyDose,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const isDesktop = useIsDesktopViewport();

  const firstLetterByIndex = new Map<number, string>();
  if (showLetterAnchors && isDesktop) {
    let lastLetter = '';
    drugResults.forEach(({ drug }, idx) => {
      const letter = getDrugIndexLetter(drug.name);
      if (letter !== lastLetter) {
        firstLetterByIndex.set(idx, letter);
        lastLetter = letter;
      }
    });
  }

  const handleCopyFormulation = (
    e: React.MouseEvent,
    drug: Drug,
    form: DrugFormulation | undefined
  ) => {
    e.stopPropagation();
    if (!form) return;
    triggerHaptic('light');
    const header = formatDrugHeaderLine(drug.name, form);
    const plain = formatDrugPlainText(drug.name, form);
    try {
      navigator.clipboard.writeText(plain);
    } catch {
      // ignore clipboard restrictions
    }
    const key = `${drug.id}:${form.id}`;
    setCopiedKey(key);
    setTimeout(() => {
      setCopiedKey((curr) => (curr === key ? null : curr));
    }, 1700);
    onCopyDose?.(plain, header);
  };

  if (isDesktop) {
    return (
      /* Tablet & Desktop Unified Clinical Table Card */
      <div className="surface-card overflow-hidden">
        <div className="grid grid-cols-[minmax(180px,1.05fr)_minmax(240px,1.45fr)_minmax(180px,1.1fr)_auto] gap-5 px-5 py-3 bg-[var(--bg-secondary)]/55 border-b border-[var(--separator)] apple-section-label">
          <span>Medication</span>
          <span>Formulations</span>
          <span>Brand Names &amp; Price</span>
          <span className="text-right pr-1">Actions</span>
        </div>

        <div className="divide-y divide-[var(--separator)]">
          {drugResults.map(({ drug, matchReasons, snippet }, idx) => {
            const anchorLetter = firstLetterByIndex.get(idx);
            const revealedFormId = revealedFormulationIdByDrug[drug.id] || null;
            const revealedFormulation = drug.formulations.find(
              (f) => f.id === revealedFormId
            );
            const matchedFormulation =
              revealedFormId === null && query.trim()
                ? getMatchedFormulation(drug, query)
                : undefined;
            const defaultFormulation =
              matchedFormulation || drug.formulations[0];
            const activeFormulation = revealedFormulation || defaultFormulation;
            const activeBrands = getBrandsForActiveFormulation(
              drug,
              activeFormulation
            );
            const matchHint = getSecondaryMatchHint(
              matchReasons,
              snippet,
              query
            );
            const copyKey = activeFormulation
              ? `${drug.id}:${activeFormulation.id}`
              : '';
            const isCopied = Boolean(copyKey && copiedKey === copyKey);

            return (
              <React.Fragment key={drug.id}>
                {anchorLetter && (
                  <div
                    data-drug-letter={anchorLetter}
                    className="px-5 py-1.5 bg-[var(--bg-secondary)]/45 font-display text-[11px] font-bold tracking-[0.08em] text-[var(--text-secondary)] scroll-mt-6 select-none"
                  >
                    <span>{anchorLetter}</span>
                  </div>
                )}
                <article
                  onClick={() => onInspectDrug(drug.id)}
                  className="list-row-perf group px-5 py-4 hover:bg-[var(--bg-secondary)]/45 active:bg-[var(--bg-secondary)]/70 transition-colors cursor-pointer grid grid-cols-[minmax(180px,1.05fr)_minmax(240px,1.45fr)_minmax(180px,1.1fr)_auto] items-center gap-5"
                >
                {/* 1. Medication Identity */}
                <div className="min-w-0 space-y-0.5">
                  <h2
                    className={`font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] ${accent.hoverText} transition-colors truncate leading-[1.35]`}
                  >
                    <HighlightMatch text={drug.name} query={query} />
                  </h2>
                  <p className="text-[12px] text-[var(--text-secondary)] truncate">
                    <HighlightMatch
                      text={drug.therapeuticClass || 'General Formulary'}
                      query={query}
                    />
                    {drug.formulations.length > 0 && (
                      <>
                        <span
                          aria-hidden="true"
                          className="mx-1.5 text-[var(--text-tertiary)]"
                        >
                          ·
                        </span>
                        <span className="tabular-nums text-[var(--text-tertiary)]">
                          {drug.formulations.length}{' '}
                          {drug.formulations.length === 1 ? 'form' : 'forms'}
                        </span>
                      </>
                    )}
                  </p>
                  {drug.indication?.trim() && (
                    <p className="text-[12px] text-[var(--text-tertiary)] truncate pt-0.5">
                      <HighlightMatch text={drug.indication.trim()} query={query} />
                    </p>
                  )}
                  {matchHint && (
                    <p className="text-[11.5px] text-amber-700 dark:text-amber-400 font-medium truncate pt-0.5">
                      Matched in {matchHint.reasonLabel}
                    </p>
                  )}
                </div>

                {/* 2. Formulation Selector (Click to reveal details) */}
                <div
                  className="min-w-0 space-y-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {drug.formulations.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {drug.formulations.map((form) => {
                        const isRevealed = revealedFormId === form.id;
                        return (
                          <button
                            key={form.id}
                            type="button"
                            onClick={() =>
                              onToggleRevealFormulation(drug.id, form.id)
                            }
                            className={`px-2.5 h-[28px] rounded-[8px] text-[12px] font-semibold transition-all duration-100 active:scale-95 cursor-pointer whitespace-nowrap border ${
                              isRevealed
                                ? `${accent.bg} text-white border-transparent jewel-badge`
                                : 'bg-[var(--bg-secondary)]/85 border-[var(--separator)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]/80 hover:border-[var(--separator-strong)]'
                            }`}
                            title="Click to view formulation details"
                          >
                            <HighlightMatch
                              text={getFormulationLabel(form)}
                              query={query}
                            />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="text-[12.5px] text-[var(--text-tertiary)] italic">
                      No formulations
                    </span>
                  )}

                  {revealedFormulation ? (
                    <div
                      key={revealedFormulation.id}
                      className={`surface-well p-3 flex items-start justify-between gap-2.5 font-mono text-[12.5px] text-[var(--text-primary)] apple-enter ${accent.border}`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="font-semibold">
                          {formatDrugHeaderLine(drug.name, revealedFormulation)}
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {formatDrugDosageLine(revealedFormulation) ||
                            'No default dosage specified'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) =>
                          handleCopyFormulation(e, drug, revealedFormulation)
                        }
                        className={`px-2.5 h-7 rounded-[8px] border font-sans text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer transition-all duration-100 ${
                          isCopied
                            ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--separator)] bg-[var(--bg-surface)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-500" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[var(--text-tertiary)]" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* 3. Brand Names & Price */}
                <div className="min-w-0">
                  {activeBrands.length > 0 ? (
                    <div className="space-y-1">
                      {activeBrands.slice(0, 2).map((bp) => (
                        <div
                          key={bp.id}
                          className="flex items-baseline justify-between gap-3 text-[13px]"
                        >
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {bp.brandName ? (
                              <HighlightMatch text={bp.brandName} query={query} />
                            ) : (
                              <span className="text-[var(--text-secondary)] font-normal italic">
                                Unbranded
                              </span>
                            )}
                          </span>
                          <span className="font-mono tabular-nums text-[12.5px] text-[var(--text-secondary)] shrink-0">
                            {bp.price ? (
                              <HighlightMatch text={bp.price} query={query} />
                            ) : (
                              '—'
                            )}
                          </span>
                        </div>
                      ))}
                      {activeBrands.length > 2 && (
                        <div className={`text-[11.5px] font-medium ${accent.text}`}>
                          +{activeBrands.length - 2} more
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      className="flex items-center gap-2 text-[12.5px]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[var(--text-tertiary)] italic">
                        No brand price
                      </span>
                      <button
                        type="button"
                        onClick={() => onEditDrug(drug)}
                        className={`text-[12px] font-semibold ${accent.text} hover:underline cursor-pointer`}
                      >
                        + Add
                      </button>
                    </div>
                  )}
                </div>

                {/* 4. Actions */}
                <div
                  className="flex items-center justify-end gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {activeFormulation && (
                    <button
                      type="button"
                      onClick={(e) =>
                        handleCopyFormulation(e, drug, activeFormulation)
                      }
                      className={`w-8 h-8 flex items-center justify-center rounded-lg active:scale-90 transition-all duration-100 cursor-pointer ${
                        isCopied
                          ? 'text-emerald-500 bg-emerald-500/10'
                          : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
                      }`}
                      title={`Copy ${formatDrugHeaderLine(drug.name, activeFormulation)}`}
                      aria-label={`Copy ${drug.name} dose`}
                    >
                      {isCopied ? (
                        <Check className="w-[14px] h-[14px]" />
                      ) : (
                        <Copy className="w-[14px] h-[14px]" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onEditDrug(drug)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] active:scale-90 transition-all duration-100 cursor-pointer"
                    title="Edit drug"
                    aria-label={`Edit ${drug.name}`}
                  >
                    <Pencil className="w-[14px] h-[14px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRequestDeleteDrug(drug)}
                    className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 active:scale-90 transition-all duration-100 cursor-pointer"
                    title="Delete drug"
                    aria-label={`Delete ${drug.name}`}
                  >
                    <Trash2 className="w-[14px] h-[14px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectDrug(drug.id)}
                    className="w-7 h-8 flex items-center justify-center rounded-lg text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)] active:scale-90 transition-all duration-100 cursor-pointer"
                    aria-label={`Open ${drug.name} monograph`}
                  >
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>
                </article>
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  return (
      /* Mobile Unified Inset-Grouped List (Matches Home, Protocols & Guidelines Grammar) */
      <div className="space-y-5">
        {(() => {
          const renderMobileDrugRow = (
            { drug, matchReasons, snippet }: DrugSearchResult
          ) => {
            const revealedFormId = revealedFormulationIdByDrug[drug.id] || null;
            const revealedFormulation = drug.formulations.find(
              (f) => f.id === revealedFormId
            );
            const matchedFormulation =
              revealedFormId === null && query.trim()
                ? getMatchedFormulation(drug, query)
                : undefined;
            const defaultFormulation =
              matchedFormulation || drug.formulations[0];
            const activeFormulation = revealedFormulation || defaultFormulation;
            const activeBrands = getBrandsForActiveFormulation(
              drug,
              activeFormulation
            );
            const matchHint = getSecondaryMatchHint(
              matchReasons,
              snippet,
              query
            );
            const copyKey = activeFormulation
              ? `${drug.id}:${activeFormulation.id}`
              : '';
            const isCopied = Boolean(copyKey && copiedKey === copyKey);

            return (
              <article
                key={drug.id}
                onClick={() => onInspectDrug(drug.id)}
                className="list-row-perf px-4 py-3.5 space-y-2.5 active:bg-[var(--bg-secondary)]/65 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate leading-[1.35]">
                      <HighlightMatch text={drug.name} query={query} />
                    </h2>
                    <p className="text-[12px] text-[var(--text-secondary)] truncate">
                      <HighlightMatch
                        text={drug.therapeuticClass || 'General Formulary'}
                        query={query}
                      />
                      {drug.formulations.length > 0 && (
                        <>
                          <span
                            aria-hidden="true"
                            className="mx-1.5 text-[var(--text-tertiary)]"
                          >
                            ·
                          </span>
                          <span className="tabular-nums text-[var(--text-tertiary)]">
                            {drug.formulations.length}{' '}
                            {drug.formulations.length === 1 ? 'form' : 'forms'}
                          </span>
                        </>
                      )}
                    </p>
                    {matchHint && (
                      <p className="text-[11.5px] text-amber-700 dark:text-amber-400 font-medium truncate pt-0.5">
                        Matched in {matchHint.reasonLabel}
                      </p>
                    )}
                  </div>

                  <div
                    className="flex items-center gap-0.5 shrink-0 -mr-1.5 -mt-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {activeFormulation && (
                      <button
                        type="button"
                        onClick={(e) =>
                          handleCopyFormulation(e, drug, activeFormulation)
                        }
                        className={`w-9 h-9 flex items-center justify-center rounded-[10px] active:scale-90 transition-all duration-100 cursor-pointer ${
                          isCopied
                            ? 'text-emerald-500 bg-emerald-500/12'
                            : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)]'
                        }`}
                        aria-label={`Copy ${drug.name} dose`}
                        title="1-Tap Copy Dose"
                      >
                        {isCopied ? (
                          <Check className="w-[15px] h-[15px]" />
                        ) : (
                          <Copy className="w-[15px] h-[15px]" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditDrug(drug)}
                      className="w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] active:scale-90 transition-all duration-100 cursor-pointer"
                      aria-label={`Edit ${drug.name}`}
                    >
                      <Pencil className="w-[15px] h-[15px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestDeleteDrug(drug)}
                      className="w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-tertiary)] hover:text-rose-500 active:bg-rose-500/10 active:scale-90 transition-all duration-100 cursor-pointer"
                      aria-label={`Delete ${drug.name}`}
                    >
                      <Trash2 className="w-[15px] h-[15px]" />
                    </button>
                    <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] ml-0.5" />
                  </div>
                </div>

                {drug.formulations.length > 0 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      {drug.formulations.map((form) => {
                        const isRevealed = revealedFormId === form.id;
                        return (
                          <button
                            key={form.id}
                            type="button"
                            onClick={() =>
                              onToggleRevealFormulation(drug.id, form.id)
                            }
                            className={`px-2.5 h-7 rounded-[8px] text-[12px] font-semibold transition-all duration-100 active:scale-95 cursor-pointer whitespace-nowrap border ${
                              isRevealed
                                ? `${accent.bg} text-white border-transparent jewel-badge`
                                : 'bg-[var(--bg-secondary)]/85 border-[var(--separator)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <HighlightMatch
                              text={getFormulationLabel(form)}
                              query={query}
                            />
                          </button>
                        );
                      })}
                    </div>

                    {revealedFormulation ? (
                      <div
                        key={revealedFormulation.id}
                        className={`surface-well p-3 flex items-start justify-between gap-2.5 font-mono text-[12.5px] text-[var(--text-primary)] apple-enter ${accent.border}`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold">
                            {formatDrugHeaderLine(drug.name, revealedFormulation)}
                          </div>
                          <div className="text-[var(--text-secondary)]">
                            {formatDrugDosageLine(revealedFormulation) ||
                              'No default dosage specified'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) =>
                            handleCopyFormulation(e, drug, revealedFormulation)
                          }
                          className={`px-2.5 h-7 rounded-[8px] border font-sans text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 cursor-pointer transition-all duration-100 ${
                            isCopied
                              ? 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'border-[var(--separator)] bg-[var(--bg-surface)] active:bg-[var(--bg-secondary)] text-[var(--text-primary)]'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3 text-[var(--text-tertiary)]" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

                {activeBrands.length > 0 && (
                  <div className="pt-2 border-t border-[var(--separator)]/70 space-y-1">
                    {activeBrands.slice(0, 2).map((bp) => (
                      <div
                        key={bp.id}
                        className="flex items-baseline justify-between gap-3 text-[12.5px]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {bp.brandName ? (
                            <HighlightMatch text={bp.brandName} query={query} />
                          ) : (
                            <span className="text-[var(--text-secondary)] font-normal italic">
                              Unbranded
                            </span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                          {bp.price ? (
                            <HighlightMatch text={bp.price} query={query} />
                          ) : (
                            '—'
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          };

          if (!showLetterAnchors) {
            return (
              <div className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
                {drugResults.map((result) => renderMobileDrugRow(result))}
              </div>
            );
          }

          const groupedByLetter: { letter: string; items: DrugSearchResult[] }[] = [];
          drugResults.forEach((result) => {
            const letter = getDrugIndexLetter(result.drug.name);
            const last = groupedByLetter[groupedByLetter.length - 1];
            if (last && last.letter === letter) {
              last.items.push(result);
            } else {
              groupedByLetter.push({ letter, items: [result] });
            }
          });

          return groupedByLetter.map((group) => (
            <section
              key={group.letter}
              data-drug-letter={group.letter}
              className="space-y-2 scroll-mt-[84px]"
            >
              <div className="flex items-center justify-between px-1 select-none">
                <h2 className="font-display text-[13px] font-bold tracking-[0.06em] text-[var(--text-secondary)] leading-none">
                  {group.letter}
                </h2>
                <span className="text-[11.5px] font-medium tabular-nums text-[var(--text-tertiary)]">
                  {group.items.length}
                </span>
              </div>
              <div className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
                {group.items.map((result) => renderMobileDrugRow(result))}
              </div>
            </section>
          ));
        })()}
      </div>
  );
};
