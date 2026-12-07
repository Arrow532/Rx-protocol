import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Pill,
  ChevronLeft,
  Check,
  AlertTriangle,
  Plus,
  Trash2,
  Pencil,
} from 'lucide-react';
import { Drug, DrugBrandPrice, DrugFormulation } from '../../types';
import { AccentColorClasses } from '../../utils/theme';
import {
  DRUG_FORMULATION_TYPES,
  formatDrugHeaderLine,
  formatDrugDosageLine,
} from '../../utils/drugFormat';
import { getFormulationLabel } from './drugHelpers';

interface DrugEditorModalProps {
  isOpen: boolean;
  editingDrugId: string | null;
  accent: AccentColorClasses;
  formName: string;
  formClass: string;
  formFormulations: DrugFormulation[];
  formBrandPrices: DrugBrandPrice[];
  unassignedEditorBrands: DrugBrandPrice[];
  formIndication: string;
  formContraindication: string;
  formSideEffects: string;
  formError: string | null;
  duplicateDrug: Drug | null;
  hasUnsavedChanges: boolean;
  showDiscardConfirm: boolean;
  therapeuticClasses: string[];
  onClose: () => void;
  onCancelDiscard: () => void;
  onConfirmDiscard: () => void;
  onEditExistingDrug: (drug: Drug) => void;
  onSubmit: (e: React.FormEvent) => void;
  onChangeName: (val: string) => void;
  onChangeClass: (val: string) => void;
  onChangeIndication: (val: string) => void;
  onChangeContraindication: (val: string) => void;
  onChangeSideEffects: (val: string) => void;
  onAddFormulationRow: () => void;
  onRemoveFormulationRow: (id: string) => void;
  onUpdateFormulation: (
    id: string,
    field: keyof DrugFormulation,
    val: string
  ) => void;
  onAddBrandPriceRow: (formulationId?: string) => void;
  onRemoveBrandPriceRow: (id: string) => void;
  onUpdateBrandPrice: (
    id: string,
    field: 'brandName' | 'price' | 'formulationId',
    val: string
  ) => void;
}

export const DrugEditorModal: React.FC<DrugEditorModalProps> = ({
  isOpen,
  editingDrugId,
  accent,
  formName,
  formClass,
  formFormulations,
  formBrandPrices,
  unassignedEditorBrands,
  formIndication,
  formContraindication,
  formSideEffects,
  formError,
  duplicateDrug,
  hasUnsavedChanges,
  showDiscardConfirm,
  therapeuticClasses,
  onClose,
  onCancelDiscard,
  onConfirmDiscard,
  onEditExistingDrug,
  onSubmit,
  onChangeName,
  onChangeClass,
  onChangeIndication,
  onChangeContraindication,
  onChangeSideEffects,
  onAddFormulationRow,
  onRemoveFormulationRow,
  onUpdateFormulation,
  onAddBrandPriceRow,
  onRemoveBrandPriceRow,
  onUpdateBrandPrice,
}) => {
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!isOpen || showDiscardConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        formRef.current?.requestSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showDiscardConfirm]);

  if (!isOpen) return null;

  const fieldClass = `w-full px-3.5 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder} transition-all`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingDrugId ? 'Edit Drug' : 'Add New Drug'}
      className="fixed inset-0 z-[75] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden apple-enter"
    >
      {/* Sticky Translucent Full-Screen Header */}
      <header className="shrink-0 glass-header border-b border-[var(--separator)] px-4 sm:px-8 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5">
        <div className="max-w-[920px] mx-auto flex items-center justify-between gap-3 h-[42px]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className={`inline-flex items-center gap-0.5 px-3 h-[36px] -ml-2 rounded-full text-[13.5px] font-semibold ${accent.text} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer active:scale-[0.97] shrink-0`}
            >
              <ChevronLeft className="w-4 h-4 stroke-[2.2]" />
              <span>Back</span>
            </button>

            <div className="h-4 w-px bg-[var(--separator)] hidden sm:block shrink-0" />

            <h2 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] flex items-center gap-2 truncate">
              <Pill className={`w-4 h-4 shrink-0 ${accent.text}`} />
              <span className="truncate">
                {editingDrugId
                  ? `Edit ${formName.trim() || 'Drug'}`
                  : 'Add New Drug'}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="hidden sm:inline-flex items-center justify-center px-4 h-[36px] rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="drug-sheet-form"
              className={`inline-flex items-center gap-1.5 px-4 h-[36px] rounded-full text-[13px] font-semibold cursor-pointer active:scale-[0.98] whitespace-nowrap ${accent.button}`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.4]" />
              <span>{editingDrugId ? 'Save Changes' : 'Save Drug'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Full-Screen Scrollable Form Canvas */}
      <form
        ref={formRef}
        id="drug-sheet-form"
        onSubmit={onSubmit}
        className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 sm:py-9 pb-[max(3rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-[920px] mx-auto space-y-6">
          {formError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[13px] font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Section 1: Medication Identity */}
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="space-y-0.5">
              <h3 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Medication Identity
              </h3>
              <p className="text-[12.5px] text-[var(--text-tertiary)]">
                Core generic name and therapeutic classification for quick formulary lookup.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Generic Drug Name *
                </label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => onChangeName(e.target.value)}
                  placeholder="e.g. Ceftriaxone"
                  autoFocus
                  className={fieldClass}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Therapeutic Class
                </label>
                <input
                  type="text"
                  list="therapeutic-class-suggestions"
                  value={formClass}
                  onChange={(e) => onChangeClass(e.target.value)}
                  placeholder="e.g. 3rd Gen Cephalosporin"
                  className={fieldClass}
                />
                <datalist id="therapeutic-class-suggestions">
                  {therapeuticClasses.map((cls) => (
                    <option key={cls} value={cls} />
                  ))}
                </datalist>
              </div>
            </div>

            {duplicateDrug && (
              <div
                role="status"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-3 rounded-[14px] bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-[13px] font-semibold leading-snug">
                      &ldquo;{duplicateDrug.name}&rdquo; is already in your formulary
                      {duplicateDrug.formulations.length > 0 && (
                        <span className="font-normal opacity-85">
                          {' '}
                          ({duplicateDrug.formulations.length}{' '}
                          {duplicateDrug.formulations.length === 1
                            ? 'formulation'
                            : 'formulations'}
                          {duplicateDrug.therapeuticClass
                            ? ` · ${duplicateDrug.therapeuticClass}`
                            : ''}
                          )
                        </span>
                      )}
                    </p>
                    <p className="text-[12px] opacity-80 leading-snug">
                      Open the existing record to update it, or continue saving to keep a separate entry.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onEditExistingDrug(duplicateDrug)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 h-8 rounded-full bg-amber-600 hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-zinc-950 text-[12px] font-semibold transition-colors active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit Existing</span>
                </button>
              </div>
            )}
          </section>

          {/* Section 2: Formulations & Preparation-Linked Brand Pricing */}
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Formulations, Dosage &amp; Brand Pricing
                </h3>
                <p className="text-[12.5px] text-[var(--text-tertiary)]">
                  Each formulation stores its preset Rx dosage and its matching trade brands &amp; prices.
                </p>
              </div>
              <button
                type="button"
                onClick={onAddFormulationRow}
                className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-[12.5px] font-semibold ${accent.softBg} ${accent.text} hover:opacity-85 transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Formulation</span>
              </button>
            </div>

            <div className="space-y-4">
              {formFormulations.map((form, index) => {
                const formBrands = formBrandPrices.filter(
                  (bp) => bp.formulationId === form.id
                );

                return (
                  <div
                    key={form.id}
                    className="surface-well p-4 sm:p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5">
                        <span className="text-[12.5px] font-semibold text-[var(--text-secondary)] shrink-0">
                          Formulation #{index + 1}
                        </span>
                        <span className="font-mono text-[12px] text-[var(--text-tertiary)] truncate">
                          {formatDrugHeaderLine(formName || 'Drug', form)}
                          {formatDrugDosageLine(form)
                            ? ` — ${formatDrugDosageLine(form)}`
                            : ''}
                        </span>
                      </div>
                      {formFormulations.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onRemoveFormulationRow(form.id)}
                          className="text-[12px] font-medium text-rose-500 hover:text-rose-600 cursor-pointer px-3 h-7 rounded-full hover:bg-rose-500/10 transition-colors shrink-0"
                        >
                          Remove
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Type
                        </label>
                        <select
                          value={form.type}
                          onChange={(e) =>
                            onUpdateFormulation(form.id, 'type', e.target.value)
                          }
                          className="w-full px-2.5 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13px] font-medium text-[var(--text-primary)] focus:outline-none"
                        >
                          {DRUG_FORMULATION_TYPES.map((ft) => (
                            <option key={ft} value={ft}>
                              {ft}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Strength
                        </label>
                        <input
                          type="text"
                          value={form.strength}
                          onChange={(e) =>
                            onUpdateFormulation(
                              form.id,
                              'strength',
                              e.target.value
                            )
                          }
                          placeholder="1g"
                          className="w-full px-3 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13px] text-[var(--text-primary)] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Dose
                        </label>
                        <input
                          type="text"
                          value={form.dose}
                          onChange={(e) =>
                            onUpdateFormulation(form.id, 'dose', e.target.value)
                          }
                          placeholder="1 vial"
                          className="w-full px-3 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13px] text-[var(--text-primary)] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Route
                        </label>
                        <input
                          type="text"
                          value={form.route}
                          onChange={(e) =>
                            onUpdateFormulation(
                              form.id,
                              'route',
                              e.target.value
                            )
                          }
                          placeholder="I/V"
                          className="w-full px-3 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13px] text-[var(--text-primary)] focus:outline-none"
                        />
                      </div>

                      <div className="col-span-2">
                        <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                          Frequency
                        </label>
                        <input
                          type="text"
                          value={form.frequency}
                          onChange={(e) =>
                            onUpdateFormulation(
                              form.id,
                              'frequency',
                              e.target.value
                            )
                          }
                          placeholder="stat & BD / TDS"
                          className="w-full px-3 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13px] text-[var(--text-primary)] focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Brand Names & Price directly attached to this Formulation */}
                    <div className="pt-3 border-t border-[var(--separator)] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                          Brand Names &amp; Price ({getFormulationLabel(form)})
                        </span>
                        <button
                          type="button"
                          onClick={() => onAddBrandPriceRow(form.id)}
                          className={`inline-flex items-center gap-1 px-3 h-7 rounded-full text-[12px] font-semibold ${accent.text} hover:bg-[var(--bg-surface)] transition-colors cursor-pointer whitespace-nowrap`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Brand</span>
                        </button>
                      </div>

                      {formBrands.length === 0 ? (
                        <p className="text-[12px] text-[var(--text-tertiary)] italic">
                          No brands added for {getFormulationLabel(form)}.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {formBrands.map((bp, bIdx) => (
                            <div
                              key={bp.id}
                              className="grid grid-cols-[minmax(0,1fr)_120px_36px] sm:grid-cols-[minmax(0,1.4fr)_160px_36px] gap-2.5 items-center"
                            >
                              <input
                                type="text"
                                aria-label={`Brand name for ${getFormulationLabel(form)} ${bIdx + 1}`}
                                value={bp.brandName}
                                onChange={(e) =>
                                  onUpdateBrandPrice(
                                    bp.id,
                                    'brandName',
                                    e.target.value
                                  )
                                }
                                placeholder="Brand (e.g. Ceftron 1g)"
                                className={fieldClass}
                              />
                              <input
                                type="text"
                                aria-label={`Price for ${getFormulationLabel(form)} ${bIdx + 1}`}
                                value={bp.price}
                                onChange={(e) =>
                                  onUpdateBrandPrice(
                                    bp.id,
                                    'price',
                                    e.target.value
                                  )
                                }
                                placeholder="Price (e.g. 190 ৳)"
                                className={`tabular-nums ${fieldClass}`}
                              />
                              <button
                                type="button"
                                onClick={() => onRemoveBrandPriceRow(bp.id)}
                                className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                                aria-label="Remove brand"
                                title="Remove brand"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Legacy / Unassigned Brands */}
            {unassignedEditorBrands.length > 0 && (
              <div className="surface-well p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    General / Unassigned Brands
                  </span>
                  <span className="text-[11.5px] text-[var(--text-tertiary)]">
                    Assign to a formulation or keep general
                  </span>
                </div>
                <div className="space-y-2">
                  {unassignedEditorBrands.map((bp, uIdx) => (
                    <div
                      key={bp.id}
                      className="grid grid-cols-1 sm:grid-cols-[minmax(0,1.2fr)_175px_135px_36px] gap-2.5 items-center"
                    >
                      <input
                        type="text"
                        aria-label={`Unassigned brand name ${uIdx + 1}`}
                        value={bp.brandName}
                        onChange={(e) =>
                          onUpdateBrandPrice(bp.id, 'brandName', e.target.value)
                        }
                        placeholder="Brand name"
                        className={fieldClass}
                      />
                      <select
                        aria-label={`Assign preparation for brand ${uIdx + 1}`}
                        value={bp.formulationId || ''}
                        onChange={(e) =>
                          onUpdateBrandPrice(
                            bp.id,
                            'formulationId',
                            e.target.value
                          )
                        }
                        className={fieldClass}
                      >
                        <option value="">General</option>
                        {formFormulations.map((f) => (
                          <option key={f.id} value={f.id}>
                            {getFormulationLabel(f)}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-2 sm:contents">
                        <input
                          type="text"
                          aria-label={`Unassigned price ${uIdx + 1}`}
                          value={bp.price}
                          onChange={(e) =>
                            onUpdateBrandPrice(bp.id, 'price', e.target.value)
                          }
                          placeholder="Price"
                          className={`tabular-nums flex-1 ${fieldClass}`}
                        />
                        <button
                          type="button"
                          onClick={() => onRemoveBrandPriceRow(bp.id)}
                          className="w-9 h-9 flex items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
                          aria-label="Remove brand"
                          title="Remove brand"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Clinical Reference */}
          <section className="surface-card p-5 sm:p-6 space-y-4">
            <div className="space-y-0.5">
              <h3 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Clinical Notes &amp; Safety
              </h3>
              <p className="text-[12.5px] text-[var(--text-tertiary)]">
                Indications, contraindications, and adverse reaction guidance shown in the drug inspector.
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Indication
                </label>
                <textarea
                  rows={2}
                  value={formIndication}
                  onChange={(e) => onChangeIndication(e.target.value)}
                  placeholder="Primary clinical indications..."
                  className={`w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder} transition-all`}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-rose-600 dark:text-rose-400 mb-1.5">
                  Contra-indication
                </label>
                <textarea
                  rows={2}
                  value={formContraindication}
                  onChange={(e) => onChangeContraindication(e.target.value)}
                  placeholder="Absolute or relative contraindications..."
                  className={`w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder} transition-all`}
                />
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Side Effects
                </label>
                <textarea
                  rows={2}
                  value={formSideEffects}
                  onChange={(e) => onChangeSideEffects(e.target.value)}
                  placeholder="Common or serious adverse effects..."
                  className={`w-full px-3.5 py-2.5 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder} transition-all`}
                />
              </div>
            </div>
          </section>
        </div>
      </form>

      {/* Unsaved Changes Discard Confirmation Dialog */}
      {showDiscardConfirm && hasUnsavedChanges && (
        <div
          className="fixed inset-0 z-[85] glass-backdrop flex items-center justify-center p-4 animate-in fade-in duration-150"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="drug-discard-title"
          aria-describedby="drug-discard-desc"
          onClick={onCancelDiscard}
        >
          <div
            className="glass-layer-modal border rounded-[24px] max-w-sm w-full p-6 space-y-5 apple-modal-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1.5">
              <h3
                id="drug-discard-title"
                className="font-display text-[17px] font-semibold text-[var(--text-primary)] tracking-[-0.015em]"
              >
                Discard unsaved changes?
              </h3>
              <p
                id="drug-discard-desc"
                className="text-[13.5px] text-[var(--text-secondary)] leading-relaxed"
              >
                Your edits to {formName.trim() ? `"${formName.trim()}"` : 'this drug'} haven&apos;t been saved yet. If you leave now, those changes will be lost.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onCancelDiscard}
                className="px-4 h-9 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={onConfirmDiscard}
                className="px-4 h-9 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold transition-colors cursor-pointer active:scale-[0.98]"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
