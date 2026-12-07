import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Pencil,
  Trash2,
  X,
  ShieldAlert,
  Copy,
  Check,
} from 'lucide-react';
import { Drug, DrugBrandPrice, DrugFormulation } from '../../types';
import { AccentColorClasses } from '../../utils/theme';
import {
  formatDrugHeaderLine,
  formatDrugDosageLine,
  formatDrugPlainText,
} from '../../utils/drugFormat';
import { getFormulationLabel, getResolvedBrandPrices } from './drugHelpers';
import { triggerHaptic } from '../../utils/haptics';
import { useBottomSheetDrag } from '../../hooks/useBottomSheetDrag';
import {
  SPRING_TAP,
  TAP_BUTTON,
  TAP_CHIP,
  TAP_ICON,
} from '../../utils/springs';

interface DrugMonographViewProps {
  drug: Drug;
  accent: AccentColorClasses;
  onClose: () => void;
  onEdit: (drug: Drug) => void;
  onRequestDelete: (drug: Drug) => void;
  onCopyDose?: (text: string, label: string) => void;
}

const DrugMonographView: React.FC<DrugMonographViewProps> = ({
  drug,
  accent,
  onClose,
  onEdit,
  onRequestDelete,
  onCopyDose,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedFormId, setSelectedFormId] = useState<string | null>(
    () => drug.formulations[0]?.id ?? null
  );
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCopiedId(null);
    setSelectedFormId(drug.formulations[0]?.id ?? null);
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [drug.id]);

  const resolvedBrands: DrugBrandPrice[] = useMemo(
    () => getResolvedBrandPrices(drug),
    [drug]
  );

  const validFormIds = useMemo(
    () => new Set(drug.formulations.map((f) => f.id)),
    [drug.formulations]
  );

  const activeFormulation: DrugFormulation | undefined = useMemo(
    () =>
      drug.formulations.find((f) => f.id === selectedFormId) ||
      drug.formulations[0],
    [drug.formulations, selectedFormId]
  );

  const activeFormBrands = useMemo(() => {
    if (!activeFormulation) return resolvedBrands;
    const matched = resolvedBrands.filter(
      (bp) => bp.formulationId === activeFormulation.id
    );
    const unlinked = resolvedBrands.filter(
      (bp) => !bp.formulationId || !validFormIds.has(bp.formulationId)
    );
    return [...matched, ...unlinked];
  }, [activeFormulation, resolvedBrands, validFormIds]);

  const handleCopyFormulation = (form: DrugFormulation) => {
    triggerHaptic('light');
    const header = formatDrugHeaderLine(drug.name, form);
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
    onCopyDose?.(plain, header);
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
    onCopyDose?.(allText, `${drug.name} regimens`);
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

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-[var(--separator)] flex items-start justify-between gap-3 shrink-0 glass-header">
        <div className="min-w-0 pt-0.5">
          <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-[-0.025em] text-[var(--text-primary)] leading-[1.2] break-words">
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
            onClick={() => onEdit(drug)}
            className="w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07] transition-colors cursor-pointer"
            title="Edit drug"
            aria-label={`Edit ${drug.name}`}
          >
            <Pencil className="w-[15.5px] h-[15.5px]" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={TAP_ICON}
            transition={SPRING_TAP}
            onClick={() => onRequestDelete(drug)}
            className="w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Delete drug"
            aria-label={`Delete ${drug.name}`}
          >
            <Trash2 className="w-[15.5px] h-[15.5px]" />
          </motion.button>
          <motion.button
            type="button"
            whileTap={TAP_ICON}
            transition={SPRING_TAP}
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-[10px] bg-[var(--bg-secondary)]/85 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer ml-0.5"
            title="Close monograph"
            aria-label="Close monograph"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>
      </div>

      {/* Scrollable Content */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto px-5 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6"
      >
        {/* Preparations, Dosage & Brand Pricing */}
        <section className="space-y-2.5">
          <h3 className="apple-section-label">Preparations &amp; Dosing</h3>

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
            <div className="surface-well px-4 py-4 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[var(--text-tertiary)] italic">
                No preparations or dosing recorded yet.
              </span>
              <button
                type="button"
                onClick={() => onEdit(drug)}
                className={`text-[12.5px] font-semibold ${accent.text} hover:underline cursor-pointer shrink-0`}
              >
                Add preparation
              </button>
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

              {activeFormBrands.length > 0 && (
                <div className="pt-2.5 border-t border-[var(--separator)]/65 space-y-1.5">
                  {activeFormBrands.map((bp) => (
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

        {/* Clinical Monograph Notes */}
        <section className="space-y-2.5">
          <h3 className="apple-section-label">Clinical Notes</h3>

          {!hasAnyNotes ? (
            <div className="surface-well px-4 py-3.5 flex items-center justify-between gap-3">
              <span className="text-[13px] text-[var(--text-tertiary)] italic">
                No indication, contra-indication, or side effects recorded.
              </span>
              <button
                type="button"
                onClick={() => onEdit(drug)}
                className={`text-[12.5px] font-semibold ${accent.text} hover:underline cursor-pointer shrink-0`}
              >
                Add notes
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {contraindicationText && (
                <div className="rounded-[16px] bg-rose-500/[0.06] dark:bg-rose-500/[0.11] border border-rose-500/20 px-4 py-3.5 space-y-1">
                  <div className="apple-section-label flex items-center gap-1.5 !text-rose-600 dark:!text-rose-400">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>Contra-indication</span>
                  </div>
                  <p className="text-[13.5px] leading-[1.6] text-[var(--text-primary)] whitespace-pre-line">
                    {contraindicationText}
                  </p>
                </div>
              )}

              {(indicationText || sideEffectsText) && (
                <div className="surface-well overflow-hidden divide-y divide-[var(--separator)]">
                  {indicationText && (
                    <div className="px-4 py-3.5 space-y-1">
                      <div className="apple-section-label">Indication</div>
                      <p className="text-[13.5px] leading-[1.6] text-[var(--text-primary)] whitespace-pre-line">
                        {indicationText}
                      </p>
                    </div>
                  )}

                  {sideEffectsText && (
                    <div className="px-4 py-3.5 space-y-1">
                      <div className="apple-section-label">Side Effects</div>
                      <p className="text-[13.5px] leading-[1.6] text-[var(--text-primary)] whitespace-pre-line">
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
          )}
        </section>
      </div>
    </div>
  );
};

interface DrugMonographDrawerProps {
  drug: Drug | null;
  accent: AccentColorClasses;
  onClose: () => void;
  onEdit: (drug: Drug) => void;
  onRequestDelete: (drug: Drug) => void;
  onCopyDose?: (text: string, label: string) => void;
}

export const DrugMonographDrawer: React.FC<DrugMonographDrawerProps> = ({
  drug,
  accent,
  onClose,
  onEdit,
  onRequestDelete,
  onCopyDose,
}) => {
  const sheetDrag = useBottomSheetDrag({
    isOpen: Boolean(drug),
    onClose,
  });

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

  if (!drug) return null;

  return createPortal(
    <div
      onClick={onClose}
      style={sheetDrag.backdropStyle}
      className="fixed inset-0 z-[70] flex items-end sm:items-stretch sm:justify-end glass-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={sheetDrag.sheetStyle}
        role="dialog"
        aria-modal="true"
        aria-label={`${drug.name} Monograph`}
        className="glass-layer-modal w-full sm:max-w-[540px] max-h-[92dvh] sm:max-h-screen sm:h-full rounded-t-[24px] sm:rounded-none border-t sm:border-t-0 sm:border-l flex flex-col overflow-hidden apple-sheet-enter sm:apple-modal-enter"
      >
        <div
          {...sheetDrag.dragHandleProps}
          className="pt-2.5 pb-1.5 flex items-center justify-center sm:hidden shrink-0 touch-none cursor-grab active:cursor-grabbing"
        >
          <div className="w-10 h-1.5 bg-[var(--separator-strong)] rounded-full" />
        </div>
        <DrugMonographView
          drug={drug}
          accent={accent}
          onClose={onClose}
          onEdit={onEdit}
          onRequestDelete={onRequestDelete}
          onCopyDose={onCopyDose}
        />
      </div>
    </div>,
    document.body
  );
};
