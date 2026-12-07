import React, { useState, useEffect, useMemo, useRef, startTransition } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Globe,
  Flag,
  MapPin,
  Edit2,
  Trash2,
  X,
  Check,
  Link2,
  ExternalLink,
  FileText,
  Upload,
  Plus,
  Download,
  Loader2,
  BookOpen,
  Sparkles,
  AlertTriangle,
  ChevronRight,
  MoreHorizontal,
  Copy,
} from 'lucide-react';
import {
  AppSettings,
  Guideline,
  GuidelineCategory,
  GuidelineSourceType,
} from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { triggerHaptic } from '../utils/haptics';
import { useBottomSheetDrag } from '../hooks/useBottomSheetDrag';
import { useVisualViewport } from '../hooks/useVisualViewport';
import {
  saveGuidelinePdfOffline,
  getGuidelinePdfOffline,
  deleteGuidelinePdfOffline,
} from '../services/pdfStorage';
import { EmptyStateArtwork } from './EmptyStateArtwork';
import { useBackHandler } from '../contexts/BackNavigationContext';
import {
  isPdfGuideline,
  formatFileSize,
  deriveTitleFromPdfFileName,
  validatePdfFileMeta,
  downloadPdfBlob,
} from '../utils/guidelinePdf';
import { openExternalUrlAndroidSafe } from '../utils/androidRuntime';
import {
  SPRING_TAP,
  SPRING_GLIDE,
  TAP_BUTTON,
  TAP_CHIP,
  TAP_ICON,
} from '../utils/springs';

const GUIDELINE_FORM_DRAFT_KEY = 'rx_protocol_guideline_form_draft';

interface GuidelineFormDraft {
  isAdding: boolean;
  sourceType: GuidelineSourceType;
  nameInput: string;
  linkInput: string;
  formCategory: GuidelineCategory;
}

function loadGuidelineFormDraft(): GuidelineFormDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(GUIDELINE_FORM_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.isAdding) return null;
    return {
      isAdding: true,
      sourceType: parsed.sourceType === 'link' ? 'link' : 'pdf',
      nameInput: typeof parsed.nameInput === 'string' ? parsed.nameInput : '',
      linkInput: typeof parsed.linkInput === 'string' ? parsed.linkInput : '',
      formCategory:
        parsed.formCategory === 'international'
          ? 'international'
          : parsed.formCategory === 'local'
          ? 'local'
          : 'national',
    };
  } catch {
    return null;
  }
}

function clearGuidelineFormDraft(): void {
  try {
    window.sessionStorage.removeItem(GUIDELINE_FORM_DRAFT_KEY);
  } catch {
    // ignore storage errors
  }
}

type CategoryFilter = 'all' | GuidelineCategory;

interface GuidelinesPageProps {
  guidelines: Guideline[];
  settings: AppSettings;
  openAddSignal?: number;
  categoryFilter?: CategoryFilter;
  onCategoryFilterChange?: (category: CategoryFilter) => void;
  onSaveGuidelines: (guidelines: Guideline[]) => void;
  onOpenPdfGuideline: (guideline: Guideline) => void;
  onShowToast?: (
    message: string,
    options?: { undoLabel?: string; onUndo?: () => void }
  ) => void;
}

function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

interface PendingPdfUpload {
  key: string;
  file: File;
  title: string;
}

const KNOWN_CLINICAL_DOMAINS: Record<string, string> = {
  'who.int': 'WHO',
  'nice.org.uk': 'NICE',
  'cdc.gov': 'CDC',
  'dghs.gov.bd': 'DGHS',
  'mohfw.gov.bd': 'MoHFW',
  'escardio.org': 'ESC',
  'heart.org': 'AHA',
  'acc.org': 'ACC',
  'diabetes.org': 'ADA',
  'diabetesjournals.org': 'ADA',
  'ginasthma.org': 'GINA',
  'goldcopd.org': 'GOLD',
  'idsociety.org': 'IDSA',
  'kdigo.org': 'KDIGO',
  'uptodate.com': 'UpToDate',
  'medscape.com': 'Medscape',
  'nih.gov': 'NIH',
  'ncbi.nlm.nih.gov': 'NCBI',
  'pubmed.ncbi.nlm.nih.gov': 'PubMed',
  'bmj.com': 'BMJ',
  'thelancet.com': 'The Lancet',
  'nejm.org': 'NEJM',
  'rcog.org.uk': 'RCOG',
  'aap.org': 'AAP',
  'acog.org': 'ACOG',
  'survivingsepsis.org': 'SSC',
  'sccm.org': 'SCCM',
  'ersnet.org': 'ERS',
  'thoracic.org': 'ATS',
};

const GENERIC_URL_SEGMENTS = new Set([
  'en',
  'us',
  'uk',
  'index',
  'home',
  'page',
  'pages',
  'view',
  'download',
  'file',
  'files',
  'pdf',
  'pdfs',
  'docs',
  'doc',
  'document',
  'documents',
  'item',
  'items',
  'detail',
  'details',
  'article',
  'articles',
  'publication',
  'publications',
  'guidance',
  'guideline',
  'guidelines',
  'clinical',
  'resources',
  'resource',
  'content',
  'media',
  'assets',
  'uploads',
  'wp-content',
  'sites',
  'default',
  'full',
  'fulltext',
  'abstract',
  'chapter',
]);

const MEDICAL_ACRONYMS = new Set([
  'who',
  'nice',
  'cdc',
  'dghs',
  'esc',
  'aha',
  'acc',
  'ada',
  'gina',
  'gold',
  'idsa',
  'kdigo',
  'rcog',
  'acog',
  'aap',
  'dka',
  'hhs',
  'copd',
  'acs',
  'stemi',
  'nstemi',
  'mi',
  'hf',
  'af',
  'htn',
  'ckd',
  'aki',
  'icu',
  'nicu',
  'picu',
  'ed',
  'er',
  'cpr',
  'acls',
  'bls',
  'pals',
  'atls',
  'hiv',
  'aids',
  'tb',
  'mdr',
  'covid',
  'sars',
  'uti',
  'cap',
  'hap',
  'vap',
  'pe',
  'dvt',
  'vte',
  'gi',
  'ugib',
  'cns',
  'cvd',
  'dm',
  't1dm',
  't2dm',
  'gdm',
  'pph',
  'pecl',
  'iv',
  'im',
  'po',
  'ecg',
  'abg',
  'cbc',
  'ct',
  'mri',
]);

function formatSmartTitleWords(raw: string): string {
  const cleaned = raw
    .replace(/\.(pdf|html?|php|aspx?|jsp)$/i, '')
    .replace(/[+_]+/g, ' ')
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';

  const smallWords = new Set(['of', 'in', 'on', 'for', 'and', 'to', 'the', 'at', 'by', 'with', 'or', 'a', 'an']);
  const tokens = cleaned.split(' ');

  return tokens
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (MEDICAL_ACRONYMS.has(lower)) return lower.toUpperCase();
      if (/^[a-z]{1,3}\d{1,4}$/i.test(word)) return word.toUpperCase();
      if (idx > 0 && smallWords.has(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

function resolveKnownOrgName(hostname: string): string | null {
  const cleanHost = hostname.toLowerCase().replace(/^www\./, '');
  if (KNOWN_CLINICAL_DOMAINS[cleanHost]) {
    return KNOWN_CLINICAL_DOMAINS[cleanHost];
  }
  const matchedKey = Object.keys(KNOWN_CLINICAL_DOMAINS).find((domain) =>
    cleanHost.endsWith(`.${domain}`)
  );
  return matchedKey ? KNOWN_CLINICAL_DOMAINS[matchedKey] : null;
}

function deriveTitleFromGuidelineUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length < 4 || !trimmed.includes('.')) return null;

  const safeUrl = normalizeSafeUrl(trimmed);
  if (!safeUrl) return null;

  try {
    const parsed = new URL(safeUrl);
    const cleanHost = parsed.hostname.replace(/^www\./i, '');
    const orgLabel = resolveKnownOrgName(cleanHost);

    const rawSegments = parsed.pathname
      .split('/')
      .map((seg) => {
        try {
          return decodeURIComponent(seg).trim();
        } catch {
          return seg.trim();
        }
      })
      .filter(Boolean);

    // Pick the most descriptive path segment (preferring later segments that aren't pure numbers or generic words)
    let bestSegment = '';
    for (let i = rawSegments.length - 1; i >= 0; i--) {
      const seg = rawSegments[i];
      const stripped = seg.replace(/\.(pdf|html?|php|aspx?|jsp)$/i, '');
      const lower = stripped.toLowerCase();
      if (!stripped || /^\d+$/.test(stripped)) continue;
      if (GENERIC_URL_SEGMENTS.has(lower)) continue;
      if (/^[a-f0-9-]{24,}$/i.test(stripped)) continue; // skip UUIDs/hashes
      bestSegment = seg;
      break;
    }

    const formattedSlug = bestSegment ? formatSmartTitleWords(bestSegment) : '';

    if (orgLabel && formattedSlug) {
      if (formattedSlug.toLowerCase().startsWith(orgLabel.toLowerCase())) {
        return formattedSlug;
      }
      return `${orgLabel} — ${formattedSlug}`;
    }

    if (formattedSlug) {
      return formattedSlug;
    }

    if (orgLabel) {
      return `${orgLabel} Clinical Guideline`;
    }

    const hostRoot = cleanHost.split('.')[0] || cleanHost;
    const formattedHost = formatSmartTitleWords(hostRoot);
    return formattedHost ? `${formattedHost} Guideline` : null;
  } catch {
    return null;
  }
}

function getDisplayHost(url?: string): string {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    return (
      parsed.hostname.replace(/^www\./i, '') +
      (parsed.pathname !== '/' ? parsed.pathname : '')
    );
  } catch {
    return url;
  }
}

export const GuidelinesPage: React.FC<GuidelinesPageProps> = ({
  guidelines,
  settings,
  openAddSignal = 0,
  categoryFilter: controlledCategoryFilter,
  onCategoryFilterChange,
  onSaveGuidelines,
  onOpenPdfGuideline,
  onShowToast,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastHandledAddSignalRef = useRef<number>(0);
  const guidelinesRef = useRef(guidelines);
  guidelinesRef.current = guidelines;

  const initialDraft = useMemo(() => loadGuidelineFormDraft(), []);

  const [internalCategoryFilter, setInternalCategoryFilter] =
    useState<CategoryFilter>(controlledCategoryFilter ?? 'all');
  const categoryFilter = controlledCategoryFilter ?? internalCategoryFilter;
  const updateCategoryFilter = (next: CategoryFilter) => {
    setInternalCategoryFilter(next);
    onCategoryFilterChange?.(next);
  };

  const [isAdding, setIsAdding] = useState(Boolean(initialDraft?.isAdding));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [actionSheetItem, setActionSheetItem] = useState<Guideline | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);

  const [sourceType, setSourceType] = useState<GuidelineSourceType>(
    initialDraft?.sourceType || 'pdf'
  );
  const [nameInput, setNameInput] = useState(initialDraft?.nameInput || '');
  const [linkInput, setLinkInput] = useState(initialDraft?.linkInput || '');
  const [isNameAutoFilled, setIsNameAutoFilled] = useState(false);
  const [selectedPdfQueue, setSelectedPdfQueue] = useState<PendingPdfUpload[]>([]);
  const [existingPdfInfo, setExistingPdfInfo] = useState<{
    fileId: string;
    fileName: string;
    fileSize?: number;
    pageCount?: number;
  } | null>(null);
  const [isDraggingPdf, setIsDraggingPdf] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState<number | null>(null);
  const [batchSaveStatus, setBatchSaveStatus] = useState<{
    current: number;
    total: number;
    fileName: string;
  } | null>(null);
  const [formCategory, setFormCategory] = useState<GuidelineCategory>(
    initialDraft?.formCategory || 'national'
  );
  const [formError, setFormError] = useState<string | null>(null);

  // Persist lightweight add-guideline form metadata in sessionStorage
  useEffect(() => {
    if (isAdding && editingId === null) {
      try {
        window.sessionStorage.setItem(
          GUIDELINE_FORM_DRAFT_KEY,
          JSON.stringify({
            isAdding: true,
            sourceType,
            nameInput,
            linkInput,
            formCategory,
          })
        );
      } catch {
        // ignore storage restrictions
      }
    } else {
      clearGuidelineFormDraft();
    }
  }, [isAdding, editingId, sourceType, nameInput, linkInput, formCategory]);

  const [guidelineToDelete, setGuidelineToDelete] = useState<Guideline | null>(
    null
  );
  const isEditorOpen = isAdding || editingId !== null;
  const editorViewport = useVisualViewport(isEditorOpen);

  useBackHandler(Boolean(guidelineToDelete), () => setGuidelineToDelete(null), 100);
  useBackHandler(Boolean(actionSheetItem), () => setActionSheetItem(null), 82);
  useBackHandler(
    isEditorOpen,
    () => {
      if (!isSaving) closeForm();
    },
    80
  );

  const {
    sheetStyle: actionSheetStyle,
    backdropStyle: actionBackdropStyle,
    dragHandleProps: actionDragHandleProps,
  } = useBottomSheetDrag({
    isOpen: Boolean(actionSheetItem),
    onClose: () => setActionSheetItem(null),
  });

  useEffect(() => {
    if (!guidelineToDelete && !actionSheetItem && !isEditorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (guidelineToDelete) {
        setGuidelineToDelete(null);
      } else if (actionSheetItem) {
        setActionSheetItem(null);
      } else if (isEditorOpen && !isSaving) {
        closeForm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guidelineToDelete, actionSheetItem, isEditorOpen, isSaving]);

  useEffect(() => {
    if (openAddSignal > 0 && openAddSignal !== lastHandledAddSignalRef.current) {
      lastHandledAddSignalRef.current = openAddSignal;
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      startTransition(() => {
        setEditingId(null);
        setSourceType('pdf');
        setNameInput('');
        setLinkInput('');
        setIsNameAutoFilled(false);
        setSelectedPdfQueue([]);
        setExistingPdfInfo(null);
        setFormCategory('national');
        setFormError(null);
        setSaveProgress(null);
        setBatchSaveStatus(null);
        setIsAdding(true);
      });
    }
  }, [openAddSignal]);

  const nationalCount = useMemo(
    () => guidelines.filter((g) => g.category === 'national').length,
    [guidelines]
  );
  const internationalCount = useMemo(
    () => guidelines.filter((g) => g.category === 'international').length,
    [guidelines]
  );
  const localCount = useMemo(
    () => guidelines.filter((g) => g.category === 'local').length,
    [guidelines]
  );
  const pdfCount = useMemo(
    () => guidelines.filter((g) => isPdfGuideline(g)).length,
    [guidelines]
  );

  const visibleGuidelines = useMemo(() => {
    const filtered = guidelines.filter((g) => {
      if (categoryFilter !== 'all' && g.category !== categoryFilter) {
        return false;
      }
      return true;
    });

    return [...filtered].sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    );
  }, [guidelines, categoryFilter]);

  const openAddForm = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    startTransition(() => {
      setEditingId(null);
      setSourceType('pdf');
      setNameInput('');
      setLinkInput('');
      setIsNameAutoFilled(false);
      setSelectedPdfQueue([]);
      setExistingPdfInfo(null);
      setFormCategory(
        categoryFilter === 'international'
          ? 'international'
          : categoryFilter === 'local'
          ? 'local'
          : 'national'
      );
      setFormError(null);
      setSaveProgress(null);
      setBatchSaveStatus(null);
      setIsAdding(true);
    });
  };

  const openEditForm = (item: Guideline) => {
    const isPdf = isPdfGuideline(item);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    startTransition(() => {
      setIsAdding(false);
      setEditingId(item.id);
      setSourceType(isPdf ? 'pdf' : 'link');
      setNameInput(item.name);
      setLinkInput(item.url || '');
      setIsNameAutoFilled(false);
      setSelectedPdfQueue([]);
      setExistingPdfInfo(
        isPdf && item.pdfFileId
          ? {
              fileId: item.pdfFileId,
              fileName: item.pdfFileName || `${item.name}.pdf`,
              fileSize: item.pdfFileSize,
              pageCount: item.pdfPageCount,
            }
          : null
      );
      setFormCategory(item.category);
      setFormError(null);
      setSaveProgress(null);
      setBatchSaveStatus(null);
    });
  };

  const closeForm = () => {
    clearGuidelineFormDraft();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    startTransition(() => {
      setIsAdding(false);
      setEditingId(null);
      setNameInput('');
      setLinkInput('');
      setIsNameAutoFilled(false);
      setSelectedPdfQueue([]);
      setExistingPdfInfo(null);
      setFormError(null);
      setSaveProgress(null);
      setBatchSaveStatus(null);
      setIsDraggingPdf(false);
    });
  };

  const handleLinkInputChange = (nextUrl: string) => {
    setLinkInput(nextUrl);
    if (formError) setFormError(null);

    if (sourceType !== 'link') return;
    const suggested = deriveTitleFromGuidelineUrl(nextUrl);
    if (!suggested) return;

    if (!nameInput.trim() || isNameAutoFilled) {
      setNameInput(suggested);
      setIsNameAutoFilled(true);
    }
  };

  const suggestedUrlTitle = useMemo(() => {
    if (sourceType !== 'link') return null;
    return deriveTitleFromGuidelineUrl(linkInput);
  }, [sourceType, linkInput]);

  const handlePdfsPicked = (
    fileList: FileList | File[] | null | undefined,
    append = false
  ) => {
    const incoming = fileList ? Array.from(fileList) : [];
    if (incoming.length === 0) return;

    // In Edit mode, only allow replacing with 1 PDF
    const filesToProcess = editingId ? incoming.slice(0, 1) : incoming;

    const validEntries: PendingPdfUpload[] = [];
    const errors: string[] = [];

    for (const file of filesToProcess) {
      // Zero-I/O synchronous check on selection: does NOT open Android's content:// stream
      // during Activity resume. Magic-byte %PDF- verification runs on chunk 0 during Save.
      const validation = validatePdfFileMeta(file);
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error || 'Invalid PDF'}`);
        continue;
      }
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      validEntries.push({
        key,
        file,
        title: deriveTitleFromPdfFileName(file.name) || file.name.replace(/\.pdf$/i, ''),
      });
    }

    if (validEntries.length === 0) {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setFormError(errors[0] || 'Please select valid PDF files.');
      return;
    }

    setFormError(
      errors.length > 0
        ? `Skipped ${errors.length} invalid ${errors.length === 1 ? 'file' : 'files'}.`
        : null
    );

    startTransition(() => {
      setSelectedPdfQueue((prev) => {
        if (editingId || !append) {
          const next = validEntries;
          if (next.length === 1) {
            setNameInput((current) =>
              current.trim() && !isNameAutoFilled ? current : next[0].title
            );
            setIsNameAutoFilled(true);
          }
          return next;
        }

        // Preserve any custom name the user typed for a previously single-queued PDF
        const hydratedPrev =
          prev.length === 1 && nameInput.trim()
            ? [{ ...prev[0], title: nameInput.trim() }]
            : prev;

        const existingKeys = new Set(hydratedPrev.map((item) => item.key));
        const additions = validEntries.filter((item) => !existingKeys.has(item.key));
        const merged = [...hydratedPrev, ...additions];

        if (merged.length === 1) {
          setNameInput((current) =>
            current.trim() && !isNameAutoFilled ? current : merged[0].title
          );
          setIsNameAutoFilled(true);
        }
        return merged;
      });
    });
  };

  const handleUpdateQueuedPdfTitle = (key: string, nextTitle: string) => {
    setSelectedPdfQueue((prev) =>
      prev.map((item) => (item.key === key ? { ...item, title: nextTitle } : item))
    );
    if (formError) setFormError(null);
  };

  const handleRemoveQueuedPdf = (key: string) => {
    setSelectedPdfQueue((prev) => {
      const next = prev.filter((item) => item.key !== key);
      if (next.length === 1) {
        setNameInput(next[0].title);
      } else if (next.length === 0 && !editingId) {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
      return next;
    });
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const files = e.currentTarget.files;
    if (!files || files.length === 0) return;

    // Do NOT clear input.value here — on Android clearing input.value early can
    // release the content:// URI file handle before the user taps Save.
    const shouldAppend = !editingId && selectedPdfQueue.length > 0;
    handlePdfsPicked(files, shouldAppend);
  };

  const handleSave = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (isSaving) return;

    const isBatchPdfMode =
      sourceType === 'pdf' && !editingId && selectedPdfQueue.length > 1;

    const cleanName = nameInput.trim();
    if (!isBatchPdfMode && !cleanName) {
      setFormError('Please enter a guideline name.');
      return;
    }

    const now = new Date().toISOString();
    const editingItem = editingId
      ? guidelines.find((g) => g.id === editingId) || null
      : null;

    if (sourceType === 'link') {
      const safeUrl = normalizeSafeUrl(linkInput);
      if (!safeUrl) {
        setFormError(
          'Please enter a valid web link (e.g., https://who.int/...).'
        );
        return;
      }

      // If switching an existing PDF guideline over to a web link, clean up the old PDF
      if (editingItem?.pdfFileId) {
        await deleteGuidelinePdfOffline(editingItem.pdfFileId);
      }

      if (editingId) {
        const updated = guidelines.map((g) =>
          g.id === editingId
            ? {
                id: g.id,
                name: cleanName,
                sourceType: 'link' as const,
                url: safeUrl,
                category: formCategory,
                createdAt: g.createdAt,
                updatedAt: now,
              }
            : g
        );
        onSaveGuidelines(updated);
      } else {
        const newGuideline: Guideline = {
          id: `gl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          sourceType: 'link',
          url: safeUrl,
          category: formCategory,
          createdAt: now,
          updatedAt: now,
        };
        onSaveGuidelines([newGuideline, ...guidelines]);
      }

      if (categoryFilter !== 'all' && categoryFilter !== formCategory) {
        updateCategoryFilter(formCategory);
      }
      closeForm();
      return;
    }

    // Batch Multi-PDF Upload Flow (2+ PDFs queued in Add mode)
    if (isBatchPdfMode) {
      const missingTitle = selectedPdfQueue.find((item) => !item.title.trim());
      if (missingTitle) {
        setFormError(
          `Please enter a title for "${missingTitle.file.name}" before saving.`
        );
        return;
      }

      setIsSaving(true);
      setFormError(null);
      const savedNewGuidelines: Guideline[] = [];
      const failedItems: PendingPdfUpload[] = [];
      let lastErrorMessage = '';

      try {
        for (let i = 0; i < selectedPdfQueue.length; i++) {
          const entry = selectedPdfQueue[i];
          const itemTitle = entry.title.trim();
          const itemNow = new Date().toISOString();
          const guidelineId = `gl-${Date.now()}-${i}-${Math.random()
            .toString(36)
            .slice(2, 6)}`;
          const pdfFileId = `pdf-${guidelineId}`;
          const pdfFileName = entry.file.name || `${itemTitle}.pdf`;

          setBatchSaveStatus({
            current: i + 1,
            total: selectedPdfQueue.length,
            fileName: itemTitle,
          });
          setSaveProgress(5);

          try {
            await saveGuidelinePdfOffline(
              {
                id: pdfFileId,
                fileName: pdfFileName,
                mimeType: entry.file.type || 'application/pdf',
                size: entry.file.size,
                blob: entry.file,
                updatedAt: itemNow,
              },
              (pct) => setSaveProgress(pct),
              {
                guidelineId,
                name: itemTitle,
                category: formCategory,
                createdAt: itemNow,
                updatedAt: itemNow,
                isEdit: false,
              }
            );

            savedNewGuidelines.push({
              id: guidelineId,
              name: itemTitle,
              sourceType: 'pdf',
              pdfFileId,
              pdfFileName,
              pdfFileSize: entry.file.size,
              category: formCategory,
              createdAt: itemNow,
              updatedAt: itemNow,
            });
          } catch (err: any) {
            failedItems.push(entry);
            lastErrorMessage =
              err?.message || 'Could not save PDF to offline storage.';
          }
        }

        if (savedNewGuidelines.length > 0) {
          onSaveGuidelines([...savedNewGuidelines.reverse(), ...guidelinesRef.current]);
          if (categoryFilter !== 'all' && categoryFilter !== formCategory) {
            updateCategoryFilter(formCategory);
          }
        }

        if (failedItems.length === 0) {
          onShowToast?.(
            `Saved ${savedNewGuidelines.length} offline PDF guidelines`
          );
          closeForm();
        } else {
          setSelectedPdfQueue(failedItems);
          setFormError(
            `Saved ${savedNewGuidelines.length} PDF${
              savedNewGuidelines.length === 1 ? '' : 's'
            }, but ${failedItems.length} failed: ${lastErrorMessage}`
          );
        }
      } finally {
        setIsSaving(false);
        setSaveProgress(null);
        setBatchSaveStatus(null);
      }
      return;
    }

    // Single PDF Document flow (streamed directly to Cache API / 1 MB chunked IndexedDB)
    const selectedPdfFile = selectedPdfQueue[0]?.file || null;
    if (!selectedPdfFile && !existingPdfInfo) {
      setFormError('Please upload a PDF file for this guideline.');
      return;
    }

    setIsSaving(true);
    setSaveProgress(selectedPdfFile ? 5 : null);
    setFormError(null);

    try {
      const guidelineId =
        editingId ||
        `gl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      let pdfFileId = existingPdfInfo?.fileId || `pdf-${guidelineId}`;
      let pdfFileName = existingPdfInfo?.fileName || `${cleanName}.pdf`;
      let pdfFileSize = existingPdfInfo?.fileSize;
      let pdfPageCount = existingPdfInfo?.pageCount;

      if (selectedPdfFile) {
        pdfFileId = editingItem?.pdfFileId || `pdf-${guidelineId}`;
        pdfFileName = selectedPdfFile.name || `${cleanName}.pdf`;
        pdfFileSize = selectedPdfFile.size;
        pdfPageCount = undefined;

        await saveGuidelinePdfOffline(
          {
            id: pdfFileId,
            fileName: pdfFileName,
            mimeType: selectedPdfFile.type || 'application/pdf',
            size: selectedPdfFile.size,
            blob: selectedPdfFile,
            updatedAt: now,
          },
          (pct) => setSaveProgress(pct),
          {
            guidelineId,
            name: cleanName,
            category: formCategory,
            createdAt: editingItem?.createdAt || now,
            updatedAt: now,
            isEdit: Boolean(editingId),
          }
        );
      }

      if (editingId) {
        const updated = guidelines.map((g) =>
          g.id === editingId
            ? {
                id: g.id,
                name: cleanName,
                sourceType: 'pdf' as const,
                pdfFileId,
                pdfFileName,
                pdfFileSize,
                pdfPageCount,
                category: formCategory,
                createdAt: g.createdAt,
                updatedAt: now,
              }
            : g
        );
        onSaveGuidelines(updated);
      } else {
        const newGuideline: Guideline = {
          id: guidelineId,
          name: cleanName,
          sourceType: 'pdf',
          pdfFileId,
          pdfFileName,
          pdfFileSize,
          pdfPageCount,
          category: formCategory,
          createdAt: now,
          updatedAt: now,
        };
        onSaveGuidelines([newGuideline, ...guidelines]);
      }

      if (categoryFilter !== 'all' && categoryFilter !== formCategory) {
        updateCategoryFilter(formCategory);
      }
      closeForm();
    } catch (err: any) {
      setFormError(
        err?.message ||
          'Failed to save PDF offline. Please check available device storage.'
      );
    } finally {
      setIsSaving(false);
      setSaveProgress(null);
      setBatchSaveStatus(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!guidelineToDelete) return;
    const deletedItem = guidelineToDelete;
    const deletedIndex = guidelines.findIndex((g) => g.id === deletedItem.id);
    const hadPdf = Boolean(deletedItem.pdfFileId);
    if (deletedItem.pdfFileId) {
      await deleteGuidelinePdfOffline(deletedItem.pdfFileId);
    }
    onSaveGuidelines(guidelines.filter((g) => g.id !== deletedItem.id));
    setGuidelineToDelete(null);

    if (onShowToast) {
      if (hadPdf) {
        onShowToast('Guideline removed');
      } else {
        onShowToast(`Removed "${deletedItem.name}"`, {
          undoLabel: 'Undo',
          onUndo: () => {
            const current = guidelinesRef.current;
            if (current.some((g) => g.id === deletedItem.id)) return;
            const restored = [...current];
            const insertAt =
              deletedIndex >= 0 && deletedIndex <= restored.length
                ? deletedIndex
                : 0;
            restored.splice(insertAt, 0, deletedItem);
            onSaveGuidelines(restored);
            onShowToast('Guideline restored');
          },
        });
      }
    }
  };

  const handleDownloadGuidelinePdf = async (item: Guideline) => {
    const fileId = item.pdfFileId || item.id;
    const stored = await getGuidelinePdfOffline(fileId);
    if (!stored || !stored.blob) {
      if (onShowToast) {
        onShowToast('PDF file not stored on this device. Open to re-attach.');
      }
      onOpenPdfGuideline(item);
      return;
    }
    const result = await downloadPdfBlob(
      stored.blob,
      stored.fileName || `${item.name}.pdf`
    );
    if (onShowToast && result !== 'cancelled') {
      onShowToast(result === 'shared' ? 'PDF ready to share or save' : 'PDF saved');
    }
  };

  const handleCopyGuidelineLink = async (item: Guideline) => {
    if (!item.url) return;
    try {
      await navigator.clipboard.writeText(item.url);
      triggerHaptic('light');
      setCopiedLinkId(item.id);
      window.setTimeout(() => {
        setCopiedLinkId((curr) => (curr === item.id ? null : curr));
      }, 1800);
      onShowToast?.('Link copied to clipboard');
    } catch {
      onShowToast?.('Could not copy link');
    }
  };

  const hasActiveFilters = categoryFilter !== 'all';

  const handleResetFilters = () => {
    updateCategoryFilter('all');
  };

  const activeHeaderTitle =
    categoryFilter === 'national'
      ? 'National Guidelines'
      : categoryFilter === 'international'
      ? 'International Guidelines'
      : categoryFilter === 'local'
      ? 'Local Guidelines'
      : 'Guidelines';

  const isBatchPdfMode =
    sourceType === 'pdf' && !editingId && selectedPdfQueue.length > 1;
  const activePdfDisplay =
    selectedPdfQueue.length === 1
      ? {
          fileName: selectedPdfQueue[0].file.name,
          fileSize: selectedPdfQueue[0].file.size,
        }
      : null;

  const duplicateLinkMatch = useMemo(() => {
    if (sourceType !== 'link') return null;
    const safeUrl = normalizeSafeUrl(linkInput);
    if (!safeUrl) return null;
    const target = safeUrl.replace(/\/+$/, '').toLowerCase();
    return (
      guidelines.find(
        (g) =>
          g.id !== editingId &&
          g.url &&
          g.url.replace(/\/+$/, '').toLowerCase() === target
      ) || null
    );
  }, [sourceType, linkInput, guidelines, editingId]);

  const renderGuidelineRow = (item: Guideline, showCategoryLabel: boolean) => {
    const isPdf = isPdfGuideline(item);
    const sizeStr = formatFileSize(item.pdfFileSize);
    const pagesStr = item.pdfPageCount
      ? `${item.pdfPageCount} ${item.pdfPageCount === 1 ? 'page' : 'pages'}`
      : '';
    const categoryLabel =
      item.category === 'national'
        ? 'National'
        : item.category === 'local'
        ? 'Local'
        : 'International';
    const isLinkCopied = copiedLinkId === item.id;

    return (
      <div
        key={item.id}
        className="group/row list-row-perf px-4 sm:px-5 py-3 sm:py-3.5 flex items-center justify-between gap-2.5 sm:gap-3 hover:bg-[var(--bg-secondary)]/55 transition-colors"
      >
        {isPdf ? (
          <button
            type="button"
            onClick={() => onOpenPdfGuideline(item)}
            className={`flex items-center gap-3.5 flex-1 min-w-0 text-left group cursor-pointer py-0.5 transition-transform duration-100 active:scale-[0.988] focus-visible:outline-none focus-visible:ring-2 ${accent.ring} rounded-[12px]`}
          >
            <div className="w-10 h-10 rounded-[12px] bg-gradient-to-br from-emerald-500/16 to-teal-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20 squircle-icon flex items-center justify-center shrink-0">
              <FileText className="w-[17px] h-[17px] stroke-[1.9]" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <h3
                className={`font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] ${accent.hoverText} transition-colors leading-[1.35] flex items-center gap-1.5`}
              >
                <span className="truncate">{item.name}</span>
                <BookOpen className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0 opacity-55 group-hover:opacity-100 transition-opacity" />
              </h3>
              <p className="text-[12.5px] text-[var(--text-secondary)] truncate tabular-nums">
                {[
                  showCategoryLabel ? categoryLabel : '',
                  'Offline PDF',
                  sizeStr,
                  pagesStr,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </button>
        ) : (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              if (item.url && openExternalUrlAndroidSafe(item.url, { skipFallbackAnchor: true })) {
                e.preventDefault();
              }
            }}
            className={`flex items-center gap-3.5 flex-1 min-w-0 group py-0.5 transition-transform duration-100 active:scale-[0.988] focus-visible:outline-none focus-visible:ring-2 ${accent.ring} rounded-[12px]`}
          >
            <div
              className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
            >
              {item.category === 'national' ? (
                <Flag className="w-[17px] h-[17px] stroke-[1.9]" />
              ) : item.category === 'local' ? (
                <MapPin className="w-[17px] h-[17px] stroke-[1.9]" />
              ) : (
                <Globe className="w-[17px] h-[17px] stroke-[1.9]" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <h3
                className={`font-display text-[15px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] leading-[1.35] ${accent.hoverText} transition-colors flex items-center gap-1.5`}
              >
                <span className="truncate">{item.name}</span>
                <ExternalLink className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0 opacity-55 group-hover:opacity-100 transition-opacity" />
              </h3>
              <p className="text-[12.5px] text-[var(--text-secondary)] truncate">
                <span>{showCategoryLabel ? categoryLabel : 'Web link'}</span>
                <span
                  aria-hidden="true"
                  className="mx-1.5 text-[var(--text-tertiary)]"
                >
                  ·
                </span>
                <span className="text-[var(--text-tertiary)]">
                  {getDisplayHost(item.url)}
                </span>
              </p>
            </div>
          </a>
        )}

        {/* Desktop inline actions (hover-clarified, keyboard accessible) */}
        <div className="hidden sm:flex items-center gap-0.5 shrink-0 sm:opacity-75 sm:group-hover/row:opacity-100 sm:focus-within:opacity-100 transition-opacity">
          {isPdf ? (
            <button
              type="button"
              onClick={() => void handleDownloadGuidelinePdf(item)}
              className={`w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-all duration-100 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
              title="Download PDF"
              aria-label={`Download ${item.name}`}
            >
              <Download className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyGuidelineLink(item)}
              className={`w-9 h-9 flex items-center justify-center rounded-[10px] transition-all duration-100 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                isLinkCopied
                  ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)]'
              }`}
              title={isLinkCopied ? 'Copied link' : 'Copy link'}
              aria-label={`Copy link for ${item.name}`}
            >
              {isLinkCopied ? (
                <Check className="w-4 h-4" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => openEditForm(item)}
            className={`w-9 h-9 flex items-center justify-center rounded-[10px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-all duration-100 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
            title="Edit guideline"
            aria-label={`Edit ${item.name}`}
          >
            <Edit2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setGuidelineToDelete(item)}
            className={`w-9 h-9 flex items-center justify-center rounded-[10px] text-rose-500 hover:bg-rose-500/10 transition-all duration-100 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
            title="Delete guideline"
            aria-label={`Delete ${item.name}`}
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

        {/* Mobile single 44px overflow trigger -> opens thumb-zone bottom sheet */}
        <div className="sm:hidden flex items-center shrink-0 -mr-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setActionSheetItem(item);
            }}
            aria-label={`More actions for ${item.name}`}
            className={`w-11 h-11 flex items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-all duration-100 active:scale-90 cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-full bg-transparent">
      <div className="page-shell space-y-5 apple-enter">
        {/* Compact Native Header (Desktop always; Mobile when filter/sort active) */}
        <header
          className={`${
            hasActiveFilters ? 'flex' : 'hidden md:flex'
          } items-baseline justify-between gap-4 min-w-0`}
        >
          <div className="flex items-baseline gap-3 min-w-0">
            <h1 className="font-display text-[26px] md:text-[29px] font-extrabold tracking-[-0.035em] text-[var(--text-primary)] leading-[1.12] truncate">
              {activeHeaderTitle}
            </h1>
            <p className="hidden md:block text-[12.5px] text-[var(--text-tertiary)] leading-snug tabular-nums shrink-0">
              {localCount} local · {nationalCount} national · {internationalCount} international
              {pdfCount > 0
                ? ` · ${pdfCount} offline PDF${pdfCount === 1 ? '' : 's'}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasActiveFilters && (
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-snug flex items-center gap-x-2 shrink-0">
                <span className="tabular-nums">
                  {visibleGuidelines.length}{' '}
                  {visibleGuidelines.length === 1 ? 'guideline' : 'guidelines'}
                </span>
                <span
                  aria-hidden="true"
                  className="text-[var(--text-tertiary)]"
                >
                  ·
                </span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className={`font-semibold ${accent.text} hover:underline cursor-pointer`}
                >
                  Reset
                </button>
              </p>
            )}

            <button
              type="button"
              onClick={openAddForm}
              className={`hidden md:inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0`}
            >
              <Plus className="w-4 h-4 stroke-[2.2] shrink-0" />
              <span>Add Guideline</span>
            </button>
          </div>
        </header>

        {/* Category Chip Strip */}
        {guidelines.length > 0 && (
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 -mx-4 px-4 sm:mx-0 sm:px-0"
            role="group"
            aria-label="Filter guidelines by category"
          >
            <button
              type="button"
              onClick={() => updateCategoryFilter('all')}
              aria-pressed={categoryFilter === 'all'}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                categoryFilter === 'all'
                  ? `${accent.button} jewel-badge font-semibold`
                  : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>All ({guidelines.length})</span>
            </button>

            {(
              [
                {
                  id: 'local',
                  label: `Local (${localCount})`,
                  Icon: MapPin,
                },
                {
                  id: 'national',
                  label: `National (${nationalCount})`,
                  Icon: Flag,
                },
                {
                  id: 'international',
                  label: `International (${internationalCount})`,
                  Icon: Globe,
                },
              ] as const
            ).map(({ id, label, Icon }) => {
              const isActive = categoryFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() =>
                    updateCategoryFilter(categoryFilter === id ? 'all' : id)
                  }
                  aria-pressed={isActive}
                  className={`inline-flex items-center gap-1.5 px-3.5 min-h-[38px] sm:min-h-[34px] rounded-full text-[12.5px] font-medium cursor-pointer whitespace-nowrap shrink-0 tabular-nums transition-all duration-100 active:scale-95 focus-visible:outline-none focus-visible:ring-2 ${accent.ring} ${
                    isActive
                      ? `${accent.button} jewel-badge font-semibold`
                      : 'filter-chip text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State or Guidelines List */}
        {visibleGuidelines.length === 0 ? (
          <div className="surface-card empty-state-card py-14 px-6 text-center space-y-4 max-w-lg mx-auto my-8">
            <EmptyStateArtwork
              kind="guidelines"
              accentClass={accent.text}
            />
            <div className="space-y-1.5">
              <h2 className="font-display text-[18px] font-semibold tracking-[-0.02em] text-[var(--text-primary)] leading-snug">
                {guidelines.length === 0
                  ? 'No Clinical Guidelines Yet'
                  : categoryFilter === 'national'
                  ? 'No National Guidelines Yet'
                  : categoryFilter === 'international'
                  ? 'No International Guidelines Yet'
                  : 'No Local Guidelines Yet'}
              </h2>
              <p className="text-[13.5px] text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
                {guidelines.length === 0
                  ? 'Upload guideline PDFs for offline bedside reading or save official local, national, and international web links.'
                  : hasActiveFilters
                  ? 'Try switching or clearing the active guideline filters.'
                  : 'Upload a PDF or add a web link to keep authoritative references one tap away.'}
              </p>
            </div>
            {hasActiveFilters && guidelines.length > 0 ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className={`inline-flex items-center justify-center h-9 px-4 rounded-full filter-chip text-[13px] font-semibold ${accent.text} transition-transform duration-100 active:scale-[0.97] cursor-pointer`}
              >
                Reset filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openAddForm}
                className={`inline-flex items-center gap-1.5 px-4.5 h-10 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-all duration-100 active:scale-[0.97] cursor-pointer`}
              >
                <Upload className="w-4 h-4" />
                <span>Upload Guideline PDF</span>
              </button>
            )}
          </div>
        ) : (
          <section className="surface-card overflow-hidden divide-y divide-[var(--separator)]">
            {visibleGuidelines.map((item) =>
              renderGuidelineRow(item, categoryFilter === 'all')
            )}
          </section>
        )}

        {/* Focused Add / Edit Guideline Modal Sheet */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {isEditorOpen && (
                <motion.div
                  key="guideline-editor-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  style={
                    editorViewport.height !== null
                      ? {
                          top: `${editorViewport.top}px`,
                          height: `${editorViewport.height}px`,
                        }
                      : undefined
                  }
                  onClick={() => {
                    if (!isSaving) closeForm();
                  }}
                  className="fixed inset-x-0 top-0 h-[100dvh] z-[75] flex items-start sm:items-center justify-center p-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:p-4 glass-backdrop print:hidden"
                >
                  <motion.form
                    key="guideline-editor-sheet"
                    role="dialog"
                    aria-modal="true"
                    aria-label={editingId ? 'Edit Guideline' : 'Add Guideline'}
                    initial={{ opacity: 0, y: 28, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 24, scale: 0.985 }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 34,
                      mass: 0.85,
                    }}
                    onSubmit={(e) => void handleSave(e)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full sm:max-w-xl rounded-[24px] glass-layer-modal border border-[var(--separator)] max-h-full sm:max-h-[90vh] flex flex-col overflow-hidden"
                  >
                    {/* Sheet Header */}
                    <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--separator)]">
                      <div className="flex flex-wrap items-center gap-3 min-w-0">
                        <h2 className="font-display text-[16.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                          {editingId ? 'Edit Guideline' : 'Add Guideline'}
                        </h2>

                        {/* Source Type Gliding Segmented Switcher (PDF Upload | Web Link) */}
                        <div
                          className="relative grid grid-cols-2 p-1 rounded-full segmented-track"
                          role="tablist"
                          aria-label="Guideline source type"
                        >
                          <motion.button
                            type="button"
                            role="tab"
                            aria-selected={sourceType === 'pdf'}
                            disabled={isSaving}
                            whileTap={TAP_CHIP}
                            transition={SPRING_TAP}
                            onClick={() => {
                              setSourceType('pdf');
                              setFormError(null);
                            }}
                            className={`relative inline-flex items-center justify-center gap-1.5 px-3.5 h-[30px] rounded-full text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                              sourceType === 'pdf'
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {sourceType === 'pdf' && (
                              <motion.div
                                layoutId="guideline-source-pill"
                                transition={SPRING_GLIDE}
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 rounded-full segmented-thumb"
                              />
                            )}
                            <FileText
                              className={`relative z-10 w-3.5 h-3.5 ${
                                sourceType === 'pdf' ? accent.text : ''
                              }`}
                            />
                            <span className="relative z-10">Upload PDF</span>
                          </motion.button>
                          <motion.button
                            type="button"
                            role="tab"
                            aria-selected={sourceType === 'link'}
                            disabled={isSaving}
                            whileTap={TAP_CHIP}
                            transition={SPRING_TAP}
                            onClick={() => {
                              setSourceType('link');
                              setFormError(null);
                            }}
                            className={`relative inline-flex items-center justify-center gap-1.5 px-3.5 h-[30px] rounded-full text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                              sourceType === 'link'
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {sourceType === 'link' && (
                              <motion.div
                                layoutId="guideline-source-pill"
                                transition={SPRING_GLIDE}
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 rounded-full segmented-thumb"
                              />
                            )}
                            <Link2
                              className={`relative z-10 w-3.5 h-3.5 ${
                                sourceType === 'link' ? accent.text : ''
                              }`}
                            />
                            <span className="relative z-10">Web Link</span>
                          </motion.button>
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={TAP_ICON}
                        transition={SPRING_TAP}
                        disabled={isSaving}
                        onClick={closeForm}
                        aria-label="Close guideline form"
                        className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </motion.button>
                    </div>

                    {/* Scrollable Sheet Body */}
                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
                      {sourceType === 'pdf' ? (
                        <div className="space-y-4">
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <span className="block text-[12px] font-medium text-[var(--text-secondary)]">
                                {editingId
                                  ? 'PDF Document (Saved Offline on This Device) *'
                                  : 'PDF Documents (Single or Batch Upload · Saved Offline) *'}
                              </span>
                              {selectedPdfQueue.length > 0 &&
                                !editingId &&
                                !isSaving && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedPdfQueue([]);
                                      if (fileInputRef.current)
                                        fileInputRef.current.value = '';
                                    }}
                                    className="text-[11.5px] font-medium text-[var(--text-tertiary)] hover:text-rose-500 transition-colors cursor-pointer"
                                  >
                                    Clear{' '}
                                    {selectedPdfQueue.length > 1
                                      ? `all (${selectedPdfQueue.length})`
                                      : ''}
                                  </button>
                                )}
                            </div>

                            <div
                              onDragOver={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsDraggingPdf(true);
                              }}
                              onDragLeave={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsDraggingPdf(false);
                              }}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsDraggingPdf(false);
                                const shouldAppend =
                                  !editingId && selectedPdfQueue.length > 0;
                                handlePdfsPicked(
                                  e.dataTransfer.files,
                                  shouldAppend
                                );
                              }}
                              className={`relative w-full text-left block rounded-[14px] border border-dashed px-4 ${
                                isBatchPdfMode ? 'py-3' : 'py-5'
                              } transition-colors ${
                                isSaving ? 'opacity-70' : ''
                              } ${
                                isDraggingPdf
                                  ? `${accent.border} ${accent.softBg}`
                                  : 'border-[var(--separator-strong)] bg-[var(--bg-secondary)]/60 hover:bg-[var(--bg-secondary)]'
                              }`}
                            >
                              {/* Direct native overlay input: user's tap hits the real file input directly */}
                              <input
                                id="guideline-pdf-file-input"
                                ref={fileInputRef}
                                type="file"
                                accept="application/pdf,.pdf"
                                multiple={!editingId}
                                disabled={isSaving}
                                onChange={handleFileInputChange}
                                aria-label={
                                  editingId
                                    ? 'Choose a PDF file'
                                    : 'Choose one or more PDF files'
                                }
                                className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                              />
                              {isBatchPdfMode ? (
                                <div className="flex items-center justify-between gap-3 pointer-events-none">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className={`w-8 h-8 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}
                                    >
                                      <Plus className="w-4 h-4 stroke-[2.2]" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                                        {selectedPdfQueue.length} PDFs queued ·
                                        Tap or drop to add more
                                      </p>
                                      <p className="text-[11.5px] text-[var(--text-secondary)] tabular-nums">
                                        Total{' '}
                                        {formatFileSize(
                                          selectedPdfQueue.reduce(
                                            (sum, item) => sum + item.file.size,
                                            0
                                          )
                                        )}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[12px] font-semibold ${accent.text} whitespace-nowrap shrink-0`}
                                  >
                                    Add PDFs
                                  </span>
                                </div>
                              ) : activePdfDisplay ? (
                                <div className="flex items-center justify-between gap-3 pointer-events-none">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={`w-10 h-10 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}
                                    >
                                      <FileText className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                                        {activePdfDisplay.fileName}
                                      </p>
                                      <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                                        PDF ready ·{' '}
                                        {formatFileSize(
                                          activePdfDisplay.fileSize
                                        )}
                                        {!editingId
                                          ? ' · Drop more to batch upload'
                                          : ''}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[12.5px] font-semibold ${accent.text} whitespace-nowrap shrink-0`}
                                  >
                                    {editingId ? 'Change PDF' : 'Add more'}
                                  </span>
                                </div>
                              ) : existingPdfInfo ? (
                                <div className="flex items-center justify-between gap-3 pointer-events-none">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div
                                      className={`w-10 h-10 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}
                                    >
                                      <FileText className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-[13.5px] font-semibold text-[var(--text-primary)] truncate">
                                        {existingPdfInfo.fileName}
                                      </p>
                                      <p className="text-[12px] text-[var(--text-secondary)] tabular-nums">
                                        {[
                                          'Currently saved offline',
                                          formatFileSize(
                                            existingPdfInfo.fileSize
                                          ),
                                          existingPdfInfo.pageCount
                                            ? `${existingPdfInfo.pageCount} pages`
                                            : '',
                                        ]
                                          .filter(Boolean)
                                          .join(' · ')}
                                      </p>
                                    </div>
                                  </div>
                                  <span
                                    className={`text-[12.5px] font-semibold ${accent.text} whitespace-nowrap shrink-0`}
                                  >
                                    Replace PDF
                                  </span>
                                </div>
                              ) : (
                                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-center sm:text-left py-1 pointer-events-none">
                                  <div
                                    className={`w-10 h-10 rounded-[12px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
                                  >
                                    <Upload className="w-5 h-5" />
                                  </div>
                                  <div className="space-y-0.5">
                                    <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                                      {editingId
                                        ? 'Tap to choose a PDF file or drag and drop here'
                                        : 'Tap to choose one or multiple PDFs, or drag & drop here'}
                                    </p>
                                    <p className="text-[12px] text-[var(--text-secondary)]">
                                      Stored locally in offline device storage ·
                                      Up to 100 MB each
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Batch Multi-PDF Editable Title Queue */}
                            {isBatchPdfMode && (
                              <div className="mt-3 rounded-[14px] border border-[var(--separator)] bg-[var(--bg-secondary)]/55 divide-y divide-[var(--separator)] overflow-hidden">
                                {selectedPdfQueue.map((item, idx) => (
                                  <div
                                    key={item.key}
                                    className="p-2.5 sm:px-3.5 flex items-center gap-2.5"
                                  >
                                    <span className="text-[11.5px] font-mono tabular-nums text-[var(--text-tertiary)] w-5 shrink-0 text-center">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <div className="flex-1 min-w-0 space-y-1">
                                      <input
                                        type="text"
                                        value={item.title}
                                        disabled={isSaving}
                                        onChange={(e) =>
                                          handleUpdateQueuedPdfTitle(
                                            item.key,
                                            e.target.value
                                          )
                                        }
                                        placeholder="Guideline title..."
                                        aria-label={`Title for ${item.file.name}`}
                                        className={`w-full px-3 h-9 rounded-[10px] border border-[var(--separator)] bg-[var(--bg-surface)] text-[14px] sm:text-[13px] font-medium text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                                      />
                                      <p className="text-[11px] text-[var(--text-tertiary)] truncate px-0.5 tabular-nums">
                                        {item.file.name} ·{' '}
                                        {formatFileSize(item.file.size)}
                                      </p>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isSaving}
                                      onClick={() =>
                                        handleRemoveQueuedPdf(item.key)
                                      }
                                      aria-label={`Remove ${item.file.name}`}
                                      className="w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            {isSaving && saveProgress !== null && (
                              <div className="mt-2.5 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)] tabular-nums">
                                  <span className="truncate">
                                    {batchSaveStatus
                                      ? `Saving ${batchSaveStatus.current}/${batchSaveStatus.total}: ${batchSaveStatus.fileName}…`
                                      : 'Saving PDF to offline device storage…'}
                                  </span>
                                  <span className="font-semibold text-[var(--text-primary)] shrink-0">
                                    {saveProgress}%
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-[var(--bg-tertiary)] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-150 ${accent.bg}`}
                                    style={{
                                      width: `${Math.max(4, Math.min(100, saveProgress))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {!isBatchPdfMode && (
                            <div>
                              <label
                                htmlFor="guideline-name-input"
                                className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                              >
                                Guideline Name *
                              </label>
                              <input
                                id="guideline-name-input"
                                type="text"
                                value={nameInput}
                                onChange={(e) => {
                                  setNameInput(e.target.value);
                                  setIsNameAutoFilled(false);
                                  if (formError) setFormError(null);
                                }}
                                placeholder="e.g., National Dengue Clinical Guideline"
                                className={`w-full px-3.5 h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                              />
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3.5">
                          <div>
                            <label
                              htmlFor="guideline-link-input"
                              className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
                            >
                              Reference URL *
                            </label>
                            <input
                              id="guideline-link-input"
                              type="text"
                              inputMode="url"
                              value={linkInput}
                              onChange={(e) =>
                                handleLinkInputChange(e.target.value)
                              }
                              placeholder="Paste URL (e.g., https://nice.org.uk/...)"
                              autoFocus
                              className={`w-full px-3.5 h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                            />
                          </div>

                          <div>
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <label
                                htmlFor="guideline-name-input"
                                className="block text-[12px] font-medium text-[var(--text-secondary)]"
                              >
                                Guideline Name *
                              </label>
                              {isNameAutoFilled && nameInput.trim() && (
                                <span
                                  className={`inline-flex items-center gap-1 text-[11px] font-semibold ${accent.text}`}
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>Smart title</span>
                                </span>
                              )}
                            </div>
                            <input
                              id="guideline-name-input"
                              type="text"
                              value={nameInput}
                              onChange={(e) => {
                                setNameInput(e.target.value);
                                setIsNameAutoFilled(false);
                                if (formError) setFormError(null);
                              }}
                              placeholder="Auto-fills from URL or type custom title..."
                              className={`w-full px-3.5 h-[42px] rounded-[12px] border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[16px] sm:text-[13.5px] text-[var(--text-primary)] placeholder-[var(--text-tertiary)] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                            />
                          </div>

                          {/* Clickable Smart URL Title suggestion when user already typed a custom name */}
                          {suggestedUrlTitle &&
                            nameInput.trim() &&
                            nameInput.trim().toLowerCase() !==
                              suggestedUrlTitle.toLowerCase() && (
                              <div className="flex items-center gap-2 text-[12px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setNameInput(suggestedUrlTitle);
                                    setIsNameAutoFilled(true);
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 h-7 rounded-full border ${accent.border} ${accent.softBg} ${accent.text} font-medium hover:opacity-85 transition-opacity cursor-pointer max-w-full`}
                                >
                                  <Sparkles className="w-3 h-3 shrink-0" />
                                  <span className="truncate">
                                    Use smart title: {suggestedUrlTitle}
                                  </span>
                                </button>
                              </div>
                            )}

                          {duplicateLinkMatch && (
                            <div className="flex items-center gap-2 px-3 py-2 rounded-[11px] bg-amber-500/10 border border-amber-500/25 text-amber-800 dark:text-amber-300 text-[12px] font-medium">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                              <span className="truncate">
                                This link is already saved as &ldquo;
                                {duplicateLinkMatch.name}&rdquo;.
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {formError && (
                        <p className="text-[12.5px] font-medium text-rose-500">
                          {formError}
                        </p>
                      )}
                    </div>

                    {/* Sticky Sheet Footer: Category Toggle & Save */}
                    <div className="shrink-0 px-4 sm:px-5 py-3.5 border-t border-[var(--separator)] bg-[var(--bg-surface)] md:bg-[var(--bg-surface)]/88 md:backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <motion.button
                          type="button"
                          whileTap={TAP_CHIP}
                          transition={SPRING_TAP}
                          disabled={isSaving}
                          onClick={() => setFormCategory('local')}
                          className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                            formCategory === 'local'
                              ? `${accent.border} ${accent.softBg} ${accent.text}`
                              : 'border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Local</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={TAP_CHIP}
                          transition={SPRING_TAP}
                          disabled={isSaving}
                          onClick={() => setFormCategory('national')}
                          className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                            formCategory === 'national'
                              ? `${accent.border} ${accent.softBg} ${accent.text}`
                              : 'border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>National</span>
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={TAP_CHIP}
                          transition={SPRING_TAP}
                          disabled={isSaving}
                          onClick={() => setFormCategory('international')}
                          className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-[12.5px] font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                            formCategory === 'international'
                              ? `${accent.border} ${accent.softBg} ${accent.text}`
                              : 'border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>International</span>
                        </motion.button>
                      </div>

                      <div className="flex items-center gap-2 ml-auto">
                        <motion.button
                          type="button"
                          whileTap={TAP_BUTTON}
                          transition={SPRING_TAP}
                          onClick={closeForm}
                          disabled={isSaving}
                          className="px-4 h-10 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                        >
                          Cancel
                        </motion.button>
                        <motion.button
                          type="submit"
                          whileTap={TAP_BUTTON}
                          transition={SPRING_TAP}
                          disabled={isSaving}
                          className={`inline-flex items-center gap-1.5 px-5 h-10 rounded-full text-[13px] font-semibold ${accent.button} jewel-badge transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60`}
                        >
                          {isSaving ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Check className="w-4 h-4" />
                          )}
                          <span className="tabular-nums">
                            {isSaving
                              ? batchSaveStatus
                                ? `Saving ${batchSaveStatus.current}/${batchSaveStatus.total}…`
                                : saveProgress !== null &&
                                  saveProgress > 0 &&
                                  saveProgress < 100
                                ? `Saving… ${saveProgress}%`
                                : 'Saving…'
                              : editingId
                              ? 'Update'
                              : isBatchPdfMode
                              ? `Save ${selectedPdfQueue.length} PDFs`
                              : sourceType === 'pdf'
                              ? 'Save PDF'
                              : 'Save Guideline'}
                          </span>
                        </motion.button>
                      </div>
                    </div>
                  </motion.form>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Mobile Row Actions Bottom Sheet */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {actionSheetItem && (
                <motion.div
                  key="guideline-action-sheet-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  style={actionBackdropStyle}
                  onClick={() => setActionSheetItem(null)}
                  className="sm:hidden fixed inset-0 z-[78] flex items-end justify-center glass-backdrop print:hidden"
                >
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`Actions for ${actionSheetItem.name}`}
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{
                      type: 'spring',
                      stiffness: 420,
                      damping: 36,
                      mass: 0.85,
                    }}
                    style={actionSheetStyle}
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-lg rounded-t-[26px] glass-layer-modal border-t overflow-hidden safe-area-inset-bottom"
                  >
                    {/* Drag Handle */}
                    <div
                      {...actionDragHandleProps}
                      className="pt-3 pb-1 flex justify-center cursor-grab active:cursor-grabbing touch-none"
                    >
                      <div className="w-10 h-1 rounded-full bg-[var(--separator-strong)]" />
                    </div>

                    {/* Header */}
                    <div
                      {...actionDragHandleProps}
                      className="flex items-center justify-between gap-3 px-5 pt-1.5 pb-3 border-b border-[var(--separator)] touch-none"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-10 h-10 rounded-[12px] squircle-icon flex items-center justify-center shrink-0 ${
                            isPdfGuideline(actionSheetItem)
                              ? 'bg-gradient-to-br from-emerald-500/16 to-teal-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20'
                              : `${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1]`
                          }`}
                        >
                          {isPdfGuideline(actionSheetItem) ? (
                            <FileText className="w-[18px] h-[18px]" />
                          ) : actionSheetItem.category === 'national' ? (
                            <Flag className="w-[18px] h-[18px]" />
                          ) : actionSheetItem.category === 'local' ? (
                            <MapPin className="w-[18px] h-[18px]" />
                          ) : (
                            <Globe className="w-[18px] h-[18px]" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <h2 className="font-display text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text-primary)] truncate">
                            {actionSheetItem.name}
                          </h2>
                          <p className="text-[12px] text-[var(--text-tertiary)] truncate tabular-nums">
                            {isPdfGuideline(actionSheetItem)
                              ? [
                                  actionSheetItem.category === 'national'
                                    ? 'National'
                                    : actionSheetItem.category === 'local'
                                    ? 'Local'
                                    : 'International',
                                  'Offline PDF',
                                  formatFileSize(actionSheetItem.pdfFileSize),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')
                              : `${
                                  actionSheetItem.category === 'national'
                                    ? 'National'
                                    : actionSheetItem.category === 'local'
                                    ? 'Local'
                                    : 'International'
                                } · ${getDisplayHost(actionSheetItem.url)}`}
                          </p>
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={TAP_ICON}
                        transition={SPRING_TAP}
                        onClick={() => setActionSheetItem(null)}
                        aria-label="Close actions"
                        className="w-10 h-10 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </motion.button>
                    </div>

                    {/* Action Items */}
                    <div className="p-3.5 pb-5 space-y-2">
                      {isPdfGuideline(actionSheetItem) ? (
                        <>
                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            transition={SPRING_TAP}
                            onClick={() => {
                              const target = actionSheetItem;
                              setActionSheetItem(null);
                              onOpenPdfGuideline(target);
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-4 min-h-[52px] rounded-[15px] ${accent.softBg} border ${accent.border} text-left cursor-pointer`}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <BookOpen
                                className={`w-[18px] h-[18px] shrink-0 ${accent.text}`}
                              />
                              <span className="font-display text-[14.5px] font-semibold text-[var(--text-primary)]">
                                Open Offline PDF
                              </span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                          </motion.button>

                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            transition={SPRING_TAP}
                            onClick={() => {
                              const target = actionSheetItem;
                              setActionSheetItem(null);
                              void handleDownloadGuidelinePdf(target);
                            }}
                            className="w-full flex items-center gap-3 px-4 min-h-[50px] rounded-[15px] bg-[var(--bg-secondary)]/65 hover:bg-[var(--bg-secondary)] border border-[var(--separator)] text-left cursor-pointer"
                          >
                            <Download className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0" />
                            <span className="font-display text-[14.5px] font-medium text-[var(--text-primary)]">
                              Download PDF Copy
                            </span>
                          </motion.button>
                        </>
                      ) : (
                        <>
                          <motion.a
                            href={actionSheetItem.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            whileTap={TAP_BUTTON}
                            transition={SPRING_TAP}
                            onClick={(e) => {
                              const url = actionSheetItem.url;
                              setActionSheetItem(null);
                              if (url && openExternalUrlAndroidSafe(url, { skipFallbackAnchor: true })) {
                                e.preventDefault();
                              }
                            }}
                            className={`w-full flex items-center justify-between gap-3 px-4 min-h-[52px] rounded-[15px] ${accent.softBg} border ${accent.border} text-left cursor-pointer`}
                          >
                            <span className="flex items-center gap-3 min-w-0">
                              <ExternalLink
                                className={`w-[18px] h-[18px] shrink-0 ${accent.text}`}
                              />
                              <span className="font-display text-[14.5px] font-semibold text-[var(--text-primary)]">
                                Open Guideline Link
                              </span>
                            </span>
                            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] shrink-0" />
                          </motion.a>

                          <motion.button
                            type="button"
                            whileTap={TAP_BUTTON}
                            transition={SPRING_TAP}
                            onClick={() => {
                              const target = actionSheetItem;
                              setActionSheetItem(null);
                              void handleCopyGuidelineLink(target);
                            }}
                            className="w-full flex items-center gap-3 px-4 min-h-[50px] rounded-[15px] bg-[var(--bg-secondary)]/65 hover:bg-[var(--bg-secondary)] border border-[var(--separator)] text-left cursor-pointer"
                          >
                            <Copy className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0" />
                            <span className="font-display text-[14.5px] font-medium text-[var(--text-primary)]">
                              Copy Reference Link
                            </span>
                          </motion.button>
                        </>
                      )}

                      <motion.button
                        type="button"
                        whileTap={TAP_BUTTON}
                        transition={SPRING_TAP}
                        onClick={() => {
                          const target = actionSheetItem;
                          setActionSheetItem(null);
                          openEditForm(target);
                        }}
                        className="w-full flex items-center gap-3 px-4 min-h-[50px] rounded-[15px] bg-[var(--bg-secondary)]/65 hover:bg-[var(--bg-secondary)] border border-[var(--separator)] text-left cursor-pointer"
                      >
                        <Edit2 className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0" />
                        <span className="font-display text-[14.5px] font-medium text-[var(--text-primary)]">
                          Edit Guideline
                        </span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={TAP_BUTTON}
                        transition={SPRING_TAP}
                        onClick={() => {
                          const target = actionSheetItem;
                          setActionSheetItem(null);
                          setGuidelineToDelete(target);
                        }}
                        className="w-full flex items-center gap-3 px-4 min-h-[50px] rounded-[15px] bg-rose-500/8 hover:bg-rose-500/14 border border-rose-500/20 text-left cursor-pointer"
                      >
                        <Trash2 className="w-[18px] h-[18px] text-rose-500 shrink-0" />
                        <span className="font-display text-[14.5px] font-semibold text-rose-600 dark:text-rose-400">
                          Delete Guideline
                        </span>
                      </motion.button>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* Delete Confirmation Modal */}
        {guidelineToDelete &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              onClick={() => setGuidelineToDelete(null)}
              className="fixed inset-0 z-[80] flex items-center justify-center p-4 glass-backdrop"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                role="alertdialog"
                aria-modal="true"
                className="glass-layer-modal rounded-[22px] max-w-sm w-full p-6 border apple-modal-enter"
              >
                <div className="w-11 h-11 rounded-full bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto mb-3">
                  <Trash2 className="w-5 h-5" />
                </div>
                <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] text-center">
                  Delete &ldquo;{guidelineToDelete.name}&rdquo;?
                </h3>
                <p className="text-[13px] text-[var(--text-secondary)] text-center mt-1.5 leading-relaxed">
                  {isPdfGuideline(guidelineToDelete)
                    ? 'This guideline and its offline PDF file will be removed from this device.'
                    : 'This guideline link will be removed from your saved list.'}
                </p>
                <div className="mt-5 flex gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={TAP_BUTTON}
                    transition={SPRING_TAP}
                    onClick={() => setGuidelineToDelete(null)}
                    className="flex-1 px-4 h-11 rounded-full bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] font-medium text-[13.5px] text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    Cancel
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={TAP_BUTTON}
                    transition={SPRING_TAP}
                    onClick={handleConfirmDelete}
                    className="flex-1 px-4 h-11 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer"
                  >
                    Delete
                  </motion.button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </div>
    </div>
  );
};
