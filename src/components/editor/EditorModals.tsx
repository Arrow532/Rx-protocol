import React, { useEffect, useMemo, useState } from 'react';
import { Link as LinkIcon, Pill, Search, X, Check, Plus, AlertTriangle } from 'lucide-react';
import { Drug, DrugFormulation, DrugFormulationType } from '../../types';
import {
  DrugPickerModalState,
  LinkModalState,
  QuickCreateDrugModalState,
} from './editorTypes';
import {
  DRUG_FORMULATION_TYPES,
  COMMON_ROUTES_BY_FORMULATION,
  formatDrugHeaderLine,
  formatDrugDosageLine,
} from '../../utils/drugFormat';
import { ACCENT_COLOR_CLASSES, AccentColorClasses } from '../../utils/theme';
import { useVisualViewport } from '../../hooks/useVisualViewport';

interface EditorLinkModalProps {
  linkModal: LinkModalState;
  setLinkModal: React.Dispatch<React.SetStateAction<LinkModalState>>;
  accent?: AccentColorClasses;
  onApplyLink: () => void;
  onClose: () => void;
}

export const EditorLinkModal: React.FC<EditorLinkModalProps> = ({
  linkModal,
  setLinkModal,
  accent = ACCENT_COLOR_CLASSES.blue,
  onApplyLink,
  onClose,
}) => {
  const viewport = useVisualViewport(linkModal.open);

  if (!linkModal.open) return null;

  return (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-80 flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="glass-layer-modal rounded-[22px] border w-full max-w-sm max-h-full flex flex-col overflow-hidden apple-modal-enter"
      >
        <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[var(--separator)]">
          <span className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <LinkIcon className={`w-4 h-4 ${accent.text}`} />
            Add Link
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
              Link URL
            </label>
            <input
              type="text"
              value={linkModal.url}
              onChange={(e) => setLinkModal({ ...linkModal, url: e.target.value })}
              placeholder="https://clinicaltrials.gov or guideline link..."
              autoFocus
              className="w-full px-3 h-10 sm:h-9 rounded-[10px] text-[16px] sm:text-[13px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
              Display Text (optional)
            </label>
            <input
              type="text"
              value={linkModal.text}
              onChange={(e) => setLinkModal({ ...linkModal, text: e.target.value })}
              placeholder="Label text..."
              className="w-full px-3 h-10 sm:h-9 rounded-[10px] text-[16px] sm:text-[13px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]"
            />
          </div>
        </div>
        <div className="shrink-0 flex justify-end gap-2 px-5 py-3.5 border-t border-[var(--separator)]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 h-9 rounded-[10px] text-[13px] font-medium bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onApplyLink}
            className={`px-3.5 h-9 rounded-[10px] text-[13px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${accent.button}`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>Insert</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface EditorDrugPickerModalProps {
  drugPickerModal: DrugPickerModalState;
  setDrugPickerModal: React.Dispatch<React.SetStateAction<DrugPickerModalState>>;
  drugsCount: number;
  filteredModalDrugs: Drug[];
  accent?: AccentColorClasses;
  onSelectFormulation: (drug: Drug, formulation: DrugFormulation) => void;
  onOpenQuickCreateDrug?: (initialName: string) => void;
  onClose: () => void;
}

export const EditorDrugPickerModal: React.FC<EditorDrugPickerModalProps> = ({
  drugPickerModal,
  setDrugPickerModal,
  drugsCount,
  filteredModalDrugs,
  accent = ACCENT_COLOR_CLASSES.blue,
  onSelectFormulation,
  onOpenQuickCreateDrug,
  onClose,
}) => {
  const viewport = useVisualViewport(drugPickerModal.open);

  if (!drugPickerModal.open) return null;

  const trimmedQuery = drugPickerModal.query.trim();

  return (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-80 flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="glass-layer-modal rounded-[22px] border w-full max-w-lg max-h-full sm:max-h-[85vh] flex flex-col overflow-hidden apple-modal-enter"
      >

        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--separator)] shrink-0">
          <span className="text-[16px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
            <Pill className={`w-4 h-4 ${accent.text}`} />
            <span>Insert Drug Format</span>
          </span>
          <div className="flex items-center gap-2">
            {onOpenQuickCreateDrug && (
              <button
                type="button"
                onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                className={`inline-flex items-center gap-1 px-3 h-8 rounded-full ${accent.softBg} ${accent.text} hover:opacity-85 text-[12px] font-semibold transition-opacity cursor-pointer whitespace-nowrap`}
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.4]" />
                <span>New Drug</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-3 border-b border-[var(--separator)] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={drugPickerModal.query}
              onChange={(e) =>
                setDrugPickerModal({ ...drugPickerModal, query: e.target.value })
              }
              placeholder="Type drug name or therapeutic class..."
              autoFocus
              className="w-full pl-9 pr-3 h-9 rounded-[10px] text-[16px] sm:text-[13px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
          {drugsCount === 0 ? (
            <div className="py-7 text-center space-y-3">
              <div className="space-y-1">
                <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                  No drugs in your database yet
                </p>
                <p className="text-[13px] text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                  Create a drug right here to save it to your formulary and insert its Rx line into this protocol.
                </p>
              </div>
              {onOpenQuickCreateDrug && (
                <button
                  type="button"
                  onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-full ${accent.button} text-[13px] font-semibold transition-colors cursor-pointer`}
                >
                  <Plus className="w-4 h-4 stroke-[2.3]" />
                  <span>
                    {trimmedQuery ? `Create "${trimmedQuery}"` : 'Quick Create Drug'}
                  </span>
                </button>
              )}
            </div>
          ) : filteredModalDrugs.length === 0 ? (
            <div className="py-7 text-center space-y-3">
              <p className="text-[13px] text-[var(--text-secondary)]">
                No drugs matching &ldquo;{trimmedQuery}&rdquo;
              </p>
              {onOpenQuickCreateDrug && (
                <button
                  type="button"
                  onClick={() => onOpenQuickCreateDrug(trimmedQuery)}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-full ${accent.button} text-[13px] font-semibold transition-colors cursor-pointer`}
                >
                  <Plus className="w-4 h-4 stroke-[2.3]" />
                  <span>Create &ldquo;{trimmedQuery}&rdquo; &amp; Insert</span>
                </button>
              )}
            </div>
          ) : (
            filteredModalDrugs.map((drug) => (
              <div
                key={drug.id}
                className="surface-well p-3.5 space-y-2"
              >
                <div>
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {drug.name}
                  </div>
                  {drug.therapeuticClass && (
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      {drug.therapeuticClass}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  {drug.formulations.map((form) => {
                    const headerLine = formatDrugHeaderLine(drug.name, form);
                    const dosageLine = formatDrugDosageLine(form);
                    return (
                      <button
                        key={form.id}
                        type="button"
                        onClick={() => onSelectFormulation(drug, form)}
                        className="w-full text-left px-3 py-2 min-h-[40px] rounded-[9px] bg-[var(--bg-surface)] border border-[var(--separator)] hover:border-[#007AFF]/50 dark:hover:border-[#0A84FF]/50 transition-colors cursor-pointer"
                      >
                        <div className="text-[13px] font-mono font-semibold text-[var(--text-primary)]">
                          {headerLine}
                        </div>
                        {dosageLine && (
                          <div className="pl-4 text-[12px] font-mono text-[var(--text-secondary)] mt-0.5">
                            {dosageLine}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

function formatInitialDrugName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (cleaned === cleaned.toLowerCase()) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return cleaned;
}

interface EditorQuickCreateDrugModalProps {
  modal: QuickCreateDrugModalState;
  existingDrugs: Drug[];
  accent?: AccentColorClasses;
  onCreateAndInsert: (drug: Drug) => void;
  onClose: () => void;
}

export const EditorQuickCreateDrugModal: React.FC<EditorQuickCreateDrugModalProps> = ({
  modal,
  existingDrugs,
  accent = ACCENT_COLOR_CLASSES.blue,
  onCreateAndInsert,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [therapeuticClass, setTherapeuticClass] = useState('');
  const [formType, setFormType] = useState<DrugFormulationType>('Tab.');
  const [strength, setStrength] = useState('');
  const [dose, setDose] = useState('');
  const [route, setRoute] = useState(COMMON_ROUTES_BY_FORMULATION['Tab.'] || 'PO');
  const [frequency, setFrequency] = useState('');
  const [error, setError] = useState<string | null>(null);
  const viewport = useVisualViewport(modal.open);

  useEffect(() => {
    if (!modal.open) return;
    setName(formatInitialDrugName(modal.initialName));
    setTherapeuticClass('');
    setFormType('Tab.');
    setStrength('');
    setDose('');
    setRoute(COMMON_ROUTES_BY_FORMULATION['Tab.'] || 'PO');
    setFrequency('');
    setError(null);
  }, [modal.open, modal.initialName]);

  const classSuggestions = useMemo(() => {
    const set = new Set<string>();
    existingDrugs.forEach((d) => {
      if (d.therapeuticClass?.trim()) set.add(d.therapeuticClass.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingDrugs]);

  const duplicateMatch = useMemo(() => {
    const normalized = name.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!normalized) return null;
    return (
      existingDrugs.find(
        (d) => d.name.trim().toLowerCase().replace(/\s+/g, ' ') === normalized
      ) || null
    );
  }, [existingDrugs, name]);

  if (!modal.open) return null;

  const previewFormulation: DrugFormulation = {
    id: 'preview',
    type: formType,
    strength: strength.trim(),
    dose: dose.trim(),
    route: route.trim(),
    frequency: frequency.trim(),
  };
  const previewHeader = formatDrugHeaderLine(name.trim() || 'Drug Name', previewFormulation);
  const previewDosage = formatDrugDosageLine(previewFormulation);

  const handleTypeChange = (nextType: DrugFormulationType) => {
    const prevDefaultRoute = COMMON_ROUTES_BY_FORMULATION[formType];
    const shouldAutoSwitch =
      !route.trim() || route.trim() === prevDefaultRoute;
    setFormType(nextType);
    if (shouldAutoSwitch) {
      setRoute(COMMON_ROUTES_BY_FORMULATION[nextType] || '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a generic drug name.');
      return;
    }

    const now = new Date().toISOString();
    const newFormulation: DrugFormulation = {
      id: `form-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: formType,
      strength: strength.trim(),
      dose: dose.trim(),
      route: route.trim(),
      frequency: frequency.trim(),
    };

    const newDrug: Drug = {
      id: `drug-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: trimmedName,
      therapeuticClass: therapeuticClass.trim(),
      formulations: [newFormulation],
      brandPrices: [],
      price: '',
      indication: '',
      contraindication: '',
      sideEffects: '',
      createdAt: now,
      updatedAt: now,
    };

    onCreateAndInsert(newDrug);
  };

  const inputClass =
    'w-full px-3 h-10 rounded-[11px] text-[16px] sm:text-[13px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF] transition-all';

  return (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-80 flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Quick Create Drug"
        className="glass-layer-modal rounded-[22px] border w-full max-w-md max-h-full sm:max-h-[90vh] flex flex-col apple-modal-enter overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--separator)] shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-[15.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Pill className={`w-4 h-4 ${accent.text} shrink-0`} />
              <span>Quick Create &amp; Insert Drug</span>
            </h3>
            <p className="text-[11.5px] text-[var(--text-tertiary)] mt-0.5">
              Saves to your Drug Formulary and inserts at cursor
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3.5">
          {error && (
            <div className="px-3 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Generic Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. Amikacin"
                autoFocus
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Therapeutic Class
              </label>
              <input
                type="text"
                list="quick-drug-class-list"
                value={therapeuticClass}
                onChange={(e) => setTherapeuticClass(e.target.value)}
                placeholder="e.g. Aminoglycoside"
                className={inputClass}
              />
              <datalist id="quick-drug-class-list">
                {classSuggestions.map((cls) => (
                  <option key={cls} value={cls} />
                ))}
              </datalist>
            </div>
          </div>

          {duplicateMatch && (
            <div
              role="status"
              className="px-3 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-[12px] flex items-start gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                &ldquo;{duplicateMatch.name}&rdquo; is already in your formulary. Saving will add a separate entry.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Form
              </label>
              <select
                value={formType}
                onChange={(e) => handleTypeChange(e.target.value as DrugFormulationType)}
                className={inputClass}
              >
                {DRUG_FORMULATION_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Strength
              </label>
              <input
                type="text"
                value={strength}
                onChange={(e) => setStrength(e.target.value)}
                placeholder="500mg"
                className={inputClass}
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Route
              </label>
              <input
                type="text"
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                placeholder="PO / I/V"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Dose
              </label>
              <input
                type="text"
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="1 tab / 15 mg/kg"
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-[11.5px] font-medium text-[var(--text-secondary)] mb-1">
                Frequency
              </label>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="BD / OD x 5d"
                className={inputClass}
              />
            </div>
          </div>

          {/* Live Rx Line Preview */}
          <div className="surface-well px-3.5 py-2.5 space-y-0.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
              Rx Preview
            </div>
            <div className="font-mono text-[13px] font-semibold text-[var(--text-primary)] break-words">
              {previewHeader}
            </div>
            {previewDosage && (
              <div className="pl-3.5 font-mono text-[12px] text-[var(--text-secondary)] break-words">
                {previewDosage}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--separator)] flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 h-9 rounded-full text-[13px] font-medium bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`px-4 h-9 rounded-full text-[13px] font-semibold transition-colors cursor-pointer active:scale-[0.98] inline-flex items-center gap-1.5 ${accent.button}`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.4]" />
            <span>Save &amp; Insert</span>
          </button>
        </div>
      </form>
    </div>
  );
};
