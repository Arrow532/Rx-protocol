import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProtocolPdfDocument,
  buildSafePdfFilename,
  normalizePdfText,
  parseHtmlToPdfBlocks,
} from '../utils/protocolPdf';
import { DEFAULT_SETTINGS } from '../data/defaultData';

test('Protocol PDF utilities: buildSafePdfFilename sanitizes protocol titles', () => {
  assert.equal(
    buildSafePdfFilename('Acute Coronary Syndrome: STEMI / NSTEMI'),
    'Acute-Coronary-Syndrome-STEMI-NSTEMI.pdf'
  );
  assert.equal(buildSafePdfFilename('   '), 'Clinical-Protocol.pdf');
});

test('Protocol PDF utilities: normalizePdfText normalizes unsupported Unicode symbols cleanly', () => {
  assert.equal(
    normalizePdfText('CrCl ≥ 30 mL/min → 100 µg · q12h ≤ 2 g/day'),
    'CrCl >= 30 mL/min -> 100 µg · q12h <= 2 g/day'
  );
});

test('Protocol PDF utilities: parseHtmlToPdfBlocks extracts headings, inline formatting, lists, callouts, and tables', () => {
  const html = `
    <h2>Initial Resuscitation</h2>
    <p>Administer <strong>Ceftriaxone</strong> <em>2 g IV</em> immediately.</p>
    <ul>
      <li>Check serum lactate</li>
      <li>Obtain two sets of blood cultures</li>
    </ul>
    <blockquote class="clinical-callout-box">Avoid in severe cephalosporin anaphylaxis.</blockquote>
    <table>
      <thead><tr><th>Drug</th><th>Dose</th></tr></thead>
      <tbody><tr><td>Ceftriaxone</td><td>2 g IV q24h</td></tr></tbody>
    </table>
  `;

  const blocks = parseHtmlToPdfBlocks(html);
  assert.equal(blocks[0].kind, 'heading');
  assert.equal(blocks[1].kind, 'paragraph');
  if (blocks[1].kind === 'paragraph') {
    const boldRun = blocks[1].runs.find((r) => r.bold);
    assert.equal(boldRun?.text, 'Ceftriaxone');
    const italicRun = blocks[1].runs.find((r) => r.italic);
    assert.equal(italicRun?.text, '2 g IV');
  }
  assert.equal(blocks[2].kind, 'list');
  if (blocks[2].kind === 'list') {
    assert.equal(blocks[2].ordered, false);
    assert.equal(blocks[2].items.length, 2);
  }
  assert.equal(blocks[3].kind, 'callout');
  if (blocks[3].kind === 'callout') {
    assert.equal(blocks[3].isAlert, true);
  }
  assert.equal(blocks[4].kind, 'table');
  if (blocks[4].kind === 'table') {
    assert.deepEqual(blocks[4].headers, ['Drug', 'Dose']);
    assert.deepEqual(blocks[4].rows, [['Ceftriaxone', '2 g IV q24h']]);
  }
});

test('Protocol PDF generator: buildProtocolPdfDocument generates valid PDF binary with sections, warnings, tables, and checklists', async () => {
  const { doc, filename, pageCount } = await buildProtocolPdfDocument({
    protocol: {
      id: 'p-sepsis',
      title: 'Adult Sepsis Bundle (Hour-1)',
      synonyms: ['Septic Shock'],
      keywords: ['Lactate', 'Antibiotics', 'Fluids'],
      createdAt: '2026-01-10T08:00:00.000Z',
      updatedAt: '2026-02-15T10:30:00.000Z',
      sections: [
        {
          id: 's1',
          title: 'Immediate Warning',
          type: 'warning',
          order: 0,
          content: '<p>Start broad-spectrum IV antimicrobials within <strong>1 hour</strong>.</p>',
        },
        {
          id: 's2',
          title: 'Resuscitation Steps',
          type: 'text',
          order: 1,
          content: '<ul><li>Measure serum lactate</li><li>Give 30 mL/kg crystalloid if hypotensive</li></ul>',
        },
        {
          id: 's3',
          title: 'Empiric Regimen',
          type: 'table',
          order: 2,
          content: {
            headers: ['Agent', 'Dose', 'Frequency'],
            rows: [['Piperacillin-Tazobactam', '4.5 g IV', 'q6h']],
          },
        },
        {
          id: 's4',
          title: 'Hour-1 Checklist',
          type: 'checklist',
          order: 3,
          content: '',
          checklistItems: [{ id: 'c1', text: 'Blood cultures drawn prior to antibiotics' }],
        },
      ],
    },
    department: { id: 'd1', name: 'Emergency Medicine', order: 0 },
    specialty: { id: 'sp1', name: 'Critical Care', departmentId: 'd1', order: 0 },
    settings: DEFAULT_SETTINGS,
  });

  assert.equal(filename, 'Adult-Sepsis-Bundle-(Hour-1).pdf');
  assert.ok(pageCount >= 1);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  const header = String.fromCharCode(...bytes.slice(0, 5));
  assert.equal(header, '%PDF-');
  assert.ok(bytes.byteLength > 1000);
});
