import { Protocol, ProtocolSnippet, Department, Specialty, AppSettings, AppDataExport, Drug, Guideline } from '../types';
import {
  CLINICAL_DB_NAME,
  CLINICAL_DB_VERSION,
  PDF_CHUNK_BYTES,
  streamPdfBlobSequentially,
} from './pdfSyncConstants';

const DB_NAME = CLINICAL_DB_NAME;
const DB_VERSION = CLINICAL_DB_VERSION;

export interface StoredGuidelinePdf {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  updatedAt: string;
}

interface StoredGuidelinePdfChunkMeta {
  key: string;
  fileId: string;
  kind: 'meta';
  fileName: string;
  mimeType: string;
  size: number;
  chunkCount: number;
  updatedAt: string;
}

interface StoredGuidelinePdfChunkPart {
  key: string;
  fileId: string;
  kind: 'chunk';
  index: number;
  data: Blob | ArrayBuffer;
}

type StoredGuidelinePdfChunkRecord =
  | StoredGuidelinePdfChunkMeta
  | StoredGuidelinePdfChunkPart;

export interface StorageHealth {
  persisted: boolean;
  quota?: number;
  usage?: number;
  protocolsCount: number;
  drugsCount?: number;
  snapshotsCount: number;
  lastBackupDate?: string;
}

export interface BackupSnapshotItem {
  id: string; // ISO date
  timestamp: string;
  protocolsCount: number;
  dateFormatted: string;
  data: AppDataExport;
}

let dbInstance: IDBDatabase | null = null;
let dbPromise: Promise<IDBDatabase> | null = null;

function openIndexedDB(): Promise<IDBDatabase> {
  if (dbInstance) {
    return Promise.resolve(dbInstance);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is not supported in this environment'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
      const db = (event.target as IDBOpenDBRequest).result;

      // 1. Protocols Store
      if (!db.objectStoreNames.contains('protocols')) {
        db.createObjectStore('protocols', { keyPath: 'id' });
      }

      // 2. Departments Store
      if (!db.objectStoreNames.contains('departments')) {
        db.createObjectStore('departments', { keyPath: 'id' });
      }

      // 3. Specialties Store
      if (!db.objectStoreNames.contains('specialties')) {
        db.createObjectStore('specialties', { keyPath: 'id' });
      }

      // 4. Settings Store
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }

      // 5. Automated Backup Snapshots Store (Retains rolling recovery files)
      if (!db.objectStoreNames.contains('snapshots')) {
        const snapshotStore = db.createObjectStore('snapshots', { keyPath: 'id' });
        snapshotStore.createIndex('timestamp', 'timestamp', { unique: false });
      }

      // 6. Drugs Formulary Store
      if (!db.objectStoreNames.contains('drugs')) {
        db.createObjectStore('drugs', { keyPath: 'id' });
      }

      // 7. Clinical Guidelines Store
      if (!db.objectStoreNames.contains('guidelines')) {
        db.createObjectStore('guidelines', { keyPath: 'id' });
      }

      // 8. Offline Clinical Guideline PDF Blobs Store (legacy single-blob store)
      if (!db.objectStoreNames.contains('guideline_pdfs')) {
        db.createObjectStore('guideline_pdfs', { keyPath: 'id' });
      }

      // 9. Chunked Clinical Guideline PDF Store (low-RAM 256 KB chunks for large PDFs)
      if (!db.objectStoreNames.contains('guideline_pdf_chunks')) {
        const chunkStore = db.createObjectStore('guideline_pdf_chunks', {
          keyPath: 'key',
        });
        chunkStore.createIndex('fileId', 'fileId', { unique: false });
      }

      // 10. Background Sync Queue for Off-Main-Thread PDF Uploads
      if (!db.objectStoreNames.contains('pdf_upload_queue')) {
        const queueStore = db.createObjectStore('pdf_upload_queue', {
          keyPath: 'jobId',
        });
        queueStore.createIndex('status', 'status', { unique: false });
      }

      // 11. Reusable Clinical Snippets Store
      if (!db.objectStoreNames.contains('snippets')) {
        db.createObjectStore('snippets', { keyPath: 'id' });
      }
    };

    request.onsuccess = (event: Event) => {
      dbInstance = (event.target as IDBOpenDBRequest).result;
      dbPromise = null;

      dbInstance.onversionchange = () => {
        dbInstance?.close();
        dbInstance = null;
      };

      resolve(dbInstance);
    };

    request.onerror = (event: Event) => {
      dbPromise = null;
      const error = (event.target as IDBOpenDBRequest).error;
      console.warn('IndexedDB open error:', error);
      reject(error);
    };
  });

  return dbPromise;
}

/**
 * Request permanent storage from Android / mobile browser.
 * This instructs the OS to never evict this origin's data even when device storage is tight.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      const isPersisted = await navigator.storage.persist();
      return isPersisted;
    }
  } catch (err) {
    console.warn('Storage persistence request error:', err);
  }
  return false;
}

/**
 * Check if the app's storage is currently marked as permanent / persistent.
 */
async function isStoragePersisted(): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persisted) {
      return await navigator.storage.persisted();
    }
  } catch (err) {
    console.warn('Check storage persisted error:', err);
  }
  return false;
}

/**
 * Inspect storage health, usage quota, and snapshot count.
 */
export async function getStorageHealth(protocolsCount: number, drugsCount = 0): Promise<StorageHealth> {
  let persisted = false;
  let usage: number | undefined;
  let quota: number | undefined;
  let snapshotsCount = 0;
  let lastBackupDate: string | undefined;

  try {
    persisted = await isStoragePersisted();
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      usage = estimate.usage;
      quota = estimate.quota;
    }

    const snapshots = await idbGetSnapshots();
    snapshotsCount = snapshots.length;
    if (snapshots.length > 0) {
      lastBackupDate = snapshots[0].dateFormatted;
    }
  } catch (err) {
    console.warn('Error reading storage health:', err);
  }

  return {
    persisted,
    usage,
    quota,
    protocolsCount,
    drugsCount,
    snapshotsCount,
    lastBackupDate,
  };
}

/**
 * Save all protocols into permanent IndexedDB.
 */
export async function idbSaveProtocols(protocols: Protocol[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('protocols', 'readwrite');
    const store = tx.objectStore('protocols');

    // Clear existing in store and repopulate cleanly
    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const protocol of protocols) {
      store.put(protocol);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveProtocols failed:', err);
  }
}

/**
 * Read all protocols from permanent IndexedDB.
 */
export async function idbGetProtocols(): Promise<Protocol[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('protocols', 'readonly');
    const store = tx.objectStore('protocols');

    return await new Promise<Protocol[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetProtocols failed:', err);
    return [];
  }
}

/**
 * Save all drugs into permanent IndexedDB.
 */
export async function idbSaveDrugs(drugs: Drug[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('drugs', 'readwrite');
    const store = tx.objectStore('drugs');

    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const drug of drugs) {
      store.put(drug);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveDrugs failed:', err);
  }
}

/**
 * Read all drugs from permanent IndexedDB.
 */
export async function idbGetDrugs(): Promise<Drug[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('drugs', 'readonly');
    const store = tx.objectStore('drugs');

    return await new Promise<Drug[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetDrugs failed:', err);
    return [];
  }
}

/**
 * Save all clinical guidelines into permanent IndexedDB.
 */
export async function idbSaveGuidelines(guidelines: Guideline[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guidelines', 'readwrite');
    const store = tx.objectStore('guidelines');

    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const guideline of guidelines) {
      store.put(guideline);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveGuidelines failed:', err);
  }
}

/**
 * Read all clinical guidelines from permanent IndexedDB.
 */
export async function idbGetGuidelines(): Promise<Guideline[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guidelines', 'readonly');
    const store = tx.objectStore('guidelines');

    return await new Promise<Guideline[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetGuidelines failed:', err);
    return [];
  }
}

/**
 * Save all reusable clinical snippets into permanent IndexedDB.
 */
export async function idbSaveSnippets(snippets: ProtocolSnippet[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('snippets', 'readwrite');
    const store = tx.objectStore('snippets');

    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const snippet of snippets) {
      store.put(snippet);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveSnippets failed:', err);
  }
}

/**
 * Read all reusable clinical snippets from permanent IndexedDB.
 */
export async function idbGetSnippets(): Promise<ProtocolSnippet[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('snippets', 'readonly');
    const store = tx.objectStore('snippets');

    return await new Promise<ProtocolSnippet[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetSnippets failed:', err);
    return [];
  }
}

/**
 * Read a clinical guideline PDF Blob from offline IndexedDB storage by ID.
 */
export async function idbGetGuidelinePdf(id: string): Promise<StoredGuidelinePdf | null> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guideline_pdfs', 'readonly');
    const store = tx.objectStore('guideline_pdfs');

    return await new Promise<StoredGuidelinePdf | null>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as StoredGuidelinePdf | undefined) || null);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetGuidelinePdf failed:', err);
    return null;
  }
}

/**
 * Delete a single clinical guideline PDF Blob from IndexedDB.
 */
export async function idbDeleteGuidelinePdf(id: string): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guideline_pdfs', 'readwrite');
    const store = tx.objectStore('guideline_pdfs');

    store.delete(id);

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbDeleteGuidelinePdf failed:', err);
  }
}

/**
 * Clear all clinical guideline PDF Blobs from IndexedDB.
 */
export async function idbClearGuidelinePdfs(): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guideline_pdfs', 'readwrite');
    const store = tx.objectStore('guideline_pdfs');

    store.clear();

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbClearGuidelinePdfs failed:', err);
  }
}

const PDF_IDB_CHUNK_BYTES = PDF_CHUNK_BYTES; // 256 KB per transaction to prevent Android OOM

function makePdfChunkMetaKey(fileId: string): string {
  return `${fileId}::meta`;
}

function makePdfChunkPartKey(fileId: string, index: number): string {
  return `${fileId}::chunk::${index}`;
}

/**
 * Write a single record into the guideline_pdf_chunks store in its own short transaction.
 */
async function putPdfChunkRecord(
  db: IDBDatabase,
  record: StoredGuidelinePdfChunkRecord
): Promise<void> {
  const tx = db.transaction('guideline_pdf_chunks', 'readwrite');
  const store = tx.objectStore('guideline_pdf_chunks');
  store.put(record);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(tx.error || new Error('Failed to write PDF chunk to device storage.'));
    tx.onabort = () =>
      reject(
        tx.error ||
          new Error('Storage write was aborted. Device storage may be full.')
      );
  });
}

/**
 * Save a clinical guideline PDF into IndexedDB via ReadableStream in sequential
 * 256 KB ArrayBuffer chunks with GC yields so large PDFs (30–100 MB) never crash Android.
 */
export async function idbSaveGuidelinePdfChunked(
  record: StoredGuidelinePdf,
  onProgress?: (percent: number) => void
): Promise<void> {
  const db = await openIndexedDB();
  // Remove any stale chunks from an older version of this ID first
  await idbDeleteGuidelinePdfChunks(record.id);

  const totalSize = record.blob.size;
  if (totalSize <= 0) {
    throw new Error('This PDF file appears to be empty.');
  }

  // Single reusable 256 KB scratch buffer coalesces ~64 KB stream chunks cleanly
  const scratch = new Uint8Array(PDF_IDB_CHUNK_BYTES);
  let scratchLen = 0;
  let chunkIndex = 0;

  const flushScratch = async () => {
    if (scratchLen <= 0) return;
    const exactBuffer = scratch.buffer.slice(0, scratchLen);
    const currentIndex = chunkIndex;
    chunkIndex += 1;
    scratchLen = 0;

    await putPdfChunkRecord(db, {
      key: makePdfChunkPartKey(record.id, currentIndex),
      fileId: record.id,
      kind: 'chunk',
      index: currentIndex,
      data: exactBuffer,
    });

    // Yield briefly to keep UI responsive and let Android V8 GC reclaim the buffer
    await new Promise<void>((resolve) => setTimeout(resolve, 16));
  };

  try {
    await streamPdfBlobSequentially(record.blob, {
      maxChunkBytes: PDF_IDB_CHUNK_BYTES,
      yieldEveryBytes: 1024 * 1024,
      yieldDelayMs: 0,
      onChunk: async (chunk) => {
        let srcOffset = 0;
        while (srcOffset < chunk.byteLength) {
          const spaceLeft = PDF_IDB_CHUNK_BYTES - scratchLen;
          const toCopy = Math.min(spaceLeft, chunk.byteLength - srcOffset);
          scratch.set(chunk.subarray(srcOffset, srcOffset + toCopy), scratchLen);
          scratchLen += toCopy;
          srcOffset += toCopy;

          if (scratchLen === PDF_IDB_CHUNK_BYTES) {
            await flushScratch();
          }
        }
      },
      onProgress,
    });

    await flushScratch();

    // Commit metadata record LAST so incomplete writes are never treated as valid PDFs
    await putPdfChunkRecord(db, {
      key: makePdfChunkMetaKey(record.id),
      fileId: record.id,
      kind: 'meta',
      fileName: record.fileName,
      mimeType: record.mimeType || 'application/pdf',
      size: totalSize,
      chunkCount: chunkIndex,
      updatedAt: record.updatedAt,
    });

    if (onProgress) onProgress(100);
  } catch (err) {
    // Clean up partial chunks on error
    await idbDeleteGuidelinePdfChunks(record.id).catch(() => {});
    throw err;
  }
}

/**
 * Read a chunked clinical guideline PDF from IndexedDB and reassemble as a Blob.
 */
export async function idbGetGuidelinePdfChunked(
  id: string
): Promise<StoredGuidelinePdf | null> {
  try {
    const db = await openIndexedDB();
    const meta = await new Promise<StoredGuidelinePdfChunkMeta | null>(
      (resolve, reject) => {
        const tx = db.transaction('guideline_pdf_chunks', 'readonly');
        const store = tx.objectStore('guideline_pdf_chunks');
        const req = store.get(makePdfChunkMetaKey(id));
        req.onsuccess = () =>
          resolve((req.result as StoredGuidelinePdfChunkMeta | undefined) || null);
        req.onerror = () => reject(req.error);
      }
    );

    if (!meta || meta.kind !== 'meta' || meta.chunkCount <= 0) {
      return null;
    }

    const parts: BlobPart[] = [];
    for (let index = 0; index < meta.chunkCount; index++) {
      const part = await new Promise<StoredGuidelinePdfChunkPart | null>(
        (resolve, reject) => {
          const tx = db.transaction('guideline_pdf_chunks', 'readonly');
          const store = tx.objectStore('guideline_pdf_chunks');
          const req = store.get(makePdfChunkPartKey(id, index));
          req.onsuccess = () =>
            resolve((req.result as StoredGuidelinePdfChunkPart | undefined) || null);
          req.onerror = () => reject(req.error);
        }
      );

      if (!part || !part.data) {
        return null;
      }
      parts.push(part.data);
    }

    const blob = new Blob(parts, { type: meta.mimeType || 'application/pdf' });
    return {
      id: meta.fileId,
      fileName: meta.fileName,
      mimeType: meta.mimeType || 'application/pdf',
      size: meta.size || blob.size,
      blob,
      updatedAt: meta.updatedAt,
    };
  } catch (err) {
    console.warn('idbGetGuidelinePdfChunked failed:', err);
    return null;
  }
}

/**
 * Delete all chunks & metadata for a specific guideline PDF ID.
 */
export async function idbDeleteGuidelinePdfChunks(id: string): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guideline_pdf_chunks', 'readwrite');
    const store = tx.objectStore('guideline_pdf_chunks');
    const index = store.index('fileId');

    await new Promise<void>((resolve, reject) => {
      const keyReq = index.getAllKeys(id);
      keyReq.onsuccess = () => {
        const keys = keyReq.result || [];
        for (const key of keys) {
          store.delete(key);
        }
      };
      keyReq.onerror = () => reject(keyReq.error);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbDeleteGuidelinePdfChunks failed:', err);
  }
}

/**
 * Clear all chunked clinical guideline PDFs from IndexedDB.
 */
export async function idbClearGuidelinePdfChunks(): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('guideline_pdf_chunks', 'readwrite');
    const store = tx.objectStore('guideline_pdf_chunks');
    store.clear();

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbClearGuidelinePdfChunks failed:', err);
  }
}

/**
 * Save all departments into permanent IndexedDB.
 */
export async function idbSaveDepartments(departments: Department[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('departments', 'readwrite');
    const store = tx.objectStore('departments');

    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const dept of departments) {
      store.put(dept);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveDepartments failed:', err);
  }
}

/**
 * Read all departments from permanent IndexedDB.
 */
export async function idbGetDepartments(): Promise<Department[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('departments', 'readonly');
    const store = tx.objectStore('departments');

    return await new Promise<Department[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetDepartments failed:', err);
    return [];
  }
}

/**
 * Save all specialties into permanent IndexedDB.
 */
export async function idbSaveSpecialties(specialties: Specialty[]): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('specialties', 'readwrite');
    const store = tx.objectStore('specialties');

    await new Promise<void>((resolve, reject) => {
      const clearReq = store.clear();
      clearReq.onsuccess = () => resolve();
      clearReq.onerror = () => reject(clearReq.error);
    });

    for (const spec of specialties) {
      store.put(spec);
    }

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveSpecialties failed:', err);
  }
}

/**
 * Read all specialties from permanent IndexedDB.
 */
export async function idbGetSpecialties(): Promise<Specialty[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('specialties', 'readonly');
    const store = tx.objectStore('specialties');

    return await new Promise<Specialty[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetSpecialties failed:', err);
    return [];
  }
}

/**
 * Save AppSettings to IndexedDB.
 */
export async function idbSaveSettings(settings: AppSettings): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('settings', 'readwrite');
    const store = tx.objectStore('settings');

    store.put({ key: 'app_settings', value: settings });

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbSaveSettings failed:', err);
  }
}

/**
 * Create an automatic rolling backup snapshot in IndexedDB.
 * Keeps up to the latest 8 snapshots.
 */
export async function idbCreateAutoSnapshot(data: AppDataExport): Promise<void> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('snapshots', 'readwrite');
    const store = tx.objectStore('snapshots');

    const now = new Date();
    const id = now.toISOString();
    const protocolsCount = Array.isArray(data.protocols) ? data.protocols.length : 0;

    const item: BackupSnapshotItem = {
      id,
      timestamp: id,
      protocolsCount,
      dateFormatted: now.toLocaleString([], {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      data,
    };

    store.put(item);

    // Prune older snapshots if count > 8
    const getAllReq = store.getAll();
    getAllReq.onsuccess = () => {
      const all: BackupSnapshotItem[] = getAllReq.result || [];
      if (all.length > 8) {
        // Sort ascending by id (oldest first)
        all.sort((a, b) => a.id.localeCompare(b.id));
        const toDeleteCount = all.length - 8;
        for (let i = 0; i < toDeleteCount; i++) {
          store.delete(all[i].id);
        }
      }
    };

    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('idbCreateAutoSnapshot warning:', err);
  }
}

/**
 * List all available automated backup snapshots stored in IndexedDB (newest first).
 */
export async function idbGetSnapshots(): Promise<BackupSnapshotItem[]> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('snapshots', 'readonly');
    const store = tx.objectStore('snapshots');

    const items = await new Promise<BackupSnapshotItem[]>((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    // Sort newest first
    return items.sort((a, b) => b.id.localeCompare(a.id));
  } catch (err) {
    console.warn('idbGetSnapshots failed:', err);
    return [];
  }
}

/**
 * Restore an automated backup snapshot by ID.
 */
export async function idbGetSnapshotById(id: string): Promise<AppDataExport | null> {
  try {
    const db = await openIndexedDB();
    const tx = db.transaction('snapshots', 'readonly');
    const store = tx.objectStore('snapshots');

    return await new Promise<AppDataExport | null>((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => {
        if (req.result && req.result.data) {
          resolve(req.result.data);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('idbGetSnapshotById failed:', err);
    return null;
  }
}
