import {
  PDF_BACKGROUND_SYNC_TAG,
  type PdfGuidelineSyncMeta,
  type SwPdfEventMessage,
  type SwProcessPdfMessage,
} from './pdfSyncConstants';

interface SyncManagerLike {
  register(tag: string): Promise<void>;
}

interface ServiceWorkerRegistrationWithSync extends ServiceWorkerRegistration {
  sync?: SyncManagerLike;
}

/**
 * Retrieve the active Service Worker with a bounded timeout so restricted iframes
 * or first-load visits never stall waiting for SW activation.
 */
async function getActiveServiceWorker(timeoutMs = 1500): Promise<{
  worker: ServiceWorker;
  registration: ServiceWorkerRegistrationWithSync;
} | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const registration = (await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
    ])) as ServiceWorkerRegistrationWithSync | null;

    if (!registration) return null;
    const worker = navigator.serviceWorker.controller || registration.active;
    if (!worker) return null;

    return { worker, registration };
  } catch {
    return null;
  }
}

/**
 * Register a Background Sync tag (`rx-pdf-upload-sync`) with the Service Worker
 * so queued/interrupted PDF uploads resume automatically in the background on Android.
 */
export async function registerPdfBackgroundSync(): Promise<boolean> {
  const swContext = await getActiveServiceWorker(1500);
  if (!swContext) return false;

  try {
    if (
      swContext.registration.sync &&
      typeof swContext.registration.sync.register === 'function'
    ) {
      await swContext.registration.sync.register(PDF_BACKGROUND_SYNC_TAG);
      return true;
    }
  } catch {
    // Background Sync API may be unsupported (Safari/Firefox) or denied in iframe
  }

  // Fallback signal to flush the queue immediately inside the Service Worker
  try {
    swContext.worker.postMessage({ type: 'FLUSH_PDF_SYNC_QUEUE' });
    return true;
  } catch {
    return false;
  }
}

export interface ProcessPdfViaSwOptions {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  blob: Blob;
  guidelineMeta?: PdfGuidelineSyncMeta;
  preferOpfsOnly?: boolean;
  onProgress?: (percent: number) => void;
}

/**
 * Offload large PDF streaming & storage processing to the active Service Worker
 * over a dedicated MessageChannel so the main UI thread remains responsive.
 *
 * Uses an immediate ACK handshake + inactivity watchdog so the client NEVER
 * spawns a duplicate Worker in parallel while the Service Worker is actively streaming.
 *
 * Returns `'saved'` when processed by the Service Worker, or `'unavailable'` when
 * the caller should transparently fall back to the Dedicated OPFS Web Worker / IDB.
 */
export async function processPdfInServiceWorker(
  options: ProcessPdfViaSwOptions
): Promise<'saved' | 'unavailable'> {
  const swContext = await getActiveServiceWorker(1500);
  if (!swContext || typeof MessageChannel === 'undefined') {
    return 'unavailable';
  }

  const jobId = `sw-pdf-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return await new Promise<'saved' | 'unavailable'>((resolve, reject) => {
    const channel = new MessageChannel();
    let settled = false;
    let ackReceived = false;
    let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimers = () => {
      if (handshakeTimer !== null) {
        clearTimeout(handshakeTimer);
        handshakeTimer = null;
      }
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const cleanup = () => {
      clearTimers();
      channel.port1.onmessage = null;
      try {
        channel.port1.close();
      } catch {
        // ignore
      }
    };

    const resetWatchdog = () => {
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
      }
      // If SW stalls silently for 25s mid-stream, fall back cleanly instead of hanging UI
      watchdogTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve('unavailable');
      }, 25000);
    };

    // SW sends PDF_UPLOAD_ACK immediately upon receiving the message (before any disk I/O).
    // If no ACK arrives within 3.5s (e.g., restricted iframe SW), fall back seamlessly.
    handshakeTimer = setTimeout(() => {
      if (settled || ackReceived) return;
      settled = true;
      cleanup();
      resolve('unavailable');
    }, 3500);

    channel.port1.onmessage = (event: MessageEvent<SwPdfEventMessage>) => {
      const msg = event.data;
      if (!msg || msg.jobId !== jobId) return;

      if (msg.type === 'PDF_UPLOAD_ACK') {
        ackReceived = true;
        if (handshakeTimer !== null) {
          clearTimeout(handshakeTimer);
          handshakeTimer = null;
        }
        resetWatchdog();
        return;
      }

      if (msg.type === 'PDF_UPLOAD_PROGRESS') {
        ackReceived = true;
        if (handshakeTimer !== null) {
          clearTimeout(handshakeTimer);
          handshakeTimer = null;
        }
        resetWatchdog();
        if (options.onProgress) {
          options.onProgress(msg.percent);
        }
        return;
      }

      if (msg.type === 'PDF_UPLOAD_COMPLETE') {
        if (settled) return;
        settled = true;
        cleanup();
        if (options.onProgress) {
          options.onProgress(100);
        }
        resolve('saved');
        return;
      }

      if (msg.type === 'PDF_UPLOAD_ERROR') {
        if (settled) return;
        settled = true;
        cleanup();

        if (msg.code === 'INVALID_PDF_HEADER' || msg.code === 'QUOTA_EXCEEDED') {
          reject(new Error(msg.message));
          return;
        }

        // OPFS_UNAVAILABLE or generic SW error -> fall back cleanly to Dedicated OPFS Worker / IDB
        resolve('unavailable');
      }
    };

    try {
      const payload: SwProcessPdfMessage = {
        type: 'PROCESS_GUIDELINE_PDF',
        jobId,
        id: options.id,
        fileName: options.fileName,
        mimeType: options.mimeType || 'application/pdf',
        size: options.size || options.blob.size,
        updatedAt: options.updatedAt,
        blob: options.blob,
        guidelineMeta: options.guidelineMeta,
        preferOpfsOnly: options.preferOpfsOnly,
      };

      swContext.worker.postMessage(payload, [channel.port2]);
    } catch {
      if (!settled) {
        settled = true;
        cleanup();
        resolve('unavailable');
      }
    }
  });
}
