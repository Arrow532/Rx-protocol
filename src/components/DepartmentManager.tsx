import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  ChevronUp,
  ChevronDown,
  X,
  AlertCircle,
} from 'lucide-react';
import { Department, Protocol, AppSettings } from '../types';
import { ACCENT_COLOR_CLASSES, DEPARTMENT_ICONS, getDepartmentIcon } from '../utils/theme';
import { EmptyStateArtwork } from './EmptyStateArtwork';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { useBackHandler } from '../contexts/BackNavigationContext';
import {
  SPRING_TAP,
  SPRING_GLIDE,
  TAP_BUTTON,
  TAP_CHIP,
  TAP_ICON,
} from '../utils/springs';

interface DepartmentManagerProps {
  departments: Department[];
  protocols: Protocol[];
  settings: AppSettings;
  onSaveDepartments: (departments: Department[]) => void;
}

export const DepartmentManager: React.FC<DepartmentManagerProps> = ({
  departments,
  protocols,
  settings,
  onSaveDepartments,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptIcon, setDeptIcon] = useState('Stethoscope');

  const [deleteWarningDept, setDeleteWarningDept] = useState<{
    dept: Department;
    linkedCount: number;
  } | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const viewport = useVisualViewport(isFormOpen);

  useBackHandler(Boolean(deleteWarningDept), () => setDeleteWarningDept(null), 100);
  useBackHandler(
    isFormOpen,
    () => {
      setIsFormOpen(false);
      setEditingDeptId(null);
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
        setEditingDeptId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFormOpen]);

  useEffect(() => {
    if (!deleteWarningDept) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteWarningDept(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [deleteWarningDept]);

  const availableIcons = Object.keys(DEPARTMENT_ICONS);

  const openAddModal = () => {
    setEditingDeptId(null);
    setDeptName('');
    setDeptIcon('Stethoscope');
    setIsFormOpen(true);
  };

  const openEditModal = (dept: Department) => {
    setEditingDeptId(dept.id);
    setDeptName(dept.name);
    setDeptIcon(dept.icon || 'Folder');
    setIsFormOpen(true);
  };

  const closeModal = () => {
    setIsFormOpen(false);
    setEditingDeptId(null);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = deptName.trim();
    if (!trimmed) return;

    if (editingDeptId) {
      const updated = departments.map((d) =>
        d.id === editingDeptId ? { ...d, name: trimmed, icon: deptIcon } : d
      );
      onSaveDepartments(updated);
    } else {
      const newDept: Department = {
        id: `dept-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
        name: trimmed,
        icon: deptIcon,
        color: 'blue',
        order: departments.length + 1,
      };
      onSaveDepartments([...departments, newDept]);
    }

    closeModal();
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === departments.length - 1) return;

    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    const newDepts = [...departments];
    const temp = newDepts[index];
    newDepts[index] = newDepts[targetIdx];
    newDepts[targetIdx] = temp;

    const reordered = newDepts.map((d, i) => ({ ...d, order: i + 1 }));
    onSaveDepartments(reordered);
  };

  const handleDeleteRequest = (dept: Department) => {
    const linkedProtocols = protocols.filter((p) => p.departmentId === dept.id);
    if (linkedProtocols.length > 0) {
      setDeleteWarningDept({ dept, linkedCount: linkedProtocols.length });
    } else {
      executeDelete(dept.id);
    }
  };

  const executeDelete = (deptId: string) => {
    const updated = departments
      .filter((d) => d.id !== deptId)
      .map((d, i) => ({ ...d, order: i + 1 }));
    onSaveDepartments(updated);
    setDeleteWarningDept(null);
  };

  return (
    <div className="space-y-5 apple-enter">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="font-display text-[19px] sm:text-[21px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-[1.2]">
            Departments
          </h2>
          <p className="text-[13.5px] text-[var(--text-secondary)] leading-snug">
            Create, rename, reorder, or remove clinical departments.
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
          <span>Add Department</span>
        </motion.button>
      </div>

      {/* Elevated Empty State or Grouped List Container */}
      {departments.length === 0 ? (
        <div className="surface-card empty-state-card py-14 px-6 text-center space-y-4">
          <EmptyStateArtwork kind="departments" accentClass={accent.text} />
          <div className="space-y-1">
            <h3 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
              No Departments Yet
            </h3>
            <p className="text-[13.5px] text-[var(--text-secondary)]">
              Organize your clinical protocols by ward, specialty unit, or hospital department.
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
            <span>Add First Department</span>
          </motion.button>
        </div>
      ) : (
        <div className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
          {departments.map((dept, index) => {
            const DeptIcon = getDepartmentIcon(dept.icon);
            const linkedCount = protocols.filter((p) => p.departmentId === dept.id).length;

            return (
              <motion.div
                key={dept.id}
                layout="position"
                transition={SPRING_GLIDE}
                className="px-4 py-3.5 hover:bg-[var(--bg-secondary)]/45 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
                    >
                      <DeptIcon className="w-[17px] h-[17px] stroke-[1.9]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-[1.35] truncate">
                        {dept.name}
                      </h3>
                      <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                        {linkedCount} {linkedCount === 1 ? 'protocol' : 'protocols'}
                      </p>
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
                      aria-label={`Move ${dept.name} up`}
                    >
                      <ChevronUp className="w-4 h-4" />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => handleMove(index, 'down')}
                      disabled={index === departments.length - 1}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      title="Move Down"
                      aria-label={`Move ${dept.name} down`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => openEditModal(dept)}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                      title="Edit Department"
                      aria-label={`Edit ${dept.name}`}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </motion.button>

                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => handleDeleteRequest(dept)}
                      className="w-8 h-8 flex items-center justify-center rounded-[10px] text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Delete Department"
                      aria-label={`Delete ${dept.name}`}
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

      {/* Keyboard-Aware Add / Edit Department Modal */}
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
              aria-labelledby="dept-modal-title"
              className="glass-layer-modal rounded-[22px] max-w-md w-full max-h-full flex flex-col overflow-hidden border apple-modal-enter"
            >
              <div className="shrink-0 flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--separator)]">
                <h3
                  id="dept-modal-title"
                  className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  {editingDeptId ? 'Edit Department' : 'New Department'}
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

              <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
                <div>
                  <label
                    htmlFor="department-name-input"
                    className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1"
                  >
                    Department Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="department-name-input"
                    type="text"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g., Cardiology, Emergency Medicine..."
                    required
                    className={`w-full px-3.5 h-10 rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-primary)] placeholder-[var(--text-tertiary)] text-[16px] sm:text-[13.5px] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5">
                    Icon <span className="text-[var(--text-tertiary)]">· {deptIcon}</span>
                  </label>
                  <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                    {availableIcons.map((iconKey) => {
                      const Icon = DEPARTMENT_ICONS[iconKey];
                      const isSelected = deptIcon === iconKey;
                      return (
                        <motion.button
                          key={iconKey}
                          type="button"
                          whileTap={TAP_CHIP}
                          transition={SPRING_TAP}
                          onClick={() => setDeptIcon(iconKey)}
                          title={iconKey}
                          aria-label={iconKey}
                          className={`h-9 rounded-[8px] border flex items-center justify-center transition-colors cursor-pointer ${
                            isSelected
                              ? `${accent.border} ${accent.softBg} ${accent.text}`
                              : 'border-[var(--separator)] bg-[var(--bg-secondary)]/65 text-[var(--text-secondary)] hover:border-[var(--separator-strong)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </motion.button>
                      );
                    })}
                  </div>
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
                  {editingDeptId ? 'Save Changes' : 'Save Department'}
                </motion.button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* Delete Department Warning Modal */}
      {deleteWarningDept &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setDeleteWarningDept(null)}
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
                Delete &ldquo;{deleteWarningDept.dept.name}&rdquo;?
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] text-center mt-1.5 leading-relaxed">
                This department has{' '}
                <strong className="text-[var(--text-primary)]">
                  {deleteWarningDept.linkedCount}
                </strong>{' '}
                protocol(s) assigned. Deleting it unassigns those protocols without deleting them.
              </p>
              <div className="mt-5 flex gap-2.5">
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => setDeleteWarningDept(null)}
                  className="flex-1 px-4 h-10 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[13.5px] text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Cancel
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => executeDelete(deleteWarningDept.dept.id)}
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
