/// <reference lib="webworker" />

import {
  OPFS_PDF_DIR_NAME,
  PDF_CHUNK_BYTES,
  toSafeOpfsBaseName,
  streamPdfBlobSequentially,
} from '../services/pdfSyncConstants';

interface SavePdfWorkerRequest {
  type: 'save';
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  updatedAt: string;
  blob: Blob;
}

type SavePdfWorkerResponse =
  | { type: 'ack' }
  | { type: 'progress'; percent: number }
  | { type: 'done' }
  | {
      type: 'error';
      code: 'INVALID_PDF_HEADER' | 'QUOTA_EXCEEDED' | 'OPFS_UNAVAILABLE' | 'WRITE_FAILED';
      message: string;
    };

async function writeSmallJson(
  dir: FileSystemDirectoryHandle,
  fileName: string,
  data: unknown
): Promise<void> {
  const handle = await dir.getFileHandle(fileName, { create: true });
  const encoded = new TextEncoder().encode(JSON.stringify(data));

  if (typeof handle.createSyncAccessHandle === 'function') {
    const syncHandle = await handle.createSyncAccessHandle();
    try {
      syncHandle.truncate(0);
      syncHandle.write(encoded, { at: 0 });
      syncHandle.flush();
    } finally {
      syncHandle.close();
    }
    return;
  }

  if (typeof handle.createWritable === 'function') {
    const writable = await handle.createWritable();
    try {
      await writable.write(encoded);
      await writable.close();
    } catch (err) {
      await writable.abort().catch(() => {});
      throw err;
    }
  }
}

self.onmessage = async (event: MessageEvent<SavePdfWorkerRequest>) => {
  const msg = event.data;
  if (!msg || msg.type !== 'save') return;

  // Immediate handshake ACK so main thread cancels startup timeout before any disk I/O
  const ackMsg: SavePdfWorkerResponse = { type: 'ack' };
  self.postMessage(ackMsg);

  const { id, fileName, mimeType, size, updatedAt, blob } = msg;

  try {
    if (
      !self.navigator?.storage ||
      typeof self.navigator.storage.getDirectory !== 'function'
    ) {
      const res: SavePdfWorkerResponse = {
        type: 'error',
        code: 'OPFS_UNAVAILABLE',
        message: 'OPFS is not available in this browser context.',
      };
      self.postMessage(res);
      return;
    }

    const root = await self.navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_PDF_DIR_NAME, { create: true });
    const baseName = toSafeOpfsBaseName(id);
    const pdfFileName = `${baseName}.pdf`;
    const metaFileName = `${baseName}.meta.json`;

    const fileHandle = await dir.getFileHandle(pdfFileName, { create: true });
    const totalSize = blob.size || size;

    if (totalSize <= 0) {
      const res: SavePdfWorkerResponse = {
        type: 'error',
        code: 'INVALID_PDF_HEADER',
        message: 'This PDF file appears to be empty.',
      };
      self.postMessage(res);
      return;
    }

    const emitProgress = (percent: number) => {
      const progressMsg: SavePdfWorkerResponse = { type: 'progress', percent };
      self.postMessage(progressMsg);
    };

    if (typeof fileHandle.createSyncAccessHandle === 'function') {
      // Fastest, lowest-RAM Android Chrome path: direct POSIX pwrite() with zero .crswap file
      const syncHandle = await fileHandle.createSyncAccessHandle();
      let wroteBytes = 0;
      try {
        syncHandle.truncate(0);
        wroteBytes = await streamPdfBlobSequentially(blob, {
          maxChunkBytes: PDF_CHUNK_BYTES,
          yieldEveryBytes: 1024 * 1024,
          yieldDelayMs: 0,
          onChunk: (chunk, offset) => {
            syncHandle.write(chunk, { at: offset });
          },
          onProgress: emitProgress,
        });
        syncHandle.flush();
      } catch (err) {
        try {
          syncHandle.truncate(0);
        } catch {
          // ignore
        }
        throw err;
      } finally {
        syncHandle.close();
      }

      if (wroteBytes <= 0) {
        await dir.removeEntry(pdfFileName).catch(() => {});
        throw Object.assign(new Error('This PDF file appears to be empty.'), {
          rxCode: 'INVALID_PDF_HEADER',
        });
      }
    } else if (typeof fileHandle.createWritable === 'function') {
      const writable = await fileHandle.createWritable();
      try {
        await streamPdfBlobSequentially(blob, {
          maxChunkBytes: PDF_CHUNK_BYTES,
          yieldEveryBytes: 1024 * 1024,
          yieldDelayMs: 0,
          onChunk: async (chunk) => {
            await writable.write(chunk as Uint8Array<ArrayBuffer>);
          },
          onProgress: emitProgress,
        });
        await writable.close();
      } catch (writeErr) {
        await writable.abort().catch(() => {});
        await dir.removeEntry(pdfFileName).catch(() => {});
        throw writeErr;
      }
    } else {
      const res: SavePdfWorkerResponse = {
        type: 'error',
        code: 'OPFS_UNAVAILABLE',
        message: 'OPFS write handle is not supported.',
      };
      self.postMessage(res);
      return;
    }

    await writeSmallJson(dir, metaFileName, {
      id,
      fileName,
      mimeType: mimeType || 'application/pdf',
      size: totalSize,
      updatedAt,
    });

    const doneMsg: SavePdfWorkerResponse = { type: 'done' };
    self.postMessage(doneMsg);
  } catch (err: any) {
    // Clean up any partial file if header validation or quota failed
    try {
      const root = await self.navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(OPFS_PDF_DIR_NAME, { create: false });
      const baseName = toSafeOpfsBaseName(id);
      if (err?.rxCode === 'INVALID_PDF_HEADER') {
        await dir.removeEntry(`${baseName}.pdf`).catch(() => {});
      }
    } catch {
      // ignore cleanup error
    }

    if (err?.rxCode === 'INVALID_PDF_HEADER') {
      const res: SavePdfWorkerResponse = {
        type: 'error',
        code: 'INVALID_PDF_HEADER',
        message:
          err?.message || 'The selected file does not appear to be a valid PDF document.',
      };
      self.postMessage(res);
      return;
    }

    const errName = err?.name || '';
    const errMsg = err?.message || 'Failed to save PDF to device storage.';
    const isQuota =
      errName === 'QuotaExceededError' ||
      /quota/i.test(errMsg) ||
      /space/i.test(errMsg);

    const res: SavePdfWorkerResponse = {
      type: 'error',
      code: isQuota ? 'QUOTA_EXCEEDED' : 'WRITE_FAILED',
      message: isQuota
        ? 'Not enough free device storage to save this PDF offline.'
        : errMsg,
    };
    self.postMessage(res);
  }
};
