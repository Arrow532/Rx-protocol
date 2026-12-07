import React, { useState, useMemo, useEffect, useRef, useCallback, useDeferredValue } from 'react';
import { Plus } from 'lucide-react';
import {
  Drug,
  DrugFormulation,
  DrugFormulationType,
  DrugBrandPrice,
  AppSettings,
} from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { COMMON_ROUTES_BY_FORMULATION } from '../utils/drugFormat';
import { searchDrugs } from '../services/search';
import {
  createEmptyFormulation,
  createEmptyBrandPrice,
  parseLegacyBrandPrices,
} from './drugs/drugHelpers';
import { DrugListViews, getDrugIndexLetter } from './drugs/DrugListViews';
import { DrugAlphabetScrubber } from './drugs/DrugAlphabetScrubber';
import { DrugMonographDrawer } from './drugs/DrugMonographDrawer';
import { DrugEditorModal } from './drugs/DrugEditorModal';
import { DrugDeleteModal } from './drugs/DrugDeleteModal';
import { EmptyStateArtwork } from './EmptyStateArtwork';
import { useBackHandler } from '../contexts/BackNavigationContext';

interface DrugDatabasePageProps {
  drugs: Drug[];
  settings: AppSettings;
  initialQuery?: string;
  initialSelectedClass?: string;
  resetViewSignal?: number;
  openAddSignal?: number;
  onSelectedClassChange?: (cls: string) => void;
  onClearAllFilters?: () => void;
  onSaveDrugs: (updatedDrugs: Drug[]) => void;
  onShowToast: (
    msg: string,
    options?: { undoLabel?: string; onUndo?: () => void }
  ) => void;
}

const normalizeDrugName = (name: string): string =>
  name.trim().toLowerCase().replace(/\s+/g, ' ');

const serializeDrugDraft = (draft: {
  name: string;
  therapeuticClass: string;
  formulations: DrugFormulation[];
  brandPrices: DrugBrandPrice[];
  indication: string;
  contraindication: string;
  sideEffects: string;
}): string => JSON.stringify(draft);

export const DrugDatabasePage: React.FC<DrugDatabasePageProps> = ({
  drugs,
  settings,
  initialQuery = '',
  initialSelectedClass = '',
  resetViewSignal = 0,
  openAddSignal = 0,
  onSelectedClassChange,
  onClearAllFilters: onClearAllFiltersProp,
  onSaveDrugs,
  onShowToast,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [selectedClass, setSelectedClass] = useState<string>(initialSelectedClass);
  const [inspectingDrugId, setInspectingDrugId] = useState<string | null>(null);
  const [revealedFormulationIdByDrug, setRevealedFormulationIdByDrug] = useState<
    Record<string, string | null>
  >({});

  // Add/Edit Drug Sheet Modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDrugId, setEditingDrugId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('');
  const [formFormulations, setFormFormulations] = useState<DrugFormulation[]>([
    createEmptyFormulation('Inj.'),
  ]);
  const [formBrandPrices, setFormBrandPrices] = useState<DrugBrandPrice[]>([]);
  const [formIndication, setFormIndication] = useState('');
  const [formContraindication, setFormContraindication] = useState('');
  const [formSideEffects, setFormSideEffects] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const [pendingDeleteDrug, setPendingDeleteDrug] = useState<Drug | null>(null);
  const [activeIndexLetter, setActiveIndexLetter] = useState<string | null>(null);

  const drugsRef = useRef(drugs);
  drugsRef.current = drugs;
  const listContainerRef = useRef<HTMLDivElement>(null);
  const initialEditorSnapshotRef = useRef<string>('');

  const currentEditorSnapshot = useMemo(
    () =>
      serializeDrugDraft({
        name: formName,
        therapeuticClass: formClass,
        formulations: formFormulations,
        brandPrices: formBrandPrices,
        indication: formIndication,
        contraindication: formContraindication,
        sideEffects: formSideEffects,
      }),
    [
      formName,
      formClass,
      formFormulations,
      formBrandPrices,
      formIndication,
      formContraindication,
      formSideEffects,
    ]
  );

  const hasUnsavedChanges = useMemo(
    () =>
      isEditorOpen &&
      initialEditorSnapshotRef.current !== '' &&
      currentEditorSnapshot !== initialEditorSnapshotRef.current,
    [isEditorOpen, currentEditorSnapshot]
  );

  const duplicateDrugMatch = useMemo(() => {
    if (!isEditorOpen) return null;
    const normalized = normalizeDrugName(formName);
    if (!normalized) return null;
    return (
      drugs.find(
        (d) =>
          d.id !== editingDrugId && normalizeDrugName(d.name) === normalized
      ) || null
    );
  }, [isEditorOpen, formName, drugs, editingDrugId]);

  const handleRequestCloseEditor = useCallback(() => {
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
    } else {
      setShowDiscardConfirm(false);
      setIsEditorOpen(false);
    }
  }, [hasUnsavedChanges]);

  const updateSelectedClass = useCallback(
    (next: string) => {
      setSelectedClass(next);
      onSelectedClassChange?.(next);
    },
    [onSelectedClassChange]
  );

  useEffect(() => {
    setSelectedClass(initialSelectedClass);
  }, [initialSelectedClass]);

  useEffect(() => {
    if (resetViewSignal > 0) {
      setShowDiscardConfirm(false);
      setIsEditorOpen(false);
      setInspectingDrugId(null);
      setQuery('');
      setSelectedClass('');
    }
  }, [resetViewSignal]);

  useEffect(() => {
    if (openAddSignal > 0) {
      openAddModal();
    }
  }, [openAddSignal]);

  useEffect(() => {
    if (initialQuery) {
      setSelectedClass('');
      const exact = drugsRef.current.find(
        (d) => d.name.toLowerCase() === initialQuery.trim().toLowerCase()
      );
      if (exact) {
        setQuery('');
        setInspectingDrugId(exact.id);
      } else {
        setQuery(initialQuery);
      }
    } else {
      setQuery('');
    }
  }, [initialQuery]);

  // Register overlays/drawers with global Back Navigation stack
  useBackHandler(showDiscardConfirm, () => setShowDiscardConfirm(false), 100);
  useBackHandler(Boolean(pendingDeleteDrug), () => setPendingDeleteDrug(null), 100);
  useBackHandler(isEditorOpen, () => handleRequestCloseEditor(), 80);
  useBackHandler(Boolean(inspectingDrugId), () => setInspectingDrugId(null), 75);

  useEffect(() => {
    if (
      !showDiscardConfirm &&
      !isEditorOpen &&
      !pendingDeleteDrug &&
      !inspectingDrugId
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showDiscardConfirm) setShowDiscardConfirm(false);
        else if (pendingDeleteDrug) setPendingDeleteDrug(null);
        else if (isEditorOpen) handleRequestCloseEditor();
        else if (inspectingDrugId) setInspectingDrugId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showDiscardConfirm,
    isEditorOpen,
    pendingDeleteDrug,
    inspectingDrugId,
    handleRequestCloseEditor,
  ]);

  const therapeuticClasses = useMemo(() => {
    const classes = new Set<string>();
    drugs.forEach((d) => {
      if (d.therapeuticClass?.trim()) {
        classes.add(d.therapeuticClass.trim());
      }
    });
    return Array.from(classes).sort((a, b) => a.localeCompare(b));
  }, [drugs]);

  const matchedDrugResults = useMemo(() => {
    const base = selectedClass
      ? drugs.filter((d) => (d.therapeuticClass || '').trim() === selectedClass)
      : drugs;

    const results = searchDrugs(base, deferredQuery);
    if (!deferredQuery.trim()) {
      return [...results].sort((a, b) =>
        a.drug.name.localeCompare(b.drug.name, undefined, { sensitivity: 'base' })
      );
    }
    return results;
  }, [drugs, deferredQuery, selectedClass]);

  const availableIndexLetters = useMemo(() => {
    const set = new Set<string>();
    if (!deferredQuery.trim()) {
      matchedDrugResults.forEach(({ drug }) => {
        set.add(getDrugIndexLetter(drug.name));
      });
    }
    return set;
  }, [matchedDrugResults, deferredQuery]);

  const showAlphabetScrubber =
    !deferredQuery.trim() &&
    matchedDrugResults.length >= 6 &&
    availableIndexLetters.size >= 2 &&
    !isEditorOpen &&
    !inspectingDrugId &&
    !pendingDeleteDrug;

  // Keep A-Z rail softly synchronized with current scroll position
  useEffect(() => {
    if (!showAlphabetScrubber) {
      setActiveIndexLetter(null);
      return;
    }

    let rafId: number | null = null;
    const syncActiveLetter = () => {
      rafId = null;
      const container = listContainerRef.current;
      if (!container) return;

      const anchors = Array.from<HTMLElement>(
        container.querySelectorAll<HTMLElement>('[data-drug-letter]')
      ).filter((el) => el.offsetParent !== null);

      if (anchors.length === 0) return;

      const threshold = window.innerWidth < 768 ? 116 : 64;
      let current = anchors[0].dataset.drugLetter || null;
      for (const anchor of anchors) {
        if (anchor.getBoundingClientRect().top <= threshold) {
          current = anchor.dataset.drugLetter || current;
        } else {
          break;
        }
      }
      setActiveIndexLetter((prev) => (prev === current ? prev : current));
    };

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(syncActiveLetter);
    };

    syncActiveLetter();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [showAlphabetScrubber, matchedDrugResults]);

  const handleJumpToLetter = useCallback(
    (letter: string, isScrubbing: boolean) => {
      const container = listContainerRef.current;
      if (!container) return;

      const target = Array.from<HTMLElement>(
        container.querySelectorAll<HTMLElement>('[data-drug-letter]')
      ).find(
        (el) => el.dataset.drugLetter === letter && el.offsetParent !== null
      );

      if (target) {
        setActiveIndexLetter(letter);
        target.scrollIntoView({
          behavior: isScrubbing ? 'auto' : 'smooth',
          block: 'start',
        });
      }
    },
    []
  );

  const totalFormulationsCount = useMemo(
    () => drugs.reduce((sum, d) => sum + (d.formulations?.length || 0), 0),
    [drugs]
  );

  const inspectingDrug = useMemo(() => {
    if (!inspectingDrugId) return null;
    return drugs.find((d) => d.id === inspectingDrugId) || null;
  }, [drugs, inspectingDrugId]);

  const validEditorFormIds = useMemo(
    () => new Set(formFormulations.map((f) => f.id)),
    [formFormulations]
  );

  const unassignedEditorBrands = useMemo(
    () =>
      formBrandPrices.filter(
        (bp) => !bp.formulationId || !validEditorFormIds.has(bp.formulationId)
      ),
    [formBrandPrices, validEditorFormIds]
  );

  const hasActiveFilters = Boolean(query.trim() || selectedClass);

  const handleClearAllFilters = () => {
    setQuery('');
    if (onClearAllFiltersProp) {
      onClearAllFiltersProp();
    } else {
      updateSelectedClass('');
    }
  };

  const openAddModal = () => {
    const firstForm = createEmptyFormulation('Inj.');
    const initialFormulations = [firstForm];
    const initialBrandPrices = [createEmptyBrandPrice(firstForm.id)];
    initialEditorSnapshotRef.current = serializeDrugDraft({
      name: '',
      therapeuticClass: '',
      formulations: initialFormulations,
      brandPrices: initialBrandPrices,
      indication: '',
      contraindication: '',
      sideEffects: '',
    });
    setEditingDrugId(null);
    setFormName('');
    setFormClass('');
    setFormFormulations(initialFormulations);
    setFormBrandPrices(initialBrandPrices);
    setFormIndication('');
    setFormContraindication('');
    setFormSideEffects('');
    setFormError(null);
    setShowDiscardConfirm(false);
    setIsEditorOpen(true);
  };

  const openEditModal = (drug: Drug) => {
    const forms =
      drug.formulations.length > 0
        ? drug.formulations.map((f) => ({ ...f }))
        : [createEmptyFormulation('Tab.')];

    let initialBrandPrices: DrugBrandPrice[] = [];
    if (drug.brandPrices && drug.brandPrices.length > 0) {
      initialBrandPrices = drug.brandPrices.map((bp) => ({ ...bp }));
    } else if (drug.price?.trim()) {
      const parsed = parseLegacyBrandPrices(drug.price);
      const singleFormId = forms.length === 1 ? forms[0].id : undefined;
      initialBrandPrices = parsed.map((bp) => ({
        ...bp,
        ...(singleFormId ? { formulationId: singleFormId } : {}),
      }));
    }

    const initialClass = drug.therapeuticClass || '';
    const initialIndication = drug.indication || '';
    const initialContraindication = drug.contraindication || '';
    const initialSideEffects = drug.sideEffects || '';

    initialEditorSnapshotRef.current = serializeDrugDraft({
      name: drug.name,
      therapeuticClass: initialClass,
      formulations: forms,
      brandPrices: initialBrandPrices,
      indication: initialIndication,
      contraindication: initialContraindication,
      sideEffects: initialSideEffects,
    });

    setEditingDrugId(drug.id);
    setFormName(drug.name);
    setFormClass(initialClass);
    setFormFormulations(forms);
    setFormBrandPrices(initialBrandPrices);
    setFormIndication(initialIndication);
    setFormContraindication(initialContraindication);
    setFormSideEffects(initialSideEffects);
    setFormError(null);
    setShowDiscardConfirm(false);
    setIsEditorOpen(true);
  };

  const handleSwitchToExistingDrug = (existingDrug: Drug) => {
    openEditModal(existingDrug);
    onShowToast(`Opened existing "${existingDrug.name}"`);
  };

  const handleAddBrandPriceRow = (formulationId?: string) => {
    setFormBrandPrices((prev) => [...prev, createEmptyBrandPrice(formulationId)]);
  };

  const handleRemoveBrandPriceRow = (id: string) => {
    setFormBrandPrices((prev) => prev.filter((bp) => bp.id !== id));
  };

  const handleUpdateBrandPrice = (
    id: string,
    field: 'brandName' | 'price' | 'formulationId',
    val: string
  ) => {
    setFormBrandPrices((prev) =>
      prev.map((bp) => {
        if (bp.id !== id) return bp;
        if (field === 'formulationId') {
          return { ...bp, formulationId: val || undefined };
        }
        return { ...bp, [field]: val };
      })
    );
  };

  const handleAddFormulationRow = () => {
    setFormFormulations((prev) => [...prev, createEmptyFormulation('Tab.')]);
  };

  const handleRemoveFormulationRow = (id: string) => {
    if (formFormulations.length <= 1) return;
    setFormFormulations((prev) => prev.filter((f) => f.id !== id));
    setFormBrandPrices((prev) => prev.filter((bp) => bp.formulationId !== id));
  };

  const handleUpdateFormulation = (
    id: string,
    field: keyof DrugFormulation,
    val: string
  ) => {
    setFormFormulations((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        if (field === 'type') {
          const nextType = val as DrugFormulationType;
          const prevDefaultRoute = COMMON_ROUTES_BY_FORMULATION[f.type];
          const shouldAutoSwitchRoute =
            !f.route.trim() || f.route.trim() === prevDefaultRoute;
          return {
            ...f,
            type: nextType,
            route: shouldAutoSwitchRoute
              ? COMMON_ROUTES_BY_FORMULATION[nextType] || f.route
              : f.route,
          };
        }
        return { ...f, [field]: val };
      })
    );
  };

  const handleSaveDrug = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError('Please enter a generic drug name.');
      return;
    }

    const cleanedFormulations = formFormulations
      .map((f) => ({
        ...f,
        strength: f.strength.trim(),
        dose: f.dose.trim(),
        route: f.route.trim(),
        frequency: f.frequency.trim(),
      }))
      .filter((f) => f.type);

    if (cleanedFormulations.length === 0) {
      setFormError('Please add at least one formulation.');
      return;
    }

    const validFormIds = new Set(cleanedFormulations.map((f) => f.id));
    const cleanedBrandPrices: DrugBrandPrice[] = formBrandPrices
      .map((bp) => ({
        id: bp.id,
        brandName: bp.brandName.trim(),
        price: bp.price.trim(),
        ...(bp.formulationId && validFormIds.has(bp.formulationId)
          ? { formulationId: bp.formulationId }
          : {}),
      }))
      .filter((bp) => bp.brandName || bp.price);

    const legacyPriceSummary = cleanedBrandPrices
      .map((bp) => [bp.brandName, bp.price].filter(Boolean).join(' — '))
      .join(', ');

    const now = new Date().toISOString();

    if (editingDrugId) {
      const updated = drugs.map((d) =>
        d.id === editingDrugId
          ? {
              ...d,
              name: trimmedName,
              therapeuticClass: formClass.trim(),
              formulations: cleanedFormulations,
              brandPrices: cleanedBrandPrices,
              price: legacyPriceSummary,
              indication: formIndication.trim(),
              contraindication: formContraindication.trim(),
              sideEffects: formSideEffects.trim(),
              updatedAt: now,
            }
          : d
      );
      onSaveDrugs(updated);
      onShowToast('Drug updated');
    } else {
      const newDrug: Drug = {
        id: `drug-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: trimmedName,
        therapeuticClass: formClass.trim(),
        formulations: cleanedFormulations,
        brandPrices: cleanedBrandPrices,
        price: legacyPriceSummary,
        indication: formIndication.trim(),
        contraindication: formContraindication.trim(),
        sideEffects: formSideEffects.trim(),
        createdAt: now,
        updatedAt: now,
      };
      onSaveDrugs([newDrug, ...drugs]);
      onShowToast('Drug added to database');
    }

    setShowDiscardConfirm(false);
    setIsEditorOpen(false);
  };

  const handleConfirmDeleteDrug = () => {
    if (!pendingDeleteDrug) return;
    const deletedDrug = pendingDeleteDrug;
    const deletedId = deletedDrug.id;
    const deletedIndex = drugs.findIndex((d) => d.id === deletedId);
    onSaveDrugs(drugs.filter((d) => d.id !== deletedId));
    if (inspectingDrugId === deletedId) setInspectingDrugId(null);
    setPendingDeleteDrug(null);
    onShowToast(`Removed "${deletedDrug.name}"`, {
      undoLabel: 'Undo',
      onUndo: () => {
        const current = drugsRef.current;
        if (current.some((d) => d.id === deletedId)) return;
        const restored = [...current];
        const insertAt =
          deletedIndex >= 0 && deletedIndex <= restored.length
            ? deletedIndex
            : 0;
        restored.splice(insertAt, 0, deletedDrug);
        onSaveDrugs(restored);
        onShowToast('Drug restored');
      },
    });
  };

  const handleToggleRevealFormulation = (drugId: string, formulationId: string) => {
    setRevealedFormulationIdByDrug((prev) => ({
      ...prev,
      [drugId]: prev[drugId] === formulationId ? null : formulationId,
    }));
  };

  return (
    <div className="min-h-full bg-transparent">
      <div className="page-shell space-y-5 apple-enter">
        {/* Compact Native Header */}
        <header
          className={`${
            selectedClass || Boolean(query.trim()) ? 'block' : 'hidden md:block'
          } min-w-0`}
        >
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="font-display text-[26px] md:text-[29px] font-extrabold tracking-[-0.035em] text-[var(--text-primary)] leading-[1.12] truncate">
              {selectedClass || 'Drugs'}
            </h1>
            <p className="text-[12.5px] text-[var(--text-secondary)] leading-snug flex items-center gap-x-2 shrink-0">
              {hasActiveFilters ? (
                <>
                  <span className="tabular-nums">
                    {matchedDrugResults.length}{' '}
                    {matchedDrugResults.length === 1 ? 'drug' : 'drugs'}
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
                  {drugs.length} {drugs.length === 1 ? 'drug' : 'drugs'} ·{' '}
                  {totalFormulationsCount} forms
                </span>
              )}
            </p>
          </div>
        </header>

        {/* Therapeutic Class Filter Strip */}
        {drugs.length > 0 && (
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
            role="group"
            aria-label="Filter by therapeutic class"
          >
            <button
              type="button"
              onClick={() => updateSelectedClass('')}
              aria-pressed={!selectedClass}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                !selectedClass
                  ? `${accent.button} jewel-badge font-semibold`
                  : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>All ({drugs.length})</span>
            </button>

            {therapeuticClasses.map((cls) => {
              const isActive = selectedClass === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => updateSelectedClass(isActive ? '' : cls)}
                  aria-pressed={isActive}
                  className={`px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                    isActive
                      ? `${accent.button} jewel-badge font-semibold`
                      : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cls}
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State / Filter Empty State / Layered Formulary */}
        {drugs.length === 0 ? (
          <div className="surface-card empty-state-card py-14 px-6 text-center space-y-5 max-w-lg mx-auto">
            <EmptyStateArtwork kind="drugs" accentClass={accent.text} />
            <div className="space-y-1.5">
              <h2 className="font-display text-[18px] font-bold tracking-[-0.02em] text-[var(--text-primary)] leading-snug">
                Build Your Drug Formulary
              </h2>
              <p className="text-[13.5px] text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                Save medications once with preset formulations, brand names &amp; pricing, indications, and contraindications.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={openAddModal}
                className={`inline-flex items-center justify-center gap-1.5 h-10 px-5 rounded-full ${accent.button} jewel-badge text-[13.5px] font-semibold transition-transform duration-100 active:scale-[0.97] cursor-pointer shadow-xs`}
              >
                <Plus className="w-4 h-4 stroke-[2.3]" />
                <span>Add Drug</span>
              </button>
            </div>
          </div>
        ) : matchedDrugResults.length === 0 ? (
          <div className="surface-card empty-state-card py-14 px-6 text-center space-y-4 max-w-lg mx-auto my-6">
            <EmptyStateArtwork kind="search" accentClass={accent.text} />
            <div className="space-y-1.5">
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-snug">
                {query.trim()
                  ? `No drugs matching "${query.trim()}"`
                  : `No drugs in "${selectedClass}"`}
              </h2>
              <p className="text-[13.5px] text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                {query.trim() && selectedClass
                  ? `No matches found in ${selectedClass}. Try searching across all therapeutic classes or adjusting your query.`
                  : 'Try searching by generic name, brand name, formulation, route (e.g., IV, PO), or indication.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {query.trim() && selectedClass && (
                <button
                  type="button"
                  onClick={() => updateSelectedClass('')}
                  className="inline-flex items-center justify-center h-9 px-4 rounded-full filter-chip text-[13px] font-semibold text-[var(--text-primary)] transition-transform duration-100 active:scale-[0.97] cursor-pointer"
                >
                  Search all classes
                </button>
              )}
              <button
                type="button"
                onClick={handleClearAllFilters}
                className={`inline-flex items-center justify-center h-9 px-4 rounded-full filter-chip text-[13px] font-semibold ${accent.text} transition-transform duration-100 active:scale-[0.97] cursor-pointer`}
              >
                Reset filters
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={listContainerRef}
            className={showAlphabetScrubber ? 'pr-7 sm:pr-9' : undefined}
          >
            <DrugListViews
              drugResults={matchedDrugResults}
              query={deferredQuery}
              accent={accent}
              showLetterAnchors={showAlphabetScrubber}
              revealedFormulationIdByDrug={revealedFormulationIdByDrug}
              onInspectDrug={setInspectingDrugId}
              onEditDrug={openEditModal}
              onRequestDeleteDrug={setPendingDeleteDrug}
              onToggleRevealFormulation={handleToggleRevealFormulation}
              onCopyDose={(_, label) => onShowToast(`Copied ${label}`)}
            />
          </div>
        )}
      </div>

      {showAlphabetScrubber && (
        <DrugAlphabetScrubber
          availableLetters={availableIndexLetters}
          activeLetter={activeIndexLetter}
          accent={accent}
          onJumpToLetter={handleJumpToLetter}
        />
      )}

      <DrugMonographDrawer
        drug={inspectingDrug}
        accent={accent}
        onClose={() => setInspectingDrugId(null)}
        onEdit={openEditModal}
        onRequestDelete={setPendingDeleteDrug}
        onCopyDose={(_, label) => onShowToast(`Copied ${label}`)}
      />

      <DrugEditorModal
        isOpen={isEditorOpen}
        editingDrugId={editingDrugId}
        accent={accent}
        formName={formName}
        formClass={formClass}
        formFormulations={formFormulations}
        formBrandPrices={formBrandPrices}
        unassignedEditorBrands={unassignedEditorBrands}
        formIndication={formIndication}
        formContraindication={formContraindication}
        formSideEffects={formSideEffects}
        formError={formError}
        duplicateDrug={duplicateDrugMatch}
        hasUnsavedChanges={hasUnsavedChanges}
        showDiscardConfirm={showDiscardConfirm}
        therapeuticClasses={therapeuticClasses}
        onClose={handleRequestCloseEditor}
        onCancelDiscard={() => setShowDiscardConfirm(false)}
        onConfirmDiscard={() => {
          setShowDiscardConfirm(false);
          setIsEditorOpen(false);
        }}
        onEditExistingDrug={handleSwitchToExistingDrug}
        onSubmit={handleSaveDrug}
        onChangeName={(val) => {
          setFormName(val);
          if (formError) setFormError(null);
        }}
        onChangeClass={setFormClass}
        onChangeIndication={setFormIndication}
        onChangeContraindication={setFormContraindication}
        onChangeSideEffects={setFormSideEffects}
        onAddFormulationRow={handleAddFormulationRow}
        onRemoveFormulationRow={handleRemoveFormulationRow}
        onUpdateFormulation={handleUpdateFormulation}
        onAddBrandPriceRow={handleAddBrandPriceRow}
        onRemoveBrandPriceRow={handleRemoveBrandPriceRow}
        onUpdateBrandPrice={handleUpdateBrandPrice}
      />

      <DrugDeleteModal
        drug={pendingDeleteDrug}
        onCancel={() => setPendingDeleteDrug(null)}
        onConfirm={handleConfirmDeleteDrug}
      />
    </div>
  );
};
