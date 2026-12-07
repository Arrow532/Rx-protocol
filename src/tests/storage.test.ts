import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length() {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const memStorage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: memStorage,
  configurable: true,
  writable: true,
});

const {
  inspectBackupData,
  validateAndImportData,
  exportAllData,
  loadProtocols,
  loadDrugs,
  loadSpecialties,
  recordRecentSearch,
  removeRecentSearch,
  clearRecentSearches,
  loadRecentSearches,
} = await import('../services/storage.ts');

describe('Storage, Backup Inspection & Import/Export', () => {
  beforeEach(() => {
    memStorage.clear();
  });

  it('rejects empty, malformed, array, and unrecognized JSON backups', () => {
    assert.equal(inspectBackupData('').isValid, false);
    assert.equal(inspectBackupData('{broken').isValid, false);
    assert.equal(inspectBackupData('[]').isValid, false);
    assert.equal(inspectBackupData('{"foo":"bar"}').isValid, false);
  });

  it('inspects valid v2 backups and legacy categories backups accurately', () => {
    const payload = JSON.stringify({
      version: 2,
      exportDate: '2026-05-01T10:00:00.000Z',
      departments: [{ id: 'd1', name: 'Medicine', icon: 'Heart', color: 'blue', order: 1 }],
      categories: [{ id: 's1', name: 'Cardiology', departmentId: 'd1', order: 1 }],
      protocols: [{ id: 'p1', title: 'Heart Failure', sections: [] }],
      drugs: [{ id: 'dr1', name: 'Furosemide', formulations: [] }],
      guidelines: [{ id: 'g1', name: 'ESC HF', url: 'https://escardio.org', category: 'international' }],
      favorites: ['p1'],
    });

    const inspection = inspectBackupData(payload);
    assert.equal(inspection.isValid, true);
    assert.equal(inspection.protocolsCount, 1);
    assert.equal(inspection.drugsCount, 1);
    assert.equal(inspection.guidelinesCount, 1);
    assert.equal(inspection.departmentsCount, 1);
    assert.equal(inspection.specialtiesCount, 1);
    assert.equal(inspection.favoritesCount, 1);
    assert.deepEqual(inspection.protocolTitles, ['Heart Failure']);
  });

  it('sanitizes HTML during import, migrates legacy categories, and supports replace vs merge modes', () => {
    const firstBackup = JSON.stringify({
      version: 2,
      departments: [{ id: 'd1', name: 'Medicine' }],
      categories: [{ id: 'c1', name: 'Cardiology', departmentId: 'd1' }],
      protocols: [
        {
          id: 'p1',
          title: 'Acute HF',
          departmentId: 'd1',
          categoryId: 'c1',
          sections: [
            {
              id: 'sec1',
              title: 'Plan',
              type: 'text',
              content: '<p>Furosemide 40mg IV</p><script>alert(1)</script>',
            },
          ],
        },
      ],
      drugs: [{ id: 'dr1', name: 'Furosemide', formulations: [] }],
      guidelines: [],
    });

    const replaceResult = validateAndImportData(firstBackup, 'replace');
    assert.equal(replaceResult.success, true);
    assert.equal(replaceResult.importedProtocolsCount, 1);
    assert.equal(loadSpecialties()[0]?.id, 'c1');

    const importedProt = loadProtocols()[0];
    assert.equal(importedProt.specialtyId, 'c1');
    const html = String(importedProt.sections[0].content);
    assert.ok(html.includes('Furosemide 40mg IV'));
    assert.equal(html.includes('<script>'), false);

    // Merge mode adds new IDs without duplicating existing IDs
    const secondBackup = JSON.stringify({
      version: 2,
      protocols: [
        { id: 'p1', title: 'Duplicate Should Skip', sections: [] },
        { id: 'p2', title: 'DKA Protocol', sections: [] },
      ],
      drugs: [{ id: 'dr2', name: 'Regular Insulin', formulations: [] }],
    });

    const mergeResult = validateAndImportData(secondBackup, 'merge');
    assert.equal(mergeResult.success, true);
    assert.equal(loadProtocols().length, 2);
    assert.equal(loadProtocols().find((p) => p.id === 'p1')?.title, 'Acute HF');
    assert.equal(loadDrugs().length, 2);

    const exported = exportAllData();
    assert.equal(exported.version, 2);
    assert.equal(exported.protocols.length, 2);
    assert.equal(exported.drugs?.length, 2);
  });

  it('tracks, deduplicates, caps, removes, and clears recent searches', () => {
    assert.deepEqual(recordRecentSearch('a'), []); // shorter than 2 chars ignored

    recordRecentSearch('Sepsis');
    recordRecentSearch('STEMI');
    recordRecentSearch('sepsis'); // case-insensitive dedupe moves to front
    assert.deepEqual(loadRecentSearches(), ['sepsis', 'STEMI']);

    removeRecentSearch('STEMI');
    assert.deepEqual(loadRecentSearches(), ['sepsis']);

    clearRecentSearches();
    assert.deepEqual(loadRecentSearches(), []);
  });
});
