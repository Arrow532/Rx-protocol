import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSectionText,
  extractFullSectionText,
  searchProtocols,
  searchDrugs,
  searchGuidelines,
  masterSearch,
} from '../services/search.ts';
import type {
  Department,
  Specialty,
  Protocol,
  Drug,
  Guideline,
} from '../types.ts';

const departments: Department[] = [
  { id: 'dept-med', name: 'Internal Medicine', icon: 'Stethoscope', color: 'blue', order: 1 },
  { id: 'dept-em', name: 'Emergency', icon: 'Zap', color: 'rose', order: 2 },
];

const specialties: Specialty[] = [
  { id: 'spec-cardio', name: 'Cardiology', departmentId: 'dept-med', order: 1 },
  { id: 'spec-id', name: 'Infectious Disease', departmentId: 'dept-med', order: 2 },
];

const protocols: Protocol[] = [
  {
    id: 'prot-sepsis',
    title: 'Sepsis Bundle',
    departmentId: 'dept-em',
    specialtyId: 'spec-id',
    synonyms: ['Septic Shock', 'Surviving Sepsis'],
    keywords: ['lactate', 'ceftriaxone'],
    sections: [
      {
        id: 'sec-1',
        title: 'Hour-1 Bundle',
        type: 'text',
        content: '<p>Measure <strong>lactate</strong> and administer broad-spectrum antibiotics.</p>',
        order: 1,
        checklistItems: [
          { id: 'chk-1', text: 'Obtain blood cultures prior to antibiotics', note: '2 sets' },
        ],
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'prot-stemi',
    title: 'Acute STEMI Management',
    departmentId: 'dept-med',
    specialtyId: 'spec-cardio',
    synonyms: ['Myocardial Infarction'],
    keywords: ['aspirin', 'pci', 'chest pain'],
    sections: [
      {
        id: 'sec-2',
        title: 'Reperfusion Pathway',
        type: 'text',
        content: '<p>Primary PCI within 90 minutes of first medical contact.</p>',
        order: 1,
        algorithmSteps: [
          { id: 'step-1', stepNumber: 1, title: 'ECG < 10 min', action: 'Activate Cath Lab', branch: 'ST elevation' },
        ],
      },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const drugs: Drug[] = [
  {
    id: 'drug-ceftriaxone',
    name: 'Ceftriaxone',
    therapeuticClass: '3rd Gen Cephalosporin',
    formulations: [
      {
        id: 'form-1',
        type: 'Inj.',
        strength: '1g',
        dose: '1 vial',
        route: 'I/V',
        frequency: 'BD',
      },
    ],
    brandPrices: [{ id: 'bp-1', brandName: 'Rocephin', price: '$5', formulationId: 'form-1' }],
    indication: 'Bacterial meningitis and sepsis',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

const guidelines: Guideline[] = [
  {
    id: 'guide-esc',
    name: 'ESC ACS Guidelines',
    url: 'https://www.escardio.org/guidelines',
    category: 'international',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'guide-ward',
    name: 'ICU Antibiotic Stewardship SOP',
    url: 'https://hospital.local/icu-abx',
    category: 'local',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];

describe('Search Service', () => {
  it('extracts plain text from HTML, tables, checklists, and algorithm steps', () => {
    const htmlText = extractSectionText('<p>Give <strong>Aspirin</strong> 300mg</p>');
    assert.equal(htmlText, 'Give Aspirin 300mg');

    const tableText = extractSectionText({
      headers: ['Drug', 'Dose'],
      rows: [['Heparin', '5000 U']],
    });
    assert.equal(tableText, 'Drug Dose Heparin 5000 U');

    const fullText = extractFullSectionText(protocols[0].sections[0]);
    assert.match(fullText, /Measure lactate/);
    assert.match(fullText, /Obtain blood cultures/);
  });

  it('ranks exact protocol title matches highest and supports synonym, checklist, and fuzzy matching', () => {
    const exact = searchProtocols(protocols, 'Sepsis Bundle', undefined, undefined, departments, specialties);
    assert.equal(exact[0]?.protocol.id, 'prot-sepsis');
    assert.ok(exact[0].matchReasons.includes('Exact Title'));

    const checklistHit = searchProtocols(protocols, 'blood cultures', undefined, undefined, departments, specialties);
    assert.equal(checklistHit.length, 1);
    assert.equal(checklistHit[0].protocol.id, 'prot-sepsis');

    const algoHit = searchProtocols(protocols, 'Cath Lab', undefined, undefined, departments, specialties);
    assert.equal(algoHit.length, 1);
    assert.equal(algoHit[0].protocol.id, 'prot-stemi');

    const fuzzyHit = searchProtocols(protocols, 'Sepssi', undefined, undefined, departments, specialties);
    assert.equal(fuzzyHit[0]?.protocol.id, 'prot-sepsis');
  });

  it('filters protocols by department and specialty', () => {
    const filtered = searchProtocols(protocols, '', 'dept-med', 'spec-cardio', departments, specialties);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].protocol.id, 'prot-stemi');
  });

  it('searches drugs by generic name, brand name, formulation, routes without slashes, and typos', () => {
    assert.equal(searchDrugs(drugs, 'Ceftriaxone')[0]?.drug.id, 'drug-ceftriaxone');
    assert.equal(searchDrugs(drugs, 'Rocephin')[0]?.drug.id, 'drug-ceftriaxone');
    assert.equal(searchDrugs(drugs, 'ceftriaxone iv')[0]?.drug.id, 'drug-ceftriaxone');
    assert.equal(searchDrugs(drugs, 'inj 1g')[0]?.drug.id, 'drug-ceftriaxone');
    assert.equal(searchDrugs(drugs, 'Ceftraixone')[0]?.drug.id, 'drug-ceftriaxone');
  });

  it('searches guidelines and runs masterSearch across all domains', () => {
    assert.equal(searchGuidelines(guidelines, 'ESC')[0]?.guideline.id, 'guide-esc');
    const localHits = searchGuidelines(guidelines, 'local');
    assert.equal(localHits[0]?.guideline.id, 'guide-ward');
    assert.ok(localHits[0]?.matchReasons.includes('Local'));

    const master = masterSearch('Cardiology', protocols, drugs, departments, specialties, guidelines);
    assert.equal(master.specialties.length, 1);
    assert.equal(master.specialties[0].specialty.id, 'spec-cardio');
    assert.equal(master.protocols[0]?.protocol.id, 'prot-stemi');
  });
});
