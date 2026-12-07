import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  ChevronUp,
  ChevronDown,
  FileText,
  Upload,
  Loader2,
  AlertCircle,
  Search,
} from 'lucide-react';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { AppSettings, Guideline } from '../types';
import {
  getGuidelinePdfOffline,
  saveGuidelinePdfOffline,
  StoredGuidelinePdf,
} from '../services/pdfStorage';
import {
  loadPdfJs,
  formatFileSize,
  downloadPdfBlob,
  validatePdfFileMeta,
  createBlobRangeTransport,
} from '../utils/guidelinePdf';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';

interface GuidelinePdfViewerModalProps {
  guideline: Guideline | null;
  settings: AppSettings;
  initialPage?: number;
  onClose: () => void;
  onGuidelineUpdated?: (updated: Guideline, silent?: boolean) => void;
  onReadingProgress?: (guideline: Guideline, page: number, totalPages: number) => void;
}

interface PdfTextSpan {
  str: string;
  startOffset: number;
  endOffset: number;
  transform: number[];
  width: number;
  height: number;
}

interface CachedPageText {
  fullText: string;
  lowerText: string;
  spans: PdfTextSpan[];
}

interface PdfSearchMatch {
  id: string;
  pageNumber: number;
  matchStart: number;
  matchEnd: number;
}

interface HighlightBox {
  key: string;
  matchId: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

const EMPTY_MATCHES: PdfSearchMatch[] = [];

async function extractPageTextData(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<CachedPageText> {
  const page = await pdfDoc.getPage(pageNumber);
  const textContent = await page.getTextContent();
  const spans: PdfTextSpan[] = [];
  let fullText = '';

  for (const rawItem of textContent.items as Array<Record<string, any>>) {
    if (typeof rawItem?.str !== 'string') continue;
    const str = rawItem.str;
    if (str.length === 0) {
      if (rawItem.hasEOL && fullText.length > 0 && !/\s$/.test(fullText)) {
        fullText += ' ';
      }
      continue;
    }

    if (
      fullText.length > 0 &&
      !/\s$/.test(fullText) &&
      !/^\s/.test(str)
    ) {
      fullText += ' ';
    }

    const startOffset = fullText.length;
    fullText += str;
    const endOffset = fullText.length;

    spans.push({
      str,
      startOffset,
      endOffset,
      transform: Array.isArray(rawItem.transform) ? rawItem.transform : [1, 0, 0, 1, 0, 0],
      width: typeof rawItem.width === 'number' ? rawItem.width : 0,
      height: typeof rawItem.height === 'number' ? rawItem.height : 0,
    });

    if (rawItem.hasEOL && !/\s$/.test(fullText)) {
      fullText += ' ';
    }
  }

  return {
    fullText,
    lowerText: fullText.toLowerCase(),
    spans,
  };
}

function projectMatchHighlights(
  cached: CachedPageText,
  pageMatches: PdfSearchMatch[],
  cssViewport: {
    convertToViewportPoint: (x: number, y: number) => [number, number] | number[];
  }
): HighlightBox[] {
  const boxes: HighlightBox[] = [];

  for (const match of pageMatches) {
    let spanIdx = 0;
    for (const span of cached.spans) {
      if (span.endOffset <= match.matchStart) continue;
      if (span.startOffset >= match.matchEnd) break;

      const len = span.str.length;
      if (len <= 0) continue;

      const localStart = Math.max(0, match.matchStart - span.startOffset);
      const localEnd = Math.min(len, match.matchEnd - span.startOffset);
      if (localEnd <= localStart) continue;

      const fracStart = localStart / len;
      const fracEnd = localEnd / len;

      const [a = 1, b = 0, c = 0, d = 1, tx = 0, ty = 0] = span.transform;
      const baseLen = Math.hypot(a, b) || 1;
      const ux = a / baseLen;
      const uy = b / baseLen;

      const upLen = Math.hypot(c, d) || 1;
      const vx = c / upLen;
      const vy = d / upLen;

      const pdfWidth = span.width > 0 ? span.width : baseLen * len * 0.5;
      const pdfHeight = span.height > 0 ? span.height : upLen || baseLen;

      const x0 = tx + ux * (pdfWidth * fracStart);
      const y0 = ty + uy * (pdfWidth * fracStart);
      const x1 = tx + ux * (pdfWidth * fracEnd);
      const y1 = ty + uy * (pdfWidth * fracEnd);

      const desc = pdfHeight * 0.22;
      const asc = pdfHeight * 0.96;

      const corners = [
        cssViewport.convertToViewportPoint(x0 - vx * desc, y0 - vy * desc),
        cssViewport.convertToViewportPoint(x1 - vx * desc, y1 - vy * desc),
        cssViewport.convertToViewportPoint(x0 + vx * asc, y0 + vy * asc),
        cssViewport.convertToViewportPoint(x1 + vx * asc, y1 + vy * asc),
      ];

      const xs = corners.map((pt) => pt[0]);
      const ys = corners.map((pt) => pt[1]);
      const minX = Math.min(...xs);
      const maxX = Math.max(...xs);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys);

      const width = Math.max(4, maxX - minX);
      const height = Math.max(8, maxY - minY);

      if (Number.isFinite(minX) && Number.isFinite(minY)) {
        boxes.push({
          key: `${match.id}-s${spanIdx++}`,
          matchId: match.id,
          left: minX - 1.5,
          top: minY - 1,
          width: width + 3,
          height: height + 2,
        });
      }
    }
  }

  return boxes;
}

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  containerWidth: number;
  zoom: number;
  rotation: number;
  pageMatches: PdfSearchMatch[];
  activeMatchId: string | null;
  pageTextCacheRef: React.MutableRefObject<Map<number, CachedPageText>>;
  onBecomeVisible: (pageNumber: number) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  containerWidth,
  zoom,
  rotation,
  pageMatches,
  activeMatchId,
  pageTextCacheRef,
  onBecomeVisible,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(
    null
  );
  const [isRendered, setIsRendered] = useState(false);
  const [highlightBoxes, setHighlightBoxes] = useState<HighlightBox[]>([]);
  const cssViewportRef = useRef<{
    convertToViewportPoint: (x: number, y: number) => [number, number] | number[];
  } | null>(null);

  // Track proximity for lazy rendering & active page detection (recycles offscreen canvases on mobile)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;

    const loadObserver = new IntersectionObserver(
      (entries) => {
        const intersecting = Boolean(entries[0]?.isIntersecting);
        setIsNearViewport(intersecting);
      },
      { rootMargin: '850px 0px' }
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onBecomeVisible(pageNumber);
        }
      },
      { threshold: 0.45 }
    );

    loadObserver.observe(el);
    activeObserver.observe(el);

    return () => {
      loadObserver.disconnect();
      activeObserver.disconnect();
    };
  }, [pageNumber, onBecomeVisible]);

  // Render canvas when near viewport; release GPU backing store when scrolled far away
  useEffect(() => {
    if (!isNearViewport || containerWidth <= 0) {
      const canvas = canvasRef.current;
      if (canvas && (canvas.width > 0 || canvas.height > 0)) {
        canvas.width = 0;
        canvas.height = 0;
      }
      setIsRendered(false);
      cssViewportRef.current = null;
      setHighlightBoxes([]);
      return;
    }

    let cancelled = false;
    let renderTask: RenderTask | null = null;
    const isAndroid =
      typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1, rotation });
        const fitWidth = Math.max(260, Math.min(containerWidth - 24, 920));
        const fitScale = fitWidth / baseViewport.width;
        const effectiveScale = fitScale * zoom;

        const cssViewport = page.getViewport({ scale: effectiveScale, rotation });
        cssViewportRef.current = cssViewport;
        setPageDimensions({
          width: Math.round(cssViewport.width),
          height: Math.round(cssViewport.height),
        });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const dpr = Math.min(window.devicePixelRatio || 1, isAndroid ? 1.5 : 2);
        const renderViewport = page.getViewport({ scale: effectiveScale * dpr, rotation });

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx || cancelled) return;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({
          canvas,
          canvasContext: ctx,
          viewport: renderViewport,
        });

        await renderTask.promise;
        if (!cancelled) {
          setIsRendered(true);
        }
        try {
          page.cleanup();
        } catch {
          // ignore optional cleanup errors
        }
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`PDF page ${pageNumber} render note:`, err);
        }
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancel race
        }
      }
    };
  }, [pdfDoc, pageNumber, containerWidth, zoom, rotation, isNearViewport]);

  // Project search highlights onto the rendered viewport coordinates
  useEffect(() => {
    if (!isRendered || pageMatches.length === 0 || !cssViewportRef.current) {
      setHighlightBoxes([]);
      return;
    }

    let cancelled = false;
    const viewport = cssViewportRef.current;

    const computeHighlights = async () => {
      let cached = pageTextCacheRef.current.get(pageNumber);
      if (!cached) {
        try {
          cached = await extractPageTextData(pdfDoc, pageNumber);
          pageTextCacheRef.current.set(pageNumber, cached);
        } catch {
          return;
        }
      }
      if (cancelled || !cached) return;
      const projected = projectMatchHighlights(cached, pageMatches, viewport);
      setHighlightBoxes(projected);
    };

    computeHighlights();

    return () => {
      cancelled = true;
    };
  }, [isRendered, pageMatches, pdfDoc, pageNumber, pageTextCacheRef, zoom, rotation, containerWidth]);

  // Smoothly center the active match highlight once projected on screen
  useEffect(() => {
    if (!activeMatchId || highlightBoxes.length === 0 || !wrapperRef.current) return;
    const activeEl = wrapperRef.current.querySelector(
      '[data-pdf-active-match="true"]'
    ) as HTMLElement | null;
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }
  }, [activeMatchId, highlightBoxes]);

  const fallbackWidth = Math.max(260, Math.min(containerWidth - 24, 920)) * zoom;
  const fallbackHeight = Math.round(fallbackWidth * 1.414);

  return (
    <div
      ref={wrapperRef}
      data-pdf-page={pageNumber}
      className="relative mx-auto bg-white shadow-[0_8px_28px_rgba(0,0,0,0.22)] rounded-[6px] overflow-hidden shrink-0"
      style={{
        width: pageDimensions ? `${pageDimensions.width}px` : `${Math.round(fallbackWidth)}px`,
        height: pageDimensions ? `${pageDimensions.height}px` : `${fallbackHeight}px`,
      }}
    >
      <canvas ref={canvasRef} className="block" />

      {/* Search Match Highlights Overlay */}
      {isRendered && highlightBoxes.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {highlightBoxes.map((box, idx) => {
            const isActiveMatch = activeMatchId === box.matchId;
            const isFirstBoxOfActive =
              isActiveMatch &&
              highlightBoxes.findIndex((b) => b.matchId === box.matchId) === idx;
            return (
              <div
                key={box.key}
                data-pdf-active-match={isFirstBoxOfActive ? 'true' : undefined}
                style={{
                  left: `${box.left}px`,
                  top: `${box.top}px`,
                  width: `${box.width}px`,
                  height: `${box.height}px`,
                }}
                className={`absolute rounded-[3px] transition-colors ${
                  isActiveMatch
                    ? 'bg-amber-400/65 ring-2 ring-amber-500/95 shadow-[0_0_0_2px_rgba(245,158,11,0.25)]'
                    : 'bg-yellow-300/45 mix-blend-multiply'
                }`}
              />
            );
          })}
        </div>
      )}

      {!isRendered && (
        <div className="absolute inset-0 flex items-center justify-center bg-white text-slate-400 text-[12.5px] font-medium tabular-nums">
          Loading page {pageNumber}…
        </div>
      )}
    </div>
  );
};

export const GuidelinePdfViewerModal: React.FC<GuidelinePdfViewerModalProps> = ({
  guideline,
  settings,
  initialPage,
  onClose,
  onGuidelineUpdated,
  onReadingProgress,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const reattachInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pageTextCacheRef = useRef<Map<number, CachedPageText>>(new Map());
  const searchRunIdRef = useRef(0);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [storedRecord, setStoredRecord] = useState<StoredGuidelinePdf | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [containerWidth, setContainerWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 800
  );
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isReattaching, setIsReattaching] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  // In-PDF Search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [scannedPages, setScannedPages] = useState(0);
  const [searchMatches, setSearchMatches] = useState<PdfSearchMatch[]>([]);
  const [activeMatchIndex, setActiveMatchIndex] = useState(-1);

  // Lock body scroll while viewer is open
  useEffect(() => {
    if (!guideline) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [guideline]);

  // Measure scroll container width for crisp responsive fit
  useEffect(() => {
    if (!guideline) return;
    const measure = () => {
      if (scrollContainerRef.current) {
        setContainerWidth(scrollContainerRef.current.clientWidth);
      } else {
        setContainerWidth(window.innerWidth);
      }
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [guideline]);

  const guidelineRef = useRef<Guideline | null>(guideline);
  guidelineRef.current = guideline;
  const onGuidelineUpdatedRef = useRef(onGuidelineUpdated);
  onGuidelineUpdatedRef.current = onGuidelineUpdated;

  const guidelineId = guideline?.id ?? null;
  const guidelinePdfFileId = guideline?.pdfFileId ?? null;

  // Load PDF File from OPFS/offline storage & stream ONLY requested 64 KB byte ranges into pdf.js
  useEffect(() => {
    const currentGuideline = guidelineRef.current;
    if (!currentGuideline || !guidelineId) return;

    let active = true;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let rangeTransport: { abort: () => void } | null = null;

    // Reset state & cached page text when loading a PDF
    searchRunIdRef.current += 1;
    pageTextCacheRef.current.clear();
    setStatus('loading');
    setErrorMessage(null);
    setPdfDoc(null);
    setStoredRecord(null);
    setNumPages(0);
    setCurrentPage(1);
    setPageInput('1');
    setZoom(1);
    setRotation(0);
    setIsSearchOpen(false);
    setSearchQuery('');
    setIsSearching(false);
    setScannedPages(0);
    setSearchMatches([]);
    setActiveMatchIndex(-1);

    const loadDocument = async () => {
      try {
        const fileId = guidelinePdfFileId || guidelineId;
        const [record, pdfjsLib] = await Promise.all([
          getGuidelinePdfOffline(fileId),
          loadPdfJs(),
        ]);
        if (!active) return;

        if (!record || !record.blob) {
          setStatus('missing');
          return;
        }

        setStoredRecord(record);

        // On-demand 64 KB byte-range reads from disk-backed OPFS File (never buffers full PDF in RAM)
        const transport = createBlobRangeTransport(pdfjsLib, record.blob);
        rangeTransport = transport;
        loadingTask = pdfjsLib.getDocument({
          range: transport,
          rangeChunkSize: 65536,
          disableAutoFetch: true,
          disableStream: true,
        });
        const loadedDoc = await loadingTask.promise;
        if (!active) {
          await loadingTask.destroy();
          return;
        }

        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setStatus('ready');

        const latest = guidelineRef.current;
        const updateFn = onGuidelineUpdatedRef.current;
        if (
          latest &&
          updateFn &&
          loadedDoc.numPages > 0 &&
          latest.pdfPageCount !== loadedDoc.numPages
        ) {
          updateFn(
            {
              ...latest,
              pdfPageCount: loadedDoc.numPages,
            },
            true
          );
        }
      } catch (err: any) {
        console.warn('Failed to open PDF guideline:', err);
        if (active) {
          setErrorMessage(
            err?.message || 'Unable to render this PDF file. It may be corrupted or password-protected.'
          );
          setStatus('error');
        }
      }
    };

    loadDocument();

    return () => {
      active = false;
      searchRunIdRef.current += 1;
      if (rangeTransport) {
        try {
          rangeTransport.abort();
        } catch {
          // ignore
        }
      }
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
    };
  }, [guidelineId, guidelinePdfFileId, reloadNonce]);

  const scrollToPage = useCallback(
    (targetPage: number) => {
      if (!scrollContainerRef.current || numPages <= 0) return;
      const clamped = Math.max(1, Math.min(numPages, targetPage));
      const el = scrollContainerRef.current.querySelector(
        `[data-pdf-page="${clamped}"]`
      ) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      setCurrentPage(clamped);
      setPageInput(String(clamped));
    },
    [numPages]
  );

  const handlePageVisible = useCallback((pageNum: number) => {
    setCurrentPage(pageNum);
    setPageInput(String(pageNum));
  }, []);

  // Jump to remembered page when resuming from Active Tray
  const restoredInitialPageRef = useRef<string | null>(null);
  useEffect(() => {
    if (!guideline || status !== 'ready' || numPages <= 0) return;
    const key = `${guideline.id}:${initialPage || 1}`;
    if (initialPage && initialPage > 1 && restoredInitialPageRef.current !== key) {
      restoredInitialPageRef.current = key;
      const timer = window.setTimeout(() => {
        scrollToPage(initialPage);
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [guideline, status, numPages, initialPage, scrollToPage]);

  // Report current page & total pages to Active Tray
  const onReadingProgressRef = useRef(onReadingProgress);
  onReadingProgressRef.current = onReadingProgress;
  useEffect(() => {
    if (!guideline || status !== 'ready' || numPages <= 0) return;
    onReadingProgressRef.current?.(guideline, currentPage, numPages);
  }, [guideline, status, currentPage, numPages]);

  // Debounced, non-blocking, cancellable offline in-PDF text search
  useEffect(() => {
    const trimmed = searchQuery.trim().toLowerCase();
    searchRunIdRef.current += 1;
    const runId = searchRunIdRef.current;

    if (!isSearchOpen || !pdfDoc || status !== 'ready' || trimmed.length < 2) {
      setIsSearching(false);
      setScannedPages(0);
      setSearchMatches([]);
      setActiveMatchIndex(-1);
      return;
    }

    const timer = window.setTimeout(async () => {
      if (searchRunIdRef.current !== runId) return;

      setIsSearching(true);
      setScannedPages(0);
      setSearchMatches([]);
      setActiveMatchIndex(-1);

      const collected: PdfSearchMatch[] = [];
      let jumpedToFirst = false;

      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        if (searchRunIdRef.current !== runId) return;

        let cached = pageTextCacheRef.current.get(pageNum);
        if (!cached) {
          try {
            cached = await extractPageTextData(pdfDoc, pageNum);
            if (searchRunIdRef.current !== runId) return;
            pageTextCacheRef.current.set(pageNum, cached);
          } catch {
            cached = { fullText: '', lowerText: '', spans: [] };
          }
        }

        const haystack = cached.lowerText;
        let searchFrom = 0;
        let occ = 0;
        while (searchFrom < haystack.length) {
          const idx = haystack.indexOf(trimmed, searchFrom);
          if (idx === -1) break;
          collected.push({
            id: `p${pageNum}-m${occ++}-${idx}`,
            pageNumber: pageNum,
            matchStart: idx,
            matchEnd: idx + trimmed.length,
          });
          searchFrom = idx + Math.max(1, trimmed.length);
        }

        if (collected.length > 0 && !jumpedToFirst) {
          jumpedToFirst = true;
          setSearchMatches([...collected]);
          setActiveMatchIndex(0);
          scrollToPage(collected[0].pageNumber);
        } else if (pageNum % 5 === 0 || pageNum === pdfDoc.numPages) {
          setSearchMatches([...collected]);
        }

        if (pageNum % 4 === 0 || pageNum === pdfDoc.numPages) {
          setScannedPages(pageNum);
          // Yield to keep scrolling & typing silky smooth on large PDFs
          await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
        }
      }

      if (searchRunIdRef.current === runId) {
        setSearchMatches(collected);
        setScannedPages(pdfDoc.numPages);
        setIsSearching(false);
        if (collected.length === 0) {
          setActiveMatchIndex(-1);
        }
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchQuery, isSearchOpen, pdfDoc, status, scrollToPage]);

  const jumpToMatch = useCallback(
    (nextIndex: number) => {
      if (searchMatches.length === 0) return;
      const wrapped =
        ((nextIndex % searchMatches.length) + searchMatches.length) % searchMatches.length;
      setActiveMatchIndex(wrapped);
      const target = searchMatches[wrapped];
      if (target) {
        scrollToPage(target.pageNumber);
      }
    },
    [searchMatches, scrollToPage]
  );

  const openSearchBar = useCallback(() => {
    setIsSearchOpen(true);
    window.setTimeout(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    }, 30);
  }, []);

  const closeSearchBar = useCallback(() => {
    searchRunIdRef.current += 1;
    setIsSearchOpen(false);
    setSearchQuery('');
    setIsSearching(false);
    setSearchMatches([]);
    setActiveMatchIndex(-1);
  }, []);

  // Group matches by page number for O(1) lookup inside PdfPageCanvas
  const matchesByPage = useMemo(() => {
    const map = new Map<number, PdfSearchMatch[]>();
    for (const m of searchMatches) {
      const existing = map.get(m.pageNumber);
      if (existing) {
        existing.push(m);
      } else {
        map.set(m.pageNumber, [m]);
      }
    }
    return map;
  }, [searchMatches]);

  const activeMatch =
    activeMatchIndex >= 0 && activeMatchIndex < searchMatches.length
      ? searchMatches[activeMatchIndex]
      : null;

  // Keyboard shortcuts (including Cmd/Ctrl+F for in-PDF search)
  useEffect(() => {
    if (!guideline) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput = target?.tagName === 'INPUT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && status === 'ready') {
        e.preventDefault();
        openSearchBar();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (isSearchOpen) {
          closeSearchBar();
        } else {
          onClose();
        }
        return;
      }

      if (isInput || status !== 'ready') return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))));
      } else if (e.key === '-') {
        e.preventDefault();
        setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))));
      } else if (e.key === '0') {
        e.preventDefault();
        setZoom(1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToPage(currentPage + 1);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToPage(currentPage - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    guideline,
    onClose,
    status,
    currentPage,
    scrollToPage,
    isSearchOpen,
    openSearchBar,
    closeSearchBar,
  ]);

  const handleDownload = () => {
    if (!storedRecord || !guideline) return;
    void downloadPdfBlob(
      storedRecord.blob,
      storedRecord.fileName || `${guideline.name}.pdf`
    );
  };

  const handleReattachPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (!file || !guideline) {
      return;
    }

    setIsReattaching(true);
    setErrorMessage(null);

    try {
      const validation = validatePdfFileMeta(file);
      if (!validation.valid) {
        setErrorMessage(validation.error || 'Invalid PDF file.');
        return;
      }

      const fileId = guideline.pdfFileId || `pdf-${guideline.id}`;
      const now = new Date().toISOString();

      await saveGuidelinePdfOffline({
        id: fileId,
        fileName: file.name,
        mimeType: file.type || 'application/pdf',
        size: file.size,
        blob: file,
        updatedAt: now,
      });

      if (onGuidelineUpdated) {
        onGuidelineUpdated({
          ...guideline,
          sourceType: 'pdf',
          pdfFileId: fileId,
          pdfFileName: file.name,
          pdfFileSize: file.size,
          pdfPageCount: undefined,
          updatedAt: now,
        });
      }

      setReloadNonce((n) => n + 1);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Could not save PDF to local offline storage.');
    } finally {
      if (reattachInputRef.current) {
        reattachInputRef.current.value = '';
      }
      setIsReattaching(false);
    }
  };

  if (!guideline) return null;

  const sizeLabel = formatFileSize(storedRecord?.size ?? guideline.pdfFileSize);
  const pagesLabel =
    numPages > 0
      ? `${numPages} ${numPages === 1 ? 'page' : 'pages'}`
      : guideline.pdfPageCount
      ? `${guideline.pdfPageCount} ${guideline.pdfPageCount === 1 ? 'page' : 'pages'}`
      : '';

  const trimmedQuery = searchQuery.trim();

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Viewer: ${guideline.name}`}
      className="fixed inset-0 z-[70] flex flex-col bg-[#11151E] text-white"
    >
      {/* Compact Top Reader Bar (<=56px) */}
      <header className="h-[56px] shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 bg-[#161C28] md:bg-[#161C28]/95 md:backdrop-blur-xl border-b border-white/10 safe-area-inset-top">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF viewer"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[14.5px] sm:text-[15.5px] font-semibold tracking-[-0.015em] text-white truncate leading-tight">
              {guideline.name}
            </h2>
            <p className="text-[11.5px] text-slate-400 truncate tabular-nums">
              {[
                guideline.category === 'national' ? 'National' : 'International',
                sizeLabel,
                pagesLabel,
                'Saved offline',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {status === 'ready' && (
            <>
              <button
                type="button"
                onClick={() => (isSearchOpen ? closeSearchBar() : openSearchBar())}
                title="Find in PDF"
                aria-label={isSearchOpen ? 'Close search in PDF' : 'Search inside PDF'}
                aria-pressed={isSearchOpen}
                className={`w-10 h-10 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  isSearchOpen
                    ? 'bg-white/18 text-white'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                <Search className="w-[17px] h-[17px]" />
              </button>

              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Rotate 90°"
                aria-label="Rotate PDF 90 degrees"
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <RotateCw className="w-[17px] h-[17px]" />
              </button>
            </>
          )}

          {storedRecord && (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-xl bg-white/10 hover:bg-white/16 text-white text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Download PDF"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">Download</span>
            </button>
          )}
        </div>
      </header>

      {/* Compact In-PDF Search Bar */}
      {status === 'ready' && isSearchOpen && (
        <div className="shrink-0 px-3 sm:px-5 py-2 bg-[#1A2130] md:bg-[#1A2130]/95 md:backdrop-blur-xl border-b border-white/10">
          <div className="max-w-2xl mx-auto flex items-center gap-2">
            <div className="relative flex-1 min-w-0 flex items-center">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchMatches.length > 0) {
                    e.preventDefault();
                    jumpToMatch(e.shiftKey ? activeMatchIndex - 1 : activeMatchIndex + 1);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    closeSearchBar();
                  }
                }}
                placeholder="Find keyword in PDF…"
                aria-label="Find keyword in PDF"
                autoComplete="off"
                spellCheck={false}
                className="w-full h-9 pl-9 pr-8 rounded-[10px] bg-white/10 border border-white/15 text-[14px] text-white placeholder:text-slate-400 focus:outline-none focus:border-white/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear PDF search"
                  className="absolute right-1.5 w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Live Match Counter / Progress */}
            <div className="flex items-center gap-1.5 text-[12px] text-slate-300 tabular-nums whitespace-nowrap shrink-0">
              {isSearching && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400 shrink-0" />
              )}
              {trimmedQuery.length < 2 ? (
                <span className="text-slate-400 hidden sm:inline">Type 2+ chars</span>
              ) : searchMatches.length > 0 ? (
                <span>
                  {activeMatchIndex + 1}/{searchMatches.length}
                  {activeMatch ? ` · p.${activeMatch.pageNumber}` : ''}
                </span>
              ) : isSearching ? (
                <span className="text-slate-400">
                  {scannedPages}/{numPages}
                </span>
              ) : (
                <span className="text-amber-300">No matches</span>
              )}
            </div>

            {/* Prev / Next / Close */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => jumpToMatch(activeMatchIndex - 1)}
                disabled={searchMatches.length === 0}
                aria-label="Previous match"
                title="Previous match (Shift+Enter)"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToMatch(activeMatchIndex + 1)}
                disabled={searchMatches.length === 0}
                aria-label="Next match"
                title="Next match (Enter)"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={closeSearchBar}
                aria-label="Close find bar"
                title="Close (Esc)"
                className="w-9 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scrollable PDF Document Viewport */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto px-3 sm:px-6 py-5 sm:py-7"
      >
        {status === 'loading' && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-300">
            <Loader2 className="w-7 h-7 animate-spin text-slate-400" />
            <p className="text-[13.5px] font-medium">Opening PDF from offline storage…</p>
          </div>
        )}

        {status === 'missing' && (
          <div className="h-full flex items-center justify-center p-4">
            <div className="max-w-md w-full rounded-2xl bg-[#1A2232] border border-white/10 p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-[17px] font-semibold text-white">
                  PDF File Not Found on This Device
                </h3>
                <p className="text-[13px] text-slate-300 leading-relaxed">
                  Offline PDF files stay on the device where they were uploaded. Re-attach{' '}
                  <span className="text-white font-medium">
                    {guideline.pdfFileName || 'the PDF file'}
                  </span>{' '}
                  to view it offline here.
                </p>
              </div>
              {errorMessage && (
                <p className="text-[12.5px] text-rose-400 font-medium">{errorMessage}</p>
              )}
              <div className="flex items-center justify-center gap-2.5 pt-1">
                <div
                  className={`relative inline-flex items-center gap-2 px-4 h-11 rounded-xl text-[13.5px] font-semibold ${accent.button} ${
                    isReattaching ? 'opacity-60' : ''
                  }`}
                >
                  <input
                    ref={reattachInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={isReattaching}
                    onChange={handleReattachPdf}
                    aria-label="Attach PDF File"
                    className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                  />
                  {isReattaching ? (
                    <Loader2 className="w-4 h-4 animate-spin pointer-events-none" />
                  ) : (
                    <Upload className="w-4 h-4 pointer-events-none" />
                  )}
                  <span className="pointer-events-none">
                    {isReattaching ? 'Saving…' : 'Attach PDF File'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="h-full flex items-center justify-center p-4">
            <div className="max-w-md w-full rounded-2xl bg-[#1A2232] border border-white/10 p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-[17px] font-semibold text-white">
                  Unable to Display PDF
                </h3>
                <p className="text-[13px] text-slate-300 leading-relaxed">
                  {errorMessage || 'An unexpected error occurred while rendering this PDF.'}
                </p>
              </div>
              {storedRecord && (
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 h-11 rounded-xl bg-white/12 hover:bg-white/20 text-white text-[13.5px] font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download PDF Instead</span>
                </button>
              )}
            </div>
          </div>
        )}

        {status === 'ready' && pdfDoc && (
          <div className="flex flex-col items-center gap-4 pb-16">
            {Array.from({ length: numPages }, (_, idx) => {
              const pNum = idx + 1;
              const pageMatches = matchesByPage.get(pNum) || EMPTY_MATCHES;
              return (
                <PdfPageCanvas
                  key={`${guideline.id}-p-${pNum}`}
                  pdfDoc={pdfDoc}
                  pageNumber={pNum}
                  containerWidth={containerWidth}
                  zoom={zoom}
                  rotation={rotation}
                  pageMatches={pageMatches}
                  activeMatchId={
                    activeMatch && activeMatch.pageNumber === pNum ? activeMatch.id : null
                  }
                  pageTextCacheRef={pageTextCacheRef}
                  onBecomeVisible={handlePageVisible}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Thumb-Friendly Bottom Reader Control Bar */}
      {status === 'ready' && numPages > 0 && (
        <div className="shrink-0 px-3 py-2.5 bg-[#161C28] md:bg-[#161C28]/95 md:backdrop-blur-xl border-t border-white/10 safe-area-inset-bottom">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            {/* Page Navigation */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollToPage(currentPage - 1)}
                disabled={currentPage <= 1}
                aria-label="Previous page"
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" />
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(pageInput, 10);
                  if (!Number.isNaN(parsed)) {
                    scrollToPage(parsed);
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                className="flex items-center gap-1.5 text-[12.5px] text-slate-300 tabular-nums"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Jump to page number"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
                  onBlur={() => {
                    const parsed = parseInt(pageInput, 10);
                    if (!Number.isNaN(parsed) && parsed !== currentPage) {
                      scrollToPage(parsed);
                    } else {
                      setPageInput(String(currentPage));
                    }
                  }}
                  className="w-11 h-8 rounded-lg bg-white/10 border border-white/15 text-center text-[12.5px] font-semibold text-white focus:outline-none focus:border-white/40 tabular-nums"
                />
                <span className="text-slate-400 whitespace-nowrap">/ {numPages}</span>
              </form>

              <button
                type="button"
                onClick={() => scrollToPage(currentPage + 1)}
                disabled={currentPage >= numPages}
                aria-label="Next page"
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                disabled={zoom <= 0.75}
                aria-label="Zoom out"
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setZoom(1)}
                title="Reset zoom to fit width"
                className="px-2.5 h-8 rounded-lg text-[12px] font-semibold text-slate-200 hover:bg-white/10 tabular-nums cursor-pointer whitespace-nowrap"
              >
                {Math.round(zoom * 100)}%
              </button>

              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
                disabled={zoom >= 2}
                aria-label="Zoom in"
                className="w-10 h-10 flex items-center justify-center rounded-xl text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
