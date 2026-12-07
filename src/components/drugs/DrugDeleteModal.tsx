import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Trash2 } from 'lucide-react';
import { Drug } from '../../types';

interface DrugDeleteModalProps {
  drug: Drug | null;
  onCancel: () => void;
  onConfirm: () => void;
}

export const DrugDeleteModal: React.FC<DrugDeleteModalProps> = ({
  drug,
  onCancel,
  onConfirm,
}) => {
  useEffect(() => {
    if (!drug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [drug, onCancel]);

  if (!drug) return null;

  return createPortal(
    <div
      onClick={onCancel}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 glass-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        className="glass-layer-modal rounded-[22px] max-w-sm w-full p-5 border space-y-4 apple-modal-enter"
      >
        <div className="w-11 h-11 rounded-full bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto">
          <Trash2 className="w-5 h-5" />
        </div>
        <div className="text-center space-y-1">
          <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            Delete &ldquo;{drug.name}&rdquo;?
          </h3>
          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
            This removes the drug from your offline database. Saved protocols retain their written text.
          </p>
        </div>
        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 h-10 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[13.5px] text-[var(--text-primary)] transition-all active:scale-[0.98] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 px-4 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-all active:scale-[0.98] cursor-pointer"
          >
            Delete
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
