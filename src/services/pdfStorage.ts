import {
  StoredGuidelinePdf,
  idbSaveGuidelinePdfChunked,
  idbGetGuidelinePdfChunked,
  idbDeleteGuidelinePdfChunks,
  idbClearGuidelinePdfChunks,
  idbGetGuidelinePdf,
  idbDeleteGuidelinePdf,
  idbClearGuidelinePdfs,
} from './indexedDb';
import {
  OPFS_PDF_DIR_NAME,
  toSafeOpfsBaseName,
  type PdfGuidelineSyncMeta,
} from './pdfSyncConstants';
import {
  processPdfInServiceWorker,
  registerPdfBackgroundSync,
} from './pdfSyncService';

export type { StoredGuidelinePdf, PdfGuidelineSyncMeta };

const OPFS_DIR_NAME = OPFS_PDF_DIR_NAME;
const LEGACY_PDF_CACHE_NAME = 'rx_guideline_pdfs_v1';

interface OpfsMetaJson {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: string;
}

function getCacheApi(): CacheStorage | null {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return null;
  }
  return window.caches;
}

function buildLegacyPdfCacheUrl(id: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://localhost';
  return `${origin}/__rx_guideline_pdf__/${encodeURIComponent(id)}`;
}

function canUseDedicatedOpfsWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function getOpfsPdfDir(
  create: boolean
): Promise<FileSystemDirectoryHandle | null> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return null;
  }
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(OPFS_DIR_NAME, { create });
  } catch {
    return null;
  }
}

/**
 * Tier 2: Stream PDF to Origin Private File System (OPFS) inside a Dedicated Web Worker
 * using `blob.stream().getReader()` + `createSyncAccessHandle()`.
 *
 * - Runs completely off the UI thread.
 * - Direct POSIX pwrite() to OS disk with zero .crswap copy and ~64–256 KB peak RAM.
 * - Uses immediate ACK + 25s inactivity watchdog so large 30–100 MB PDFs never double-run.
 * - Terminates the Worker immediately on completion so Android reclaims all worker memory.
 */
async function saveToOpfsViaWorker(
  record: StoredGuidelinePdf,
  onProgress?: (percent: number) => void
): Promise<'saved' | 'unavailable'> {
  if (!canUseDedicatedOpfsWorker()) {
    return 'unavailable';
  }

  return await new Promise<'saved' | 'unavailable'>((resolve, reject) => {
    let worker: Worker | null = null;
    let settled = false;
    let ackReceived = false;
    let startTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (startTimer !== null) {
        clearTimeout(startTimer);
        startTimer = null;
      }
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const cleanup = () => {
      clearTimers();
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        worker = null;
      }
    };

    const resetWatchdog = () => {
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
      }
      watchdogTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve('unavailable');
      }, 25000);
    };

    try {
      worker = new Worker(
        new URL('../workers/pdfStorageWorker.ts', import.meta.url),
        { type: 'module' }
      );
    } catch {
      resolve('unavailable');
      return;
    }

    // Worker sends { type: 'ack' } on line 1 before any I/O; 5s only guards module startup
    startTimer = setTimeout(() => {
      if (settled || ackReceived) return;
      settled = true;
      cleanup();
      resolve('unavailable');
    }, 5000);

    worker.onmessage = (event: MessageEvent<any>) => {
      const msg = event.data;
      if (!msg) return;

      if (msg.type === 'ack') {
        ackReceived = true;
        if (startTimer !== null) {
          clearTimeout(startTimer);
          startTimer = null;
        }
        resetWatchdog();
        return;
      }

      if (msg.type === 'progress' && typeof msg.percent === 'number') {
        ackReceived = true;
        if (startTimer !== null) {
          clearTimeout(startTimer);
          startTimer = null;
        }
        resetWatchdog();
        if (onProgress) onProgress(msg.percent);
        return;
      }

      if (msg.type === 'done') {
        if (settled) return;
        settled = true;
        cleanup();
        if (onProgress) onProgress(100);
        resolve('saved');
        return;
      }

      if (msg.type === 'error') {
        if (settled) return;
        settled = true;
        cleanup();

        if (msg.code === 'INVALID_PDF_HEADER' || msg.code === 'QUOTA_EXCEEDED') {
          reject(new Error(msg.message));
          return;
        }

        // OPFS unavailable or worker-specific write failure -> fall back to chunked IndexedDB
        resolve('unavailable');
      }
    };

    worker.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve('unavailable');
    };

    try {
      // Passing a File/Blob to a Worker clones only the handle (zero-copy)
      worker.postMessage({
        type: 'save',
        id: record.id,
        fileName: record.fileName,
        mimeType: record.mimeType || 'application/pdf',
        size: record.size || record.blob.size,
        updatedAt: record.updatedAt,
        blob: record.blob,
      });
    } catch {
      if (!settled) {
        settled = true;
        cleanup();
        resolve('unavailable');
      }
    }
  });
}

async function getFromOpfs(id: string): Promise<StoredGuidelinePdf | null> {
  try {
    const dir = await getOpfsPdfDir(false);
    if (!dir) return null;

    const baseName = toSafeOpfsBaseName(id);
    const pdfHandle = await dir.getFileHandle(`${baseName}.pdf`);
    // getFile() returns a true OS-disk-backed File object with 0 bytes loaded in JS heap
    const file = await pdfHandle.getFile();
    if (!file || file.size === 0) return null;

    let meta: Partial<OpfsMetaJson> = {};
    try {
      const metaHandle = await dir.getFileHandle(`${baseName}.meta.json`);
      const metaFile = await metaHandle.getFile();
      meta = JSON.parse(await metaFile.text()) as Partial<OpfsMetaJson>;
    } catch {
      // Sidecar metadata is optional
    }

    return {
      id,
      fileName: meta.fileName || `${id}.pdf`,
      mimeType: meta.mimeType || file.type || 'application/pdf',
      size: meta.size || file.size,
      blob: file,
      updatedAt:
        meta.updatedAt || new Date(file.lastModified || Date.now()).toISOString(),
    };
  } catch {
    return null;
  }
}

async function deleteFromOpfs(id: string): Promise<void> {
  try {
    const dir = await getOpfsPdfDir(false);
    if (!dir) return;
    const baseName = toSafeOpfsBaseName(id);
    await Promise.allSettled([
      dir.removeEntry(`${baseName}.pdf`),
      dir.removeEntry(`${baseName}.meta.json`),
    ]);
  } catch {
    // ignore missing entries
  }
}

async function clearOpfs(): Promise<void> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.getDirectory !== 'function'
  ) {
    return;
  }
  try {
    const root = await navigator.storage.getDirectory();
    await root.removeEntry(OPFS_DIR_NAME, { recursive: true });
  } catch {
    // ignore if directory does not exist
  }
}

async function getFromLegacyCacheApi(id: string): Promise<StoredGuidelinePdf | null> {
  const cacheStorage = getCacheApi();
  if (!cacheStorage) return null;

  try {
    const cache = await cacheStorage.open(LEGACY_PDF_CACHE_NAME);
    const response = await cache.match(buildLegacyPdfCacheUrl(id));
    if (!response) return null;

    const blob = await response.blob();
    if (!blob || blob.size === 0) return null;

    const rawName = response.headers.get('X-Rx-File-Name');
    const fileName = rawName ? decodeURIComponent(rawName) : `${id}.pdf`;
    const mimeType =
      response.headers.get('Content-Type') || blob.type || 'application/pdf';
    const rawSize = Number(response.headers.get('X-Rx-File-Size'));
    const size = Number.isFinite(rawSize) && rawSize > 0 ? rawSize : blob.size;
    const updatedAt =
      response.headers.get('X-Rx-Updated-At') || new Date().toISOString();

    return {
      id,
      fileName,
      mimeType,
      size,
      blob,
      updatedAt,
    };
  } catch {
    return null;
  }
}

async function deleteFromLegacyCacheApi(id: string): Promise<void> {
  const cacheStorage = getCacheApi();
  if (!cacheStorage) return;

  try {
    const cache = await cacheStorage.open(LEGACY_PDF_CACHE_NAME);
    await cache.delete(buildLegacyPdfCacheUrl(id));
  } catch {
    // ignore
  }
}

async function clearLegacyCacheApi(): Promise<void> {
  const cacheStorage = getCacheApi();
  if (!cacheStorage) return;

  try {
    await cacheStorage.delete(LEGACY_PDF_CACHE_NAME);
  } catch {
    // ignore
  }
}

/**
 * Persist a clinical guideline PDF offline safely off the main UI thread.
 *
 * Strategy:
 * 1. Primary: Service Worker Background Sync processor (`src/sw.ts`) ->
 *    streams sequentially via `blob.stream().getReader()` into OPFS inside
 *    `event.waitUntil(...)`. If SW OPFS `createWritable()` is unsupported on
 *    this Android Chrome version and a Dedicated OPFS Worker is available,
 *    SW delegates cleanly in <10 ms instead of falling back to heavy IDB writes.
 * 2. Fallback: Dedicated OPFS Web Worker (`createSyncAccessHandle`, direct POSIX
 *    pwrite() via `blob.stream().getReader()`, zero .crswap copy, ~256 KB peak RAM).
 * 3. Universal Fallback: Sequential ReadableStream 256 KB ArrayBuffer-chunked IndexedDB
 *    with GC yields between chunks (used only when OPFS is disabled, e.g. Incognito).
 */
export async function saveGuidelinePdfOffline(
  record: StoredGuidelinePdf,
  onProgress?: (percent: number) => void,
  guidelineMeta?: PdfGuidelineSyncMeta
): Promise<void> {
  const hasDedicatedOpfs = canUseDedicatedOpfsWorker();

  // 1. Primary: Offload to Service Worker off-main-thread streaming processor
  const swResult = await processPdfInServiceWorker({
    id: record.id,
    fileName: record.fileName,
    mimeType: record.mimeType || 'application/pdf',
    size: record.size || record.blob.size,
    updatedAt: record.updatedAt,
    blob: record.blob,
    guidelineMeta,
    preferOpfsOnly: hasDedicatedOpfs,
    onProgress,
  });

  if (swResult === 'saved') {
    void deleteFromLegacyCacheApi(record.id);
    void registerPdfBackgroundSync();
    return;
  }

  // 2. Fallback: Dedicated OPFS Web Worker (createSyncAccessHandle + ReadableStream)
  const workerResult = await saveToOpfsViaWorker(record, onProgress);
  if (workerResult === 'saved') {
    void Promise.allSettled([
      deleteFromLegacyCacheApi(record.id),
      idbDeleteGuidelinePdfChunks(record.id),
      idbDeleteGuidelinePdf(record.id),
    ]);
    void registerPdfBackgroundSync();
    return;
  }

  // 3. Universal Fallback: Streaming 256 KB ArrayBuffer-chunked IndexedDB
  await idbSaveGuidelinePdfChunked(record, onProgress);
  void Promise.allSettled([
    deleteFromLegacyCacheApi(record.id),
    idbDeleteGuidelinePdf(record.id),
  ]);
}

/**
 * Retrieve a stored offline PDF from OPFS (0-RAM disk File), Chunked IDB, or legacy stores.
 */
export async function getGuidelinePdfOffline(
  id: string
): Promise<StoredGuidelinePdf | null> {
  const fromOpfs = await getFromOpfs(id);
  if (fromOpfs) return fromOpfs;

  const fromChunks = await idbGetGuidelinePdfChunked(id);
  if (fromChunks) return fromChunks;

  const fromLegacyCache = await getFromLegacyCacheApi(id);
  if (fromLegacyCache) return fromLegacyCache;

  return await idbGetGuidelinePdf(id);
}

/**
 * Delete a stored offline PDF from all local storage backends.
 */
export async function deleteGuidelinePdfOffline(id: string): Promise<void> {
  await Promise.allSettled([
    deleteFromOpfs(id),
    deleteFromLegacyCacheApi(id),
    idbDeleteGuidelinePdfChunks(id),
    idbDeleteGuidelinePdf(id),
  ]);
}

/**
 * Clear all offline clinical guideline PDFs from all local storage backends.
 */
export async function clearAllGuidelinePdfsOffline(): Promise<void> {
  await Promise.allSettled([
    clearOpfs(),
    clearLegacyCacheApi(),
    idbClearGuidelinePdfChunks(),
    idbClearGuidelinePdfs(),
  ]);
}
