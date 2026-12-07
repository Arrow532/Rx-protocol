import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  AlertTriangle,
  Table as TableIcon,
  Quote,
  Minus,
  Pill,
  CheckSquare,
  Lightbulb,
  Bookmark,
} from 'lucide-react';
import { Drug, DrugFormulation, ProtocolSnippet } from '../types';
import { sanitizeRichText, formatInitialRichText } from '../utils/sanitize';
import { formatDrugHtml } from '../utils/drugFormat';
import { captureSelectionSnippet } from '../utils/snippetSelection';
import { SaveSnippetModal, SnippetPickerModal } from './SnippetModals';
import { ACCENT_COLOR_CLASSES, AccentColorClasses } from '../utils/theme';
import {
  BubbleMenuState,
  DrugPickerModalState,
  DrugQuickOption,
  LinkModalState,
  PopoverMenuState,
  QuickCreateDrugModalState,
  SlashCommandItem,
} from './editor/editorTypes';
import { EditorBubbleToolbar } from './editor/EditorBubbleToolbar';
import { EditorDrugPopover, EditorSlashMenu } from './editor/EditorPopovers';
import {
  EditorDrugPickerModal,
  EditorLinkModal,
  EditorQuickCreateDrugModal,
} from './editor/EditorModals';
import { EditorTopToolbar, EditorFooterStats } from './editor/EditorDockBars';

interface NotionEditorProps {
  value: string;
  onChange: (htmlContent: string) => void;
  drugs?: Drug[];
  snippets?: ProtocolSnippet[];
  protocolTitle?: string;
  accent?: AccentColorClasses;
  onQuickCreateDrug?: (drug: Drug) => void;
  onSaveSnippet?: (payload: {
    title: string;
    html: string;
    sourceProtocolTitle?: string;
  }) => void;
  onDeleteSnippet?: (id: string) => void;
  onRenameSnippet?: (id: string, nextTitle: string) => void;
  registerBackHandler?: (handler: (() => boolean) | null) => void;
  onRegisterFocus?: (focusFn: (() => void) | null) => void;
  placeholder?: string;
  minHeight?: string;
}

const DEFAULT_TABLE_HTML = `
  <div class="table-responsive-wrapper">
    <table>
      <thead>
        <tr>
          <th>Header 1</th>
          <th>Header 2</th>
          <th>Header 3</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Item 1</td>
          <td>Description</td>
          <td>Details</td>
        </tr>
        <tr>
          <td>Item 2</td>
          <td>Description</td>
          <td>Details</td>
        </tr>
      </tbody>
    </table>
  </div>
  <p><br/></p>
`;

const DEFAULT_CALLOUT_HTML = `
  <blockquote class="clinical-callout-box">
    <strong>⚠️ Clinical Caution:</strong> Enter high-risk warning, dose ceiling, or monitoring precaution here...
  </blockquote>
  <p><br/></p>
`;

const DEFAULT_PEARL_HTML = `
  <blockquote class="clinical-callout-pearl">
    <strong>Clinical Pearl:</strong> Add bedside guidance, renal/hepatic adjustments, or evidence caveat...
  </blockquote>
  <p><br/></p>
`;

const DEFAULT_CHECKLIST_HTML = `
  <ul class="clinical-checklist">
    <li>Confirm patient identity, allergies, and baseline vitals</li>
    <li>Review renal/hepatic function prior to dosing</li>
  </ul>
  <p><br/></p>
`;

export const NotionEditor: React.FC<NotionEditorProps> = ({
  value,
  onChange,
  drugs = [],
  snippets = [],
  protocolTitle,
  accent = ACCENT_COLOR_CLASSES.blue,
  onQuickCreateDrug,
  onSaveSnippet,
  onDeleteSnippet,
  onRenameSnippet,
  registerBackHandler,
  onRegisterFocus,
  placeholder = "Type '/' for clinical blocks or '@' to insert a drug...",
  minHeight = '480px',
}) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const bubbleMenuRef = useRef<HTMLDivElement>(null);
  const slashMenuRef = useRef<HTMLDivElement>(null);
  const drugMenuRef = useRef<HTMLDivElement>(null);
  const isInternalChangeRef = useRef(false);
  const savedRangeRef = useRef<Range | null>(null);
  const nonCollapsedRangeRef = useRef<Range | null>(null);
  const activeTableCellRef = useRef<HTMLTableCellElement | null>(null);
  const [inTable, setInTable] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);

  // Floating formatting toolbar state
  const [bubbleMenu, setBubbleMenu] = useState<BubbleMenuState>({
    visible: false,
    top: 0,
    left: 0,
    hasLink: false,
    isBold: false,
    isItalic: false,
    isUnderline: false,
    isStrike: false,
    isCode: false,
    isMark: false,
    isUL: false,
    isOL: false,
  });

  // Slash command menu state
  const [slashMenu, setSlashMenu] = useState<PopoverMenuState>({
    open: false,
    query: '',
    top: 0,
    left: 0,
    selectedIndex: 0,
  });

  // '@' Inline drug quick-insert popover state
  const [drugMenu, setDrugMenu] = useState<PopoverMenuState>({
    open: false,
    query: '',
    top: 0,
    left: 0,
    selectedIndex: 0,
  });

  // Searchable Insert Drug Picker Modal state
  const [drugPickerModal, setDrugPickerModal] = useState<DrugPickerModalState>({
    open: false,
    query: '',
  });

  // Inline Quick Create Drug Modal state
  const [quickCreateDrugModal, setQuickCreateDrugModal] =
    useState<QuickCreateDrugModalState>({
      open: false,
      initialName: '',
      fromAtTrigger: false,
    });

  // Link edit popover state
  const [linkModal, setLinkModal] = useState<LinkModalState>({
    open: false,
    url: '',
    text: '',
  });

  // Reusable clinical snippets modals
  const [snippetPickerOpen, setSnippetPickerOpen] = useState(false);
  const [saveSnippetModal, setSaveSnippetModal] = useState<{
    open: boolean;
    initialTitle: string;
    html: string;
  }>({ open: false, initialTitle: '', html: '' });

  // Word stats
  const [stats, setStats] = useState({ words: 0 });
  const [isEmpty, setIsEmpty] = useState(true);

  const calculateStats = (html: string) => {
    const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    setStats({ words });
    setIsEmpty(text.length === 0);
  };

  // Register external focus callback
  useEffect(() => {
    if (!onRegisterFocus) return;
    onRegisterFocus(() => {
      editorRef.current?.focus();
    });
    return () => onRegisterFocus(null);
  }, [onRegisterFocus]);

  // Synchronize initial external value
  useEffect(() => {
    if (!editorRef.current) return;
    if (isInternalChangeRef.current) {
      isInternalChangeRef.current = false;
      return;
    }
    const currentDom = editorRef.current.innerHTML;
    const formatted = formatInitialRichText(value || '');
    if (currentDom !== formatted) {
      editorRef.current.innerHTML = formatted;
      calculateStats(formatted);
    }
  }, [value]);

  // Save selection range
  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current) {
      const anchor = sel.anchorNode;
      if (anchor && editorRef.current.contains(anchor)) {
        const range = sel.getRangeAt(0);
        savedRangeRef.current = range.cloneRange();
        if (!range.collapsed && sel.toString().trim().length > 0) {
          nonCollapsedRangeRef.current = range.cloneRange();
        }
      }
    }
  }, []);

  // Restore selection range
  const restoreSelection = useCallback(() => {
    if (!editorRef.current) return;
    const sel = window.getSelection();
    if (!sel) return;

    const range = savedRangeRef.current;
    const isRangeValid =
      range &&
      editorRef.current.contains(range.startContainer) &&
      editorRef.current.contains(range.endContainer);

    if (isRangeValid) {
      try {
        sel.removeAllRanges();
        sel.addRange(range);
        editorRef.current.focus();
        return;
      } catch {
        // fall through to end-of-editor caret placement
      }
    }

    editorRef.current.focus();
    try {
      const endRange = document.createRange();
      endRange.selectNodeContents(editorRef.current);
      endRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(endRange);
      savedRangeRef.current = endRange.cloneRange();
    } catch {
      // ignore
    }
  }, []);

  // Escape dismisses modals and bubble menu cleanly
  useEffect(() => {
    if (
      !quickCreateDrugModal.open &&
      !linkModal.open &&
      !drugPickerModal.open &&
      !snippetPickerOpen &&
      !saveSnippetModal.open &&
      !bubbleMenu.visible
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (saveSnippetModal.open) {
          setSaveSnippetModal({ open: false, initialTitle: '', html: '' });
        } else if (snippetPickerOpen) {
          setSnippetPickerOpen(false);
        } else if (quickCreateDrugModal.open) {
          setQuickCreateDrugModal({
            open: false,
            initialName: '',
            fromAtTrigger: false,
          });
        } else if (linkModal.open) {
          setLinkModal({ open: false, url: '', text: '' });
        } else if (drugPickerModal.open) {
          setDrugPickerModal({ open: false, query: '' });
        } else if (bubbleMenu.visible) {
          setBubbleMenu((prev) => ({ ...prev, visible: false }));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    saveSnippetModal.open,
    snippetPickerOpen,
    quickCreateDrugModal.open,
    linkModal.open,
    drugPickerModal.open,
    bubbleMenu.visible,
  ]);

  // Register mobile hardware-back dismissal for open editor sub-modals/popovers
  useEffect(() => {
    if (!registerBackHandler) return;
    registerBackHandler(() => {
      if (saveSnippetModal.open) {
        setSaveSnippetModal({ open: false, initialTitle: '', html: '' });
        return true;
      }
      if (snippetPickerOpen) {
        setSnippetPickerOpen(false);
        return true;
      }
      if (quickCreateDrugModal.open) {
        setQuickCreateDrugModal({
          open: false,
          initialName: '',
          fromAtTrigger: false,
        });
        return true;
      }
      if (drugPickerModal.open) {
        setDrugPickerModal({ open: false, query: '' });
        return true;
      }
      if (linkModal.open) {
        setLinkModal({ open: false, url: '', text: '' });
        return true;
      }
      if (drugMenu.open) {
        setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return true;
      }
      if (slashMenu.open) {
        setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return true;
      }
      return false;
    });
    return () => registerBackHandler(null);
  }, [
    registerBackHandler,
    saveSnippetModal.open,
    snippetPickerOpen,
    quickCreateDrugModal.open,
    drugPickerModal.open,
    linkModal.open,
    drugMenu.open,
    slashMenu.open,
  ]);

  // Compute collision-free floating formatting toolbar position + active state
  const handleSelectionChange = useCallback(() => {
    saveSelection();
    if (!editorRef.current) return;

    // Never collide with open slash/drug/modal popovers
    if (
      slashMenu.open ||
      drugMenu.open ||
      linkModal.open ||
      drugPickerModal.open ||
      quickCreateDrugModal.open ||
      snippetPickerOpen ||
      saveSnippetModal.open
    ) {
      setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) {
      setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      setHasSelection(false);
      activeTableCellRef.current = null;
      setInTable(false);
      return;
    }

    const anchor = sel.anchorNode;
    if (!anchor || !editorRef.current.contains(anchor)) {
      setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      setHasSelection(false);
      activeTableCellRef.current = null;
      setInTable(false);
      return;
    }

    // Detect if caret is inside a <td> or <th>
    let tableCheck: Node | null = anchor;
    let foundCell: HTMLTableCellElement | null = null;
    while (tableCheck && tableCheck !== editorRef.current) {
      if (tableCheck.nodeType === Node.ELEMENT_NODE) {
        const tag = (tableCheck as HTMLElement).tagName.toLowerCase();
        if (tag === 'td' || tag === 'th') {
          foundCell = tableCheck as HTMLTableCellElement;
          break;
        }
      }
      tableCheck = tableCheck.parentNode;
    }
    activeTableCellRef.current = foundCell;
    setInTable(Boolean(foundCell));

    if (sel.isCollapsed) {
      setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      setHasSelection(false);
      nonCollapsedRangeRef.current = null;
      return;
    }

    const text = sel.toString().trim();
    if (text.length === 0) {
      setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      setHasSelection(false);
      nonCollapsedRangeRef.current = null;
      return;
    }

    setHasSelection(true);

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      return;
    }

    let isBold = false;
    let isItalic = false;
    let isUnderline = false;
    let isStrike = false;
    let isUL = false;
    let isOL = false;
    let hasLink = false;
    let isCode = false;
    let isMark = false;

    try {
      isBold = document.queryCommandState('bold');
      isItalic = document.queryCommandState('italic');
      isUnderline = document.queryCommandState('underline');
      isStrike = document.queryCommandState('strikeThrough');
      isUL = document.queryCommandState('insertUnorderedList');
      isOL = document.queryCommandState('insertOrderedList');
    } catch {
      // ignore unsupported queryCommandState
    }

    let curr: Node | null = anchor;
    while (curr && curr !== editorRef.current) {
      if (curr.nodeType === Node.ELEMENT_NODE) {
        const tag = (curr as HTMLElement).tagName.toLowerCase();
        if (tag === 'a') hasLink = true;
        if (tag === 'code') isCode = true;
        if (tag === 'mark') isMark = true;
      }
      curr = curr.parentNode;
    }

    const isCoarseOrNarrow =
      window.innerWidth < 768 ||
      Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

    const vv = window.visualViewport;
    const vvTop = vv?.offsetTop ?? 0;
    const vvHeight = vv?.height ?? window.innerHeight;
    const visibleBottom = vvTop + vvHeight;

    const measuredWidth = bubbleMenuRef.current?.offsetWidth || Math.min(358, window.innerWidth - 24);
    const toolbarHeight = 44;
    const horizontalMargin = 12;
    const editorTop = editorRef.current.getBoundingClientRect().top;
    const minAboveTop = Math.max(88, vvTop + 12, editorTop - 4);
    const maxBottomTop = Math.max(vvTop + 12, visibleBottom - toolbarHeight - 12);

    let top: number;
    if (isCoarseOrNarrow) {
      if (rect.bottom + toolbarHeight + 36 < visibleBottom) {
        top = rect.bottom + 28;
      } else {
        top = rect.top - toolbarHeight - 24;
      }
      top = Math.max(vvTop + 12, Math.min(maxBottomTop, top));
    } else {
      if (
        rect.top - toolbarHeight - 10 < minAboveTop &&
        rect.bottom + toolbarHeight + 14 < visibleBottom
      ) {
        top = rect.bottom + 10;
      } else {
        top = Math.max(vvTop + 12, rect.top - toolbarHeight - 8);
      }
      top = Math.min(maxBottomTop, top);
    }

    const centeredLeft = rect.left + rect.width / 2 - measuredWidth / 2;
    const maxLeft = Math.max(horizontalMargin, window.innerWidth - measuredWidth - horizontalMargin);
    const left = Math.max(horizontalMargin, Math.min(maxLeft, centeredLeft));

    setBubbleMenu({
      visible: true,
      top,
      left,
      hasLink,
      isBold,
      isItalic,
      isUnderline,
      isStrike,
      isCode,
      isMark,
      isUL,
      isOL,
    });
  }, [
    saveSelection,
    slashMenu.open,
    drugMenu.open,
    linkModal.open,
    drugPickerModal.open,
    quickCreateDrugModal.open,
  ]);

  useEffect(() => {
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [handleSelectionChange]);

  // Keep floating toolbar anchored during scroll / resize
  useEffect(() => {
    if (!bubbleMenu.visible) return;
    let rafId = 0;
    const scheduleReposition = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        handleSelectionChange();
      });
    };
    window.addEventListener('scroll', scheduleReposition, true);
    window.addEventListener('resize', scheduleReposition);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleReposition, true);
      window.removeEventListener('resize', scheduleReposition);
    };
  }, [bubbleMenu.visible, handleSelectionChange]);

  // Emit changes upwards
  const emitChange = () => {
    if (!editorRef.current) return;
    const rawHtml = editorRef.current.innerHTML;
    const sanitized = sanitizeRichText(rawHtml);
    calculateStats(sanitized);

    isInternalChangeRef.current = true;
    onChange(sanitized);
  };

  const executeCommand = (cmd: string, val?: string) => {
    restoreSelection();
    document.execCommand(cmd, false, val);
    emitChange();
    handleSelectionChange();
  };

  const handleUndo = () => {
    editorRef.current?.focus();
    document.execCommand('undo', false);
    emitChange();
  };

  const handleRedo = () => {
    editorRef.current?.focus();
    document.execCommand('redo', false);
    emitChange();
  };

  const insertHtmlAtCursor = (html: string) => {
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    emitChange();
  };

  const handleTriggerSaveSnippet = useCallback(() => {
    const captured = captureSelectionSnippet(
      editorRef.current,
      nonCollapsedRangeRef.current || savedRangeRef.current
    );
    if (!captured) return;
    setBubbleMenu((prev) => ({ ...prev, visible: false }));
    setSaveSnippetModal({
      open: true,
      initialTitle: captured.suggestedTitle,
      html: captured.html,
    });
  }, []);

  // Contextual Table Editing Controls
  const getActiveTableParts = () => {
    const cell = activeTableCellRef.current;
    if (!cell || !editorRef.current?.contains(cell)) return null;
    const row = cell.parentElement as HTMLTableRowElement | null;
    const table = cell.closest('table') as HTMLTableElement | null;
    if (!row || !table) return null;
    return { cell, row, table };
  };

  const handleTableAddRow = () => {
    const parts = getActiveTableParts();
    if (!parts) return;
    const { row, table } = parts;
    const colCount = Math.max(1, row.cells.length);
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i++) {
      const td = document.createElement('td');
      td.innerHTML = 'Cell';
      newRow.appendChild(td);
    }
    const tbody = table.tBodies[0] || table;
    if (row.parentElement?.tagName === 'THEAD') {
      tbody.insertBefore(newRow, tbody.firstChild);
    } else {
      row.parentElement?.insertBefore(newRow, row.nextSibling);
    }
    emitChange();
  };

  const handleTableDeleteRow = () => {
    const parts = getActiveTableParts();
    if (!parts) return;
    const { row } = parts;
    if (row.parentElement?.tagName === 'THEAD') return;
    const parentSection = row.parentElement;
    if (parentSection && parentSection.children.length > 1) {
      row.remove();
      activeTableCellRef.current = null;
      setInTable(false);
    } else {
      Array.from(row.cells).forEach((c) => {
        c.textContent = '';
      });
    }
    emitChange();
  };

  const handleTableAddColumn = () => {
    const parts = getActiveTableParts();
    if (!parts) return;
    const { cell, table } = parts;
    const targetIdx = cell.cellIndex + 1;
    Array.from(table.rows).forEach((r) => {
      const isHeader = r.parentElement?.tagName === 'THEAD';
      const newCell = document.createElement(isHeader ? 'th' : 'td');
      newCell.textContent = isHeader ? 'Header' : 'Cell';
      const refNode = r.cells[targetIdx] || null;
      r.insertBefore(newCell, refNode);
    });
    emitChange();
  };

  const handleTableDeleteColumn = () => {
    const parts = getActiveTableParts();
    if (!parts) return;
    const { cell, row, table } = parts;
    if (row.cells.length <= 1) return;
    const colIdx = cell.cellIndex;
    Array.from(table.rows).forEach((r) => {
      if (colIdx < r.cells.length) {
        r.deleteCell(colIdx);
      }
    });
    activeTableCellRef.current = null;
    setInTable(false);
    emitChange();
  };

  const handleTableDeleteEntire = () => {
    const parts = getActiveTableParts();
    if (!parts) return;
    const { table } = parts;
    const wrapper = table.closest('.table-responsive-wrapper');
    if (wrapper) {
      wrapper.remove();
    } else {
      table.remove();
    }
    activeTableCellRef.current = null;
    setInTable(false);
    emitChange();
  };

  // Toggle inline code / highlight wrapper cleanly
  const toggleWrapTag = (tagName: 'code' | 'mark') => {
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !editorRef.current) return;

    let existingEl: HTMLElement | null = null;
    let curr: Node | null = sel.anchorNode;
    while (curr && curr !== editorRef.current) {
      if (curr.nodeType === Node.ELEMENT_NODE && (curr as HTMLElement).tagName.toLowerCase() === tagName) {
        existingEl = curr as HTMLElement;
        break;
      }
      curr = curr.parentNode;
    }

    if (existingEl && existingEl.parentNode) {
      const parent = existingEl.parentNode;
      const newRange = document.createRange();
      const firstChild = existingEl.firstChild;
      const lastChild = existingEl.lastChild;
      while (existingEl.firstChild) {
        parent.insertBefore(existingEl.firstChild, existingEl);
      }
      parent.removeChild(existingEl);
      if (firstChild && lastChild) {
        newRange.setStartBefore(firstChild);
        newRange.setEndAfter(lastChild);
        sel.removeAllRanges();
        sel.addRange(newRange);
      }
      emitChange();
      handleSelectionChange();
      return;
    }

    const range = sel.getRangeAt(0);
    const selectedContent = range.extractContents();
    const element = document.createElement(tagName);
    element.appendChild(selectedContent);
    range.insertNode(element);

    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(element);
    sel.addRange(newRange);

    emitChange();
    handleSelectionChange();
  };

  const removeSlashTrigger = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;

    if (node.nodeType === Node.TEXT_NODE && node.textContent) {
      const text = node.textContent;
      const caretOffset = range.startOffset;
      const textBefore = text.slice(0, caretOffset);
      const lastSlash = textBefore.lastIndexOf('/');
      if (lastSlash !== -1) {
        try {
          const deleteRange = document.createRange();
          deleteRange.setStart(node, lastSlash);
          deleteRange.setEnd(node, caretOffset);
          sel.removeAllRanges();
          sel.addRange(deleteRange);
          document.execCommand('delete', false);
          saveSelection();
          return;
        } catch {
          // fallback
        }
      }
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.textContent && el.textContent.includes('/')) {
        el.textContent = el.textContent.replace(/\/([a-zA-Z0-9_-]*)$/, '');
        saveSelection();
      }
    }
  };

  const removeAtTrigger = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;

    if (node.nodeType === Node.TEXT_NODE && node.textContent) {
      const text = node.textContent;
      const caretOffset = range.startOffset;
      const textBefore = text.slice(0, caretOffset);
      const lastAt = textBefore.lastIndexOf('@');
      if (lastAt !== -1) {
        try {
          const deleteRange = document.createRange();
          deleteRange.setStart(node, lastAt);
          deleteRange.setEnd(node, caretOffset);
          sel.removeAllRanges();
          sel.addRange(deleteRange);
          document.execCommand('delete', false);
          saveSelection();
          return;
        } catch {
          // fallback
        }
      }
    }

    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (el.textContent && el.textContent.includes('@')) {
        el.textContent = el.textContent.replace(/@([a-zA-Z0-9_.\s-]*)$/, '');
        saveSelection();
      }
    }
  };

  const insertDrugFormulation = (drug: Drug, formulation: DrugFormulation, fromAtTrigger = false) => {
    if (fromAtTrigger) {
      removeAtTrigger();
    }
    const html = formatDrugHtml(drug.name, formulation);
    insertHtmlAtCursor(html);
  };

  const openQuickCreateDrug = (initialName: string, fromAtTrigger: boolean) => {
    if (!onQuickCreateDrug) return;
    if (fromAtTrigger) {
      saveSelection();
      setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
    } else {
      setDrugPickerModal({ open: false, query: '' });
    }
    setQuickCreateDrugModal({
      open: true,
      initialName,
      fromAtTrigger,
    });
  };

  const handleQuickCreateAndInsert = (newDrug: Drug) => {
    const shouldStripAtTrigger = quickCreateDrugModal.fromAtTrigger;
    setQuickCreateDrugModal({
      open: false,
      initialName: '',
      fromAtTrigger: false,
    });
    onQuickCreateDrug?.(newDrug);

    editorRef.current?.focus();
    restoreSelection();
    const firstFormulation = newDrug.formulations[0];
    if (firstFormulation) {
      insertDrugFormulation(newDrug, firstFormulation, shouldStripAtTrigger);
    }
  };

  const slashCommands: SlashCommandItem[] = [
    {
      id: 'insert-drug',
      title: 'Insert Drug',
      subtitle: 'Pick a saved drug and insert its preset dosage format',
      icon: <Pill className="w-4 h-4 text-[#007AFF] dark:text-[#409CFF]" />,
      keywords: ['drug', 'medicine', 'rx', 'dose', 'tab', 'cap', 'inj', 'syrup'],
      action: () => {
        removeSlashTrigger();
        saveSelection();
        setDrugPickerModal({ open: true, query: '' });
      },
    },
    {
      id: 'insert-snippet',
      title: 'Insert Saved Snippet',
      subtitle:
        snippets.length > 0
          ? `Insert from ${snippets.length} saved reusable protocol clip${snippets.length === 1 ? '' : 's'}`
          : 'Reuse sections or dosing tables saved from any protocol',
      icon: <Bookmark className="w-4 h-4 text-[#007AFF] dark:text-[#409CFF]" />,
      keywords: ['snippet', 'saved', 'reuse', 'clip', 'copy', 'paste', 'block'],
      action: () => {
        removeSlashTrigger();
        saveSelection();
        setSnippetPickerOpen(true);
      },
    },
    {
      id: 'h1',
      title: 'Heading 1',
      subtitle: 'Primary clinical section (e.g., Primary Assessment)',
      icon: <Heading1 className="w-4 h-4 text-[#5856D6] dark:text-[#8E8BFF]" />,
      keywords: ['h1', 'heading', 'title', 'large', 'header'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('formatBlock', false, '<h1>');
        emitChange();
      },
    },
    {
      id: 'h2',
      title: 'Heading 2',
      subtitle: 'Guideline sub-section (e.g., Immediate First-Line Therapy)',
      icon: <Heading2 className="w-4 h-4 text-[#007AFF] dark:text-[#409CFF]" />,
      keywords: ['h2', 'subheading', 'medium', 'section'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('formatBlock', false, '<h2>');
        emitChange();
      },
    },
    {
      id: 'h3',
      title: 'Heading 3',
      subtitle: 'Sub-topic or drug category heading',
      icon: <Heading3 className="w-4 h-4 text-[#32ADE6]" />,
      keywords: ['h3', 'small', 'header', 'topic'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('formatBlock', false, '<h3>');
        emitChange();
      },
    },
    {
      id: 'checklist',
      title: 'Interactive Checklist',
      subtitle: 'Tap-to-check action steps with live progress bar',
      icon: <CheckSquare className={`w-4 h-4 ${accent.text}`} />,
      keywords: ['checklist', 'todo', 'check', 'box', 'steps', 'tasks'],
      action: () => {
        removeSlashTrigger();
        insertHtmlAtCursor(DEFAULT_CHECKLIST_HTML);
      },
    },
    {
      id: 'bullet-list',
      title: 'Bulleted List',
      subtitle: 'Differential diagnosis, symptoms, or criteria',
      icon: <List className="w-4 h-4 text-emerald-500" />,
      keywords: ['bullet', 'list', 'ul', 'points'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('insertUnorderedList', false);
        emitChange();
      },
    },
    {
      id: 'numbered-list',
      title: 'Numbered List',
      subtitle: 'Sequential treatment steps & resuscitation cycles',
      icon: <ListOrdered className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      keywords: ['numbered', 'number', 'steps', 'ol', '123'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('insertOrderedList', false);
        emitChange();
      },
    },
    {
      id: 'callout-alert',
      title: 'Clinical Caution / Alert',
      subtitle: 'High-risk warnings, contraindications & monitoring precautions',
      icon: <AlertTriangle className="w-4 h-4 text-amber-500" />,
      keywords: ['alert', 'warning', 'callout', 'box', 'caution', 'red', 'flag', 'critical', 'contraindication'],
      action: () => {
        removeSlashTrigger();
        insertHtmlAtCursor(DEFAULT_CALLOUT_HTML);
      },
    },
    {
      id: 'callout-pearl',
      title: 'Clinical Pearl Box',
      subtitle: 'Highlighted bedside pearl, renal tip, or evidence note',
      icon: <Lightbulb className="w-4 h-4 text-sky-500" />,
      keywords: ['pearl', 'tip', 'note', 'renal', 'evidence'],
      action: () => {
        removeSlashTrigger();
        insertHtmlAtCursor(DEFAULT_PEARL_HTML);
      },
    },
    {
      id: 'table',
      title: 'Table',
      subtitle: 'Insert a clean responsive table for data or guidelines',
      icon: <TableIcon className="w-4 h-4 text-[#8944AB] dark:text-[#DA8FFF]" />,
      keywords: ['table', 'grid', 'columns', 'rows', 'data', 'spreadsheet'],
      action: () => {
        removeSlashTrigger();
        insertHtmlAtCursor(DEFAULT_TABLE_HTML);
      },
    },
    {
      id: 'quote',
      title: 'Quote / Citation',
      subtitle: 'Guideline quote or consensus reference',
      icon: <Quote className="w-4 h-4 text-[var(--text-secondary)]" />,
      keywords: ['quote', 'citation', 'reference', 'blockquote'],
      action: () => {
        removeSlashTrigger();
        restoreSelection();
        document.execCommand('formatBlock', false, '<blockquote>');
        emitChange();
      },
    },
    {
      id: 'divider',
      title: 'Section Divider',
      subtitle: 'Subtle horizontal line to separate protocol phases',
      icon: <Minus className="w-4 h-4 text-[var(--text-tertiary)]" />,
      keywords: ['divider', 'hr', 'line', 'separator'],
      action: () => {
        removeSlashTrigger();
        insertHtmlAtCursor('<hr/><p><br/></p>');
      },
    },
  ];

  const filteredCommands = slashCommands.filter((c) => {
    if (!slashMenu.query) return true;
    const q = slashMenu.query.toLowerCase().replace('/', '').trim();
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.keywords.some((k) => k.toLowerCase().includes(q)) ||
      c.subtitle.toLowerCase().includes(q)
    );
  });

  const filteredDrugQuickOptions: DrugQuickOption[] = useMemo(() => {
    const q = drugMenu.query.trim().toLowerCase();
    const results: DrugQuickOption[] = [];
    for (const drug of drugs) {
      const nameMatch = !q || drug.name.toLowerCase().includes(q);
      const classMatch = !q || (drug.therapeuticClass || '').toLowerCase().includes(q);
      for (const formulation of drug.formulations) {
        const formMatch =
          !q ||
          formulation.type.toLowerCase().includes(q) ||
          formulation.strength.toLowerCase().includes(q);
        if (nameMatch || classMatch || formMatch) {
          results.push({ drug, formulation });
        }
      }
    }
    return results.slice(0, 20);
  }, [drugs, drugMenu.query]);

  const filteredModalDrugs: Drug[] = useMemo(() => {
    const q = drugPickerModal.query.trim().toLowerCase();
    return [...drugs]
      .filter((d) => {
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          (d.therapeuticClass || '').toLowerCase().includes(q) ||
          d.formulations.some(
            (f) =>
              f.type.toLowerCase().includes(q) ||
              f.strength.toLowerCase().includes(q)
          )
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [drugs, drugPickerModal.query]);

  // Calculate precise caret screen coordinates for Slash / '@' Popovers
  const getTriggerCaretPosition = useCallback(
    (triggerChar: '/' | '@'): { top: number; left: number } | null => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || !editorRef.current) return null;
      const range = sel.getRangeAt(0);
      const node = range.startContainer;
      const popWidth = Math.min(320, window.innerWidth - 24);

      if (node.nodeType === Node.TEXT_NODE && node.textContent) {
        const text = node.textContent;
        const offset = range.startOffset;
        const textBefore = text.slice(0, offset);
        const lastTrigger = textBefore.lastIndexOf(triggerChar);

        if (lastTrigger !== -1) {
          try {
            const charRange = document.createRange();
            charRange.setStart(node, lastTrigger);
            charRange.setEnd(
              node,
              Math.min(node.textContent.length, lastTrigger + 1)
            );
            const cRect = charRange.getBoundingClientRect();
            if (cRect && (cRect.top > 0 || cRect.bottom > 0 || cRect.left > 0)) {
              let top = cRect.bottom + 6;
              if (top + 330 > window.innerHeight && cRect.top > 340) {
                top = Math.max(70, cRect.top - 330);
              } else {
                top = Math.max(70, top);
              }
              const left = Math.max(
                12,
                Math.min(window.innerWidth - popWidth - 12, cRect.left)
              );
              return { top, left };
            }
          } catch {
            // fallback
          }
        }
      }

      const rRect = range.getBoundingClientRect();
      if (rRect && (rRect.top > 0 || rRect.bottom > 0 || rRect.left > 0)) {
        let top = rRect.bottom + 6;
        if (top + 330 > window.innerHeight && rRect.top > 340) {
          top = Math.max(70, rRect.top - 330);
        } else {
          top = Math.max(70, top);
        }
        const left = Math.max(12, Math.min(window.innerWidth - popWidth - 12, rRect.left));
        return { top, left };
      }

      const parentEl =
        node.nodeType === Node.ELEMENT_NODE
          ? (node as HTMLElement)
          : node.parentElement;
      if (parentEl && parentEl !== editorRef.current) {
        const pRect = parentEl.getBoundingClientRect();
        if (pRect && (pRect.top > 0 || pRect.bottom > 0)) {
          let top = pRect.bottom + 4;
          if (top + 330 > window.innerHeight && pRect.top > 340) {
            top = Math.max(70, pRect.top - 330);
          } else {
            top = Math.max(70, top);
          }
          const left = Math.max(
            12,
            Math.min(window.innerWidth - popWidth - 12, pRect.left + 8)
          );
          return { top, left };
        }
      }

      if (editorRef.current) {
        const eRect = editorRef.current.getBoundingClientRect();
        return {
          top: Math.max(70, eRect.top + 50),
          left: Math.max(12, Math.min(window.innerWidth - popWidth - 12, eRect.left + 20)),
        };
      }

      return null;
    },
    []
  );

  // Check if current line / caret matches Slash ('/') or Drug ('@') trigger
  const checkSlashCommandTrigger = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) {
      setSlashMenu((prev) =>
        prev.open ? { ...prev, open: false, query: '' } : prev
      );
      setDrugMenu((prev) =>
        prev.open ? { ...prev, open: false, query: '' } : prev
      );
      return;
    }

    const anchorNode = sel.anchorNode;
    if (!anchorNode || !editorRef.current.contains(anchorNode)) {
      setSlashMenu((prev) =>
        prev.open ? { ...prev, open: false, query: '' } : prev
      );
      setDrugMenu((prev) =>
        prev.open ? { ...prev, open: false, query: '' } : prev
      );
      return;
    }

    let textBeforeCaret = '';
    if (anchorNode.nodeType === Node.TEXT_NODE) {
      const text = anchorNode.textContent || '';
      textBeforeCaret = text.slice(0, sel.anchorOffset);
    } else if (anchorNode.nodeType === Node.ELEMENT_NODE) {
      textBeforeCaret = anchorNode.textContent || '';
    }

    const atMatch = textBeforeCaret.match(/(?:^|\s)@([a-zA-Z0-9_.\- ]*)$/);
    if (atMatch) {
      const query = atMatch[1] || '';
      const pos = getTriggerCaretPosition('@');
      if (pos) {
        setSlashMenu((prev) =>
          prev.open ? { ...prev, open: false, query: '', selectedIndex: 0 } : prev
        );
        setDrugMenu((prev) => ({
          open: true,
          query,
          top: pos.top,
          left: pos.left,
          selectedIndex: prev.open && prev.query === query ? prev.selectedIndex : 0,
        }));
        setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
    }

    setDrugMenu((prev) =>
      prev.open ? { ...prev, open: false, query: '', selectedIndex: 0 } : prev
    );

    const match = textBeforeCaret.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/);
    if (match) {
      const query = match[1] || '';
      const pos = getTriggerCaretPosition('/');
      if (pos) {
        setSlashMenu((prev) => ({
          open: true,
          query,
          top: pos.top,
          left: pos.left,
          selectedIndex: prev.open ? prev.selectedIndex : 0,
        }));
        setBubbleMenu((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
    }

    setSlashMenu((prev) =>
      prev.open ? { ...prev, open: false, query: '', selectedIndex: 0 } : prev
    );
  }, [getTriggerCaretPosition]);

  // Handle keydown in editor
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (drugMenu.open && filteredDrugQuickOptions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDrugMenu((prev) => ({
          ...prev,
          selectedIndex: (prev.selectedIndex + 1) % filteredDrugQuickOptions.length,
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDrugMenu((prev) => ({
          ...prev,
          selectedIndex:
            (prev.selectedIndex - 1 + filteredDrugQuickOptions.length) %
            filteredDrugQuickOptions.length,
        }));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const activeIdx = Math.min(
          drugMenu.selectedIndex,
          filteredDrugQuickOptions.length - 1
        );
        const opt = filteredDrugQuickOptions[activeIdx];
        if (opt) {
          insertDrugFormulation(opt.drug, opt.formulation, true);
        }
        setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
    } else if (drugMenu.open) {
      if ((e.key === 'Enter' || e.key === 'Tab') && onQuickCreateDrug) {
        e.preventDefault();
        openQuickCreateDrug(drugMenu.query, true);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
    }

    if (slashMenu.open && filteredCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashMenu((prev) => ({
          ...prev,
          selectedIndex: (prev.selectedIndex + 1) % filteredCommands.length,
        }));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashMenu((prev) => ({
          ...prev,
          selectedIndex: (prev.selectedIndex - 1 + filteredCommands.length) % filteredCommands.length,
        }));
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const activeIdx = Math.min(slashMenu.selectedIndex, filteredCommands.length - 1);
        const item = filteredCommands[activeIdx];
        if (item) {
          item.action();
        }
        setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
    } else if (slashMenu.open && filteredCommands.length === 0) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        return;
      }
    }

    // Keep Enter inside Clinical Pearl / Caution / Quote blockquotes on a new line
    // instead of letting contentEditable split the blockquote into a duplicate box.
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      const target = getEnclosingEditableBlockquote();
      if (target) {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          exitBlockquoteToParagraph(target.blockquoteEl, target.sel);
        } else {
          insertLineBreakInBlockquote(target.blockquoteEl, target.sel);
        }
        return;
      }
    }

    // Markdown list shortcuts
    if (e.key === ' ' || e.key === 'Spacebar') {
      const sel = window.getSelection();
      if (sel && sel.isCollapsed && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
        const node = sel.anchorNode;
        const offset = sel.anchorOffset;
        if (node && node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent || '';
          const textBefore = text.slice(0, offset);

          if (textBefore === '-' || textBefore === '*') {
            e.preventDefault();
            const range = sel.getRangeAt(0);
            range.setStart(node, 0);
            range.setEnd(node, offset);
            range.deleteContents();
            document.execCommand('insertUnorderedList', false);
            emitChange();
            return;
          }

          if (textBefore === '1.') {
            e.preventDefault();
            const range = sel.getRangeAt(0);
            range.setStart(node, 0);
            range.setEnd(node, offset);
            range.deleteContents();
            document.execCommand('insertOrderedList', false);
            emitChange();
            return;
          }
        }
      }
    }

    // Tab & Shift+Tab inside lists
    if (e.key === 'Tab' && !slashMenu.open) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
        let curr: Node | null = sel.anchorNode;
        let isInsideList = false;
        while (curr && curr !== editorRef.current) {
          if (curr.nodeType === Node.ELEMENT_NODE) {
            const tag = (curr as HTMLElement).tagName.toLowerCase();
            if (tag === 'li' || tag === 'ul' || tag === 'ol') {
              isInsideList = true;
              break;
            }
          }
          curr = curr.parentNode;
        }

        if (isInsideList) {
          e.preventDefault();
          if (e.shiftKey) {
            document.execCommand('outdent', false);
          } else {
            document.execCommand('indent', false);
          }
          emitChange();
          return;
        }
      }
    }

    // Standard formatting shortcuts
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        executeCommand('bold');
      } else if (k === 'i') {
        e.preventDefault();
        executeCommand('italic');
      } else if (k === 'u') {
        e.preventDefault();
        executeCommand('underline');
      } else if (k === 'k') {
        e.preventDefault();
        openLinkModal();
      }
    }
  };

  const getEnclosingEditableBlockquote = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current?.contains(sel.anchorNode)) {
      return null;
    }
    let curr: Node | null = sel.anchorNode;
    let blockquoteEl: HTMLElement | null = null;
    let isInsideListOrTable = false;

    while (curr && curr !== editorRef.current) {
      if (curr.nodeType === Node.ELEMENT_NODE) {
        const tag = (curr as HTMLElement).tagName.toLowerCase();
        if (
          !blockquoteEl &&
          (tag === 'li' || tag === 'ul' || tag === 'ol' || tag === 'td' || tag === 'th')
        ) {
          isInsideListOrTable = true;
        }
        if (tag === 'blockquote') {
          blockquoteEl = curr as HTMLElement;
          break;
        }
      }
      curr = curr.parentNode;
    }

    if (!blockquoteEl || isInsideListOrTable) return null;
    return { blockquoteEl, sel };
  };

  const exitBlockquoteToParagraph = (blockquoteEl: HTMLElement, sel: Selection) => {
    const nextSibling = blockquoteEl.nextElementSibling as HTMLElement | null;
    let exitPara: HTMLElement;
    if (
      nextSibling &&
      nextSibling.tagName.toLowerCase() === 'p' &&
      (nextSibling.textContent || '').trim() === ''
    ) {
      exitPara = nextSibling;
    } else {
      exitPara = document.createElement('p');
      exitPara.appendChild(document.createElement('br'));
      blockquoteEl.parentNode?.insertBefore(exitPara, blockquoteEl.nextSibling);
    }

    const exitRange = document.createRange();
    exitRange.selectNodeContents(exitPara);
    exitRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(exitRange);

    saveSelection();
    emitChange();
    checkSlashCommandTrigger();
  };

  const insertLineBreakInBlockquote = (blockquoteEl: HTMLElement, sel: Selection) => {
    const range = sel.getRangeAt(0);
    if (!range.collapsed) {
      range.deleteContents();
    }

    let hasFollowingContent = false;
    try {
      const tailRange = document.createRange();
      tailRange.setStart(range.endContainer, range.endOffset);
      tailRange.setEnd(blockquoteEl, blockquoteEl.childNodes.length);
      const tailFrag = tailRange.cloneContents();
      const textAfter = (tailFrag.textContent || '').replace(/[\s\u200B]/g, '');
      const elementAfter = tailFrag.querySelector(
        'br, hr, table, ul, ol, li, img, p, div'
      );
      hasFollowingContent = textAfter.length > 0 || Boolean(elementAfter);
    } catch {
      hasFollowingContent = false;
    }

    const frag = document.createDocumentFragment();
    const br = document.createElement('br');
    frag.appendChild(br);
    if (!hasFollowingContent) {
      // Trailing sentinel <br> ensures the caret visibly moves onto the new empty line
      frag.appendChild(document.createElement('br'));
    }

    range.insertNode(frag);

    const nextRange = document.createRange();
    nextRange.setStartAfter(br);
    nextRange.collapse(true);
    sel.removeAllRanges();
    sel.addRange(nextRange);

    saveSelection();
    emitChange();
    checkSlashCommandTrigger();
  };

  const handleEditorBeforeInput = (e: React.FormEvent<HTMLDivElement>) => {
    const nativeEvt = e.nativeEvent as InputEvent | undefined;
    if (nativeEvt?.inputType === 'insertParagraph') {
      const target = getEnclosingEditableBlockquote();
      if (target) {
        e.preventDefault();
        insertLineBreakInBlockquote(target.blockquoteEl, target.sel);
      }
    }
  };

  const handleEditorInput = () => {
    emitChange();
    checkSlashCommandTrigger();
  };

  const handleEditorPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const htmlData = e.clipboardData?.getData('text/html');
    if (!htmlData) return;

    e.preventDefault();
    const sanitized = sanitizeRichText(htmlData);
    const wrapper = document.createElement('div');
    wrapper.innerHTML = sanitized;

    wrapper.querySelectorAll('mark.rx-find-match').forEach((markEl) => {
      const parent = markEl.parentNode;
      if (!parent) return;
      while (markEl.firstChild) {
        parent.insertBefore(markEl.firstChild, markEl);
      }
      parent.removeChild(markEl);
    });

    wrapper.querySelectorAll('span').forEach((spanEl) => {
      if (spanEl.attributes.length === 0) {
        const parent = spanEl.parentNode;
        if (!parent) return;
        while (spanEl.firstChild) {
          parent.insertBefore(spanEl.firstChild, spanEl);
        }
        parent.removeChild(spanEl);
      }
    });

    const cleanHtml = wrapper.innerHTML.trim();
    if (cleanHtml) {
      document.execCommand('insertHTML', false, cleanHtml);
    } else {
      const plainText = e.clipboardData?.getData('text/plain') || '';
      if (plainText) {
        document.execCommand('insertText', false, plainText);
      }
    }
    emitChange();
  };

  const handleEditorKeyUp = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') {
      checkSlashCommandTrigger();
    }
  };

  // Close Slash & '@' Drug menus when clicking outside
  useEffect(() => {
    const handleDocumentMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        slashMenu.open &&
        slashMenuRef.current &&
        !slashMenuRef.current.contains(target) &&
        editorRef.current &&
        !editorRef.current.contains(target)
      ) {
        setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
      }
      if (
        drugMenu.open &&
        drugMenuRef.current &&
        !drugMenuRef.current.contains(target) &&
        editorRef.current &&
        !editorRef.current.contains(target)
      ) {
        setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
      }
    };
    document.addEventListener('mousedown', handleDocumentMouseDown);
    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown);
    };
  }, [slashMenu.open, drugMenu.open]);

  useEffect(() => {
    if (slashMenu.open && slashMenuRef.current) {
      const activeEl = slashMenuRef.current.querySelector<HTMLElement>(
        `[data-command-index="${slashMenu.selectedIndex}"]`
      );
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [slashMenu.selectedIndex, slashMenu.open]);

  useEffect(() => {
    if (drugMenu.open && drugMenuRef.current) {
      const activeEl = drugMenuRef.current.querySelector<HTMLElement>(
        `[data-drug-index="${drugMenu.selectedIndex}"]`
      );
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [drugMenu.selectedIndex, drugMenu.open]);

  // Open Link Dialog
  const openLinkModal = () => {
    const sel = window.getSelection();
    let selectedStr = '';
    let existingUrl = '';

    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
      selectedStr = sel.toString();

      let curr = sel.anchorNode;
      while (curr && curr !== editorRef.current) {
        if (curr.nodeType === Node.ELEMENT_NODE && (curr as HTMLElement).tagName.toLowerCase() === 'a') {
          existingUrl = (curr as HTMLAnchorElement).getAttribute('href') || '';
          break;
        }
        curr = curr.parentNode;
      }
    }

    setLinkModal({
      open: true,
      url: existingUrl,
      text: selectedStr,
    });
  };

  // Apply Link
  const handleApplyLink = () => {
    let url = linkModal.url.trim();
    if (!url) {
      setLinkModal({ open: false, url: '', text: '' });
      return;
    }
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
      url = `https://${url}`;
    }
    restoreSelection();
    const displayText = linkModal.text.trim() || url;
    const linkHtml = `<a href="${url}" target="_blank" rel="noopener noreferrer">${displayText}</a>`;
    document.execCommand('insertHTML', false, linkHtml);
    setLinkModal({ open: false, url: '', text: '' });
    emitChange();
  };

  return (
    <div className="relative w-full">
      <EditorTopToolbar
        accent={accent}
        inTable={inTable}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenSlashMenu={() => {
          if (editorRef.current) {
            editorRef.current.focus();
            const pos = getTriggerCaretPosition('/');
            const rect = editorRef.current.getBoundingClientRect();
            setSlashMenu({
              open: true,
              query: '',
              top: pos ? pos.top : Math.min(window.innerHeight - 340, rect.top + 80),
              left: pos ? pos.left : Math.max(12, rect.left + 20),
              selectedIndex: 0,
            });
          }
        }}
        onOpenDrugPicker={() => {
          saveSelection();
          setDrugPickerModal({ open: true, query: '' });
        }}
        onOpenSnippetPicker={() => {
          saveSelection();
          setSnippetPickerOpen(true);
        }}
        onSaveSnippet={onSaveSnippet ? handleTriggerSaveSnippet : undefined}
        hasSelection={hasSelection}
        snippetsCount={snippets.length}
        onExecuteCommand={executeCommand}
        onToggleWrapTag={toggleWrapTag}
        onFormatHeading={(tag) => {
          restoreSelection();
          document.execCommand('formatBlock', false, tag);
          emitChange();
        }}
        onToggleList={(type) => {
          restoreSelection();
          document.execCommand(type === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
          emitChange();
        }}
        onInsertChecklist={() => insertHtmlAtCursor(DEFAULT_CHECKLIST_HTML)}
        onInsertAlertBox={() => insertHtmlAtCursor(DEFAULT_CALLOUT_HTML)}
        onInsertPearl={() => insertHtmlAtCursor(DEFAULT_PEARL_HTML)}
        onInsertTable={() => insertHtmlAtCursor(DEFAULT_TABLE_HTML)}
        onAddRow={handleTableAddRow}
        onAddColumn={handleTableAddColumn}
        onDeleteRow={handleTableDeleteRow}
        onDeleteColumn={handleTableDeleteColumn}
        onDeleteTable={handleTableDeleteEntire}
      />

      {/* Document Canvas */}
      <div
        ref={editorRef}
        contentEditable
        onBeforeInput={handleEditorBeforeInput}
        onInput={handleEditorInput}
        onPaste={handleEditorPaste}
        onKeyDown={handleEditorKeyDown}
        onKeyUp={handleEditorKeyUp}
        onMouseUp={() => {
          handleSelectionChange();
          checkSlashCommandTrigger();
        }}
        onTouchEnd={() => {
          setTimeout(() => {
            handleSelectionChange();
            checkSlashCommandTrigger();
          }, 20);
        }}
        data-placeholder={placeholder}
        data-empty={isEmpty}
        style={{ minHeight }}
        className="notion-editor w-full max-w-full overflow-x-auto text-[var(--text-primary)] text-[14.5px] sm:text-[15.5px] leading-[1.68] outline-none focus:outline-none py-1.5"
        role="textbox"
        aria-multiline="true"
        aria-label="Clinical Protocol Editor Canvas"
      />

      <EditorBubbleToolbar
        bubbleMenuRef={bubbleMenuRef}
        bubbleMenu={bubbleMenu}
        accent={accent}
        onExecuteCommand={executeCommand}
        onToggleWrapTag={toggleWrapTag}
        onOpenLinkModal={openLinkModal}
        onToggleList={(type) => {
          restoreSelection();
          document.execCommand(
            type === 'ul' ? 'insertUnorderedList' : 'insertOrderedList',
            false
          );
          emitChange();
          handleSelectionChange();
        }}
        onRemoveFormat={() => {
          restoreSelection();
          document.execCommand('removeFormat');
          emitChange();
          handleSelectionChange();
        }}
        onSaveSnippet={onSaveSnippet ? handleTriggerSaveSnippet : undefined}
      />

      <EditorSlashMenu
        slashMenuRef={slashMenuRef}
        slashMenu={slashMenu}
        filteredCommands={filteredCommands}
        accent={accent}
        onSelectCommand={(cmd) => {
          cmd.action();
          setSlashMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        }}
        onHoverIndex={(idx) => setSlashMenu((prev) => ({ ...prev, selectedIndex: idx }))}
      />

      <EditorDrugPopover
        drugMenuRef={drugMenuRef}
        drugMenu={drugMenu}
        drugsCount={drugs.length}
        filteredDrugQuickOptions={filteredDrugQuickOptions}
        accent={accent}
        onSelectDrugOption={(opt) => {
          insertDrugFormulation(opt.drug, opt.formulation, true);
          setDrugMenu({ open: false, query: '', top: 0, left: 0, selectedIndex: 0 });
        }}
        onHoverIndex={(idx) => setDrugMenu((prev) => ({ ...prev, selectedIndex: idx }))}
        onOpenQuickCreateDrug={
          onQuickCreateDrug
            ? (initialName) => openQuickCreateDrug(initialName, true)
            : undefined
        }
      />

      <EditorLinkModal
        linkModal={linkModal}
        setLinkModal={setLinkModal}
        accent={accent}
        onApplyLink={handleApplyLink}
        onClose={() => setLinkModal({ open: false, url: '', text: '' })}
      />

      <EditorDrugPickerModal
        drugPickerModal={drugPickerModal}
        setDrugPickerModal={setDrugPickerModal}
        drugsCount={drugs.length}
        filteredModalDrugs={filteredModalDrugs}
        accent={accent}
        onSelectFormulation={(drug, form) => {
          insertDrugFormulation(drug, form, false);
          setDrugPickerModal({ open: false, query: '' });
        }}
        onOpenQuickCreateDrug={
          onQuickCreateDrug
            ? (initialName) => openQuickCreateDrug(initialName, false)
            : undefined
        }
        onClose={() => setDrugPickerModal({ open: false, query: '' })}
      />

      <EditorQuickCreateDrugModal
        modal={quickCreateDrugModal}
        existingDrugs={drugs}
        accent={accent}
        onCreateAndInsert={handleQuickCreateAndInsert}
        onClose={() =>
          setQuickCreateDrugModal({
            open: false,
            initialName: '',
            fromAtTrigger: false,
          })
        }
      />

      <SnippetPickerModal
        isOpen={snippetPickerOpen}
        snippets={snippets}
        accent={accent}
        onInsertSnippet={(snippet) => {
          setSnippetPickerOpen(false);
          editorRef.current?.focus();
          const needsTrailingBreak = /<\/(table|ul|ol|blockquote|div)>\s*$/i.test(
            snippet.html
          );
          const htmlToInsert = needsTrailingBreak
            ? `${snippet.html}<p><br/></p>`
            : snippet.html;
          insertHtmlAtCursor(htmlToInsert);
        }}
        onDeleteSnippet={onDeleteSnippet}
        onRenameSnippet={onRenameSnippet}
        onClose={() => setSnippetPickerOpen(false)}
      />

      {onSaveSnippet && (
        <SaveSnippetModal
          isOpen={saveSnippetModal.open}
          initialTitle={saveSnippetModal.initialTitle}
          html={saveSnippetModal.html}
          sourceProtocolTitle={protocolTitle}
          accent={accent}
          onSave={onSaveSnippet}
          onClose={() =>
            setSaveSnippetModal({ open: false, initialTitle: '', html: '' })
          }
        />
      )}

      <EditorFooterStats stats={stats} />
    </div>
  );
};
