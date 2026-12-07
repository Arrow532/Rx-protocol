import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  Save,
  RotateCcw,
  AlertTriangle,
  Folder,
  Tag,
  ChevronDown,
  Layers,
  X,
} from 'lucide-react';
import { Protocol, ProtocolSnippet, Department, Specialty, AppSettings, TableContent, Drug } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { NotionEditor } from './NotionEditor';
import {
  saveProtocolDraft,
  loadProtocolDraft,
  clearProtocolDraft,
} from '../services/storage';

interface ProtocolEditorProps {
  initialProtocol?: Protocol | null;
  departments: Department[];
  specialties: Specialty[];
  drugs?: Drug[];
  snippets?: ProtocolSnippet[];
  settings: AppSettings;
  onSave: (protocol: Protocol) => void;
  onCancel: () => void;
  onQuickCreateDrug?: (drug: Drug) => void;
  onSaveSnippet?: (payload: {
    title: string;
    html: string;
    sourceProtocolTitle?: string;
  }) => void;
  onDeleteSnippet?: (id: string) => void;
  onRenameSnippet?: (id: string, nextTitle: string) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
}

const serializeProtocolFields = (fields: {
  title: string;
  departmentId: string;
  specialtyId: string;
  content: string;
  keywords: string;
}): string => JSON.stringify(fields);

const parseKeywords = (raw: string): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .forEach((k) => {
      const lower = k.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        out.push(k);
      }
    });
  return out;
};

export const ProtocolEditor: React.FC<ProtocolEditorProps> = ({
  initialProtocol,
  departments,
  specialties,
  drugs = [],
  snippets = [],
  settings,
  onSave,
  onCancel,
  onQuickCreateDrug,
  onSaveSnippet,
  onDeleteSnippet,
  onRenameSnippet,
  registerBackHandler,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  // Convert any multi-section protocol into a unified rich HTML document while preserving structure
  const getInitialContent = (prot?: Protocol | null): string => {
    if (!prot || !prot.sections || prot.sections.length === 0) return '';
    if (
      prot.sections.length === 1 &&
      (prot.sections[0].type === 'text' || typeof prot.sections[0].content === 'string')
    ) {
      return String(prot.sections[0].content || '');
    }

    return prot.sections
      .map((sec) => {
        const titleText = (sec.title || '').trim();
        const showHeading =
          titleText.length > 0 &&
          titleText !== 'Clinical Protocol' &&
          titleText !== 'Protocol Guidance';

        if (sec.type === 'warning') {
          const body =
            typeof sec.content === 'string'
              ? sec.content
              : Array.isArray(sec.content)
              ? sec.content.join(' ')
              : '';
          const headingPrefix = showHeading ? `<strong>⚠️ ${titleText}:</strong> ` : '';
          return `<blockquote class="clinical-callout-box">${headingPrefix}${body}</blockquote>`;
        }

        if (sec.type === 'checklist' && sec.checklistItems) {
          const itemsHtml = sec.checklistItems
            .map((c) => `<li>${c.text}</li>`)
            .join('');
          return `${showHeading ? `<h2>${titleText}</h2>` : ''}<ul class="clinical-checklist">${itemsHtml}</ul>`;
        }

        if (sec.type === 'table' && typeof sec.content === 'object') {
          const t = sec.content as TableContent;
          const ths = (t.headers || []).map((h) => `<th>${h}</th>`).join('');
          const trs = (t.rows || [])
            .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
            .join('');
          return `${showHeading ? `<h2>${titleText}</h2>` : ''}<div class="table-responsive-wrapper"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
        }

        let body = '';
        if (typeof sec.content === 'string') {
          body = sec.content;
        } else if (Array.isArray(sec.content)) {
          body = `<ul>${sec.content.map((item) => `<li>${item}</li>`).join('')}</ul>`;
        }
        return `${showHeading ? `<h2>${titleText}</h2>` : ''}${body}`;
      })
      .join('<p><br/></p>');
  };

  const [title, setTitle] = useState(initialProtocol?.title || '');
  const [departmentId, setDepartmentId] = useState(initialProtocol?.departmentId || '');
  const [specialtyId, setSpecialtyId] = useState(
    initialProtocol?.specialtyId || initialProtocol?.categoryId || ''
  );
  const [content, setContent] = useState<string>(() => getInitialContent(initialProtocol));
  const [keywords, setKeywords] = useState<string>(
    initialProtocol?.keywords?.join(', ') || ''
  );
  const [keywordDraft, setKeywordDraft] = useState('');

  const availableSpecialties = specialties.filter(
    (s) => !departmentId || !s.departmentId || s.departmentId === departmentId
  );
  const selectedDepartment = departments.find((d) => d.id === departmentId);
  const selectedSpecialty = availableSpecialties.find((s) => s.id === specialtyId);
  const keywordList = useMemo(() => parseKeywords(keywords), [keywords]);

  const [isEditingKeywords, setIsEditingKeywords] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showCancelPrompt, setShowCancelPrompt] = useState(false);
  const [hasRecoverableDraft, setHasRecoverableDraft] = useState(false);
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const initialSnapshotRef = useRef<string>(
    serializeProtocolFields({
      title: initialProtocol?.title || '',
      departmentId: initialProtocol?.departmentId || '',
      specialtyId: initialProtocol?.specialtyId || initialProtocol?.categoryId || '',
      content: getInitialContent(initialProtocol),
      keywords: initialProtocol?.keywords?.join(', ') || '',
    })
  );
  const notionBackHandlerRef = useRef<(() => boolean) | null>(null);
  const registerNotionBackHandler = useCallback(
    (handler: (() => boolean) | null) => {
      notionBackHandlerRef.current = handler;
    },
    []
  );
  const editorFocusRef = useRef<(() => void) | null>(null);
  const registerEditorFocus = useCallback((fn: (() => void) | null) => {
    editorFocusRef.current = fn;
  }, []);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const keywordsInputRef = useRef<HTMLInputElement>(null);

  const currentSnapshot = serializeProtocolFields({
    title,
    departmentId,
    specialtyId,
    content,
    keywords,
  });
  const hasUnsavedChanges =
    currentSnapshot !== initialSnapshotRef.current &&
    Boolean(
      title.trim() ||
        content.trim() ||
        departmentId ||
        specialtyId ||
        keywords.trim() ||
        keywordDraft.trim()
    );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const scrolled = window.scrollY > 10;
      setIsHeaderScrolled((prev) => (prev === scrolled ? prev : scrolled));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const syncHeight = () => {
      const el = titleRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    };
    syncHeight();
    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [title]);

  // Check for auto-saved draft
  useEffect(() => {
    const existingDraft = loadProtocolDraft();
    if (
      existingDraft &&
      (!initialProtocol || existingDraft.protocolId === initialProtocol.id)
    ) {
      if (
        existingDraft.title ||
        (existingDraft.sections && existingDraft.sections.length > 0)
      ) {
        setHasRecoverableDraft(true);
      }
    }
  }, [initialProtocol]);

  // Escape closes discard prompt
  useEffect(() => {
    if (!showCancelPrompt) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCancelPrompt(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCancelPrompt]);

  // Register guarded mobile hardware-back handler with App
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (showCancelPrompt) {
        setShowCancelPrompt(false);
        return true;
      }
      if (notionBackHandlerRef.current?.()) {
        return true;
      }
      if (hasUnsavedChanges) {
        setShowCancelPrompt(true);
        return true;
      }
      clearProtocolDraft();
      return false;
    });
    return () => registerBackHandler(null);
  }, [registerBackHandler, showCancelPrompt, hasUnsavedChanges]);

  // Auto-save draft only after actual edits
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    setSaveStatus('saving');

    const timer = setTimeout(() => {
      saveProtocolDraft({
        protocolId: initialProtocol?.id,
        isNew: !initialProtocol,
        title,
        departmentId,
        specialtyId,
        synonyms: initialProtocol?.synonyms || [],
        keywords: parseKeywords(
          keywordDraft.trim() ? `${keywords}, ${keywordDraft}` : keywords
        ),
        sections: [
          {
            id: 'main-sec',
            title: 'Protocol Guidance',
            type: 'text',
            content,
            order: 1,
          },
        ],
        savedAt: new Date().toISOString(),
      });
      setSaveStatus('saved');
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    hasUnsavedChanges,
    title,
    departmentId,
    specialtyId,
    content,
    keywords,
    keywordDraft,
    initialProtocol,
  ]);

  const handleRestoreDraft = () => {
    const draft = loadProtocolDraft();
    if (!draft) return;
    if (draft.title) setTitle(draft.title);
    if (draft.departmentId) setDepartmentId(draft.departmentId);
    if (draft.specialtyId) setSpecialtyId(draft.specialtyId);
    if (draft.sections && draft.sections.length > 0) {
      setContent(getInitialContent(draft as unknown as Protocol));
    }
    if (draft.keywords) setKeywords(draft.keywords.join(', '));
    setHasRecoverableDraft(false);
  };

  const handleDismissDraft = () => {
    clearProtocolDraft();
    setHasRecoverableDraft(false);
  };

  const commitKeywordDraft = useCallback(
    (rawDraft?: string) => {
      const source = rawDraft ?? keywordDraft;
      const incoming = parseKeywords(source);
      if (incoming.length === 0) {
        setKeywordDraft('');
        return;
      }
      const merged = parseKeywords(`${keywords}, ${incoming.join(', ')}`);
      setKeywords(merged.join(', '));
      setKeywordDraft('');
    },
    [keywordDraft, keywords]
  );

  const removeKeyword = (target: string) => {
    const next = keywordList.filter(
      (k) => k.toLowerCase() !== target.toLowerCase()
    );
    setKeywords(next.join(', '));
  };

  const handleSubmit = useCallback(
    (e?: React.FormEvent) => {
      if (e) e.preventDefault();

      if (!title.trim()) {
        setValidationError('Please enter a protocol title.');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => titleRef.current?.focus(), 60);
        return;
      }

      const plainBody = content
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .trim();
      if (!plainBody) {
        setValidationError(
          'Please write protocol guidelines, dosing, or treatment steps.'
        );
        setTimeout(() => editorFocusRef.current?.(), 60);
        return;
      }

      setValidationError(null);

      const finalKeywords = parseKeywords(
        keywordDraft.trim() ? `${keywords}, ${keywordDraft}` : keywords
      );

      const protocolToSave: Protocol = {
        id:
          initialProtocol?.id ||
          `prot-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        title: title.trim(),
        departmentId: departmentId || undefined,
        specialtyId: specialtyId || undefined,
        categoryId: specialtyId || undefined,
        synonyms: initialProtocol?.synonyms || [],
        keywords: finalKeywords,
        sections: [
          {
            id: 'sec-1',
            title: 'Clinical Protocol',
            type: 'text',
            content,
            order: 1,
          },
        ],
        createdAt: initialProtocol?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      clearProtocolDraft();
      onSave(protocolToSave);
    },
    [title, content, keywordDraft, keywords, initialProtocol, departmentId, specialtyId, onSave]
  );

  // Keyboard shortcut: Ctrl+S / Cmd+S to save
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSubmit]);

  const handleCancelClick = () => {
    if (hasUnsavedChanges) {
      setShowCancelPrompt(true);
    } else {
      clearProtocolDraft();
      onCancel();
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip">
      {/* Scroll-Aware Clinical Authoring Header */}
      <header
        className={`sticky top-0 z-40 px-3 sm:px-6 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 border-b transition-[background-color,border-color,backdrop-filter] duration-200 ${
          isHeaderScrolled
            ? 'glass-header border-[var(--separator)]'
            : 'bg-[var(--bg-canvas)] md:bg-[var(--bg-canvas)]/90 md:backdrop-blur-md border-[var(--separator)]/60'
        }`}
      >
        <div className="max-w-[820px] mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCancelClick}
              className={`inline-flex items-center gap-0.5 px-2 min-h-[40px] sm:min-h-[36px] rounded-[10px] text-[14.5px] sm:text-[13.5px] font-semibold ${accent.text} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0`}
            >
              <ChevronLeft className="w-5 h-5 sm:w-4 sm:h-4 -ml-1 stroke-[2.3]" />
              <span>Back</span>
            </button>

            <div className="hidden sm:flex items-center text-[12px] font-medium tabular-nums truncate">
              {saveStatus === 'saving' && (
                <span className="text-[var(--text-tertiary)]">Saving draft…</span>
              )}
              {saveStatus === 'saved' && (
                <span className="text-emerald-600 dark:text-emerald-400">
                  Draft saved
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleSubmit()}
              className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 h-9 rounded-full text-[13px] font-semibold transition-all cursor-pointer active:scale-[0.97] shrink-0 ${accent.button}`}
            >
              <Save className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Save Protocol</span>
              <span className="xs:hidden sm:hidden">Save</span>
              <kbd className="hidden md:inline-flex items-center ml-0.5 px-1.5 py-0.5 rounded-full bg-white/18 font-mono text-[10px] font-semibold text-white/90">
                ⌘S
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* Main Elevated Writing Paper Studio */}
      <main className="max-w-[820px] mx-auto px-2.5 sm:px-6 py-3 sm:py-7 space-y-3.5">
        {/* Mobile quiet draft status */}
        {saveStatus !== 'idle' && (
          <div className="sm:hidden px-1 text-[11.5px] font-medium text-right tabular-nums">
            {saveStatus === 'saving' ? (
              <span className="text-[var(--text-tertiary)]">Saving draft…</span>
            ) : (
              <span className="text-emerald-600 dark:text-emerald-400">Draft saved</span>
            )}
          </div>
        )}

        {/* Recover Draft Alert */}
        {hasRecoverableDraft && (
          <div
            className={`surface-card p-3.5 ${accent.softBg} ${accent.border} flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px]`}
          >
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-medium">
              <RotateCcw className={`w-4 h-4 shrink-0 ${accent.text}`} />
              <span>You have an unsaved draft from a previous session.</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className={`px-3.5 h-8 rounded-full text-[12.5px] font-semibold cursor-pointer ${accent.button}`}
              >
                Restore Draft
              </button>
              <button
                type="button"
                onClick={handleDismissDraft}
                className="px-3.5 h-8 rounded-full text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Validation Message */}
        {validationError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-[13px] font-medium flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        <div className="surface-card rounded-[20px] sm:rounded-[24px] p-5 sm:p-9 space-y-3.5">
          {/* Document Title */}
          <textarea
            ref={titleRef}
            rows={1}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value.replace(/[\r\n]+/g, ' '));
              if (validationError) setValidationError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                editorFocusRef.current?.();
              }
            }}
            placeholder="Untitled Protocol..."
            required
            autoFocus
            className="w-full resize-none overflow-hidden font-display text-[25px] sm:text-[32px] font-bold tracking-[-0.03em] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] bg-transparent border-none focus:outline-none leading-[1.12] block"
          />

          {/* Clean Metadata Selectors */}
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] pt-0.5">
            {/* Department Selector */}
            <div
              className={`relative inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border transition-colors focus-within:ring-2 ${accent.focusRing} ${
                selectedDepartment
                  ? `${accent.softBg} ${accent.border}`
                  : 'bg-[var(--bg-secondary)]/75 border-transparent hover:border-[var(--separator)] hover:bg-[var(--bg-secondary)]'
              }`}
            >
              <Folder
                className={`w-3.5 h-3.5 shrink-0 ${
                  selectedDepartment ? accent.text : 'text-[var(--text-tertiary)]'
                }`}
              />
              <span
                className={`max-w-[160px] sm:max-w-[200px] truncate ${
                  selectedDepartment
                    ? 'font-semibold text-[var(--text-primary)]'
                    : 'font-medium text-[var(--text-secondary)]'
                }`}
              >
                {selectedDepartment ? selectedDepartment.name : 'Department'}
              </span>
              <ChevronDown className="w-3 h-3 text-[var(--text-tertiary)] shrink-0" />
              <select
                aria-label="Department"
                value={departmentId}
                onChange={(e) => {
                  const nextDept = e.target.value;
                  setDepartmentId(nextDept);
                  if (specialtyId) {
                    const spec = specialties.find((s) => s.id === specialtyId);
                    if (
                      spec &&
                      spec.departmentId &&
                      nextDept &&
                      spec.departmentId !== nextDept
                    ) {
                      setSpecialtyId('');
                    }
                  }
                }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              >
                <option value="">No department</option>
                {departments.map((d) => (
                  <option
                    key={d.id}
                    value={d.id}
                    className="text-[var(--text-primary)] bg-[var(--bg-elevated)]"
                  >
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {availableSpecialties.length > 0 && (
              <div
                className={`relative inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border transition-colors focus-within:ring-2 ${accent.focusRing} ${
                  selectedSpecialty
                    ? `${accent.softBg} ${accent.border}`
                    : 'bg-[var(--bg-secondary)]/75 border-transparent hover:border-[var(--separator)] hover:bg-[var(--bg-secondary)]'
                }`}
              >
                <Layers
                  className={`w-3.5 h-3.5 shrink-0 ${
                    selectedSpecialty ? accent.text : 'text-[var(--text-tertiary)]'
                  }`}
                />
                <span
                  className={`max-w-[160px] sm:max-w-[200px] truncate ${
                    selectedSpecialty
                      ? 'font-semibold text-[var(--text-primary)]'
                      : 'font-medium text-[var(--text-secondary)]'
                  }`}
                >
                  {selectedSpecialty ? selectedSpecialty.name : 'Specialty'}
                </span>
                <ChevronDown className="w-3 h-3 text-[var(--text-tertiary)] shrink-0" />
                <select
                  aria-label="Specialty"
                  value={specialtyId}
                  onChange={(e) => setSpecialtyId(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                >
                  <option value="">No specialty</option>
                  {availableSpecialties.map((s) => (
                    <option
                      key={s.id}
                      value={s.id}
                      className="text-[var(--text-primary)] bg-[var(--bg-elevated)]"
                    >
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Keywords Toggle */}
            <button
              type="button"
              onClick={() => {
                setIsEditingKeywords((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => keywordsInputRef.current?.focus(), 0);
                  } else {
                    commitKeywordDraft();
                  }
                  return next;
                });
              }}
              aria-expanded={isEditingKeywords}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[10px] border transition-colors cursor-pointer ${
                isEditingKeywords || keywordList.length > 0
                  ? `${accent.softBg} ${accent.border} text-[var(--text-primary)] font-semibold`
                  : 'bg-[var(--bg-secondary)]/75 border-transparent hover:border-[var(--separator)] hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] font-medium'
              }`}
            >
              <Tag
                className={`w-3.5 h-3.5 shrink-0 ${
                  keywordList.length > 0 || isEditingKeywords
                    ? accent.text
                    : 'text-[var(--text-tertiary)]'
                }`}
              />
              <span>
                {keywordList.length > 0
                  ? `${keywordList.length} ${
                      keywordList.length === 1 ? 'keyword' : 'keywords'
                    }`
                  : 'Add keywords'}
              </span>
            </button>
          </div>

          {/* Interactive Keyword Tag Chips Drawer */}
          {isEditingKeywords && (
            <div className="pt-2.5 border-t border-[var(--separator)] space-y-2 apple-enter">
              <div className="flex flex-wrap items-center gap-1.5">
                {keywordList.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 pl-2.5 pr-1.5 h-7 rounded-[8px] bg-[var(--bg-secondary)] border border-[var(--separator)] text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => removeKeyword(kw)}
                      aria-label={`Remove keyword ${kw}`}
                      className="w-4 h-4 rounded flex items-center justify-center text-[var(--text-tertiary)] hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

                <input
                  ref={keywordsInputRef}
                  type="text"
                  aria-label="Add search keyword"
                  value={keywordDraft}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.includes(',')) {
                      const parts = val.split(',');
                      const tail = parts.pop() || '';
                      commitKeywordDraft(parts.join(','));
                      setKeywordDraft(tail);
                    } else {
                      setKeywordDraft(val);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (keywordDraft.trim()) {
                        commitKeywordDraft();
                      } else {
                        setIsEditingKeywords(false);
                      }
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      commitKeywordDraft();
                      setIsEditingKeywords(false);
                    } else if (
                      e.key === 'Backspace' &&
                      !keywordDraft &&
                      keywordList.length > 0
                    ) {
                      removeKeyword(keywordList[keywordList.length - 1]);
                    }
                  }}
                  onBlur={() => {
                    if (keywordDraft.trim()) commitKeywordDraft();
                  }}
                  placeholder={
                    keywordList.length > 0
                      ? 'Type keyword & press Enter…'
                      : 'Synonyms, abbreviations, drug names (Enter or comma)…'
                  }
                  className="flex-1 min-w-[180px] h-7 bg-transparent text-[13px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none"
                />

                <button
                  type="button"
                  onClick={() => {
                    commitKeywordDraft();
                    setIsEditingKeywords(false);
                  }}
                  className={`px-2.5 h-7 rounded-[7px] text-[12px] font-semibold ${accent.text} hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0`}
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {/* Rich Clinical Document Editor */}
          <div className="pt-1">
            <NotionEditor
              value={content}
              onChange={(newHtml) => {
                setContent(newHtml);
                if (validationError) setValidationError(null);
              }}
              drugs={drugs}
              snippets={snippets}
              protocolTitle={title}
              accent={accent}
              onQuickCreateDrug={onQuickCreateDrug}
              onSaveSnippet={onSaveSnippet}
              onDeleteSnippet={onDeleteSnippet}
              onRenameSnippet={onRenameSnippet}
              registerBackHandler={registerNotionBackHandler}
              onRegisterFocus={registerEditorFocus}
              placeholder="Type '/' for clinical blocks or '@' to insert a drug..."
              minHeight="520px"
            />
          </div>
        </div>
      </main>

      {/* Discard Confirmation Alert */}
      {showCancelPrompt &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowCancelPrompt(false)}
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 glass-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              className="glass-layer-modal rounded-[22px] max-w-sm w-full p-6 border space-y-4 apple-modal-enter"
            >
              <div className="text-center space-y-1.5">
                <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Discard unsaved edits?
                </h3>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  You have unsaved changes in this protocol. If you leave now, your latest edits won&apos;t be saved.
                </p>
              </div>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCancelPrompt(false)}
                  className="flex-1 px-4 h-10 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[13.5px] text-[var(--text-primary)] cursor-pointer transition-colors"
                >
                  Keep Writing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearProtocolDraft();
                    setShowCancelPrompt(false);
                    onCancel();
                  }}
                  className="flex-1 px-4 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
