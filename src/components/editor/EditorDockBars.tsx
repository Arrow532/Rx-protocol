import React from 'react';
import {
  Sparkles,
  Pill,
  Bookmark,
  BookmarkPlus,
  List,
  ListOrdered,
  AlertTriangle,
  Lightbulb,
  Table as TableIcon,
  Trash2,
  CheckSquare,
  Bold,
  Italic,
  Highlighter,
  Undo2,
  Redo2,
} from 'lucide-react';
import { AccentColorClasses, ACCENT_COLOR_CLASSES } from '../../utils/theme';

interface EditorTableControlsBarProps {
  inTable: boolean;
  onAddRow: () => void;
  onAddColumn: () => void;
  onDeleteRow: () => void;
  onDeleteColumn: () => void;
  onDeleteTable: () => void;
}

export const EditorTableControlsBar: React.FC<EditorTableControlsBarProps> = ({
  inTable,
  onAddRow,
  onAddColumn,
  onDeleteRow,
  onDeleteColumn,
  onDeleteTable,
}) => {
  if (!inTable) return null;

  return (
    <div
      onMouseDown={(e) => e.preventDefault()}
      className="flex items-center gap-1.5 py-1.5 px-2.5 border-t border-[var(--separator)] bg-[var(--bg-secondary)]/65 overflow-x-auto no-scrollbar text-[12px] select-none apple-enter"
    >
      <span className="apple-section-label px-1 shrink-0">Table</span>
      <button
        type="button"
        onClick={onAddRow}
        className="px-2.5 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--separator)] text-[12px] text-[var(--text-primary)] font-medium hover:bg-[var(--bg-tertiary)] cursor-pointer whitespace-nowrap shrink-0"
      >
        + Row
      </button>
      <button
        type="button"
        onClick={onAddColumn}
        className="px-2.5 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--separator)] text-[12px] text-[var(--text-primary)] font-medium hover:bg-[var(--bg-tertiary)] cursor-pointer whitespace-nowrap shrink-0"
      >
        + Col
      </button>
      <button
        type="button"
        onClick={onDeleteRow}
        className="px-2.5 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--separator)] text-[12px] text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap shrink-0"
      >
        − Row
      </button>
      <button
        type="button"
        onClick={onDeleteColumn}
        className="px-2.5 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--separator)] text-[12px] text-[var(--text-secondary)] font-medium hover:text-[var(--text-primary)] cursor-pointer whitespace-nowrap shrink-0"
      >
        − Col
      </button>
      <button
        type="button"
        onClick={onDeleteTable}
        className="ml-auto flex items-center gap-1.5 px-2.5 h-7 rounded-lg bg-rose-500/10 border border-rose-500/20 text-[12px] text-rose-500 font-medium hover:bg-rose-500/15 cursor-pointer whitespace-nowrap shrink-0"
      >
        <Trash2 className="w-3.5 h-3.5" />
        <span>Delete Table</span>
      </button>
    </div>
  );
};

interface EditorTopToolbarProps {
  accent?: AccentColorClasses;
  inTable: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenSlashMenu: () => void;
  onOpenDrugPicker: () => void;
  onOpenSnippetPicker?: () => void;
  onSaveSnippet?: () => void;
  hasSelection?: boolean;
  snippetsCount?: number;
  onExecuteCommand: (cmd: string) => void;
  onToggleWrapTag: (tagName: 'code' | 'mark') => void;
  onFormatHeading: (tag: '<h1>' | '<h2>' | '<h3>') => void;
  onToggleList: (type: 'ul' | 'ol') => void;
  onInsertChecklist: () => void;
  onInsertAlertBox: () => void;
  onInsertPearl: () => void;
  onInsertTable: () => void;
  onAddRow: () => void;
  onAddColumn: () => void;
  onDeleteRow: () => void;
  onDeleteColumn: () => void;
  onDeleteTable: () => void;
}

export const EditorTopToolbar: React.FC<EditorTopToolbarProps> = ({
  accent = ACCENT_COLOR_CLASSES.blue,
  inTable,
  onUndo,
  onRedo,
  onOpenSlashMenu,
  onOpenDrugPicker,
  onOpenSnippetPicker,
  onSaveSnippet,
  hasSelection = false,
  snippetsCount = 0,
  onExecuteCommand,
  onToggleWrapTag,
  onFormatHeading,
  onToggleList,
  onInsertChecklist,
  onInsertAlertBox,
  onInsertPearl,
  onInsertTable,
  onAddRow,
  onAddColumn,
  onDeleteRow,
  onDeleteColumn,
  onDeleteTable,
}) => {
  const iconBtnClass =
    'w-8 h-8 flex items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors shrink-0 cursor-pointer active:scale-95';

  return (
    <div
      onMouseDown={(e) => e.preventDefault()}
      className="sticky top-[calc(45px+max(0.5rem,env(safe-area-inset-top,0px)))] z-30 -mx-5 sm:-mx-9 mb-3 border-y border-[var(--separator)] bg-[var(--bg-surface)]/95 backdrop-blur-md select-none"
    >
      <div
        role="toolbar"
        aria-label="Clinical document formatting toolbar"
        className="flex items-center gap-1 px-3 sm:px-6 h-[42px] overflow-x-auto no-scrollbar text-[12px]"
      >
        {/* Primary Clinical Insert Triggers */}
        <button
          type="button"
          onClick={onOpenSlashMenu}
          className="flex items-center gap-1.5 px-2.5 h-8 rounded-[8px] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] border border-[var(--separator)] text-[12px] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
          title="Insert block (/)"
        >
          <Sparkles className={`w-3.5 h-3.5 ${accent.text}`} />
          <span>Blocks</span>
        </button>

        <button
          type="button"
          onClick={onOpenDrugPicker}
          className="flex items-center gap-1.5 px-2.5 h-8 rounded-[8px] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] border border-[var(--separator)] text-[12px] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer shrink-0 active:scale-[0.98]"
          title="Insert saved drug dosage (@)"
        >
          <Pill className={`w-3.5 h-3.5 ${accent.text}`} />
          <span>Drug</span>
        </button>

        {onOpenSnippetPicker && (
          <button
            type="button"
            onClick={onOpenSnippetPicker}
            className="flex items-center gap-1.5 px-2.5 h-8 rounded-[8px] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] border border-[var(--separator)] text-[12px] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer shrink-0 active:scale-[0.98] whitespace-nowrap"
            title="Insert saved protocol snippet"
          >
            <Bookmark className={`w-3.5 h-3.5 ${accent.text}`} />
            <span>
              {snippetsCount > 0 ? `Snippets (${snippetsCount})` : 'Snippets'}
            </span>
          </button>
        )}

        {onSaveSnippet && hasSelection && (
          <button
            type="button"
            onClick={onSaveSnippet}
            className={`flex items-center gap-1.5 px-2.5 h-8 rounded-[8px] text-[12px] font-semibold transition-all cursor-pointer shrink-0 active:scale-[0.98] whitespace-nowrap ${accent.button}`}
            title="Save selected text as reusable snippet"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Snippet</span>
          </button>
        )}

        <div className="h-4 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

        {/* History */}
        <button
          type="button"
          onClick={onUndo}
          className={iconBtnClass}
          title="Undo (⌘Z)"
          aria-label="Undo"
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRedo}
          className={iconBtnClass}
          title="Redo (⌘⇧Z)"
          aria-label="Redo"
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

        {/* Inline Emphasis */}
        <button
          type="button"
          onClick={() => onExecuteCommand('bold')}
          className={iconBtnClass}
          title="Bold (⌘B)"
          aria-label="Bold"
        >
          <Bold className="w-3.5 h-3.5 stroke-[2.4]" />
        </button>
        <button
          type="button"
          onClick={() => onExecuteCommand('italic')}
          className={iconBtnClass}
          title="Italic (⌘I)"
          aria-label="Italic"
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onToggleWrapTag('mark')}
          className="w-8 h-8 flex items-center justify-center rounded-[8px] text-amber-600 dark:text-amber-400 hover:bg-amber-500/12 transition-colors shrink-0 cursor-pointer active:scale-95"
          title="Highlight text"
          aria-label="Highlight text"
        >
          <Highlighter className="w-3.5 h-3.5" />
        </button>

        <div className="h-4 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

        {/* Headings */}
        <button
          type="button"
          onClick={() => onFormatHeading('<h1>')}
          className={`${iconBtnClass} font-mono text-[11.5px] font-bold`}
          title="Heading 1"
          aria-label="Heading 1"
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => onFormatHeading('<h2>')}
          className={`${iconBtnClass} font-mono text-[11.5px] font-bold`}
          title="Heading 2"
          aria-label="Heading 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => onFormatHeading('<h3>')}
          className={`${iconBtnClass} font-mono text-[11.5px] font-bold`}
          title="Heading 3"
          aria-label="Heading 3"
        >
          H3
        </button>

        <div className="h-4 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

        {/* Lists & Checklist */}
        <button
          type="button"
          onClick={() => onToggleList('ul')}
          className={iconBtnClass}
          title="Bullet List"
          aria-label="Bullet List"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onToggleList('ol')}
          className={iconBtnClass}
          title="Numbered List"
          aria-label="Numbered List"
        >
          <ListOrdered className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onInsertChecklist}
          className="flex items-center gap-1 px-2 h-8 rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors shrink-0 cursor-pointer active:scale-95"
          title="Interactive Checklist (/checklist)"
        >
          <CheckSquare className={`w-3.5 h-3.5 ${accent.text}`} />
          <span className="font-medium">Checklist</span>
        </button>

        <div className="h-4 w-px bg-[var(--separator)] mx-0.5 shrink-0" />

        {/* Clinical Callouts & Table */}
        <button
          type="button"
          onClick={onInsertAlertBox}
          className="flex items-center gap-1 px-2 h-8 rounded-[8px] text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 font-medium shrink-0 cursor-pointer active:scale-95"
          title="Caution / Clinical Alert box"
        >
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>Caution</span>
        </button>
        <button
          type="button"
          onClick={onInsertPearl}
          className="flex items-center gap-1 px-2 h-8 rounded-[8px] text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 font-medium shrink-0 cursor-pointer active:scale-95"
          title="Clinical Pearl box"
        >
          <Lightbulb className="w-3.5 h-3.5" />
          <span>Pearl</span>
        </button>
        <button
          type="button"
          onClick={onInsertTable}
          className="flex items-center gap-1 px-2 h-8 rounded-[8px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] font-medium shrink-0 cursor-pointer active:scale-95"
          title="Insert Dosing / Reference Table"
        >
          <TableIcon className="w-3.5 h-3.5" />
          <span>Table</span>
        </button>
      </div>

      <EditorTableControlsBar
        inTable={inTable}
        onAddRow={onAddRow}
        onAddColumn={onAddColumn}
        onDeleteRow={onDeleteRow}
        onDeleteColumn={onDeleteColumn}
        onDeleteTable={onDeleteTable}
      />
    </div>
  );
};

interface EditorFooterStatsProps {
  stats: { words: number };
}

export const EditorFooterStats: React.FC<EditorFooterStatsProps> = ({ stats }) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-[var(--separator)] text-[11.5px] text-[var(--text-tertiary)] select-none">
      <span className="hidden sm:inline">
        Type <kbd className="font-mono text-[var(--text-secondary)]">/</kbd> for clinical blocks
        <span className="mx-1.5">·</span>
        <kbd className="font-mono text-[var(--text-secondary)]">@</kbd> to insert a drug
      </span>
      <span className="sm:hidden">
        Type <kbd className="font-mono text-[var(--text-secondary)]">/</kbd> or{' '}
        <kbd className="font-mono text-[var(--text-secondary)]">@</kbd> to insert
      </span>
      <span className="ml-auto tabular-nums">
        {stats.words} {stats.words === 1 ? 'word' : 'words'}
      </span>
    </div>
  );
};
