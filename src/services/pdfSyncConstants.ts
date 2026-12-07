import type { GuidelineCategory } from '../types';

export const CLINICAL_DB_NAME = 'rx_clinical_db';
export const CLINICAL_DB_VERSION = 7;

export const OPFS_PDF_DIR_NAME = 'rx_guideline_pdfs';
export const PDF_CHUNK_BYTES = 256 * 1024; // 256 KB bounded chunks keep mobile RAM minimal even for 100 MB PDFs
export const PDF_BACKGROUND_SYNC_TAG = 'rx-pdf-upload-sync';
export const PDF_SHARE_TARGET_PATH = '/share-guideline-pdf';

export interface PdfGuidelineSyncMeta {
  guidelineId: string;
  name: string;
  category: GuidelineCategory;
  createdAt: string;
  updatedAt: string;
  isEdit?: boolean;
}

export interface QueuedPdfUploadJob {
  jobId: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  chunkCount?: number;
  blob?: Blob;
  guidelineMeta?: PdfGuidelineSyncMeta;
  error?: string;
}

export interface SwProcessPdfMessage {
  type: 'PROCESS_GUIDELINE_PDF';
  jobId: string;
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  blob: Blob;
  guidelineMeta?: PdfGuidelineSyncMeta;
  /**
   * When true, if OPFS createWritable() is unavailable in the Service Worker
   * (e.g., older Android Chrome), return OPFS_UNAVAILABLE immediately so the client
   * can stream to OPFS via Dedicated Worker createSyncAccessHandle() instead of
   * falling back to slower IndexedDB chunking.
   */
  preferOpfsOnly?: boolean;
}

export interface SwFlushQueueMessage {
  type: 'FLUSH_PDF_SYNC_QUEUE';
}

export interface SwSkipWaitingMessage {
  type: 'SKIP_WAITING';
}

export type SwIncomingMessage =
  | SwProcessPdfMessage
  | SwFlushQueueMessage
  | SwSkipWaitingMessage;

export type SwPdfEventMessage =
  | {
      type: 'PDF_UPLOAD_ACK';
      jobId: string;
      id: string;
    }
  | {
      type: 'PDF_UPLOAD_PROGRESS';
      jobId: string;
      id: string;
      percent: number;
    }
  | {
      type: 'PDF_UPLOAD_COMPLETE';
      jobId: string;
      id: string;
      fileName: string;
      size: number;
      storageBackend: 'opfs' | 'idb-chunks';
      guidelineMeta?: PdfGuidelineSyncMeta;
    }
  | {
      type: 'PDF_UPLOAD_ERROR';
      jobId: string;
      id: string;
      code:
        | 'INVALID_PDF_HEADER'
        | 'QUOTA_EXCEEDED'
        | 'OPFS_UNAVAILABLE'
        | 'WRITE_FAILED';
      message: string;
    };

export function toSafeOpfsBaseName(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function hasPdfMagicHeaderBytes(data: ArrayBufferLike | Uint8Array): boolean {
  const bytes =
    data instanceof Uint8Array
      ? data.subarray(0, Math.min(1024, data.byteLength))
      : new Uint8Array(data, 0, Math.min(1024, data.byteLength));
  let ascii = '';
  for (let i = 0; i < bytes.length; i++) {
    ascii += String.fromCharCode(bytes[i]);
  }
  return ascii.includes('%PDF-');
}

export interface StreamPdfOptions {
  /** Max bytes passed per onChunk invocation (defaults to 256 KB). */
  maxChunkBytes?: number;
  /** Yield to event loop / GC every N bytes written (defaults to 1 MB). */
  yieldEveryBytes?: number;
  /** Delay in ms when yielding (0 for OPFS, 12–16 for IDB fallback). */
  yieldDelayMs?: number;
  /** Callback invoked sequentially for each bounded Uint8Array chunk. */
  onChunk: (chunk: Uint8Array, offset: number, bytesReadSoFar: number) => Promise<void> | void;
  /** Throttled progress callback (0..99). */
  onProgress?: (percent: number) => void;
}

function createCodedPdfError(
  message: string,
  rxCode: 'INVALID_PDF_HEADER' | 'QUOTA_EXCEEDED'
): Error & { rxCode: string } {
  return Object.assign(new Error(message), { rxCode });
}

/**
 * Stream a PDF File/Blob sequentially using `blob.stream().getReader()`.
 *
 * Why this matters on Android:
 * - Opens Android's `content://` ContentProvider descriptor ONCE instead of
 *   calling `blob.slice()` 125+ times (which re-seeks or buffers 30+ MB in RAM).
 * - Keeps peak JS heap under ~256 KB even for 30–100 MB clinical guidelines.
 * - Verifies `%PDF-` magic bytes within the first 1024 bytes and cancels early
 *   if the file is not a valid PDF.
 * - Yields periodically so V8's scavenger GC reclaims buffers before Android LMK triggers.
 */
export async function streamPdfBlobSequentially(
  blob: Blob,
  options: StreamPdfOptions
): Promise<number> {
  const totalSize = blob.size;
  if (totalSize <= 0) {
    throw createCodedPdfError('This PDF file appears to be empty.', 'INVALID_PDF_HEADER');
  }

  const maxChunkBytes = options.maxChunkBytes ?? PDF_CHUNK_BYTES;
  const yieldEveryBytes = options.yieldEveryBytes ?? 1024 * 1024;
  const yieldDelayMs = options.yieldDelayMs ?? 0;

  let offset = 0;
  let bytesSinceYield = 0;
  let lastReportedPct = -1;

  // Header verification state (checks first up to 1024 bytes)
  const headerBuf = new Uint8Array(1024);
  let headerCollected = 0;
  let headerVerified = false;

  const inspectHeader = (chunk: Uint8Array): boolean => {
    if (headerVerified) return true;
    const remaining = 1024 - headerCollected;
    if (remaining > 0) {
      const toCopy = Math.min(remaining, chunk.byteLength);
      headerBuf.set(chunk.subarray(0, toCopy), headerCollected);
      headerCollected += toCopy;
    }

    if (headerCollected >= 5 && hasPdfMagicHeaderBytes(headerBuf.subarray(0, headerCollected))) {
      headerVerified = true;
      return true;
    }

    // If we already collected 1024 bytes and still no %PDF-, reject immediately
    if (headerCollected >= 1024) {
      return false;
    }

    return true;
  };

  const reportProgress = (bytesDone: number) => {
    if (!options.onProgress) return;
    const pct = Math.min(99, Math.round((bytesDone / totalSize) * 100));
    if (pct === lastReportedPct) return;
    if (lastReportedPct >= 0 && pct < 99 && pct - lastReportedPct < 3) return;
    lastReportedPct = pct;
    options.onProgress(pct);
  };

  const maybeYield = async () => {
    if (bytesSinceYield >= yieldEveryBytes) {
      bytesSinceYield = 0;
      await new Promise<void>((resolve) => setTimeout(resolve, yieldDelayMs));
    }
  };

  const processIncomingBuffer = async (chunk: Uint8Array) => {
    if (chunk.byteLength === 0) return;

    if (!inspectHeader(chunk)) {
      throw createCodedPdfError(
        'The selected file does not appear to be a valid PDF document.',
        'INVALID_PDF_HEADER'
      );
    }

    // Bound every write to maxChunkBytes using zero-copy subarray views
    let subPos = 0;
    while (subPos < chunk.byteLength) {
      const subEnd = Math.min(chunk.byteLength, subPos + maxChunkBytes);
      const subChunk =
        subPos === 0 && subEnd === chunk.byteLength
          ? chunk
          : chunk.subarray(subPos, subEnd);

      const chunkOffset = offset;
      offset += subChunk.byteLength;
      bytesSinceYield += subChunk.byteLength;

      await options.onChunk(subChunk, chunkOffset, offset);
      reportProgress(offset);
      await maybeYield();

      subPos = subEnd;
    }
  };

  if (typeof blob.stream === 'function') {
    const reader = blob.stream().getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          await processIncomingBuffer(value);
        }
      }
    } catch (err) {
      await reader.cancel().catch(() => {});
      throw err;
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
  } else {
    // Fallback for environments without Blob.prototype.stream()
    const sliceSize = Math.min(maxChunkBytes, 128 * 1024);
    let readPos = 0;
    while (readPos < totalSize) {
      const readEnd = Math.min(totalSize, readPos + sliceSize);
      const buf = await blob.slice(readPos, readEnd).arrayBuffer();
      await processIncomingBuffer(new Uint8Array(buf));
      readPos = readEnd;
    }
  }

  if (!headerVerified && !hasPdfMagicHeaderBytes(headerBuf.subarray(0, headerCollected))) {
    throw createCodedPdfError(
      'The selected file does not appear to be a valid PDF document.',
      'INVALID_PDF_HEADER'
    );
  }

  return offset;
}
