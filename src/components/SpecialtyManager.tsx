import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  ChevronUp,
  ChevronDown,
  Layers,
  X,
  AlertCircle,
} from 'lucide-react';
import { Specialty, Department, Protocol, AppSettings } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { EmptyStateArtwork } from './EmptyStateArtwork';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { useBackHandler } from '../contexts/BackNavigationContext';
import {
  SPRING_TAP,
  SPRING_GLIDE,
  TAP_BUTTON,
  TAP_ICON,
} from '../utils/springs';

interface SpecialtyManagerProps {
  specialties: Specialty[];
  departments: Department[];
  protocols: Protocol[];
  settings: AppSettings;
  onSaveSpecialties: (specialties: Specialty[]) => void;
}

export const SpecialtyManager: React.FC<SpecialtyManagerProps> = ({
  specialties,
  departments,
  protocols,
  settings,
  onSaveSpecialties,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSpecId, setEditingSpecId] = useState<string | null>(null);
  const [specName, setSpecName] = useState('');
  const [specDeptId, setSpecDeptId] = useState('');

  const [deleteWarningSpec, setDeleteWarningSpec] = useState<{
    spec: Specialty;
    linkedCount: number;
  } | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const viewport = useVisualViewport(isFormOpen);

  useBackHandler(Boolean(deleteWarningSpec), () => setDeleteWarningSpec(null), 100);
  useBackHandler(
    isFormOpen,
    () => {
      setIsFormOpen(false);
      setEditingSpecId(null);
    },
    80
  );

  useEffect(() => {
    if (!isFormOpen) return;
    const rafId = window.requestAnimationFrame(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFormOpen(false);
        setEditingSpecId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFormOpen]);

  useEffect(() => {
    if (!deleteWarningSpec) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteWarningSpec(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteWarningSpec]);

  const openAddModal = () => {
    setEditingSpecId(null);
    setSpecName('');
    setSpecDeptId('');
    setIsFormOpen(true);
  };

  const openEditModal = (spec: Specialty) => {
    setEditingSpecId(spec.id);
    setSpecName(spec.name);
    setSpecDeptId(spec.departmentId || '');
    setIsFormOpen(true);
  };

  const closeModal = () => {
    setIsFormOpen(false);
    setEditingSpecId(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = specName.trim();
    if (!trimmed) return;

    if (editingSpecId) {
      const updated = specialties.map((s) =>
        s.id === editingSpecId
          ? {
              ...s,
              name: trimmed,
              departmentId: specDeptId || undefined,
            }
          : s
      );
      onSaveSpecialties(updated);
    } else {
      const newSpec: Specialty = {
        id: `spec-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        name: trimmed,
        departmentId: specDeptId || undefined,
        order: specialties.length + 1,
      };
      onSaveSpecialties([...specialties, newSpec]);
    }

    closeModal();
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === specialties.length - 1) return;

    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const newSpecs = [...specialties];
    const temp = newSpecs[index];
    newSpecs[index] = newSpecs[targetIdx];
    newSpecs[targetIdx] = temp;

    const reordered = newSpecs.map((s, i) => ({ ...s, order: i + 1 }));
    onSaveSpecialties(reordered);
  };

  const handleDeleteRequest = (spec: Specialty) => {
    const linkedProtocols = protocols.filter(
      (p) => (p.specialtyId || p.categoryId) === spec.id
    );
    if (linkedProtocols.length > 0) {
      setDeleteWarningSpec({ spec, linkedCount: linkedProtocols.length });
    } else {
      executeDelete(spec.id);
    }
  };

  const executeDelete = (specId: string) => {
    const updated = specialties
      .filter((s) => s.id !== specId)
      .map((s, i) => ({ ...s, order: i + 1 }));
    onSaveSpecialties(updated);
    setDeleteWarningSpec(null);
  };

  return (
    <div className="space-y-5 apple-enter">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-[1.2]">
            Specialties
          </h2>
          <p className="text-[13.5px] text-[var(--text-secondary)] leading-snug">
            Create, rename, reorder, or assign clinical specialties to departments.
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={TAP_BUTTON}
          transition={SPRING_TAP}
          onClick={openAddModal}
          className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-colors cursor-pointer whitespace-nowrap shrink-0`}
        >
          <Plus className="w-4 h-4 stroke-[2.25]" />
          <span>Add Specialty</span>
        </motion.button>
      </div>

      {/* Elevated Empty State or Grouped List Container */}
      {specialties.length === 0 ? (
        <div className="surface-card empty-state-card py-14 px-6 text-center space-y-4">
          <EmptyStateArtwork kind="specialties" accentClass={accent.text} />
          <div className="space-y-1">
            <h3 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              No Specialties Yet
            </h3>
            <p className="text-[13.5px] text-[var(--text-secondary)]">
              Group protocols into subspecialties for quicker filtering during ward rounds.
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={TAP_BUTTON}
            transition={SPRING_TAP}
            onClick={openAddModal}
            className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge cursor-pointer`}
          >
            <Plus className="w-4 h-4" />
            <span>Add First Specialty</span>
          </motion.button>
        </div>
      ) : (
        <div className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
          {specialties.map((spec, index) => {
            const dept = departments.find((d) => d.id === spec.departmentId);
            const linkedCount = protocols.filter(
              (p) => (p.specialtyId || p.categoryId) === spec.id
            ).length;

            return (
              <motion.div
                key={spec.id}
                layout="position"
                transition={SPRING_GLIDE}
                className="px-4 py-3.5 hover:bg-[var(--bg-secondary)]/45 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
                    >
                      <Layers className="w-[17px] h-[17px] stroke-[1.9]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-[1.35] truncate">
                        {spec.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-[var(--text-secondary)]">
                        <span>{dept ? dept.name : 'General'}</span>
                        <span aria-hidden="true" className="text-[var(--text-tertiary)]">
                          ·
                        </span>
                        <span className="tabular-nums">
                          {linkedCount} {linkedCount === 1 ? 'protocol' : 'protocols'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => handleMove(index, 'up')}
                      disabled={index === 0}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Move Up"
                      aria-label={`Move ${spec.name} up`}
                    >
                      <ChevronUp className="w-4 h-4" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => handleMove(index, 'down')}
                      disabled={index === specialties.length - 1}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Move Down"
                      aria-label={`Move ${spec.name} down`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => openEditModal(spec)}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                      title="Edit Specialty"
                      aria-label={`Edit ${spec.name}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => handleDeleteRequest(spec)}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Specialty"
                      aria-label={`Delete ${spec.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Keyboard-Aware Add / Edit Specialty Modal */}
      {isFormOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={closeModal}
            style={
              viewport.height !== null
                ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
                : undefined
            }
            className="fixed inset-x-0 top-0 h-[100dvh] z-[75] flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
          >
            <form
              onSubmit={handleSubmitForm}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="spec-modal-title"
              className="glass-layer-modal rounded-[22px] max-w-md w-full max-h-full flex flex-col overflow-hidden border apple-modal-enter"
            >
              <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--separator)]">
                <h3
                  id="spec-modal-title"
                  className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {editingSpecId ? 'Edit Specialty' : 'New Specialty'}
                </h3>
                <motion.button
                  type="button"
                  whileTap={TAP_ICON}
                  transition={SPRING_TAP}
                  onClick={closeModal}
                  aria-label="Close form"
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="specialty-name-input"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Specialty Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="specialty-name-input"
                    type="text"
                    value={specName}
                    onChange={(e) => setSpecName(e.target.value)}
                    placeholder="e.g., Interventional Cardiology, Trauma..."
                    required
                    className={`w-full px-3.5 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-primary)] placeholder-[var(--text-tertiary)] text-[16px] sm:text-[13.5px] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="specialty-dept-select"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Assigned Department (Optional)
                  </label>
                  <select
                    id="specialty-dept-select"
                    value={specDeptId}
                    onChange={(e) => setSpecDeptId(e.target.value)}
                    className={`w-full px-3.5 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-primary)] text-[16px] sm:text-[13.5px] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                  >
                    <option value="">Across All Departments (General)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="shrink-0 flex justify-end gap-2 px-4 sm:px-5 py-3 border-t border-[var(--separator)] bg-[var(--bg-surface)]/70">
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={closeModal}
                  className="px-4 h-9 rounded-full text-[13px] font-medium bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="submit"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  className={`px-4 h-9 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge cursor-pointer`}
                >
                  {editingSpecId ? 'Save Changes' : 'Save Specialty'}
                </motion.button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Delete Specialty Warning Modal */}
      {deleteWarningSpec &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setDeleteWarningSpec(null)}
            className="fixed inset-0 z-[75] flex items-center justify-center p-4 glass-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              className="glass-layer-modal rounded-[22px] max-w-sm w-full p-6 border apple-modal-enter"
            >
              <div className="w-11 h-11 rounded-full bg-amber-500/12 text-amber-500 flex items-center justify-center mx-auto mb-3">
                <AlertCircle className="w-5 h-5" />
              </div>
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] text-center">
                Delete &ldquo;{deleteWarningSpec.spec.name}&rdquo;?
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] text-center mt-1.5 leading-relaxed">
                This specialty is linked to{' '}
                <strong className="text-[var(--text-primary)]">
                  {deleteWarningSpec.linkedCount}
                </strong>{' '}
                protocol(s). Deleting it unassigns the specialty from those protocols.
              </p>
              <div className="mt-5 flex gap-2.5">
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => setDeleteWarningSpec(null)}
                  className="flex-1 px-4 h-10 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[13.5px] text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => executeDelete(deleteWarningSpec.spec.id)}
                  className="flex-1 px-4 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer"
                >
                  Delete
                </motion.button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
