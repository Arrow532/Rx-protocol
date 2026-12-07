import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Guideline } from '../types';

type PdfJsModule = typeof import('pdfjs-dist');

let pdfJsPromise: Promise<PdfJsModule> | null = null;

export async function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
      return mod;
    });
  }
  return pdfJsPromise;
}

export const MAX_GUIDELINE_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

export function isPdfGuideline(guideline: Guideline): boolean {
  return guideline.sourceType === 'pdf' || Boolean(guideline.pdfFileId);
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
}

export function deriveTitleFromPdfFileName(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface PdfValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePdfFileMeta(file: File | null | undefined): PdfValidationResult {
  if (!file) {
    return { valid: false, error: 'Please choose a PDF file.' };
  }

  const lowerName = file.name.toLowerCase();
  const hasPdfType =
    file.type === 'application/pdf' ||
    file.type === 'application/x-pdf' ||
    lowerName.endsWith('.pdf');

  if (!hasPdfType) {
    return { valid: false, error: 'Only PDF files (.pdf) are supported.' };
  }

  if (file.size === 0) {
    return { valid: false, error: 'This PDF file appears to be empty.' };
  }

  if (file.size > MAX_GUIDELINE_PDF_BYTES) {
    return {
      valid: false,
      error: `PDF file is too large (${formatFileSize(file.size)}). Maximum supported size is 50 MB.`,
    };
  }

  return { valid: true };
}

export function createBlobRangeTransport(
  pdfjsLib: PdfJsModule,
  blob: Blob
): InstanceType<PdfJsModule['PDFDataRangeTransport']> {
  class BlobRangeTransport extends pdfjsLib.PDFDataRangeTransport {
    private aborted = false;

    constructor(targetBlob: Blob) {
      super(targetBlob.size, null);
    }

    override requestDataRange(begin: number, end: number): void {
      if (this.aborted) return;
      blob
        .slice(begin, end)
        .arrayBuffer()
        .then((buffer) => {
          if (this.aborted) return;
          this.onDataRange(begin, new Uint8Array(buffer));
        })
        .catch(() => {
          if (this.aborted) return;
          this.onDataRange(begin, null);
        });
    }

    override abort(): void {
      this.aborted = true;
      super.abort();
    }
  }

  return new BlobRangeTransport(blob);
}

import { deliverFileForAndroid } from './androidRuntime';

export async function downloadPdfBlob(
  blob: Blob,
  fileName: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const safeName = fileName.toLowerCase().endsWith('.pdf')
    ? fileName
    : `${fileName}.pdf`;
  return deliverFileForAndroid(blob, safeName, {
    title: safeName.replace(/\.pdf$/i, ''),
  });
}
