/// <reference lib="webworker" />

import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import type { PrecacheEntry } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import {
  CLINICAL_DB_NAME,
  CLINICAL_DB_VERSION,
  OPFS_PDF_DIR_NAME,
  PDF_CHUNK_BYTES,
  PDF_BACKGROUND_SYNC_TAG,
  PDF_SHARE_TARGET_PATH,
  toSafeOpfsBaseName,
  streamPdfBlobSequentially,
  type QueuedPdfUploadJob,
  type SwIncomingMessage,
  type SwPdfEventMessage,
  type SwProcessPdfMessage,
} from './services/pdfSyncConstants';

interface SyncEvent extends ExtendableEvent {
  readonly tag: string;
  readonly lastChance: boolean;
}

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<PrecacheEntry | string>;
};

// 1. Precache App Shell (Workbox injectManifest)
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// 2. Runtime Caching for Google Fonts
registerRoute(
  ({ url }) => url.origin === 'https://fonts.googleapis.com',
  new CacheFirst({
    cacheName: 'google-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

registerRoute(
  ({ url }) => url.origin === 'https://fonts.gstatic.com',
  new CacheFirst({
    cacheName: 'gstatic-fonts-cache',
    plugins: [
      new ExpirationPlugin({
        maxEntries: 10,
        maxAgeSeconds: 60 * 60 * 24 * 365,
      }),
      new CacheableResponsePlugin({
        statuses: [0, 200],
      }),
    ],
  })
);

// 3. IndexedDB Helpers Inside Service Worker (Schema Aligned with src/services/indexedDb.ts)
function openClinicalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = self.indexedDB.open(CLINICAL_DB_NAME, CLINICAL_DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('protocols')) {
        db.createObjectStore('protocols', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('departments')) {
        db.createObjectStore('departments', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('specialties')) {
        db.createObjectStore('specialties', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('snapshots')) {
        const snapshotStore = db.createObjectStore('snapshots', { keyPath: 'id' });
        snapshotStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
      if (!db.objectStoreNames.contains('drugs')) {
        db.createObjectStore('drugs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('guidelines')) {
        db.createObjectStore('guidelines', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('guideline_pdfs')) {
        db.createObjectStore('guideline_pdfs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('guideline_pdf_chunks')) {
        const chunkStore = db.createObjectStore('guideline_pdf_chunks', {
          keyPath: 'key',
        });
        chunkStore.createIndex('fileId', 'fileId', { unique: false });
      }
      if (!db.objectStoreNames.contains('pdf_upload_queue')) {
        const queueStore = db.createObjectStore('pdf_upload_queue', {
          keyPath: 'jobId',
        });
        queueStore.createIndex('status', 'status', { unique: false });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error('Failed to open clinical IndexedDB.'));
  });
}

async function putChunkRecord(
  db: IDBDatabase,
  record: Record<string, unknown>
): Promise<void> {
  const tx = db.transaction('guideline_pdf_chunks', 'readwrite');
  tx.objectStore('guideline_pdf_chunks').put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to write PDF chunk.'));
    tx.onabort = () => reject(tx.error || new Error('Storage write aborted.'));
  });
}

async function deleteChunksByFileId(db: IDBDatabase, fileId: string): Promise<void> {
  const tx = db.transaction('guideline_pdf_chunks', 'readwrite');
  const store = tx.objectStore('guideline_pdf_chunks');
  const idx = store.index('fileId');

  await new Promise<void>((resolve, reject) => {
    const req = idx.getAllKeys(fileId);
    req.onsuccess = () => {
      const keys = req.result || [];
      for (const k of keys) {
        store.delete(k);
      }
    };
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteLegacyBlobRecord(db: IDBDatabase, fileId: string): Promise<void> {
  try {
    const tx = db.transaction('guideline_pdfs', 'readwrite');
    tx.objectStore('guideline_pdfs').delete(fileId);
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore cleanup errors
  }
}

function sendOnPort(replyPort: MessagePort | undefined, msg: SwPdfEventMessage): void {
  if (!replyPort) return;
  try {
    replyPort.postMessage(msg);
  } catch {
    // ignore closed port
  }
}

async function broadcastToClients(
  msg: SwPdfEventMessage,
  replyPort?: MessagePort
): Promise<void> {
  sendOnPort(replyPort, msg);

  try {
    const clients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of clients) {
      client.postMessage(msg);
    }
  } catch {
    // ignore broadcast failures
  }
}

/**
 * Stream a PDF Blob into OPFS using ReadableStream (`blob.stream().getReader()`)
 * directly inside the Service Worker.
 *
 * Returns true if saved to OPFS, false if OPFS createWritable() is unavailable
 * (e.g., older Android Chrome) so caller can delegate to Dedicated OPFS Worker
 * `createSyncAccessHandle()` or chunked IndexedDB.
 */
async function streamPdfToOpfsInSw(
  id: string,
  fileName: string,
  mimeType: string,
  updatedAt: string,
  blob: Blob,
  onProgress: (percent: number) => void
): Promise<boolean> {
  if (
    !self.navigator?.storage ||
    typeof self.navigator.storage.getDirectory !== 'function'
  ) {
    return false;
  }

  let dir: FileSystemDirectoryHandle;
  let pdfFileName: string;
  let metaFileName: string;
  let fileHandle: FileSystemFileHandle;

  try {
    const root = await self.navigator.storage.getDirectory();
    dir = await root.getDirectoryHandle(OPFS_PDF_DIR_NAME, { create: true });
    const baseName = toSafeOpfsBaseName(id);
    pdfFileName = `${baseName}.pdf`;
    metaFileName = `${baseName}.meta.json`;
    fileHandle = await dir.getFileHandle(pdfFileName, { create: true });
  } catch {
    return false;
  }

  if (typeof fileHandle.createWritable !== 'function') {
    return false;
  }

  const totalSize = blob.size;
  if (totalSize <= 0) {
    throw Object.assign(new Error('This PDF file appears to be empty.'), {
      rxCode: 'INVALID_PDF_HEADER',
    });
  }

  let writable: FileSystemWritableFileStream;
  try {
    writable = await fileHandle.createWritable();
  } catch {
    return false;
  }

  try {
    await streamPdfBlobSequentially(blob, {
      maxChunkBytes: PDF_CHUNK_BYTES,
      yieldEveryBytes: 1024 * 1024,
      yieldDelayMs: 0,
      onChunk: async (chunk) => {
        await writable.write(chunk as Uint8Array<ArrayBuffer>);
      },
      onProgress,
    });

    await writable.close();

    // Write lightweight sidecar metadata JSON
    const metaHandle = await dir.getFileHandle(metaFileName, { create: true });
    const metaWritable = await metaHandle.createWritable();
    const metaBytes = new TextEncoder().encode(
      JSON.stringify({
        id,
        fileName,
        mimeType: mimeType || 'application/pdf',
        size: totalSize,
        updatedAt,
      })
    );
    await metaWritable.write(metaBytes);
    await metaWritable.close();

    return true;
  } catch (err: any) {
    await writable.abort().catch(() => {});
    await dir.removeEntry(pdfFileName).catch(() => {});
    if (err?.rxCode === 'INVALID_PDF_HEADER') {
      throw err;
    }
    if (
      err?.name === 'QuotaExceededError' ||
      /quota|space/i.test(String(err?.message || ''))
    ) {
      throw Object.assign(
        new Error('Not enough free device storage to save this PDF offline.'),
        { rxCode: 'QUOTA_EXCEEDED' }
      );
    }
    return false;
  }
}

/**
 * Fallback inside Service Worker: stream PDF via ReadableStream into reusable
 * 256 KB ArrayBuffer chunks stored in IndexedDB with GC yields between writes.
 */
async function streamPdfToIdbChunksInSw(
  db: IDBDatabase,
  id: string,
  fileName: string,
  mimeType: string,
  updatedAt: string,
  blob: Blob,
  onProgress: (percent: number) => void
): Promise<void> {
  await deleteChunksByFileId(db, id);

  const totalSize = blob.size;
  if (totalSize <= 0) {
    throw Object.assign(new Error('This PDF file appears to be empty.'), {
      rxCode: 'INVALID_PDF_HEADER',
    });
  }

  // Single reusable 256 KB scratch buffer coalesces ~64 KB stream chunks cleanly
  const scratch = new Uint8Array(PDF_CHUNK_BYTES);
  let scratchLen = 0;
  let chunkIndex = 0;

  const flushScratch = async () => {
    if (scratchLen <= 0) return;
    const exactBuffer = scratch.buffer.slice(0, scratchLen);
    const currentIndex = chunkIndex;
    chunkIndex += 1;
    scratchLen = 0;

    await putChunkRecord(db, {
      key: `${id}::chunk::${currentIndex}`,
      fileId: id,
      kind: 'chunk',
      index: currentIndex,
      data: exactBuffer,
    });

    // Brief yield so mobile V8 GC reclaims the flushed chunk before next write
    await new Promise<void>((resolve) => setTimeout(resolve, 16));
  };

  try {
    await streamPdfBlobSequentially(blob, {
      maxChunkBytes: PDF_CHUNK_BYTES,
      yieldEveryBytes: 1024 * 1024,
      yieldDelayMs: 0,
      onChunk: async (chunk) => {
        let srcOffset = 0;
        while (srcOffset < chunk.byteLength) {
          const spaceLeft = PDF_CHUNK_BYTES - scratchLen;
          const toCopy = Math.min(spaceLeft, chunk.byteLength - srcOffset);
          scratch.set(chunk.subarray(srcOffset, srcOffset + toCopy), scratchLen);
          scratchLen += toCopy;
          srcOffset += toCopy;

          if (scratchLen === PDF_CHUNK_BYTES) {
            await flushScratch();
          }
        }
      },
      onProgress,
    });

    await flushScratch();

    await putChunkRecord(db, {
      key: `${id}::meta`,
      fileId: id,
      kind: 'meta',
      fileName,
      mimeType: mimeType || 'application/pdf',
      size: totalSize,
      chunkCount: chunkIndex,
      updatedAt,
    });
  } catch (err: any) {
    await deleteChunksByFileId(db, id).catch(() => {});
    if (err?.rxCode === 'INVALID_PDF_HEADER') {
      throw err;
    }
    if (
      err?.name === 'QuotaExceededError' ||
      /quota|space/i.test(String(err?.message || ''))
    ) {
      throw Object.assign(
        new Error('Not enough free device storage to save this PDF offline.'),
        { rxCode: 'QUOTA_EXCEEDED' }
      );
    }
    throw err;
  }
}

/**
 * Process a single PDF file completely off the main thread inside the Service Worker.
 */
async function processPdfPayloadInSw(
  payload: Omit<SwProcessPdfMessage, 'type'>,
  replyPort?: MessagePort
): Promise<'opfs' | 'idb-chunks' | 'delegated'> {
  const {
    jobId,
    id,
    fileName,
    mimeType,
    updatedAt,
    blob,
    guidelineMeta,
    preferOpfsOnly,
  } = payload;

  const emitProgress = (percent: number) => {
    sendOnPort(replyPort, {
      type: 'PDF_UPLOAD_PROGRESS',
      jobId,
      id,
      percent,
    });
  };

  let db: IDBDatabase | null = null;
  try {
    const savedInOpfs = await streamPdfToOpfsInSw(
      id,
      fileName,
      mimeType,
      updatedAt,
      blob,
      emitProgress
    );

    // If SW OPFS createWritable() is unavailable (e.g., Android Chrome < 132) and the
    // client has Dedicated Worker OPFS createSyncAccessHandle() available, hand off
    // immediately instead of dumping a large 30–100 MB PDF into IndexedDB.
    if (!savedInOpfs && preferOpfsOnly) {
      sendOnPort(replyPort, {
        type: 'PDF_UPLOAD_ERROR',
        jobId,
        id,
        code: 'OPFS_UNAVAILABLE',
        message: 'Delegating OPFS write to Dedicated Worker.',
      });
      return 'delegated';
    }

    db = await openClinicalDb();

    const storageBackend: 'opfs' | 'idb-chunks' = savedInOpfs
      ? 'opfs'
      : 'idb-chunks';

    if (savedInOpfs) {
      await deleteChunksByFileId(db, id).catch(() => {});
    } else {
      await streamPdfToIdbChunksInSw(
        db,
        id,
        fileName,
        mimeType,
        updatedAt,
        blob,
        emitProgress
      );
    }

    await deleteLegacyBlobRecord(db, id);

    // Persist guideline metadata directly into IndexedDB for background sync / share target durability
    if (guidelineMeta) {
      try {
        const tx = db.transaction('guidelines', 'readwrite');
        tx.objectStore('guidelines').put({
          id: guidelineMeta.guidelineId,
          name: guidelineMeta.name,
          sourceType: 'pdf',
          pdfFileId: id,
          pdfFileName: fileName,
          pdfFileSize: blob.size || payload.size,
          category: guidelineMeta.category,
          createdAt: guidelineMeta.createdAt,
          updatedAt: guidelineMeta.updatedAt,
        });
        await new Promise<void>((resolve) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      } catch {
        // main thread also saves guidelines metadata
      }
    }

    await broadcastToClients(
      {
        type: 'PDF_UPLOAD_COMPLETE',
        jobId,
        id,
        fileName,
        size: blob.size || payload.size,
        storageBackend,
        guidelineMeta,
      },
      replyPort
    );

    return storageBackend;
  } catch (err: any) {
    const code =
      err?.rxCode === 'INVALID_PDF_HEADER' || err?.rxCode === 'QUOTA_EXCEEDED'
        ? err.rxCode
        : 'WRITE_FAILED';
    const message =
      err?.message ||
      'Failed to save PDF offline. Please check available device storage.';

    await broadcastToClients(
      {
        type: 'PDF_UPLOAD_ERROR',
        jobId,
        id,
        code,
        message,
      },
      replyPort
    );
    throw err;
  } finally {
    if (db) {
      db.close();
    }
  }
}

/**
 * Background Sync Queue Drainer (`rx-pdf-upload-sync`).
 * Processes any pending PDF jobs stored in IndexedDB `pdf_upload_queue` off the main thread.
 */
async function drainPdfUploadQueue(): Promise<void> {
  const db = await openClinicalDb();
  let jobs: QueuedPdfUploadJob[] = [];

  try {
    jobs = await new Promise<QueuedPdfUploadJob[]>((resolve, reject) => {
      const tx = db.transaction('pdf_upload_queue', 'readonly');
      const req = tx.objectStore('pdf_upload_queue').getAll();
      req.onsuccess = () => resolve((req.result as QueuedPdfUploadJob[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    db.close();
    return;
  }

  db.close();

  const pendingJobs = jobs.filter(
    (j) => j && (j.status === 'pending' || j.status === 'processing') && j.blob
  );

  for (const job of pendingJobs) {
    if (!job.blob) continue;

    try {
      const markDb = await openClinicalDb();
      const tx = markDb.transaction('pdf_upload_queue', 'readwrite');
      tx.objectStore('pdf_upload_queue').put({ ...job, status: 'processing' });
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      markDb.close();
    } catch {
      // continue processing
    }

    try {
      await processPdfPayloadInSw({
        jobId: job.jobId,
        id: job.fileId,
        fileName: job.fileName,
        mimeType: job.mimeType,
        size: job.size,
        updatedAt: job.updatedAt,
        blob: job.blob,
        guidelineMeta: job.guidelineMeta,
      });

      const doneDb = await openClinicalDb();
      const tx = doneDb.transaction('pdf_upload_queue', 'readwrite');
      tx.objectStore('pdf_upload_queue').delete(job.jobId);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      doneDb.close();
    } catch (err: any) {
      const failDb = await openClinicalDb();
      const tx = failDb.transaction('pdf_upload_queue', 'readwrite');
      tx.objectStore('pdf_upload_queue').put({
        ...job,
        status: 'failed',
        error: err?.message || 'Background PDF processing failed.',
      });
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      failDb.close();
    }
  }
}

// 4. Service Worker Background Sync Event Handler
self.addEventListener('sync', (event: Event) => {
  const syncEvent = event as SyncEvent;
  if (syncEvent.tag === PDF_BACKGROUND_SYNC_TAG) {
    syncEvent.waitUntil(drainPdfUploadQueue());
  }
});

// 5. Direct Off-Main-Thread Message Handler (keeps UI responsive during large PDF saves)
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const data = event.data as SwIncomingMessage | undefined;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'PROCESS_GUIDELINE_PDF') {
    const replyPort = event.ports?.[0];

    // Immediate handshake ACK before any DB/OPFS/file I/O prevents parallel fallback workers
    sendOnPort(replyPort, {
      type: 'PDF_UPLOAD_ACK',
      jobId: data.jobId,
      id: data.id,
    });

    event.waitUntil(
      processPdfPayloadInSw(
        {
          jobId: data.jobId,
          id: data.id,
          fileName: data.fileName,
          mimeType: data.mimeType,
          size: data.size,
          updatedAt: data.updatedAt,
          blob: data.blob,
          guidelineMeta: data.guidelineMeta,
          preferOpfsOnly: data.preferOpfsOnly,
        },
        replyPort
      ).catch(() => {
        // Error already posted back to client over replyPort + broadcast
      })
    );
    return;
  }

  if (data.type === 'FLUSH_PDF_SYNC_QUEUE') {
    event.waitUntil(drainPdfUploadQueue());
  }
});

// 6. Android PWA Web Share Target Handler (Share any PDF directly from Files/Drive -> Rx Protocol)
self.addEventListener('fetch', (event: FetchEvent) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.pathname === PDF_SHARE_TARGET_PATH) {
    event.respondWith(
      (async () => {
        try {
          const formData = await event.request.formData();
          const sharedFile = formData.get('pdf');
          const sharedTitle = String(formData.get('title') || '').trim();

          if (sharedFile instanceof File && sharedFile.size > 0) {
            const now = new Date().toISOString();
            const guidelineId = `gl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            const fileId = `pdf-${guidelineId}`;
            const derivedName =
              sharedTitle ||
              sharedFile.name
                .replace(/\.pdf$/i, '')
                .replace(/[_-]+/g, ' ')
                .replace(/\s+/g, ' ')
                .trim() ||
              'Shared Clinical Guideline';

            await processPdfPayloadInSw({
              jobId: `share-${Date.now()}`,
              id: fileId,
              fileName: sharedFile.name || `${derivedName}.pdf`,
              mimeType: sharedFile.type || 'application/pdf',
              size: sharedFile.size,
              updatedAt: now,
              blob: sharedFile,
              guidelineMeta: {
                guidelineId,
                name: derivedName,
                category: 'national',
                createdAt: now,
                updatedAt: now,
              },
            });

            return Response.redirect(
              `/?tab=guidelines&sharedPdf=${encodeURIComponent(guidelineId)}`,
              303
            );
          }
        } catch (err) {
          console.warn('Share target PDF processing error:', err);
        }

        return Response.redirect('/?tab=guidelines', 303);
      })()
    );
  }
});

// Activate cleanly and take control of clients on first install without forcing reloads
self.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(self.clients.claim());
});
