import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Edit3,
  CopyPlus,
  Trash2,
  Printer,
  Type,
  Square,
  CheckSquare,
  AlertTriangle,
  MoreHorizontal,
  X,
  RotateCcw,
  Share2,
  Search,
  Copy,
  Check,
  ArrowUp,
  Star,
  ListTree,
} from 'lucide-react';
import {
  Protocol,
  ProtocolSection,
  Department,
  Specialty,
  AppSettings,
  TableContent,
  Drug,
} from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { FormattedContent } from './FormattedContent';
import { DrugQuickSheet } from './DrugQuickSheet';
import { ProtocolPrintPreviewModal } from './ProtocolPrintPreviewModal';
import { ProtocolShareModal } from './ProtocolShareModal';
import { triggerHaptic } from '../utils/haptics';
import { htmlToPlainText, formatInitialRichText } from '../utils/sanitize';
import {
  splitProtocolHtmlIntoModules,
  isWarningSectionTitle,
} from '../utils/protocolSections';
import { useBackHandler } from '../contexts/BackNavigationContext';

interface JumpSectionItem {
  id: string;
  title: string;
  isWarning: boolean;
  level: 1 | 2;
  headingIndex?: number;
}

type RenderModule =
  | {
      kind: 'html';
      id: string;
      title: string | null;
      isWarning: boolean;
      html: string;
      checklistPrefix: string;
      checklistOffset: number;
      inlineChecklistKeys: string[];
    }
  | {
      kind: 'table' | 'checklist' | 'list';
      id: string;
      title: string | null;
      isWarning: boolean;
      section: ProtocolSection;
      secPrefix: string;
      sectionIndex: number;
    };

const HEADING_SELECTOR =
  '.rich-text-content h1, .rich-text-content h2, .rich-text-content h3';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q || q.length < 2) return text;
  const regex = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  const lowerQ = q.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerQ ? (
      <mark key={idx} className="rx-find-match">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | Window {
  let parent = el?.parentElement || null;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    if (
      (style.overflowY === 'auto' ||
        style.overflowY === 'scroll' ||
        style.overflowY === 'overlay') &&
      parent.scrollHeight > parent.clientHeight + 1
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return window;
}

function extractInlineChecklistKeys(
  rawHtml: string,
  checklistPrefix: string,
  checklistOffset: number
): string[] {
  if (!rawHtml || !/clinical-checklist/i.test(rawHtml)) return [];
  const cleanHtml = formatInitialRichText(rawHtml);
  const ulRegex = /<ul\b[^>]*class=["'][^"']*clinical-checklist[^"']*["'][^>]*>([\s\S]*?)<\/ul>/gi;
  const keys: string[] = [];
  let groupIdx = 0;
  let ulMatch: RegExpExecArray | null;
  while ((ulMatch = ulRegex.exec(cleanHtml)) !== null) {
    const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let itemIdx = 0;
    let liMatch: RegExpExecArray | null;
    while ((liMatch = liRegex.exec(ulMatch[1])) !== null) {
      const text = htmlToPlainText(liMatch[1])
        .replace(/^\[(?: |x|X)\]\s*/, '')
        .trim();
      if (text) {
        keys.push(`${checklistPrefix}-inline-${checklistOffset + groupIdx}-${itemIdx}`);
        itemIdx++;
      }
    }
    if (itemIdx > 0) {
      groupIdx++;
    }
  }
  return keys;
}

interface ProtocolViewProps {
  protocol: Protocol;
  departments: Department[];
  specialties: Specialty[];
  drugs?: Drug[];
  settings: AppSettings;
  isFavorite: boolean;
  backLabel?: string;
  embeddedInSplit?: boolean;
  onBack: () => void;
  onToggleFavorite: (id: string) => void;
  onOpenDrugsTab?: () => void;
  onCopySuccess?: (msg: string) => void;
  onEdit: (protocol: Protocol) => void;
  onDuplicate: (protocol: Protocol) => void;
  onDelete: (protocolId: string) => void;
  disableEscapeBack?: boolean;
  checkedItems?: Record<string, boolean>;
  onCheckedItemsChange?: (next: Record<string, boolean>) => void;
}

export const ProtocolView: React.FC<ProtocolViewProps> = ({
  protocol,
  departments,
  specialties,
  drugs = [],
  settings,
  isFavorite,
  backLabel = 'Back',
  embeddedInSplit = false,
  onBack,
  onToggleFavorite,
  onOpenDrugsTab,
  onCopySuccess,
  onEdit,
  onDuplicate,
  onDelete,
  disableEscapeBack = false,
  checkedItems: controlledCheckedItems,
  onCheckedItemsChange,
}) => {
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showSectionsMenu, setShowSectionsMenu] = useState(false);
  const [localFontSize, setLocalFontSize] = useState<'normal' | 'large'>(
    settings.fontSize || 'normal'
  );
  const [selectedDrug, setSelectedDrug] = useState<Drug | null>(null);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [localCheckedItems, setLocalCheckedItems] = useState<Record<string, boolean>>({});
  const [edgeSwipeOffset, setEdgeSwipeOffset] = useState(0);
  const [jumpTargets, setJumpTargets] = useState<JumpSectionItem[]>([]);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [isTitleScrolledPast, setIsTitleScrolledPast] = useState(false);
  const [copiedTableIdx, setCopiedTableIdx] = useState<number | null>(null);

  // In-protocol Find state
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [findMatchCount, setFindMatchCount] = useState(0);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Register overlays/drawers with global Back Navigation stack
  useBackHandler(showDeleteModal, () => setShowDeleteModal(false), 100);
  useBackHandler(showShareModal, () => setShowShareModal(false), 85);
  useBackHandler(showPrintPreview, () => setShowPrintPreview(false), 85);
  useBackHandler(showMoreMenu, () => setShowMoreMenu(false), 82);
  useBackHandler(showSectionsMenu, () => setShowSectionsMenu(false), 82);
  useBackHandler(Boolean(selectedDrug), () => setSelectedDrug(null), 75);
  useBackHandler(
    findOpen,
    () => {
      setFindOpen(false);
      setFindQuery('');
    },
    70
  );

  const checkedItems = controlledCheckedItems ?? localCheckedItems;
  const checkedItemsRef = useRef(checkedItems);
  checkedItemsRef.current = checkedItems;
  const onCheckedItemsChangeRef = useRef(onCheckedItemsChange);
  onCheckedItemsChangeRef.current = onCheckedItemsChange;

  const updateCheckedItems = useCallback(
    (updater: (prev: Record<string, boolean>) => Record<string, boolean>) => {
      const next = updater(checkedItemsRef.current);
      if (onCheckedItemsChangeRef.current) {
        onCheckedItemsChangeRef.current(next);
      } else {
        setLocalCheckedItems(next);
      }
    },
    []
  );

  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const sectionsMenuRef = useRef<HTMLDivElement | null>(null);
  const articleRef = useRef<HTMLElement | null>(null);
  const titleAnchorRef = useRef<HTMLHeadingElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const readProgressWrapRef = useRef<HTMLDivElement | null>(null);
  const readProgressBarRef = useRef<HTMLDivElement | null>(null);
  const manualJumpLockUntilRef = useRef<number>(0);
  const swipeStartRef = useRef<{ x: number; y: number; active: boolean } | null>(null);

  useEffect(() => {
    setLocalFontSize(settings.fontSize || 'normal');
  }, [settings.fontSize]);

  // Reset transient UI state when switching protocols
  useEffect(() => {
    if (!onCheckedItemsChangeRef.current) {
      setLocalCheckedItems({});
    }
    setShowMoreMenu(false);
    setShowSectionsMenu(false);
    setShowShareModal(false);
    setFindOpen(false);
    setFindQuery('');
    setFindMatchCount(0);
    setActiveMatchIdx(0);
    setEdgeSwipeOffset(0);
    setActiveSectionId(null);
    setIsTitleScrolledPast(false);
    setCopiedTableIdx(null);
    manualJumpLockUntilRef.current = 0;
  }, [protocol.id]);

  // Observe hero H1 visibility + track smooth scroll reading progress
  useEffect(() => {
    const titleEl = titleAnchorRef.current;
    const articleEl = articleRef.current;
    if (!titleEl || !articleEl) return;

    const scrollContainer = findScrollContainer(articleEl);
    const rootEl = scrollContainer === window ? null : (scrollContainer as HTMLElement);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsTitleScrolledPast(!entry.isIntersecting && entry.boundingClientRect.top < 80);
      },
      {
        root: rootEl,
        rootMargin: '-56px 0px 0px 0px',
        threshold: 0,
      }
    );

    let rafId: number | null = null;
    const updateProgress = () => {
      rafId = null;
      const isWindow = scrollContainer === window;
      const scrollTop = isWindow
        ? window.scrollY || document.documentElement.scrollTop || 0
        : (scrollContainer as HTMLElement).scrollTop;
      const viewportHeight = isWindow
        ? window.innerHeight
        : (scrollContainer as HTMLElement).clientHeight;
      const scrollHeight = isWindow
        ? document.documentElement.scrollHeight
        : (scrollContainer as HTMLElement).scrollHeight;
      const maxScroll = Math.max(0, scrollHeight - viewportHeight);
      const next =
        maxScroll <= 40 ? 0 : Math.max(0, Math.min(1, scrollTop / maxScroll));
      if (readProgressWrapRef.current) {
        readProgressWrapRef.current.style.opacity = next > 0.01 ? '0.9' : '0';
      }
      if (readProgressBarRef.current) {
        readProgressBarRef.current.style.transform = `scaleX(${next})`;
      }
    };

    const handleProgressScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    updateProgress();
    scrollContainer.addEventListener('scroll', handleProgressScroll, { passive: true });
    window.addEventListener('resize', handleProgressScroll, { passive: true });
    observer.observe(titleEl);
    return () => {
      observer.disconnect();
      scrollContainer.removeEventListener('scroll', handleProgressScroll);
      window.removeEventListener('resize', handleProgressScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [protocol.id, embeddedInSplit]);

  // Global Cmd/Ctrl+F opens in-protocol Find Bar
  useEffect(() => {
    if (
      disableEscapeBack ||
      showDeleteModal ||
      showPrintPreview ||
      showShareModal ||
      selectedDrug
    ) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
        setTimeout(() => {
          findInputRef.current?.focus();
          findInputRef.current?.select();
        }, 20);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disableEscapeBack, showDeleteModal, showPrintPreview, showShareModal, selectedDrug]);

  // Sync Find Bar highlights & scroll to active match
  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    const q = findOpen ? findQuery.trim() : '';
    if (!q || q.length < 2) {
      article.querySelectorAll('.rx-find-match-active').forEach((el) => {
        el.classList.remove('rx-find-match-active');
      });
      setFindMatchCount(0);
      setActiveMatchIdx(0);
      return;
    }

    const rafId = window.requestAnimationFrame(() => {
      const marks = Array.from<HTMLElement>(
        article.querySelectorAll<HTMLElement>('mark.rx-find-match')
      );
      setFindMatchCount(marks.length);

      if (marks.length === 0) {
        setActiveMatchIdx(0);
        return;
      }

      const clampedIdx = activeMatchIdx >= marks.length ? 0 : activeMatchIdx;
      if (clampedIdx !== activeMatchIdx) {
        setActiveMatchIdx(clampedIdx);
      }

      marks.forEach((m, idx) => {
        if (idx === clampedIdx) {
          m.classList.add('rx-find-match-active');
        } else {
          m.classList.remove('rx-find-match-active');
        }
      });

      const activeMark = marks[clampedIdx];
      if (activeMark) {
        activeMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [findOpen, findQuery, activeMatchIdx, protocol.id, protocol.sections, localFontSize]);

  // Dismiss More Menu on outside click / Escape
  useEffect(() => {
    if (!showMoreMenu) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        moreMenuRef.current &&
        !moreMenuRef.current.contains(e.target as Node) &&
        window.innerWidth >= 768
      ) {
        setShowMoreMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showMoreMenu]);

  // Dismiss Sections Popover/Sheet on outside click / Escape
  useEffect(() => {
    if (!showSectionsMenu) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        sectionsMenuRef.current &&
        !sectionsMenuRef.current.contains(e.target as Node) &&
        window.innerWidth >= 768
      ) {
        setShowSectionsMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSectionsMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showSectionsMenu]);

  useEffect(() => {
    if (!showDeleteModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDeleteModal]);

  useEffect(() => {
    if (
      embeddedInSplit ||
      showDeleteModal ||
      showMoreMenu ||
      showSectionsMenu ||
      selectedDrug ||
      showPrintPreview ||
      showShareModal ||
      findOpen ||
      disableEscapeBack
    )
      return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      onBack();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    embeddedInSplit,
    showDeleteModal,
    showMoreMenu,
    showSectionsMenu,
    selectedDrug,
    showPrintPreview,
    showShareModal,
    findOpen,
    disableEscapeBack,
    onBack,
  ]);

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const department = departments.find((d) => d.id === protocol.departmentId);
  const pSpecId = protocol.specialtyId || protocol.categoryId;
  const specialty = specialties.find((s) => s.id === pSpecId);

  const sortedSections = useMemo(
    () => [...(protocol.sections || [])].sort((a, b) => a.order - b.order),
    [protocol.sections]
  );

  // Build unified structured modules from both single-HTML protocols and legacy multi-section protocols
  const renderModules = useMemo<RenderModule[]>(() => {
    const modules: RenderModule[] = [];
    const hasMultipleSections = sortedSections.length > 1;

    sortedSections.forEach((section, idx) => {
      const secPrefix = section.id || String(idx);
      const rawTitle = (section.title || '').trim();
      const explicitTitle =
        hasMultipleSections &&
        rawTitle &&
        rawTitle !== 'Clinical Protocol' &&
        rawTitle !== 'Protocol Guidance'
          ? rawTitle
          : null;
      const isSectionWarning =
        section.type === 'warning' ||
        (explicitTitle ? isWarningSectionTitle(explicitTitle) : false);

      if (
        section.type === 'table' &&
        typeof section.content === 'object' &&
        !Array.isArray(section.content)
      ) {
        modules.push({
          kind: 'table',
          id: `protocol-sec-${secPrefix}`,
          title: explicitTitle,
          isWarning: false,
          section,
          secPrefix,
          sectionIndex: idx,
        });
        return;
      }

      if (section.type === 'checklist' && section.checklistItems) {
        modules.push({
          kind: 'checklist',
          id: `protocol-sec-${secPrefix}`,
          title: explicitTitle,
          isWarning: false,
          section,
          secPrefix,
          sectionIndex: idx,
        });
        return;
      }

      if (Array.isArray(section.content)) {
        modules.push({
          kind: 'list',
          id: `protocol-sec-${secPrefix}`,
          title: explicitTitle,
          isWarning: isSectionWarning,
          section,
          secPrefix,
          sectionIndex: idx,
        });
        return;
      }

      const rawString = String(section.content || '');
      const htmlMods = splitProtocolHtmlIntoModules(rawString, secPrefix);

      if (htmlMods.length === 0) {
        if (explicitTitle) {
          modules.push({
            kind: 'html',
            id: `protocol-sec-${secPrefix}`,
            title: explicitTitle,
            isWarning: isSectionWarning,
            html: '',
            checklistPrefix: secPrefix,
            checklistOffset: 0,
            inlineChecklistKeys: [],
          });
        }
        return;
      }

      htmlMods.forEach((mod, modIdx) => {
        const useExplicitOnFirst = modIdx === 0 && explicitTitle && !mod.title;
        const resolvedTitle = useExplicitOnFirst ? explicitTitle : mod.title;
        const resolvedId =
          modIdx === 0 && hasMultipleSections ? `protocol-sec-${secPrefix}` : mod.id;
        const isWarn = isSectionWarning || mod.isWarning;
        modules.push({
          kind: 'html',
          id: resolvedId,
          title: resolvedTitle,
          isWarning: isWarn,
          html: mod.html,
          checklistPrefix: secPrefix,
          checklistOffset: mod.checklistOffset,
          inlineChecklistKeys: extractInlineChecklistKeys(
            mod.html,
            secPrefix,
            mod.checklistOffset
          ),
        });
      });
    });

    return modules;
  }, [sortedSections]);

  // Aggregate all checklist keys across both legacy checklist cards and rich-text checklists
  const allChecklistKeys = useMemo(() => {
    const keys: string[] = [];
    for (const mod of renderModules) {
      if (mod.kind === 'checklist') {
        const items = mod.section.checklistItems || [];
        items.forEach((item, i) => {
          keys.push(`${mod.secPrefix}-${item.id || i}`);
        });
      } else if (mod.kind === 'html' && mod.inlineChecklistKeys.length > 0) {
        keys.push(...mod.inlineChecklistKeys);
      }
    }
    return keys;
  }, [renderModules]);

  const checklistTotals = useMemo(() => {
    const total = allChecklistKeys.length;
    if (total === 0) return { total: 0, done: 0 };
    let done = 0;
    for (const k of allChecklistKeys) {
      if (checkedItems[k]) done++;
    }
    return { total, done };
  }, [allChecklistKeys, checkedItems]);

  const linkedDrugNames = useMemo(
    () =>
      drugs
        .map((d) => d.name.trim())
        .filter((name) => name.length >= 2),
    [drugs]
  );

  // Discover jumpable targets from structured modules first, then fallback to subheadings
  useEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    const moduleTargets: JumpSectionItem[] = renderModules
      .filter((m) => Boolean(m.title && m.title.trim().length > 0))
      .map((m) => ({
        id: m.id,
        title: (m.title || '').trim(),
        isWarning: m.isWarning,
        level: 1 as const,
      }));

    if (moduleTargets.length >= 2) {
      setJumpTargets(moduleTargets);
      setActiveSectionId((prev) =>
        prev && moduleTargets.some((t) => t.id === prev)
          ? prev
          : moduleTargets[0].id
      );
      return;
    }

    const headingNodes = Array.from<HTMLElement>(
      article.querySelectorAll<HTMLElement>(HEADING_SELECTOR)
    );

    const validHeadings = headingNodes
      .map((el, rawIndex) => ({
        el,
        rawIndex,
        tag: el.tagName.toUpperCase(),
        title: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      }))
      .filter((h) => h.title.length > 0);

    if (validHeadings.length >= 2) {
      const hasMajorHeading = validHeadings.some(
        (h) => h.tag === 'H1' || h.tag === 'H2'
      );
      const headingTargets: JumpSectionItem[] = validHeadings.map((h, i) => {
        const domId = `protocol-heading-${i}`;
        h.el.id = domId;
        h.el.style.scrollMarginTop = '72px';
        return {
          id: domId,
          title: h.title,
          isWarning: isWarningSectionTitle(h.title),
          level: hasMajorHeading && h.tag === 'H3' ? 2 : 1,
          headingIndex: h.rawIndex,
        };
      });
      setJumpTargets(headingTargets);
      setActiveSectionId((prev) =>
        prev && headingTargets.some((t) => t.id === prev)
          ? prev
          : headingTargets[0].id
      );
      return;
    }

    setJumpTargets([]);
    setActiveSectionId(null);
  }, [protocol.id, protocol.updatedAt, renderModules, localFontSize]);

  const resolveJumpElement = useCallback((item: JumpSectionItem): HTMLElement | null => {
    const article = articleRef.current;
    if (article) {
      const byId = document.getElementById(item.id);
      if (byId && article.contains(byId)) return byId;

      if (typeof item.headingIndex === 'number') {
        const headings = article.querySelectorAll<HTMLElement>(HEADING_SELECTOR);
        const match = headings[item.headingIndex];
        if (match) {
          match.id = item.id;
          match.style.scrollMarginTop = '72px';
          return match;
        }
      }
    }
    return document.getElementById(item.id);
  }, []);

  // Keep active section synchronized with current scroll position
  useEffect(() => {
    if (jumpTargets.length < 2) return;
    const article = articleRef.current;
    if (!article) return;

    const scrollContainer = findScrollContainer(article);
    let rafId: number | null = null;

    const syncActiveSection = () => {
      rafId = null;

      const isWindow = scrollContainer === window;
      const scrollTop = isWindow
        ? window.scrollY || document.documentElement.scrollTop || 0
        : (scrollContainer as HTMLElement).scrollTop;
      const containerTop = isWindow
        ? 0
        : (scrollContainer as HTMLElement).getBoundingClientRect().top;
      const viewportHeight = isWindow
        ? window.innerHeight
        : (scrollContainer as HTMLElement).clientHeight;
      const scrollHeight = isWindow
        ? document.documentElement.scrollHeight
        : (scrollContainer as HTMLElement).scrollHeight;

      if (performance.now() < manualJumpLockUntilRef.current) {
        return;
      }

      if (scrollTop > 40 && scrollTop + viewportHeight >= scrollHeight - 24) {
        const lastId = jumpTargets[jumpTargets.length - 1].id;
        setActiveSectionId((prev) => (prev === lastId ? prev : lastId));
        return;
      }

      const activationY = containerTop + (findOpen ? 156 : 112);
      let currentId = jumpTargets[0].id;

      for (const item of jumpTargets) {
        const el = resolveJumpElement(item);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= activationY) {
          currentId = item.id;
        } else {
          break;
        }
      }

      setActiveSectionId((prev) => (prev === currentId ? prev : currentId));
    };

    const handleScroll = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(syncActiveSection);
      }
    };

    syncActiveSection();
    scrollContainer.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });

    return () => {
      scrollContainer.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [jumpTargets, embeddedInSplit, findOpen, resolveJumpElement]);

  // Mobile Left-Edge Swipe-Right to Go Back
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (embeddedInSplit || e.touches.length !== 1) return;
    const touch = e.touches[0];
    if (touch.clientX <= 28) {
      swipeStartRef.current = { x: touch.clientX, y: touch.clientY, active: true };
    } else {
      swipeStartRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || !start.active || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);

    if (dy > 48 && dx < 36) {
      start.active = false;
      setEdgeSwipeOffset(0);
      return;
    }

    if (dx > 8) {
      setEdgeSwipeOffset(Math.min(dx, 96));
    }
  };

  const handleTouchEnd = () => {
    const start = swipeStartRef.current;
    if (start && start.active && edgeSwipeOffset >= 70) {
      triggerHaptic('light');
      setEdgeSwipeOffset(0);
      swipeStartRef.current = null;
      onBack();
      return;
    }
    setEdgeSwipeOffset(0);
    swipeStartRef.current = null;
  };

  const sortedDrugsByNameLength = useMemo(() => {
    if (!drugs || drugs.length === 0) return [];
    return [...drugs]
      .map((drug) => ({ drug, nameLower: drug.name.trim().toLowerCase() }))
      .filter((item) => item.nameLower.length >= 2)
      .sort((a, b) => b.nameLower.length - a.nameLower.length);
  }, [drugs]);

  const handleStrongTextClick = useCallback(
    (clickedText: string) => {
      if (sortedDrugsByNameLength.length === 0) return;
      const targetLower = clickedText.trim().toLowerCase();
      const matched = sortedDrugsByNameLength.find((item) =>
        targetLower.includes(item.nameLower)
      );
      if (matched) {
        triggerHaptic('light');
        setSelectedDrug(matched.drug);
      }
    },
    [sortedDrugsByNameLength]
  );

  const toggleChecklistItem = useCallback(
    (key: string) => {
      triggerHaptic('light');
      updateCheckedItems((prev) => ({
        ...prev,
        [key]: !prev[key],
      }));
    },
    [updateCheckedItems]
  );

  const resetChecklistGroup = useCallback(
    (prefix: string) => {
      triggerHaptic('light');
      updateCheckedItems((prev) => {
        const next = { ...prev };
        Object.keys(next).forEach((k) => {
          if (k.startsWith(prefix)) delete next[k];
        });
        return next;
      });
    },
    [updateCheckedItems]
  );

  const resetChecklistKeys = useCallback(
    (keys: string[]) => {
      triggerHaptic('light');
      updateCheckedItems((prev) => {
        const next = { ...prev };
        keys.forEach((k) => {
          delete next[k];
        });
        return next;
      });
    },
    [updateCheckedItems]
  );

  const handleCopyLegacyTable = async (table: TableContent, idx: number) => {
    const lines: string[] = [];
    if (table.headers && table.headers.length > 0) {
      lines.push(table.headers.join('\t'));
    }
    (table.rows || []).forEach((row) => {
      lines.push(row.join('\t'));
    });
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      triggerHaptic('light');
      setCopiedTableIdx(idx);
      onCopySuccess?.('Table copied to clipboard');
      setTimeout(() => {
        setCopiedTableIdx((curr) => (curr === idx ? null : curr));
      }, 1800);
    } catch {
      onCopySuccess?.('Unable to copy table');
    }
  };

  const jumpToSection = useCallback(
    (item: JumpSectionItem) => {
      triggerHaptic('light');
      manualJumpLockUntilRef.current = performance.now() + 700;
      setActiveSectionId(item.id);
      setShowSectionsMenu(false);

      window.requestAnimationFrame(() => {
        const target = resolveJumpElement(item);
        if (!target) return;

        const scrollContainer = findScrollContainer(target);
        const headerOffset = findOpen ? 112 : 70;

        if (scrollContainer === window) {
          const currentY =
            window.scrollY ||
            document.documentElement.scrollTop ||
            document.body.scrollTop ||
            0;
          const targetY = Math.max(
            0,
            currentY + target.getBoundingClientRect().top - headerOffset
          );
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        } else {
          const containerEl = scrollContainer as HTMLElement;
          const containerRect = containerEl.getBoundingClientRect();
          const targetRect = target.getBoundingClientRect();
          const targetY = Math.max(
            0,
            containerEl.scrollTop +
              (targetRect.top - containerRect.top) -
              headerOffset
          );
          containerEl.scrollTo({ top: targetY, behavior: 'smooth' });
        }

        target.classList.remove('protocol-jump-highlight');
        void target.offsetWidth;
        target.classList.add('protocol-jump-highlight');
        window.setTimeout(() => {
          target.classList.remove('protocol-jump-highlight');
        }, 1200);
      });
    },
    [resolveJumpElement, findOpen]
  );

  const activeJumpIndex = Math.max(
    0,
    jumpTargets.findIndex((item) => item.id === activeSectionId)
  );
  const activeJumpSection = jumpTargets[activeJumpIndex] || jumpTargets[0] || null;

  const stepFindMatch = (dir: 1 | -1) => {
    if (findMatchCount <= 0) return;
    setActiveMatchIdx((prev) => (prev + dir + findMatchCount) % findMatchCount);
  };

  const formattedDate = new Date(
    protocol.updatedAt || protocol.createdAt
  ).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const printedDateLabel = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const scrollToTop = useCallback(() => {
    triggerHaptic('light');
    const container = findScrollContainer(articleRef.current);
    if (container === window) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      (container as HTMLElement).scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handlePrintToPdf = () => {
    setShowMoreMenu(false);
    setShowPrintPreview(true);
  };

  const hasDesktopRail =
    !embeddedInSplit &&
    (jumpTargets.length >= 2 || checklistTotals.total > 0);

  const renderMoreMenuItems = (isMobileSheet: boolean) => {
    const rowClass = isMobileSheet
      ? 'w-full flex items-center justify-between gap-3 px-4 min-h-[48px] rounded-[12px] text-[15px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] active:bg-[var(--bg-tertiary)] transition-colors cursor-pointer text-left'
      : 'w-full flex items-center justify-between gap-3 px-3 h-9 rounded-[9px] text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer text-left';

    const iconClass = isMobileSheet
      ? 'w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0'
      : 'w-4 h-4 text-[var(--text-secondary)] shrink-0';

    return (
      <div className="space-y-0.5">
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setLocalFontSize(localFontSize === 'normal' ? 'large' : 'normal');
            if (!isMobileSheet) setShowMoreMenu(false);
          }}
          className={rowClass}
        >
          <span className="flex items-center gap-3">
            <Type className={iconClass} />
            <span>Text Size</span>
          </span>
          <span className={`text-[12.5px] font-semibold ${accent.text}`}>
            {localFontSize === 'large' ? 'Large' : 'Standard'}
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={handlePrintToPdf}
          className={rowClass}
        >
          <span className="flex items-center gap-3">
            <Printer className={iconClass} />
            <span>Print / Export PDF</span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            triggerHaptic('light');
            setShowMoreMenu(false);
            setShowShareModal(true);
          }}
          className={rowClass}
        >
          <span className="flex items-center gap-3">
            <Share2 className={iconClass} />
            <span>Share &amp; Copy Text</span>
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setShowMoreMenu(false);
            onDuplicate(protocol);
          }}
          className={rowClass}
        >
          <span className="flex items-center gap-3">
            <CopyPlus className={iconClass} />
            <span>Duplicate Protocol</span>
          </span>
        </button>

        <div className="my-1.5 border-t border-[var(--separator)]" />

        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setShowMoreMenu(false);
            setShowDeleteModal(true);
          }}
          className={`${
            isMobileSheet
              ? 'w-full flex items-center gap-3 px-4 min-h-[48px] rounded-[12px] text-[15px] font-semibold'
              : 'w-full flex items-center gap-3 px-3 h-9 rounded-[9px] text-[13px] font-semibold'
          } text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 active:bg-rose-500/15 transition-colors cursor-pointer text-left`}
        >
          <Trash2 className="w-[17px] h-[17px] shrink-0" />
          <span>Delete Protocol</span>
        </button>
      </div>
    );
  };

  const renderSectionJumpList = (isMobileSheet: boolean) => (
    <div className="space-y-0.5">
      {jumpTargets.map((sec) => {
        const isActive = sec.id === activeJumpSection?.id;
        return (
          <button
            key={sec.id}
            type="button"
            onClick={() => jumpToSection(sec)}
            className={`w-full flex items-center gap-2.5 text-left rounded-[11px] transition-colors cursor-pointer ${
              isMobileSheet ? 'px-3.5 min-h-[46px] text-[14.5px]' : 'px-3 py-2 text-[13px]'
            } ${
              isActive
                ? sec.isWarning
                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold'
                  : `${accent.softBg} ${accent.text} font-semibold`
                : 'text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] font-medium'
            }`}
          >
            {sec.isWarning && (
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <span className="truncate flex-1">{sec.title}</span>
          </button>
        );
      })}
    </div>
  );

  const activeHighlightQuery = findOpen ? findQuery.trim() : '';
  const bodySizeClass =
    localFontSize === 'large'
      ? 'protocol-reader-prose text-[16px] sm:text-[17px] leading-[1.72]'
      : 'protocol-reader-prose text-[15px] sm:text-[15.5px] leading-[1.68]';

  const renderSectionHeader = (
    title: string,
    isWarning: boolean,
    rightAccessory?: React.ReactNode
  ) => {
    if (isWarning) {
      return (
        <div className="mb-3 flex items-center justify-between gap-3 print:mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle
              className="w-[17px] h-[17px] text-amber-600 dark:text-amber-400 shrink-0"
              aria-hidden="true"
            />
            <h2 className="font-display text-[17.5px] sm:text-[19px] font-bold tracking-[-0.022em] text-amber-900 dark:text-amber-200 leading-[1.28] [text-wrap:balance] print:text-amber-950">
              {renderHighlightedText(title, activeHighlightQuery)}
            </h2>
          </div>
          {rightAccessory}
        </div>
      );
    }

    return (
      <div className="mb-4 pb-2.5 border-b border-[var(--separator)]/65 flex items-baseline justify-between gap-3 print:mb-2 print:pb-1.5 print:border-slate-200">
        <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-[-0.026em] text-[var(--text-primary)] leading-[1.26] [text-wrap:balance] min-w-0 print:text-slate-950">
          {renderHighlightedText(title, activeHighlightQuery)}
        </h2>
        {rightAccessory}
      </div>
    );
  };

  return (
    <div
      className="protocol-minimal-canvas min-h-full flex-1 flex flex-col bg-[var(--bg-surface)] apple-enter relative print:bg-white"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
    >
      {/* Visual Edge-Swipe Back Indicator (Mobile Touch) */}
      {edgeSwipeOffset > 12 && (
        <div
          aria-hidden="true"
          style={{
            transform: `translate3d(${Math.min(edgeSwipeOffset - 16, 48)}px, -50%, 0)`,
            opacity: Math.min(edgeSwipeOffset / 70, 1),
          }}
          className={`fixed left-2 top-1/2 z-[60] w-10 h-10 rounded-full flex items-center justify-center shadow-[var(--shadow-modal)] border border-[var(--separator-strong)] pointer-events-none transition-opacity ${
            edgeSwipeOffset >= 70
              ? `${accent.bg} text-white`
              : 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
          }`}
        >
          <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
        </div>
      )}

      {/* Seamless Sticky Reader Bar (52px; hairline appears only on scroll or active Find) */}
      <header
        className={`sticky top-0 z-30 safe-area-inset-top bg-[var(--bg-surface)]/95 md:bg-[var(--bg-surface)]/88 md:backdrop-blur-md transition-colors duration-200 print:hidden relative ${
          isTitleScrolledPast || findOpen
            ? 'border-b border-[var(--separator)]/75'
            : 'border-b border-transparent'
        }`}
      >
        <div className="px-3 sm:px-8 h-[52px] flex items-center justify-between gap-2">
          {/* Left: Back Navigation + Scrolled Title / Breadcrumb + Compact Section Switcher */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              className={`${
                embeddedInSplit ? 'inline-flex lg:hidden' : 'inline-flex'
              } items-center gap-0.5 px-2 min-h-[44px] sm:min-h-[34px] rounded-[10px] text-[15px] sm:text-[13.5px] font-semibold ${accent.text} hover:bg-black/[0.04] dark:hover:bg-white/[0.06] active:scale-95 transition-all duration-100 cursor-pointer shrink-0 whitespace-nowrap`}
              aria-label={`Back to ${backLabel}`}
            >
              <ChevronLeft className="w-5 h-5 sm:w-4 sm:h-4 -ml-1 stroke-[2.3] shrink-0" />
              <span
                className={
                  isTitleScrolledPast ? 'max-w-[68px] sm:max-w-none truncate' : ''
                }
              >
                {backLabel}
              </span>
            </button>

            {isTitleScrolledPast ? (
              <div className="flex items-center gap-2 min-w-0 flex-1 apple-enter">
                <button
                  type="button"
                  onClick={scrollToTop}
                  title="Scroll back to top"
                  className="text-left text-[13.5px] font-semibold text-[var(--text-primary)] hover:opacity-75 truncate pl-0.5 cursor-pointer min-w-0"
                >
                  {protocol.title}
                </button>

                {/* Scrolled Section Switcher (Mobile/Tablet or Split-Pane where right rail is absent) */}
                {jumpTargets.length >= 2 && (
                  <div
                    ref={sectionsMenuRef}
                    className={`relative shrink-0 ${hasDesktopRail ? 'lg:hidden' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        setShowSectionsMenu((prev) => !prev);
                      }}
                      aria-expanded={showSectionsMenu}
                      aria-label="Jump to section"
                      className="inline-flex items-center gap-1 px-2.5 min-h-[34px] sm:min-h-[28px] rounded-[8px] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer tabular-nums"
                    >
                      <ListTree className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {activeJumpIndex + 1}/{jumpTargets.length}
                      </span>
                      <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                    </button>

                    {showSectionsMenu && (
                      <div className="hidden md:block absolute left-0 top-[calc(100%+6px)] z-50 w-[264px] max-h-[60vh] overflow-y-auto rounded-[14px] glass-popover p-1.5 apple-modal-enter">
                        {renderSectionJumpList(false)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div
                className={`hidden md:flex items-center gap-1.5 text-[12.5px] text-[var(--text-tertiary)] truncate ${
                  embeddedInSplit ? 'pl-0' : 'pl-2'
                }`}
              >
                {department && (
                  <span className="truncate font-medium text-[var(--text-secondary)]">
                    {department.name}
                  </span>
                )}
                {department && specialty && <span aria-hidden="true">/</span>}
                {specialty && <span className="truncate">{specialty.name}</span>}
              </div>
            )}
          </div>

          {/* Right: Quiet Reader Actions (Find, Pin, Edit, More) */}
          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setFindOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setTimeout(() => {
                      findInputRef.current?.focus();
                      findInputRef.current?.select();
                    }, 20);
                  } else {
                    setFindQuery('');
                  }
                  return next;
                });
              }}
              aria-pressed={findOpen}
              className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-[10px] active:scale-90 transition-all duration-100 cursor-pointer ${
                findOpen
                  ? `${accent.softBg} ${accent.text}`
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
              }`}
              title="Find in protocol"
              aria-label="Find in protocol"
            >
              <Search className="w-[17px] h-[17px] sm:w-[15.5px] sm:h-[15.5px]" />
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                onToggleFavorite(protocol.id);
              }}
              aria-pressed={isFavorite}
              title={isFavorite ? 'Remove from pinned protocols' : 'Pin protocol'}
              aria-label={isFavorite ? 'Remove from pinned protocols' : 'Pin protocol'}
              className={`w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-[10px] active:scale-90 transition-all duration-100 cursor-pointer ${
                isFavorite
                  ? 'text-amber-500 hover:bg-amber-500/10'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07]'
              }`}
            >
              <Star
                className={`w-[17px] h-[17px] sm:w-[15.5px] sm:h-[15.5px] ${
                  isFavorite ? 'fill-amber-400 text-amber-500 star-pop' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => onEdit(protocol)}
              title="Edit protocol"
              aria-label="Edit protocol"
              className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07] active:scale-90 transition-all duration-100 cursor-pointer"
            >
              <Edit3 className="w-[17px] h-[17px] sm:w-[15.5px] sm:h-[15.5px]" />
            </button>

            {/* Overflow Menu Trigger */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setShowMoreMenu((prev) => !prev)}
                aria-expanded={showMoreMenu}
                aria-haspopup="menu"
                aria-label="More protocol actions"
                title="More actions"
                className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.07] active:scale-90 transition-all duration-100 cursor-pointer"
              >
                <MoreHorizontal className="w-[18px] h-[18px]" />
              </button>

              {showMoreMenu && (
                <div
                  role="menu"
                  aria-label="Protocol actions"
                  className="hidden md:block absolute right-0 top-[calc(100%+6px)] z-50 w-[224px] rounded-[14px] glass-popover p-1.5 apple-modal-enter"
                >
                  {renderMoreMenuItems(false)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible In-Protocol Find Bar */}
        {findOpen && (
          <div className="border-t border-[var(--separator)] px-3.5 sm:px-6 h-[44px] flex items-center gap-2 bg-[var(--bg-surface)]/92 apple-enter">
            <div className="max-w-[820px] mx-auto w-full flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
              <input
                ref={findInputRef}
                type="text"
                value={findQuery}
                onChange={(e) => {
                  setFindQuery(e.target.value);
                  setActiveMatchIdx(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    stepFindMatch(e.shiftKey ? -1 : 1);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setFindOpen(false);
                    setFindQuery('');
                  }
                }}
                placeholder="Find dose, drug, or keyword in this protocol..."
                className="flex-1 min-w-0 bg-transparent text-[15px] sm:text-[13px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none"
              />
              {findQuery.trim().length >= 2 && (
                <span className="text-[11.5px] font-medium text-[var(--text-tertiary)] tabular-nums shrink-0">
                  {findMatchCount > 0
                    ? `${activeMatchIdx + 1}/${findMatchCount}`
                    : '0 matches'}
                </span>
              )}
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => stepFindMatch(-1)}
                  disabled={findMatchCount === 0}
                  aria-label="Previous match"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => stepFindMatch(1)}
                  disabled={findMatchCount === 0}
                  aria-label="Next match"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFindOpen(false);
                    setFindQuery('');
                  }}
                  aria-label="Close find bar"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Flush Non-Shifting Scroll Reading Progress Indicator (updated via refs to avoid scroll re-renders) */}
        <div
          ref={readProgressWrapRef}
          aria-hidden="true"
          style={{ opacity: 0 }}
          className="absolute inset-x-0 bottom-0 h-[2px] pointer-events-none overflow-hidden transition-opacity duration-200"
        >
          <div
            ref={readProgressBarRef}
            style={{
              transform: 'scaleX(0)',
              transformOrigin: 'left center',
            }}
            className={`h-full w-full ${accent.bg}`}
          />
        </div>
      </header>

      {/* Mobile Native Section Contents Bottom Sheet */}
      {showSectionsMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowSectionsMenu(false)}
            className="md:hidden fixed inset-0 z-[75] flex items-end justify-center glass-backdrop print:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-t-[24px] glass-layer-modal border-t px-3 pt-3 pb-5 max-h-[75vh] flex flex-col safe-area-inset-bottom apple-sheet-enter"
            >
              <div className="w-10 h-1 bg-[var(--separator-strong)] rounded-full mx-auto mb-3 shrink-0" />
              <div className="flex items-center justify-between px-3 pb-2.5 mb-1.5 border-b border-[var(--separator)] shrink-0">
                <span className="font-display text-[15px] font-semibold text-[var(--text-primary)]">
                  Sections ({jumpTargets.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowSectionsMenu(false)}
                  aria-label="Close sections"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-all duration-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1">{renderSectionJumpList(true)}</div>
            </div>
          </div>,
          document.body
        )}

      {/* Mobile Native Action Bottom Sheet */}
      {showMoreMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowMoreMenu(false)}
            className="md:hidden fixed inset-0 z-[75] flex items-end justify-center glass-backdrop print:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="menu"
              aria-label="Protocol actions"
              className="w-full max-w-lg rounded-t-[24px] glass-layer-modal border-t px-3 pt-3 pb-5 safe-area-inset-bottom apple-sheet-enter"
            >
              <div className="w-10 h-1 bg-[var(--separator-strong)] rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between px-3 pb-2.5 mb-1 border-b border-[var(--separator)]">
                <span className="font-display text-[15px] font-semibold text-[var(--text-primary)] truncate pr-4">
                  {protocol.title}
                </span>
                <button
                  type="button"
                  onClick={() => setShowMoreMenu(false)}
                  aria-label="Close menu"
                  className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-90 transition-all duration-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderMoreMenuItems(true)}
            </div>
          </div>,
          document.body
        )}

      {/* Open-Canvas Minimalist Editorial Workspace */}
      <div
        className={`flex-1 w-full mx-auto px-5 sm:px-10 pt-5 sm:pt-10 pb-20 safe-area-inset-bottom print:max-w-none print:px-0 print:py-0 ${
          hasDesktopRail
            ? 'max-w-[1100px] lg:px-10 lg:grid lg:grid-cols-[minmax(0,700px)_200px] lg:justify-center lg:gap-14 lg:items-start'
            : 'max-w-[740px]'
        }`}
      >
        <article
          ref={articleRef}
          className="clinical-print-document min-w-0 print:bg-white"
        >
          {/* Standardized Clinical Document Letterhead (Print / PDF Only) */}
          <div className="hidden print:flex items-start justify-between gap-6 border-b-2 border-slate-900 pb-3.5 mb-5">
            <div className="space-y-0.5 min-w-0">
              <div className="text-[11pt] font-bold tracking-tight text-slate-900 uppercase">
                {settings.appName || 'Rx Protocol'}
              </div>
              <div className="text-[8.5pt] text-slate-600">
                {settings.appSubtitle || 'Standardized Clinical Reference Protocol'}
              </div>
            </div>
            <div className="text-right text-[8.5pt] text-slate-700 tabular-nums leading-snug shrink-0">
              <div>
                <span className="font-semibold text-slate-900">Department:</span>{' '}
                {department ? department.name : 'General'}
                {specialty ? ` / ${specialty.name}` : ''}
              </div>
              <div>
                <span className="font-semibold text-slate-900">Updated:</span>{' '}
                {formattedDate}
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="font-semibold text-slate-900">Printed:</span>{' '}
                {printedDateLabel}
              </div>
            </div>
          </div>

          {/* Pure Unboxed Editorial Document Flow */}
          <div>
            {/* Sculptural Typographic Hero */}
            <header className="pb-8 sm:pb-10 space-y-4 print:pb-4 print:border-b print:border-slate-300">
              {/* Quiet 1-Line Unboxed Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12.5px] text-[var(--text-tertiary)] print:hidden">
                <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                  <span className={`font-semibold ${accent.text}`}>
                    {department ? department.name : 'Protocol'}
                  </span>
                  {specialty && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--text-secondary)]">
                        {specialty.name}
                      </span>
                    </>
                  )}
                </div>

                <div className="inline-flex items-center gap-2 text-[12px] text-[var(--text-tertiary)] tabular-nums">
                  {protocol.urgencyLevel === 'emergency' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Emergency</span>
                    </span>
                  )}
                  {protocol.urgencyLevel === 'urgent' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Urgent</span>
                    </span>
                  )}
                  {(protocol.urgencyLevel === 'emergency' ||
                    protocol.urgencyLevel === 'urgent') && (
                    <span aria-hidden="true">·</span>
                  )}
                  <span>Updated {formattedDate}</span>
                </div>
              </div>

              {/* Hero Title & Quiet Synonyms */}
              <div className="space-y-2.5">
                <h1
                  ref={titleAnchorRef}
                  className={`font-display font-extrabold text-[var(--text-primary)] tracking-[-0.038em] leading-[1.08] [text-wrap:balance] print:text-[20pt] print:text-slate-950 ${
                    localFontSize === 'large'
                      ? 'text-[30px] sm:text-[42px]'
                      : 'text-[27px] sm:text-[38px]'
                  }`}
                >
                  {renderHighlightedText(protocol.title, activeHighlightQuery)}
                </h1>

                {protocol.synonyms && protocol.synonyms.length > 0 && (
                  <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed print:hidden">
                    Also known as {protocol.synonyms.slice(0, 4).join(', ')}
                  </p>
                )}
              </div>
            </header>

            {/* Continuous Clinical Body */}
            <div className="space-y-10 sm:space-y-11 print:pt-4 print:space-y-5">
              {renderModules.map((mod) => {
                const scrollMarginClass = findOpen ? 'scroll-mt-[112px]' : 'scroll-mt-[70px]';
                const cardClass = mod.isWarning
                  ? `rounded-[12px] bg-amber-500/[0.06] dark:bg-amber-400/[0.075] px-5 sm:px-6 py-5 print:rounded-lg print:border print:border-amber-500/40 print:bg-amber-50 ${scrollMarginClass}`
                  : scrollMarginClass;

              if (mod.kind === 'html') {
                return (
                  <section id={mod.id} key={mod.id} className={cardClass}>
                    {mod.title &&
                      renderSectionHeader(mod.title, mod.isWarning)}
                    {mod.html && (
                      <FormattedContent
                        content={mod.html}
                        variant={mod.isWarning ? 'warning' : 'text'}
                        className={bodySizeClass}
                        linkedDrugNames={linkedDrugNames}
                        onStrongTextClick={
                          drugs.length > 0 ? handleStrongTextClick : undefined
                        }
                        checkedItems={checkedItems}
                        onToggleChecklistItem={toggleChecklistItem}
                        onResetChecklistGroup={resetChecklistKeys}
                        checklistPrefix={mod.checklistPrefix}
                        checklistGroupOffset={mod.checklistOffset}
                        highlightQuery={activeHighlightQuery}
                        accentTextClass={accent.text}
                        accentBgClass={accent.bg}
                        onCopySuccess={onCopySuccess}
                      />
                    )}
                  </section>
                );
              }

              const { section, secPrefix, sectionIndex } = mod;

              if (mod.kind === 'list' && Array.isArray(section.content)) {
                const items = section.content;
                return (
                  <section id={mod.id} key={mod.id} className={cardClass}>
                    {mod.title &&
                      renderSectionHeader(mod.title, mod.isWarning)}
                    <div className={`rich-text-content ${bodySizeClass}`}>
                      {section.type === 'numbered' ? (
                        <ol>
                          {items.map((item, i) => (
                            <li key={i}>
                              {renderHighlightedText(item, activeHighlightQuery)}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <ul>
                          {items.map((item, i) => (
                            <li key={i}>
                              {renderHighlightedText(item, activeHighlightQuery)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </section>
                );
              }

              if (mod.kind === 'table') {
                const table = section.content as TableContent;
                const headers = table.headers || [];
                const rows = table.rows || [];

                const copyBtn = (
                  <button
                    type="button"
                    onClick={() => handleCopyLegacyTable(table, sectionIndex)}
                    className="inline-flex items-center gap-1 px-2.5 h-7 rounded-[8px] text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0 print:hidden"
                  >
                    {copiedTableIdx === sectionIndex ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span className="text-emerald-600 dark:text-emerald-400">
                          Copied
                        </span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy table</span>
                      </>
                    )}
                  </button>
                );

                return (
                  <section id={mod.id} key={mod.id} className={cardClass}>
                    {mod.title
                      ? renderSectionHeader(mod.title, false, copyBtn)
                      : null}
                    <div className="space-y-2">
                      {!mod.title && (
                        <div className="flex justify-end print:hidden">{copyBtn}</div>
                      )}
                      <div className="table-scroll-shell">
                        <div className="table-responsive-wrapper !my-0">
                          <table className="w-full min-w-[440px] text-[13.5px] text-left border-collapse tabular-nums">
                            {headers.length > 0 && (
                              <thead>
                                <tr className="border-b border-[var(--separator-strong)]">
                                  {headers.map((h, i) => (
                                    <th
                                      key={i}
                                      className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-[0.06em] text-[var(--text-tertiary)] whitespace-nowrap"
                                    >
                                      {renderHighlightedText(h, activeHighlightQuery)}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                            )}
                            <tbody className="divide-y divide-[var(--separator)]">
                              {rows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className="hover:bg-[var(--bg-secondary)]/35 transition-colors"
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="px-3 py-2.5 text-left text-[var(--text-primary)] align-top"
                                    >
                                      {renderHighlightedText(cell, activeHighlightQuery)}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  </section>
                );
              }

              // Legacy Checklist section
              const checklistItems = section.checklistItems || [];
              const totalChecklistInSection = checklistItems.length;
              const checkedCountInSection = checklistItems.filter(
                (item, i) => checkedItems[`${secPrefix}-${item.id || i}`]
              ).length;

              const checklistAccessory =
                checkedCountInSection > 0 ? (
                  <div className="inline-flex items-center gap-2.5 shrink-0 print:hidden">
                    <span className={`text-[11.5px] font-semibold tabular-nums ${accent.text}`}>
                      {checkedCountInSection}/{totalChecklistInSection} done
                    </span>
                    <button
                      type="button"
                      onClick={() => resetChecklistGroup(`${secPrefix}-`)}
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>
                ) : null;

              return (
                <section id={mod.id} key={mod.id} className={cardClass}>
                  {mod.title
                    ? renderSectionHeader(mod.title, false, checklistAccessory)
                    : checklistAccessory && (
                        <div className="pb-3 mb-3 border-b border-[var(--separator)] flex justify-end print:hidden">
                          {checklistAccessory}
                        </div>
                      )}

                  {totalChecklistInSection > 0 && (
                    <div
                      aria-hidden="true"
                      className="h-[2px] w-full rounded-full bg-[var(--bg-secondary)] overflow-hidden mb-3 print:hidden"
                    >
                      <div
                        style={{
                          width: `${Math.round(
                            (checkedCountInSection / totalChecklistInSection) * 100
                          )}%`,
                        }}
                        className={`h-full ${
                          checkedCountInSection === totalChecklistInSection
                            ? 'bg-emerald-500'
                            : accent.bg
                        } transition-[width] duration-300 ease-out`}
                      />
                    </div>
                  )}

                  <ul className="-mx-2 divide-y divide-[var(--separator)]/65">
                    {checklistItems.map((item, i) => {
                      const key = `${secPrefix}-${item.id || i}`;
                      const isChecked = Boolean(checkedItems[key]);
                      return (
                        <li key={key}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={isChecked}
                            onClick={() => toggleChecklistItem(key)}
                            className={`w-full flex items-start gap-3 px-2.5 py-3 min-h-[46px] rounded-[10px] text-left transition-colors active:bg-[var(--bg-secondary)]/80 cursor-pointer ${
                              isChecked
                                ? 'text-[var(--text-tertiary)]'
                                : 'hover:bg-[var(--bg-secondary)]/55 text-[var(--text-primary)]'
                            }`}
                          >
                            {isChecked ? (
                              <CheckSquare
                                className={`w-[18px] h-[18px] ${accent.text} mt-0.5 shrink-0`}
                                aria-hidden="true"
                              />
                            ) : (
                              <Square
                                className="w-[18px] h-[18px] text-[var(--text-tertiary)] mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={`leading-relaxed ${
                                localFontSize === 'large'
                                  ? 'text-[15.5px]'
                                  : 'text-[14.5px]'
                              } ${isChecked ? 'line-through' : ''}`}
                            >
                              {renderHighlightedText(item.text, activeHighlightQuery)}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            </div>

            {/* Quiet Unboxed Document Footer */}
            <div className="mt-12 pt-6 border-t border-[var(--separator)]/65 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[var(--text-tertiary)] tabular-nums print:hidden">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                <span>Updated {formattedDate}</span>
                {protocol.keywords && protocol.keywords.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{protocol.keywords.join(' · ')}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={scrollToTop}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-[8px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]/70 transition-colors cursor-pointer shrink-0"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Back to top</span>
              </button>
            </div>
          </div>

          {/* Standardized Clinical Document Footer (Print / PDF Only) */}
          <footer className="hidden print:flex items-center justify-between gap-4 border-t border-slate-300 pt-3 mt-6 text-[8pt] text-slate-600">
            <span>
              Clinical Reference Document · Verify patient-specific dosing, renal function, and allergies prior to administration.
            </span>
            <span className="font-mono shrink-0">
              {settings.appName || 'Rx Protocol'} · {formattedDate}
            </span>
          </footer>
        </article>

        {/* Unboxed Floating Editorial Contents & Checklist Rail (Desktop Full-Screen) */}
        {hasDesktopRail && (
          <aside
            aria-label="Protocol navigator"
            className="hidden lg:block sticky top-[76px] pt-1 space-y-6 print:hidden"
          >
            {jumpTargets.length >= 2 && (
              <nav aria-label="Protocol contents" className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold tracking-[0.02em] text-[var(--text-tertiary)]">
                    Contents
                  </span>
                  <span className="font-mono text-[11px] font-medium text-[var(--text-tertiary)] tabular-nums">
                    {activeJumpIndex + 1}/{jumpTargets.length}
                  </span>
                </div>
                <div className="border-l border-[var(--separator)] space-y-0.5 max-h-[54vh] overflow-y-auto">
                  {jumpTargets.map((sec) => {
                    const isActive = sec.id === activeJumpSection?.id;
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => jumpToSection(sec)}
                        className={`relative -ml-px w-full flex items-start gap-2 pl-3.5 pr-1 py-1.5 border-l-[1.5px] text-left text-[12.5px] leading-snug transition-colors cursor-pointer ${
                          isActive
                            ? sec.isWarning
                              ? 'border-amber-500 text-amber-700 dark:text-amber-300 font-semibold'
                              : `border-current ${accent.text} font-semibold`
                            : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--separator-strong)] font-normal'
                        }`}
                      >
                        {sec.isWarning && (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 mt-0.5 shrink-0" />
                        )}
                        <span
                          className={`line-clamp-2 ${
                            isActive && !sec.isWarning ? 'text-[var(--text-primary)]' : ''
                          }`}
                        >
                          {sec.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            )}

            {checklistTotals.total > 0 && (
              <div
                className={`${
                  jumpTargets.length >= 2 ? 'pt-5 border-t border-[var(--separator)]/70' : ''
                } space-y-2.5`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold tracking-[0.02em] text-[var(--text-tertiary)]">
                    Checklist
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      checklistTotals.done === checklistTotals.total
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {checklistTotals.done}/{checklistTotals.total}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="h-[3px] w-full rounded-full bg-[var(--bg-secondary)] overflow-hidden"
                >
                  <div
                    style={{
                      width: `${Math.round(
                        (checklistTotals.done / checklistTotals.total) * 100
                      )}%`,
                    }}
                    className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                      checklistTotals.done === checklistTotals.total
                        ? 'bg-emerald-500'
                        : accent.bg
                    }`}
                  />
                </div>
                {checklistTotals.done > 0 && (
                  <button
                    type="button"
                    onClick={() => resetChecklistKeys(allChecklistKeys)}
                    className="inline-flex items-center gap-1.5 pt-0.5 text-[11.5px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset all checks</span>
                  </button>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Drug Quick Reference Sheet */}
      <DrugQuickSheet
        drug={selectedDrug}
        settings={settings}
        onClose={() => setSelectedDrug(null)}
        onOpenInDrugsTab={onOpenDrugsTab}
        onCopySuccess={onCopySuccess}
      />

      {/* Standardized Clinical Document Print / PDF Preview */}
      {showPrintPreview && (
        <ProtocolPrintPreviewModal
          isOpen={showPrintPreview}
          onClose={() => setShowPrintPreview(false)}
          protocol={protocol}
          department={department}
          specialty={specialty}
          settings={settings}
          onNotify={onCopySuccess}
        />
      )}

      {/* Single-Protocol Share (.json) & Clean Copy Modal */}
      {showShareModal && (
        <ProtocolShareModal
          isOpen={showShareModal}
          onClose={() => setShowShareModal(false)}
          protocol={protocol}
          department={department}
          specialty={specialty}
          accentColor={settings.accentColor}
          onNotify={onCopySuccess}
        />
      )}

      {/* Delete Confirmation Alert Dialog */}
      {showDeleteModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowDeleteModal(false)}
            className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-4 glass-backdrop print:hidden"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="alertdialog"
              aria-modal="true"
              className="glass-layer-modal rounded-t-[24px] sm:rounded-[20px] max-w-sm w-full p-6 border-t sm:border space-y-4 safe-area-inset-bottom apple-sheet-enter sm:apple-modal-enter"
            >
              <div className="w-10 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-2 sm:hidden" />
              <div className="w-11 h-11 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="text-center space-y-1">
                <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                  Delete Protocol?
                </h3>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  Are you sure you want to delete{' '}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    &ldquo;{protocol.title}&rdquo;
                  </strong>
                  ? This cannot be undone.
                </p>
              </div>
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDeleteModal(false)}
                  className="flex-1 px-3.5 h-11 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[14px] text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDelete(protocol.id);
                    setShowDeleteModal(false);
                  }}
                  className="flex-1 px-3.5 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[14px] transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
