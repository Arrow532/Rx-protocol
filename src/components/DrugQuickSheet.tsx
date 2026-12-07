import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { X, ArrowUpRight, Copy, Check, ShieldAlert } from 'lucide-react';
import { Drug, DrugFormulation, DrugBrandPrice, AppSettings } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import {
  formatDrugHeaderLine,
  formatDrugDosageLine,
  formatDrugPlainText,
} from '../utils/drugFormat';
import { getFormulationLabel, getResolvedBrandPrices } from './drugs/drugHelpers';
import { triggerHaptic } from '../utils/haptics';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import {
  SPRING_TAP,
  TAP_BUTTON,
  TAP_CHIP,
  TAP_ICON,
} from '../utils/springs';

interface DrugQuickSheetProps {
  drug: Drug | null;
  settings: AppSettings;
  onClose: () => void;
  onOpenInDrugsTab?: () => void;
  onCopySuccess?: (msg: string) => void;
}

export const DrugQuickSheet: React.FC<DrugQuickSheetProps> = ({
  drug,
  settings,
  onClose,
  onOpenInDrugsTab,
  onCopySuccess,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setCopiedId(null);
    if (drug && drug.formulations.length > 0) {
      setSelectedFormId(drug.formulations[0].id);
    } else {
      setSelectedFormId(null);
    }
  }, [drug]);

  useEffect(() => {
    if (!drug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drug, onClose]);

  const sheetDrag = useBottomSheetDrag({
    isOpen: Boolean(drug),
    onClose,
  });

  const resolvedBrands: DrugBrandPrice[] = useMemo(
    () => (drug ? getResolvedBrandPrices(drug) : []),
    [drug]
  );

  const validFormIds = useMemo(
    () => new Set((drug?.formulations || []).map((f) => f.id)),
    [drug]
  );

  if (!drug) return null;

  const activeFormulation: DrugFormulation | undefined =
    drug.formulations.find((f) => f.id === selectedFormId) ||
    drug.formulations[0];

  const displayedBrands = activeFormulation
    ? [
        ...resolvedBrands.filter((bp) => bp.formulationId === activeFormulation.id),
        ...resolvedBrands.filter(
          (bp) => !bp.formulationId || !validFormIds.has(bp.formulationId)
        ),
      ]
    : resolvedBrands;

  const handleCopyFormulation = (form: DrugFormulation) => {
    triggerHaptic('light');
    const plain = formatDrugPlainText(drug.name, form);
    try {
      navigator.clipboard.writeText(plain);
    } catch {
      // ignore clipboard errors
    }
    setCopiedId(form.id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === form.id ? null : curr));
    }, 1800);
    onCopySuccess?.(`Copied ${formatDrugHeaderLine(drug.name, form)}`);
  };

  const handleCopyAllFormulations = () => {
    if (drug.formulations.length === 0) return;
    triggerHaptic('light');
    const allText = drug.formulations
      .map((f) => formatDrugPlainText(drug.name, f))
      .join('\n\n');
    try {
      navigator.clipboard.writeText(allText);
    } catch {
      // ignore
    }
    setCopiedId('all');
    setTimeout(() => {
      setCopiedId((curr) => (curr === 'all' ? null : curr));
    }, 1800);
    onCopySuccess?.(`Copied ${drug.name} regimens`);
  };

  const indicationText = drug.indication?.trim() || '';
  const contraindicationText = drug.contraindication?.trim() || '';
  const sideEffectsText = drug.sideEffects?.trim() || '';
  const hasAnyNotes = Boolean(
    indicationText || contraindicationText || sideEffectsText
  );
  const missingNoteLabels = [
    !contraindicationText ? 'Contra-indication' : null,
    !indicationText ? 'Indication' : null,
    !sideEffectsText ? 'Side effects' : null,
  ].filter((label): label is string => Boolean(label));

  return createPortal(
    <div
      style={sheetDrag.backdropStyle}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4 glass-backdrop print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetDrag.sheetStyle}
        role="dialog"
        aria-modal="true"
        aria-label={`${drug.name} Quick Reference`}
        className="glass-layer-modal rounded-t-[24px] sm:rounded-[22px] border-t sm:border w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] apple-sheet-enter sm:apple-modal-enter"
      >
        {/* Interactive Drag Zone + Clean Unboxed Header */}
        <div
          {...sheetDrag.dragHandleProps}
          className="shrink-0 touch-none sm:touch-auto"
        >
          <div className="pt-2.5 pb-1 flex items-center justify-center sm:hidden cursor-grab active:cursor-grabbing">
            <div className="w-10 h-1.5 bg-[var(--separator-strong)] rounded-full" />
          </div>

          <div className="flex items-start justify-between gap-3 px-5 py-3.5 sm:py-4 border-b border-[var(--separator)]">
            <div className="min-w-0 pt-0.5">
              <h2 className="font-display text-[19px] sm:text-[20px] font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-[1.2] break-words">
                {drug.name}
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-1.5 mt-1 leading-snug">
                <span className={`font-medium ${accent.text}`}>
                  {drug.therapeuticClass || 'General Formulary'}
                </span>
                <span aria-hidden="true" className="text-[var(--text-tertiary)]">
                  ·
                </span>
                <span className="tabular-nums text-[var(--text-tertiary)]">
                  {drug.formulations.length}{' '}
                  {drug.formulations.length === 1 ? 'form' : 'forms'}
                </span>
                {resolvedBrands.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[var(--text-tertiary)]">
                      ·
                    </span>
                    <span className="tabular-nums text-[var(--text-tertiary)]">
                      {resolvedBrands.length}{' '}
                      {resolvedBrands.length === 1 ? 'brand' : 'brands'}
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0 -mr-1">
              {drug.formulations.length > 0 && (
                <motion.button
                  type="button"
                  whileTap={TAP_ICON}
                  transition={SPRING_TAP}
                  onClick={handleCopyAllFormulations}
                  className={`w-9 h-9 flex items-center justify-center rounded-[10px] transition-colors cursor-pointer ${
                    copiedId === 'all'
                      ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/12'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
                  }`}
                  title="Copy all Rx regimens"
                  aria-label={`Copy all ${drug.name} formulations`}
                >
                  {copiedId === 'all' ? (
                    <Check className="w-[16px] h-[16px]" />
                  ) : (
                    <Copy className="w-[15.5px] h-[15.5px]" />
                  )}
                </motion.button>
              )}
              <motion.button
                type="button"
                whileTap={TAP_ICON}
                transition={SPRING_TAP}
                onClick={onClose}
                className="w-9 h-9 flex items-center justify-center rounded-[10px] bg-[var(--bg-secondary)]/85 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {/* Preparations, Dosage & Integrated Brand Pricing */}
          <section className="space-y-2.5">
            <h3 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
              Preparations &amp; Dosing
            </h3>

            {drug.formulations.length > 1 && (
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
                role="tablist"
                aria-label="Select preparation"
              >
                {drug.formulations.map((form) => {
                  const isActive = activeFormulation?.id === form.id;
                  return (
                    <motion.button
                      key={form.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      whileTap={TAP_CHIP}
                      transition={SPRING_TAP}
                      onClick={() => setSelectedFormId(form.id)}
                      className={`px-3 h-7 rounded-[8px] text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                        isActive
                          ? `${accent.bg} text-white border-transparent jewel-badge`
                          : 'bg-[var(--bg-secondary)]/80 border-[var(--separator)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {getFormulationLabel(form)}
                    </motion.button>
                  );
                })}
              </div>
            )}

            {!activeFormulation && resolvedBrands.length === 0 ? (
              <div className="surface-well px-4 py-3.5 text-[13px] text-[var(--text-tertiary)] italic">
                No preparations or dosing recorded yet.
              </div>
            ) : activeFormulation ? (
              <div className="surface-well p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[14.5px] font-semibold text-[var(--text-primary)] leading-snug">
                      {getFormulationLabel(activeFormulation)}
                    </div>
                    <div
                      className={`text-[13px] leading-snug ${
                        formatDrugDosageLine(activeFormulation)
                          ? 'font-mono tabular-nums text-[var(--text-secondary)]'
                          : 'text-[var(--text-tertiary)] italic'
                      }`}
                    >
                      {formatDrugDosageLine(activeFormulation) ||
                        'Default dosage not specified'}
                    </div>
                  </div>

                  <motion.button
                    type="button"
                    whileTap={TAP_BUTTON}
                    transition={SPRING_TAP}
                    onClick={() => handleCopyFormulation(activeFormulation)}
                    className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-[9px] border text-[12px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      copiedId === activeFormulation.id
                        ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                        : 'border-[var(--separator)] bg-[var(--bg-surface)] hover:bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                    }`}
                    title={`Copy "${formatDrugHeaderLine(drug.name, activeFormulation)}"`}
                  >
                    {copiedId === activeFormulation.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                        <span>Copy Rx</span>
                      </>
                    )}
                  </motion.button>
                </div>

                {displayedBrands.length > 0 && (
                  <div className="pt-2.5 border-t border-[var(--separator)]/65 space-y-1.5">
                    {displayedBrands.map((bp) => (
                      <div
                        key={bp.id}
                        className="flex items-baseline justify-between gap-3 text-[13px]"
                      >
                        <span className="text-[var(--text-primary)] font-medium truncate">
                          {bp.brandName || (
                            <span className="text-[var(--text-secondary)] font-normal italic">
                              Unbranded / Unit Price
                            </span>
                          )}
                        </span>
                        <span className="font-mono tabular-nums text-[12.5px] font-medium text-[var(--text-secondary)] shrink-0">
                          {bp.price || '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="surface-well p-4 space-y-2">
                <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Listed Brands &amp; Pricing
                </div>
                <div className="space-y-1.5">
                  {resolvedBrands.map((bp) => (
                    <div
                      key={bp.id}
                      className="flex items-baseline justify-between gap-3 text-[13px]"
                    >
                      <span className="text-[var(--text-primary)] font-medium truncate">
                        {bp.brandName || (
                          <span className="text-[var(--text-secondary)] font-normal italic">
                            Unbranded / Unit Price
                          </span>
                        )}
                      </span>
                      <span className="font-mono tabular-nums text-[12.5px] font-medium text-[var(--text-secondary)] shrink-0">
                        {bp.price || '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Clinical Notes (Only Recorded Fields Shown) */}
          {hasAnyNotes && (
            <section className="space-y-2.5">
              <h3 className="text-[12.5px] font-semibold text-[var(--text-secondary)]">
                Clinical Notes
              </h3>

              <div className="space-y-2.5">
                {contraindicationText && (
                  <div className="rounded-[16px] bg-rose-500/[0.06] dark:bg-rose-500/[0.11] border border-rose-500/20 px-4 py-3 space-y-1">
                    <div className="text-[12px] font-semibold flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>Contra-indication</span>
                    </div>
                    <p className="text-[13.5px] leading-[1.58] text-[var(--text-primary)] whitespace-pre-line">
                      {contraindicationText}
                    </p>
                  </div>
                )}

                {(indicationText || sideEffectsText) && (
                  <div className="surface-well overflow-hidden divide-y divide-[var(--separator)]">
                    {indicationText && (
                      <div className="px-4 py-3 space-y-1">
                        <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
                          Indication
                        </div>
                        <p className="text-[13.5px] leading-[1.58] text-[var(--text-primary)] whitespace-pre-line">
                          {indicationText}
                        </p>
                      </div>
                    )}

                    {sideEffectsText && (
                      <div className="px-4 py-3 space-y-1">
                        <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
                          Side Effects
                        </div>
                        <p className="text-[13.5px] leading-[1.58] text-[var(--text-primary)] whitespace-pre-line">
                          {sideEffectsText}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {missingNoteLabels.length > 0 && (
                  <p className="text-[12px] text-[var(--text-tertiary)] px-0.5">
                    Not recorded: {missingNoteLabels.join(', ')}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        {onOpenInDrugsTab && (
          <div className="px-5 py-3 border-t border-[var(--separator)] flex justify-end shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenInDrugsTab();
              }}
              className={`flex items-center gap-1.5 px-3.5 h-[36px] rounded-[10px] text-[13px] font-semibold ${accent.softBg} ${accent.text} cursor-pointer active:scale-[0.98]`}
            >
              <span>Open in Drug Database</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
