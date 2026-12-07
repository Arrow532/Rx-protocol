import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  Bookmark,
  Check,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ProtocolSnippet } from '../types';
import { ACCENT_COLOR_CLASSES, AccentColorClasses } from '../utils/theme';
import { FormattedContent } from './FormattedContent';
import { htmlToPlainText } from '../utils/sanitize';
import { useVisualViewport } from '../hooks/useVisualViewport';

interface SaveSnippetModalProps {
  isOpen: boolean;
  initialTitle: string;
  html: string;
  sourceProtocolTitle?: string;
  accent?: AccentColorClasses;
  onSave: (payload: {
    title: string;
    html: string;
    sourceProtocolTitle?: string;
  }) => void;
  onClose: () => void;
}

export const SaveSnippetModal: React.FC<SaveSnippetModalProps> = ({
  isOpen,
  initialTitle,
  html,
  sourceProtocolTitle,
  accent = ACCENT_COLOR_CLASSES.blue,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState(initialTitle);
  const [error, setError] = useState<string | null>(null);
  const viewport = useVisualViewport(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setTitle(initialTitle);
    setError(null);
  }, [isOpen, initialTitle]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a name for this snippet.');
      return;
    }
    onSave({
      title: trimmed,
      html,
      sourceProtocolTitle: sourceProtocolTitle?.trim() || undefined,
    });
    onClose();
  };

  const modalContent = (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-[85] flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop print:hidden"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Save Reusable Snippet"
        className="glass-layer-modal rounded-[22px] border w-full max-w-md max-h-full sm:max-h-[88vh] flex flex-col apple-modal-enter overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--separator)] shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-[15.5px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <BookmarkPlus className={`w-4 h-4 ${accent.text} shrink-0`} />
              <span>Save Clinical Snippet</span>
            </h3>
            <p className="text-[11.5px] text-[var(--text-tertiary)] mt-0.5 truncate">
              Reuse this selection in any other protocol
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
          <div>
            <label className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1">
              Snippet Name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Sepsis Fluid Bolus, Renal Dose Note..."
              autoFocus
              className="w-full px-3 h-10 rounded-[11px] text-[16px] sm:text-[13.5px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]"
            />
            {error && (
              <p className="text-[12px] text-rose-600 dark:text-rose-400 mt-1 font-medium">
                {error}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--text-tertiary)]">
              <span className="font-medium">Selected Content Preview</span>
              {sourceProtocolTitle && (
                <span className="truncate max-w-[190px]">
                  From {sourceProtocolTitle}
                </span>
              )}
            </div>
            <div className="surface-well p-3 max-h-48 overflow-y-auto text-[13px] leading-relaxed">
              <FormattedContent content={html} className="text-[13px] leading-relaxed" />
            </div>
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
            <span>Save Snippet</span>
          </button>
        </div>
      </form>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

interface SnippetPickerModalProps {
  isOpen: boolean;
  snippets: ProtocolSnippet[];
  accent?: AccentColorClasses;
  onInsertSnippet: (snippet: ProtocolSnippet) => void;
  onDeleteSnippet?: (id: string) => void;
  onRenameSnippet?: (id: string, nextTitle: string) => void;
  onClose: () => void;
}

export const SnippetPickerModal: React.FC<SnippetPickerModalProps> = ({
  isOpen,
  snippets,
  accent = ACCENT_COLOR_CLASSES.blue,
  onInsertSnippet,
  onDeleteSnippet,
  onRenameSnippet,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const viewport = useVisualViewport(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setEditingId(null);
    setEditingTitle('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (editingId) {
          setEditingId(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, editingId, onClose]);

  const filteredSnippets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...snippets].sort((a, b) =>
      (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)
    );
    if (!q) return sorted;
    return sorted.filter((s) => {
      const plain = htmlToPlainText(s.html).toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        (s.sourceProtocolTitle || '').toLowerCase().includes(q) ||
        plain.includes(q)
      );
    });
  }, [snippets, query]);

  if (!isOpen) return null;

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed && onRenameSnippet) {
      onRenameSnippet(id, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  const modalContent = (
    <div
      onClick={onClose}
      style={
        viewport.height !== null
          ? { top: `${viewport.top}px`, height: `${viewport.height}px` }
          : undefined
      }
      className="fixed inset-x-0 top-0 h-[100dvh] z-[80] flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Saved Clinical Snippets"
        className="glass-layer-modal rounded-[22px] border w-full max-w-lg max-h-full sm:max-h-[85vh] flex flex-col overflow-hidden apple-modal-enter"
      >
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--separator)] shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-[16px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <Bookmark className={`w-4 h-4 ${accent.text} shrink-0`} />
              <span>Saved Snippets</span>
            </h3>
            <p className="text-[11.5px] text-[var(--text-tertiary)] mt-0.5">
              Tap any saved snippet to insert at your cursor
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

        <div className="px-4 py-3 border-b border-[var(--separator)] shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-tertiary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search saved snippets by title or content..."
              autoFocus
              className="w-full pl-9 pr-3 h-9 rounded-[10px] text-[16px] sm:text-[13px] bg-[var(--bg-secondary)]/75 border border-[var(--separator)] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-[#007AFF]/25 focus:border-[#007AFF]"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
          {snippets.length === 0 ? (
            <div className="py-8 text-center space-y-2 px-4">
              <div className="w-11 h-11 rounded-2xl bg-[var(--bg-secondary)] text-[var(--text-tertiary)] flex items-center justify-center mx-auto">
                <BookmarkPlus className="w-5 h-5" />
              </div>
              <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                No saved snippets yet
              </p>
              <p className="text-[12.5px] text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
                Select any text, dosing list, caution box, or table in the Protocol Editor and tap <strong className="font-semibold text-[var(--text-primary)]">Save Snippet</strong> to reuse it here.
              </p>
            </div>
          ) : filteredSnippets.length === 0 ? (
            <div className="py-8 text-center text-[13px] text-[var(--text-secondary)]">
              No saved snippets matching &ldquo;{query.trim()}&rdquo;
            </div>
          ) : (
            filteredSnippets.map((snippet) => {
              const isRenaming = editingId === snippet.id;
              const dateLabel = new Date(
                snippet.updatedAt || snippet.createdAt
              ).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
              });

              return (
                <div
                  key={snippet.id}
                  className="surface-well p-3.5 space-y-2 transition-colors hover:border-[var(--separator-strong)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingTitle}
                            onChange={(e) => setEditingTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitRename(snippet.id);
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingId(null);
                              }
                            }}
                            autoFocus
                            className="flex-1 min-w-0 px-2.5 h-8 rounded-[8px] text-[13.5px] font-semibold bg-[var(--bg-surface)] border border-[var(--separator-strong)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/25"
                          />
                          <button
                            type="button"
                            onClick={() => commitRename(snippet.id)}
                            aria-label="Save name"
                            className={`w-8 h-8 rounded-[8px] flex items-center justify-center ${accent.button} cursor-pointer shrink-0`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                            {snippet.title}
                          </div>
                          <div className="text-[11.5px] text-[var(--text-tertiary)] truncate">
                            {snippet.sourceProtocolTitle
                              ? `From ${snippet.sourceProtocolTitle} · ${dateLabel}`
                              : `Saved ${dateLabel}`}
                          </div>
                        </>
                      )}
                    </div>

                    {!isRenaming && (
                      <div className="flex items-center gap-1 shrink-0">
                        {onRenameSnippet && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(snippet.id);
                              setEditingTitle(snippet.title);
                            }}
                            title="Rename snippet"
                            aria-label={`Rename ${snippet.title}`}
                            className="w-8 h-8 flex items-center justify-center rounded-[8px] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteSnippet && (
                          <button
                            type="button"
                            onClick={() => onDeleteSnippet(snippet.id)}
                            title="Delete snippet"
                            aria-label={`Delete ${snippet.title}`}
                            className="w-8 h-8 flex items-center justify-center rounded-[8px] text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onInsertSnippet(snippet)}
                          className={`px-3 h-8 rounded-full text-[12px] font-semibold ${accent.button} transition-colors cursor-pointer active:scale-[0.97]`}
                        >
                          Insert
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => !isRenaming && onInsertSnippet(snippet)}
                    className="w-full text-left px-3 py-2 rounded-[10px] bg-[var(--bg-surface)] border border-[var(--separator)] hover:border-[#007AFF]/45 dark:hover:border-[#0A84FF]/45 transition-colors cursor-pointer max-h-28 overflow-hidden relative"
                  >
                    <FormattedContent
                      content={snippet.html}
                      className="text-[12.5px] leading-snug text-[var(--text-secondary)] pointer-events-none"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[var(--bg-surface)] to-transparent"
                    />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
