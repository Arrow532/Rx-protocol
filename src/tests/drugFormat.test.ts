import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDrugHeaderLine,
  formatDrugDosageLine,
  formatDrugPlainText,
  formatDrugHtml,
} from '../utils/drugFormat.ts';
import {
  parseLegacyBrandPrices,
  getBrandsForActiveFormulation,
} from '../components/drugs/drugHelpers.ts';
import type { Drug, DrugFormulation } from '../types.ts';

const sampleFormulation: DrugFormulation = {
  id: 'form-iv',
  type: 'Inj.',
  strength: '1g',
  dose: '1 vial',
  route: 'I/V',
  frequency: 'BD',
};

describe('Drug Formatting & Helpers', () => {
  it('formats drug header, dosage, and plain text output', () => {
    assert.equal(formatDrugHeaderLine('Ceftriaxone', sampleFormulation), 'Inj. Ceftriaxone 1g');
    assert.equal(formatDrugDosageLine(sampleFormulation), '1 vial I/V BD');
    assert.equal(
      formatDrugPlainText('Ceftriaxone', sampleFormulation),
      'Inj. Ceftriaxone 1g\n    1 vial I/V BD'
    );
  });

  it('escapes HTML special characters in formatted rich-text drug output', () => {
    const html = formatDrugHtml('Amox <Clav>', {
      id: 'f1',
      type: 'Tab.',
      strength: '625mg',
      dose: '1 tab',
      route: 'P/O',
      frequency: 'TDS & PRN',
    });

    assert.equal(
      html,
      '<p><strong>Tab. Amox &lt;Clav&gt; 625mg</strong><br/>&nbsp;&nbsp;&nbsp;&nbsp;1 tab P/O TDS &amp; PRN</p><p><br/></p>'
    );
  });

  it('parses legacy brand/price strings and filters brands per active formulation', () => {
    const legacy = parseLegacyBrandPrices('Napa — ৳1.20/tab, Ace - ৳1.00, ৳50/vial');
    assert.equal(legacy.length, 3);
    assert.equal(legacy[0].brandName, 'Napa');
    assert.equal(legacy[0].price, '৳1.20/tab');
    assert.equal(legacy[1].brandName, 'Ace');
    assert.equal(legacy[2].brandName, '');
    assert.equal(legacy[2].price, '৳50/vial');

    const drug: Drug = {
      id: 'd1',
      name: 'Paracetamol',
      therapeuticClass: 'Analgesic',
      formulations: [
        sampleFormulation,
        { id: 'form-tab', type: 'Tab.', strength: '500mg', dose: '1 tab', route: 'P/O', frequency: 'TDS' },
      ],
      brandPrices: [
        { id: 'b1', brandName: 'Rocephin', price: '$5', formulationId: 'form-iv' },
        { id: 'b2', brandName: 'Napa', price: '৳1', formulationId: 'form-tab' },
        { id: 'b3', brandName: 'Universal', price: '$2' },
      ],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    const forIv = getBrandsForActiveFormulation(drug, sampleFormulation);
    assert.deepEqual(
      forIv.map((b) => b.brandName),
      ['Rocephin', 'Universal']
    );
  });
});
