import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PDF_CHUNK_BYTES,
  hasPdfMagicHeaderBytes,
  streamPdfBlobSequentially,
  toSafeOpfsBaseName,
} from '../services/pdfSyncConstants';

test('hasPdfMagicHeaderBytes detects valid %PDF- headers in ArrayBuffer and Uint8Array', () => {
  const validBytes = new TextEncoder().encode('%PDF-1.7\n%sample clinical guideline');
  assert.equal(hasPdfMagicHeaderBytes(validBytes), true);
  assert.equal(hasPdfMagicHeaderBytes(validBytes.buffer), true);

  const prefixedBytes = new TextEncoder().encode('   \r\n%PDF-2.0\ncontent');
  assert.equal(hasPdfMagicHeaderBytes(prefixedBytes), true);

  const invalidBytes = new TextEncoder().encode('<html><body>Not a PDF</body></html>');
  assert.equal(hasPdfMagicHeaderBytes(invalidBytes), false);
});

test('toSafeOpfsBaseName sanitizes unsafe path characters', () => {
  assert.equal(toSafeOpfsBaseName('pdf-gl/123:test?file'), 'pdf-gl_123_test_file');
});

test('streamPdfBlobSequentially streams multi-chunk PDF with bounded chunk sizes and monotonically increasing offsets', async () => {
  // Build a synthetic ~1.2 MB valid PDF payload
  const header = new TextEncoder().encode('%PDF-1.7\n');
  const bodySize = 1_200_000;
  const payload = new Uint8Array(header.byteLength + bodySize);
  payload.set(header, 0);
  for (let i = header.byteLength; i < payload.byteLength; i++) {
    payload[i] = i % 251;
  }

  const blob = new Blob([payload], { type: 'application/pdf' });
  const receivedOffsets: number[] = [];
  const progressValues: number[] = [];
  let maxObservedChunk = 0;
  let totalReceived = 0;

  const totalWritten = await streamPdfBlobSequentially(blob, {
    maxChunkBytes: PDF_CHUNK_BYTES,
    yieldEveryBytes: 512 * 1024,
    yieldDelayMs: 0,
    onChunk: (chunk, offset, bytesSoFar) => {
      receivedOffsets.push(offset);
      assert.equal(offset, totalReceived);
      assert.equal(bytesSoFar, totalReceived + chunk.byteLength);
      if (chunk.byteLength > maxObservedChunk) {
        maxObservedChunk = chunk.byteLength;
      }
      totalReceived += chunk.byteLength;
    },
    onProgress: (pct) => {
      progressValues.push(pct);
    },
  });

  assert.equal(totalWritten, payload.byteLength);
  assert.equal(totalReceived, payload.byteLength);
  assert.ok(maxObservedChunk <= PDF_CHUNK_BYTES);
  assert.ok(receivedOffsets.length >= 4);
  assert.ok(progressValues.length > 0);
  assert.ok(progressValues[progressValues.length - 1] <= 99);
});

test('streamPdfBlobSequentially rejects non-PDF files immediately on chunk 0 without reading the full file', async () => {
  const garbage = new Uint8Array(600_000);
  garbage.fill(65); // 'A' repeated
  const blob = new Blob([garbage], { type: 'application/pdf' });

  let chunksWritten = 0;
  await assert.rejects(
    async () => {
      await streamPdfBlobSequentially(blob, {
        maxChunkBytes: PDF_CHUNK_BYTES,
        onChunk: () => {
          chunksWritten += 1;
        },
      });
    },
    (err: any) => err?.rxCode === 'INVALID_PDF_HEADER'
  );

  assert.equal(chunksWritten, 0);
});

test('streamPdfBlobSequentially falls back cleanly when blob.stream is unavailable', async () => {
  const content = new TextEncoder().encode('%PDF-1.4\n' + 'x'.repeat(300_000));
  const realBlob = new Blob([content], { type: 'application/pdf' });
  const legacyBlob = {
    size: realBlob.size,
    type: realBlob.type,
    slice: (start?: number, end?: number) => realBlob.slice(start, end),
  } as unknown as Blob;

  let received = 0;
  const total = await streamPdfBlobSequentially(legacyBlob, {
    maxChunkBytes: PDF_CHUNK_BYTES,
    onChunk: (chunk) => {
      received += chunk.byteLength;
    },
  });

  assert.equal(total, content.byteLength);
  assert.equal(received, content.byteLength);
});
