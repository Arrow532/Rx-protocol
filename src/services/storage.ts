import {
  AppSettings,
  Department,
  Specialty,
  Protocol,
  ProtocolSnippet,
  Drug,
  Guideline,
  SectionType,
  AppDataExport,
} from '../types';
import {
  DEFAULT_SETTINGS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_SPECIALTIES,
  DEFAULT_PROTOCOLS,
} from '../data/defaultData';
import { sanitizeRichText } from '../utils/sanitize';
import { deliverFileForAndroid, isAndroidAppRuntime } from '../utils/androidRuntime';
import {
  requestPersistentStorage,
  idbSaveProtocols,
  idbGetProtocols,
  idbSaveDrugs,
  idbGetDrugs,
  idbSaveGuidelines,
  idbGetGuidelines,
  idbSaveSnippets,
  idbGetSnippets,
  idbSaveDepartments,
  idbGetDepartments,
  idbSaveSpecialties,
  idbGetSpecialties,
  idbSaveSettings,
  idbCreateAutoSnapshot,
  idbGetSnapshots,
  idbGetSnapshotById,
  BackupSnapshotItem,
  getStorageHealth,
  StorageHealth,
} from './indexedDb';
import { clearAllGuidelinePdfsOffline } from './pdfStorage';

export type { BackupSnapshotItem, StorageHealth };

const STORAGE_KEYS = {
  SETTINGS: 'rx_protocol_settings',
  DEPARTMENTS: 'rx_protocol_departments',
  SPECIALTIES: 'rx_protocol_specialties',
  CATEGORIES_LEGACY: 'rx_protocol_categories',
  PROTOCOLS: 'rx_protocol_protocols',
  PERMANENT_BACKUP: 'rx_protocol_permanent_backup_v1',
  DRUGS: 'rx_protocol_drugs',
  PERMANENT_DRUGS_BACKUP: 'rx_protocol_permanent_drugs_backup_v1',
  GUIDELINES: 'rx_protocol_guidelines',
  PERMANENT_GUIDELINES_BACKUP: 'rx_protocol_permanent_guidelines_backup_v1',
  SNIPPETS: 'rx_protocol_snippets',
  PERMANENT_SNIPPETS_BACKUP: 'rx_protocol_permanent_snippets_backup_v1',
  FAVORITES: 'rx_protocol_favorites',
  RECENTLY_VIEWED: 'rx_protocol_recent',
  RECENT_SEARCHES: 'rx_protocol_recent_searches',
  INIT_FLAG: 'rx_protocol_clean_initialized_v2',
  DRAFT: 'rx_protocol_editor_draft_v2',
  LAST_MANUAL_BACKUP_AT: 'rx_protocol_last_manual_backup_at',
};

// Safe JSON parser
function safeGetItem<T>(key: string, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    if (!item) return defaultValue;
    return JSON.parse(item) as T;
  } catch (err) {
    console.warn(`Error reading ${key} from localStorage:`, err);
    return defaultValue;
  }
}

function safeSetItem<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error saving ${key} to localStorage:`, err);
  }
}

/**
 * Non-destructive initialization.
 * NEVER wipes existing protocols during app or phone version updates.
 * Synchronizes between IndexedDB and localStorage so Android APK updates never lose data.
 */
export async function initializeStorage(): Promise<void> {
  // 1. Request permanent OS storage for Android WebView
  await requestPersistentStorage();

  // 2. Dual-Layer Synchronization (IndexedDB <-> localStorage)
  try {
    const idbProtocols = await idbGetProtocols();
    const localProtocols = safeGetItem<Protocol[]>(STORAGE_KEYS.PROTOCOLS, []);

    if (idbProtocols.length > 0 && localProtocols.length === 0) {
      // LocalStorage was wiped by an APK update or cache clear.
      // Restore from permanent IndexedDB immediately:
      console.info(`[Rx Protocol] Restoring ${idbProtocols.length} protocols from permanent IndexedDB`);
      safeSetItem(STORAGE_KEYS.PROTOCOLS, idbProtocols);
      safeSetItem(STORAGE_KEYS.PERMANENT_BACKUP, idbProtocols);
    } else if (localProtocols.length > 0 && idbProtocols.length === 0) {
      // Persist existing local protocols into IndexedDB
      await idbSaveProtocols(localProtocols);
      safeSetItem(STORAGE_KEYS.PERMANENT_BACKUP, localProtocols);
    }

    // Synchronize Departments
    const idbDepts = await idbGetDepartments();
    const localDepts = safeGetItem<Department[]>(STORAGE_KEYS.DEPARTMENTS, []);
    if (idbDepts.length > 0 && localDepts.length === 0) {
      safeSetItem(STORAGE_KEYS.DEPARTMENTS, idbDepts);
    } else if (localDepts.length > 0 && idbDepts.length === 0) {
      await idbSaveDepartments(localDepts);
    }

    // Synchronize Specialties
    const idbSpecs = await idbGetSpecialties();
    const localSpecs = safeGetItem<Specialty[]>(STORAGE_KEYS.SPECIALTIES, []);
    if (idbSpecs.length > 0 && localSpecs.length === 0) {
      safeSetItem(STORAGE_KEYS.SPECIALTIES, idbSpecs);
    } else if (localSpecs.length > 0 && idbSpecs.length === 0) {
      await idbSaveSpecialties(localSpecs);
    }

    // Synchronize Drugs
    const idbDrugs = await idbGetDrugs();
    const localDrugs = safeGetItem<Drug[]>(STORAGE_KEYS.DRUGS, []);
    if (idbDrugs.length > 0 && localDrugs.length === 0) {
      safeSetItem(STORAGE_KEYS.DRUGS, idbDrugs);
      safeSetItem(STORAGE_KEYS.PERMANENT_DRUGS_BACKUP, idbDrugs);
    } else if (localDrugs.length > 0 && idbDrugs.length === 0) {
      await idbSaveDrugs(localDrugs);
      safeSetItem(STORAGE_KEYS.PERMANENT_DRUGS_BACKUP, localDrugs);
    }

    // Synchronize Guidelines
    const idbGuidelines = await idbGetGuidelines();
    const localGuidelines = safeGetItem<Guideline[]>(STORAGE_KEYS.GUIDELINES, []);
    if (idbGuidelines.length > 0 && localGuidelines.length === 0) {
      safeSetItem(STORAGE_KEYS.GUIDELINES, idbGuidelines);
      safeSetItem(STORAGE_KEYS.PERMANENT_GUIDELINES_BACKUP, idbGuidelines);
    } else if (localGuidelines.length > 0 && idbGuidelines.length === 0) {
      await idbSaveGuidelines(localGuidelines);
      safeSetItem(STORAGE_KEYS.PERMANENT_GUIDELINES_BACKUP, localGuidelines);
    }

    // Synchronize Snippets
    const idbSnippets = await idbGetSnippets();
    const localSnippets = safeGetItem<ProtocolSnippet[]>(STORAGE_KEYS.SNIPPETS, []);
    if (idbSnippets.length > 0 && localSnippets.length === 0) {
      safeSetItem(STORAGE_KEYS.SNIPPETS, idbSnippets);
      safeSetItem(STORAGE_KEYS.PERMANENT_SNIPPETS_BACKUP, idbSnippets);
    } else if (localSnippets.length > 0 && idbSnippets.length === 0) {
      await idbSaveSnippets(localSnippets);
      safeSetItem(STORAGE_KEYS.PERMANENT_SNIPPETS_BACKUP, localSnippets);
    }
  } catch (err) {
    console.warn('Storage sync warning:', err);
  }

  // 3. Fallback recovery check from permanent secondary backup keys
  try {
    const currentProtocols = safeGetItem<Protocol[]>(STORAGE_KEYS.PROTOCOLS, []);
    if (currentProtocols.length === 0) {
      const backupProtocols = safeGetItem<Protocol[]>(STORAGE_KEYS.PERMANENT_BACKUP, []);
      if (backupProtocols.length > 0) {
        console.info(`[Rx Protocol] Restored ${backupProtocols.length} protocols from secondary emergency backup`);
        safeSetItem(STORAGE_KEYS.PROTOCOLS, backupProtocols);
        await idbSaveProtocols(backupProtocols);
      }
    }

    const currentDrugs = safeGetItem<Drug[]>(STORAGE_KEYS.DRUGS, []);
    if (currentDrugs.length === 0) {
      const backupDrugs = safeGetItem<Drug[]>(STORAGE_KEYS.PERMANENT_DRUGS_BACKUP, []);
      if (backupDrugs.length > 0) {
        safeSetItem(STORAGE_KEYS.DRUGS, backupDrugs);
        await idbSaveDrugs(backupDrugs);
      }
    }

    const currentGuidelines = safeGetItem<Guideline[]>(STORAGE_KEYS.GUIDELINES, []);
    if (currentGuidelines.length === 0) {
      const backupGuidelines = safeGetItem<Guideline[]>(STORAGE_KEYS.PERMANENT_GUIDELINES_BACKUP, []);
      if (backupGuidelines.length > 0) {
        safeSetItem(STORAGE_KEYS.GUIDELINES, backupGuidelines);
        await idbSaveGuidelines(backupGuidelines);
      }
    }

    const currentSnippets = safeGetItem<ProtocolSnippet[]>(STORAGE_KEYS.SNIPPETS, []);
    if (currentSnippets.length === 0) {
      const backupSnippets = safeGetItem<ProtocolSnippet[]>(STORAGE_KEYS.PERMANENT_SNIPPETS_BACKUP, []);
      if (backupSnippets.length > 0) {
        safeSetItem(STORAGE_KEYS.SNIPPETS, backupSnippets);
        await idbSaveSnippets(backupSnippets);
      }
    }
  } catch (err) {
    console.warn('Emergency backup check warning:', err);
  }

  // 4. Safe migration of existing specialties/categories and protocol categoryId -> specialtyId
  migrateSpecialtiesStorage();

  // 5. Ensure initial settings exist without wiping any data
  if (!localStorage.getItem(STORAGE_KEYS.SETTINGS)) {
    safeSetItem(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  }

  localStorage.setItem(STORAGE_KEYS.INIT_FLAG, 'true');
}

function migrateSpecialtiesStorage(): void {
  try {
    // If specialties is not yet populated but legacy categories exists, migrate
    const currentSpecialties = localStorage.getItem(STORAGE_KEYS.SPECIALTIES);
    if (!currentSpecialties) {
      const legacyCategories = localStorage.getItem(STORAGE_KEYS.CATEGORIES_LEGACY);
      if (legacyCategories) {
        localStorage.setItem(STORAGE_KEYS.SPECIALTIES, legacyCategories);
      }
    }

    // Migrate protocols categoryId -> specialtyId
    const protocols = safeGetItem<any[]>(STORAGE_KEYS.PROTOCOLS, []);
    let protocolsChanged = false;
    const migratedProtocols = protocols.map((p) => {
      if (p.categoryId && !p.specialtyId) {
        protocolsChanged = true;
        return {
          ...p,
          specialtyId: p.categoryId,
          categoryId: p.categoryId,
        };
      }
      if (p.specialtyId && !p.categoryId) {
        return {
          ...p,
          categoryId: p.specialtyId,
        };
      }
      return p;
    });

    if (protocolsChanged) {
      safeSetItem(STORAGE_KEYS.PROTOCOLS, migratedProtocols);
    }
  } catch (err) {
    console.warn('Specialties migration warning:', err);
  }
}

// Settings
export function loadSettings(): AppSettings {
  return safeGetItem<AppSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(settings: AppSettings): void {
  safeSetItem(STORAGE_KEYS.SETTINGS, settings);
  idbSaveSettings(settings).catch((e) => console.warn('IDB save settings warning:', e));
}

// Departments
export function loadDepartments(): Department[] {
  return safeGetItem<Department[]>(STORAGE_KEYS.DEPARTMENTS, DEFAULT_DEPARTMENTS);
}

export function saveDepartments(departments: Department[]): void {
  safeSetItem(STORAGE_KEYS.DEPARTMENTS, departments);
  idbSaveDepartments(departments).catch((e) => console.warn('IDB save departments warning:', e));
}

// Specialties (with Category backward compatibility)
export function loadSpecialties(): Specialty[] {
  const loaded = safeGetItem<Specialty[]>(
    STORAGE_KEYS.SPECIALTIES,
    safeGetItem<Specialty[]>(STORAGE_KEYS.CATEGORIES_LEGACY, DEFAULT_SPECIALTIES)
  );
  return loaded;
}

export function saveSpecialties(specialties: Specialty[]): void {
  safeSetItem(STORAGE_KEYS.SPECIALTIES, specialties);
  safeSetItem(STORAGE_KEYS.CATEGORIES_LEGACY, specialties); // keep in sync
  idbSaveSpecialties(specialties).catch((e) => console.warn('IDB save specialties warning:', e));
}

// Protocols
export function loadProtocols(): Protocol[] {
  const protocols = safeGetItem<any[]>(STORAGE_KEYS.PROTOCOLS, DEFAULT_PROTOCOLS);
  // Ensure specialtyId and categoryId are mapped
  return protocols.map((p) => {
    const sId = p.specialtyId || p.categoryId || undefined;
    return {
      ...p,
      specialtyId: sId,
      categoryId: sId,
    };
  });
}

export function saveProtocols(protocols: Protocol[]): void {
  const normalized = protocols.map((p) => ({
    ...p,
    specialtyId: p.specialtyId || p.categoryId || undefined,
    categoryId: p.specialtyId || p.categoryId || undefined,
  }));

  // 1. Save to primary localStorage
  safeSetItem(STORAGE_KEYS.PROTOCOLS, normalized);

  // 2. Save to secondary permanent backup key in localStorage
  safeSetItem(STORAGE_KEYS.PERMANENT_BACKUP, normalized);

  // 3. Save to permanent IndexedDB
  idbSaveProtocols(normalized).catch((err) => console.warn('IDB save protocols error:', err));

  // 4. Create an automatic rolling snapshot backup in IndexedDB
  if (normalized.length > 0 || loadDrugs().length > 0) {
    idbCreateAutoSnapshot(exportAllData()).catch((err) => console.warn('IDB snapshot error:', err));
  }
}

// Drugs Formulary
export function loadDrugs(): Drug[] {
  const drugs = safeGetItem<Drug[]>(STORAGE_KEYS.DRUGS, []);
  return Array.isArray(drugs) ? drugs : [];
}

export function saveDrugs(drugs: Drug[]): void {
  safeSetItem(STORAGE_KEYS.DRUGS, drugs);
  safeSetItem(STORAGE_KEYS.PERMANENT_DRUGS_BACKUP, drugs);
  idbSaveDrugs(drugs).catch((err) => console.warn('IDB save drugs error:', err));

  if (drugs.length > 0 || loadProtocols().length > 0) {
    idbCreateAutoSnapshot(exportAllData()).catch((err) => console.warn('IDB snapshot error:', err));
  }
}

// Clinical Guidelines
export function loadGuidelines(): Guideline[] {
  const guidelines = safeGetItem<Guideline[]>(STORAGE_KEYS.GUIDELINES, []);
  return Array.isArray(guidelines) ? guidelines : [];
}

export function saveGuidelines(guidelines: Guideline[]): void {
  safeSetItem(STORAGE_KEYS.GUIDELINES, guidelines);
  safeSetItem(STORAGE_KEYS.PERMANENT_GUIDELINES_BACKUP, guidelines);
  idbSaveGuidelines(guidelines).catch((err) => console.warn('IDB save guidelines error:', err));

  if (guidelines.length > 0 || loadProtocols().length > 0 || loadDrugs().length > 0) {
    idbCreateAutoSnapshot(exportAllData()).catch((err) => console.warn('IDB snapshot error:', err));
  }
}

// Reusable Protocol Snippets
export function loadSnippets(): ProtocolSnippet[] {
  const snippets = safeGetItem<ProtocolSnippet[]>(STORAGE_KEYS.SNIPPETS, []);
  return Array.isArray(snippets) ? snippets : [];
}

export function saveSnippets(snippets: ProtocolSnippet[]): void {
  const normalized = snippets.map((s) => ({
    ...s,
    html: sanitizeRichText(s.html || ''),
  }));
  safeSetItem(STORAGE_KEYS.SNIPPETS, normalized);
  safeSetItem(STORAGE_KEYS.PERMANENT_SNIPPETS_BACKUP, normalized);
  idbSaveSnippets(normalized).catch((err) => console.warn('IDB save snippets error:', err));
}

// Favorites
export function loadFavorites(): string[] {
  return safeGetItem<string[]>(STORAGE_KEYS.FAVORITES, []);
}

export function toggleFavorite(protocolId: string): string[] {
  const current = loadFavorites();
  let updated: string[];
  if (current.includes(protocolId)) {
    updated = current.filter((id) => id !== protocolId);
  } else {
    updated = [...current, protocolId];
  }
  safeSetItem(STORAGE_KEYS.FAVORITES, updated);
  return updated;
}

// Recently Viewed (kept internal for backup export/import compatibility)
function loadRecentlyViewed(): string[] {
  return safeGetItem<string[]>(STORAGE_KEYS.RECENTLY_VIEWED, []);
}

// Full Export
export function exportAllData(): AppDataExport {
  const specialties = loadSpecialties();
  return {
    version: 2,
    exportDate: new Date().toISOString(),
    settings: loadSettings(),
    departments: loadDepartments(),
    specialties: specialties,
    categories: specialties,
    protocols: loadProtocols(),
    drugs: loadDrugs(),
    guidelines: loadGuidelines(),
    snippets: loadSnippets(),
    favorites: loadFavorites(),
    recentlyViewed: loadRecentlyViewed(),
  };
}

export function exportAllDataJson(): string {
  return JSON.stringify(exportAllData(), null, 2);
}

export interface BackupExportResult {
  success: boolean;
  method: 'download' | 'share' | 'cancelled' | 'error';
  filename: string;
  protocolsCount: number;
  drugsCount: number;
  guidelinesCount: number;
  sizeBytes: number;
  errorMessage?: string;
}

export function getBackupFilename(date: Date = new Date()): string {
  const dateStr = date.toISOString().split('T')[0];
  return `rx-protocol-backup-${dateStr}.json`;
}

export function canUseNativeFileShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

function isIosStandalonePwa(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIOS && isStandalone;
}

function triggerAnchorFileDownload(jsonString: string, filename: string): void {
  const blob = new Blob([jsonString], { type: 'application/json' });
  let url = '';
  let isObjectUrl = false;

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    url = URL.createObjectURL(blob);
    isObjectUrl = true;
  } else {
    url = `data:application/json;charset=utf-8,${encodeURIComponent(jsonString)}`;
  }

  const downloadAnchor = document.createElement('a');
  downloadAnchor.href = url;
  downloadAnchor.download = filename;
  downloadAnchor.rel = 'noopener';
  downloadAnchor.style.position = 'fixed';
  downloadAnchor.style.left = '-9999px';
  downloadAnchor.style.top = '-9999px';
  downloadAnchor.style.opacity = '0';
  downloadAnchor.style.pointerEvents = 'none';
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();

  // Keep ObjectURL alive for 60s so mobile PWA / Android Download Manager finishes reading the blob
  window.setTimeout(() => {
    try {
      if (document.body.contains(downloadAnchor)) {
        document.body.removeChild(downloadAnchor);
      }
      if (isObjectUrl) {
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      console.warn('Backup download cleanup notice:', e);
    }
  }, 60_000);
}

async function tryNativeShareBackup(
  jsonString: string,
  filename: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const shareTitle = 'Rx Protocol Backup';
  const shareCandidates: Array<{ file: File; name: string }> = [];

  if (typeof File !== 'undefined') {
    shareCandidates.push({
      file: new File([jsonString], filename, { type: 'application/json' }),
      name: filename,
    });
    // Chromium on Android blocks `.json` in Web Share Level 2 file allowlist, but allows `.txt` (which our importer reads seamlessly)
    const txtFilename = filename.replace(/\.json$/i, '.txt');
    shareCandidates.push({
      file: new File([jsonString], txtFilename, { type: 'text/plain' }),
      name: txtFilename,
    });
  }

  for (const candidate of shareCandidates) {
    try {
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [candidate.file] })
      ) {
        await navigator.share({
          title: shareTitle,
          files: [candidate.file],
        });
        return 'shared';
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Try next candidate
    }
  }

  // Fallback to sharing raw text via system sheet if file sharing is unsupported
  try {
    await navigator.share({
      title: shareTitle,
      text: jsonString,
    });
    return 'shared';
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

export async function shareBackupFile(): Promise<BackupExportResult> {
  const filename = getBackupFilename();
  try {
    const data = exportAllData();
    const jsonString = JSON.stringify(data, null, 2);
    const sizeBytes = new Blob([jsonString]).size;
    const baseMeta = {
      filename,
      protocolsCount: data.protocols.length,
      drugsCount: data.drugs?.length || 0,
      guidelinesCount: data.guidelines?.length || 0,
      sizeBytes,
    };

    const shareOutcome = await tryNativeShareBackup(jsonString, filename);
    if (shareOutcome === 'shared') {
      recordManualBackupTimestamp();
      return { success: true, method: 'share', ...baseMeta };
    }
    if (shareOutcome === 'cancelled') {
      return { success: true, method: 'cancelled', ...baseMeta };
    }

    // If native share isn't available, fall back to standard download
    triggerAnchorFileDownload(jsonString, filename);
    recordManualBackupTimestamp();
    return { success: true, method: 'download', ...baseMeta };
  } catch (err: unknown) {
    return {
      success: false,
      method: 'error',
      filename,
      protocolsCount: 0,
      drugsCount: 0,
      guidelinesCount: 0,
      sizeBytes: 0,
      errorMessage:
        err instanceof Error ? err.message : 'Could not share backup file.',
    };
  }
}

export async function downloadBackupFile(): Promise<BackupExportResult> {
  const filename = getBackupFilename();
  try {
    const data = exportAllData();
    const jsonString = JSON.stringify(data, null, 2);
    const sizeBytes = new Blob([jsonString]).size;
    const baseMeta = {
      filename,
      protocolsCount: data.protocols.length,
      drugsCount: data.drugs?.length || 0,
      guidelinesCount: data.guidelines?.length || 0,
      sizeBytes,
    };

    // On Android WebView/APK or iOS Standalone PWA, `<a download>` on blob URLs often fails — use native bridge / Share Sheet
    if (isAndroidAppRuntime() || (isIosStandalonePwa() && canUseNativeFileShare())) {
      const delivery = await deliverFileForAndroid(
        new Blob([jsonString], { type: 'application/json' }),
        filename,
        {
          title: 'Rx Protocol Backup',
          preferShare: true,
          fallbackText: jsonString,
        }
      );
      if (delivery === 'shared') {
        recordManualBackupTimestamp();
        return { success: true, method: 'share', ...baseMeta };
      }
      if (delivery === 'cancelled') {
        return { success: true, method: 'cancelled', ...baseMeta };
      }
      recordManualBackupTimestamp();
      return { success: true, method: 'download', ...baseMeta };
    }

    // Standard download fallback
    triggerAnchorFileDownload(jsonString, filename);
    recordManualBackupTimestamp();
    return { success: true, method: 'download', ...baseMeta };
  } catch (err: unknown) {
    return {
      success: false,
      method: 'error',
      filename,
      protocolsCount: 0,
      drugsCount: 0,
      guidelinesCount: 0,
      sizeBytes: 0,
      errorMessage:
        err instanceof Error ? err.message : 'Could not export backup file.',
    };
  }
}

// Backup Inspection Interface
export interface BackupInspection {
  isValid: boolean;
  errorMessage?: string;
  protocolsCount: number;
  drugsCount?: number;
  guidelinesCount?: number;
  departmentsCount: number;
  specialtiesCount: number;
  favoritesCount: number;
  hasSettings: boolean;
  exportDate?: string;
  version?: number;
  protocolTitles?: string[];
}

export function inspectBackupData(jsonContent: string): BackupInspection {
  try {
    if (!jsonContent || typeof jsonContent !== 'string' || !jsonContent.trim()) {
      return {
        isValid: false,
        errorMessage: 'The selected file is completely empty. Please select a valid JSON backup file.',
        protocolsCount: 0,
        departmentsCount: 0,
        specialtiesCount: 0,
        favoritesCount: 0,
        hasSettings: false,
      };
    }

    let data: any;
    try {
      data = JSON.parse(jsonContent);
    } catch (parseErr: any) {
      return {
        isValid: false,
        errorMessage: `Malformed JSON: ${parseErr?.message || 'Syntax error'}. Please verify the file contents.`,
        protocolsCount: 0,
        departmentsCount: 0,
        specialtiesCount: 0,
        favoritesCount: 0,
        hasSettings: false,
      };
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return {
        isValid: false,
        errorMessage: 'Invalid format: Root of JSON backup must be an object containing protocols or departments.',
        protocolsCount: 0,
        departmentsCount: 0,
        specialtiesCount: 0,
        favoritesCount: 0,
        hasSettings: false,
      };
    }

    // Seamlessly support Single-Protocol Share bundles (rx-protocol-single)
    if (data.format === 'rx-protocol-single' && data.protocol && typeof data.protocol === 'object') {
      data = {
        version: 2,
        exportDate: data.exportedAt,
        protocols: [data.protocol],
        departments: data.department ? [data.department] : [],
        specialties: data.specialty ? [data.specialty] : [],
      };
    }

    const hasProtocols = Array.isArray(data.protocols);
    const hasDrugs = Array.isArray(data.drugs);
    const hasGuidelines = Array.isArray(data.guidelines);
    const hasSnippets = Array.isArray(data.snippets);
    const hasDepartments = Array.isArray(data.departments);
    const hasSpecialties = Array.isArray(data.specialties) || Array.isArray(data.categories);
    const hasSettings = Boolean(data.settings && typeof data.settings === 'object');

    // Must have at least one recognized Rx Protocol entity
    if (!hasProtocols && !hasDrugs && !hasGuidelines && !hasSnippets && !hasDepartments && !hasSpecialties && !hasSettings) {
      return {
        isValid: false,
        errorMessage: 'Unrecognized schema: No protocols, drugs, guidelines, departments, specialties, or settings found in this JSON file.',
        protocolsCount: 0,
        drugsCount: 0,
        guidelinesCount: 0,
        departmentsCount: 0,
        specialtiesCount: 0,
        favoritesCount: 0,
        hasSettings: false,
      };
    }

    const rawProtocols = hasProtocols ? data.protocols : [];
    const validProtocols = rawProtocols.filter(
      (p: any) => p && typeof p === 'object' && typeof p.title === 'string'
    );
    const protocolsCount = validProtocols.length;
    const protocolTitles = validProtocols.slice(0, 15).map((p: any) => String(p.title || 'Untitled'));

    const rawDrugs = hasDrugs ? data.drugs : [];
    const drugsCount = rawDrugs.filter((d: any) => d && typeof d === 'object' && typeof d.name === 'string').length;

    const rawGuidelines = hasGuidelines ? data.guidelines : [];
    const guidelinesCount = rawGuidelines.filter(
      (g: any) =>
        g &&
        typeof g === 'object' &&
        typeof g.name === 'string' &&
        (typeof g.url === 'string' || g.sourceType === 'pdf' || typeof g.pdfFileId === 'string')
    ).length;

    const departmentsCount = hasDepartments ? data.departments.length : 0;
    const rawSpecs = Array.isArray(data.specialties)
      ? data.specialties
      : Array.isArray(data.categories)
      ? data.categories
      : [];
    const specialtiesCount = rawSpecs.length;
    const favoritesCount = Array.isArray(data.favorites) ? data.favorites.length : 0;

    return {
      isValid: true,
      protocolsCount,
      drugsCount,
      guidelinesCount,
      departmentsCount,
      specialtiesCount,
      favoritesCount,
      hasSettings,
      exportDate: typeof data.exportDate === 'string' ? data.exportDate : undefined,
      version: typeof data.version === 'number' ? data.version : 1,
      protocolTitles,
    };
  } catch (err: any) {
    return {
      isValid: false,
      errorMessage: `Failed to inspect backup: ${err?.message || 'Unknown error'}`,
      protocolsCount: 0,
      drugsCount: 0,
      guidelinesCount: 0,
      departmentsCount: 0,
      specialtiesCount: 0,
      favoritesCount: 0,
      hasSettings: false,
    };
  }
}

// Import Validation & Processing
export interface ImportResult {
  success: boolean;
  message: string;
  importedProtocolsCount?: number;
  importedDrugsCount?: number;
  importedDepartmentsCount?: number;
  importedSpecialtiesCount?: number;
  importedCategoriesCount?: number;
}

export function validateAndImportData(
  jsonContent: string,
  mode: 'replace' | 'merge' = 'replace'
): ImportResult {
  const inspection = inspectBackupData(jsonContent);
  if (!inspection.isValid) {
    return {
      success: false,
      message: inspection.errorMessage || 'Invalid JSON backup file. Please select a JSON file exported from Rx Protocol.',
    };
  }

  try {
    let data = JSON.parse(jsonContent);

    if (data?.format === 'rx-protocol-single' && data.protocol && typeof data.protocol === 'object') {
      data = {
        version: 2,
        exportDate: data.exportedAt,
        protocols: [data.protocol],
        departments: data.department ? [data.department] : [],
        specialties: data.specialty ? [data.specialty] : [],
      };
    }

    // Clean and validate protocols
    const validProtocols: Protocol[] = Array.isArray(data.protocols)
      ? data.protocols
          .filter((p: any) => p && typeof p === 'object' && typeof p.id === 'string' && typeof p.title === 'string')
          .map((p: any) => {
            const specId =
              typeof p.specialtyId === 'string'
                ? p.specialtyId
                : typeof p.categoryId === 'string'
                ? p.categoryId
                : '';

            return {
              id: p.id,
              title: (p.title || 'Untitled Protocol').trim(),
              departmentId: typeof p.departmentId === 'string' ? p.departmentId : '',
              specialtyId: specId,
              categoryId: specId,
              synonyms: Array.isArray(p.synonyms)
                ? p.synonyms
                    .filter((s: any) => typeof s === 'string')
                    .map((s: string) => s.trim())
                    .filter(Boolean)
                : [],
              keywords: Array.isArray(p.keywords)
                ? p.keywords
                    .filter((k: any) => typeof k === 'string')
                    .map((k: string) => k.trim())
                    .filter(Boolean)
                : [],
              sections: Array.isArray(p.sections)
                ? p.sections.map((s: any, idx: number) => {
                    const sectionType: SectionType = [
                      'text',
                      'bullets',
                      'numbered',
                      'table',
                      'warning',
                    ].includes(s.type)
                      ? s.type
                      : 'text';

                    let content: any = '';
                    if (sectionType === 'text' || sectionType === 'warning') {
                      // Preserve rich-text formatting (bold, italic, underline, h1, h2, links, etc.) while stripping dangerous scripts
                      content = typeof s.content === 'string' ? sanitizeRichText(s.content) : '';
                    } else if (sectionType === 'bullets' || sectionType === 'numbered') {
                      content = Array.isArray(s.content)
                        ? s.content.map((item: any) =>
                            typeof item === 'string' ? sanitizeRichText(item) : String(item || '')
                          )
                        : [];
                    } else if (sectionType === 'table') {
                      const rawHeaders = Array.isArray(s.content?.headers) ? s.content.headers : [];
                      const rawRows = Array.isArray(s.content?.rows) ? s.content.rows : [];
                      content = {
                        headers: rawHeaders.map((h: any) =>
                          typeof h === 'string' ? sanitizeRichText(h) : String(h || '')
                        ),
                        rows: rawRows.map((row: any) =>
                          Array.isArray(row)
                            ? row.map((cell: any) =>
                                typeof cell === 'string' ? sanitizeRichText(cell) : String(cell || '')
                              )
                            : []
                        ),
                      };
                    }

                    return {
                      id: typeof s.id === 'string' && s.id ? s.id : `sec-${idx + 1}`,
                      title: typeof s.title === 'string' ? s.title : `Section ${idx + 1}`,
                      type: sectionType,
                      content,
                      order: typeof s.order === 'number' ? s.order : idx + 1,
                    };
                  })
                : [],
              createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
              updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : new Date().toISOString(),
              pinned: Boolean(p.pinned),
            };
          })
      : [];

    const validDepartments: Department[] = Array.isArray(data.departments)
      ? data.departments
          .filter((d: any) => d && typeof d === 'object' && typeof d.id === 'string' && typeof d.name === 'string')
          .map((d: any, i: number) => ({
            id: d.id,
            name: d.name.trim(),
            icon: typeof d.icon === 'string' ? d.icon : 'Folder',
            color: typeof d.color === 'string' ? d.color : 'blue',
            order: typeof d.order === 'number' ? d.order : i + 1,
          }))
      : [];

    const rawSpecialties = Array.isArray(data.specialties)
      ? data.specialties
      : Array.isArray(data.categories)
      ? data.categories
      : [];

    const validSpecialties: Specialty[] = rawSpecialties
      .filter((s: any) => s && typeof s === 'object' && typeof s.id === 'string' && typeof s.name === 'string')
      .map((s: any, i: number) => ({
        id: s.id,
        name: s.name.trim(),
        departmentId: typeof s.departmentId === 'string' ? s.departmentId : '',
        order: typeof s.order === 'number' ? s.order : i + 1,
      }));

    const validFavorites: string[] = Array.isArray(data.favorites)
      ? data.favorites.filter((f: any) => typeof f === 'string')
      : [];

    const validRecentlyViewed: string[] = Array.isArray(data.recentlyViewed)
      ? data.recentlyViewed.filter((r: any) => typeof r === 'string')
      : [];

    const validDrugs: Drug[] = Array.isArray(data.drugs)
      ? data.drugs
          .filter((d: any) => d && typeof d === 'object' && typeof d.id === 'string' && typeof d.name === 'string')
          .map((d: any) => ({
            id: d.id,
            name: d.name.trim(),
            therapeuticClass: typeof d.therapeuticClass === 'string' ? d.therapeuticClass.trim() : '',
            formulations: Array.isArray(d.formulations)
              ? d.formulations.map((f: any, idx: number) => ({
                  id: typeof f.id === 'string' && f.id ? f.id : `form-${idx + 1}`,
                  type: ['Tab.', 'Cap.', 'Inj.', 'Inf.', 'Syp.', 'Drops', 'Cream', 'Ointment', 'Inhaler', 'Supp.'].includes(f.type)
                    ? f.type
                    : 'Tab.',
                  strength: typeof f.strength === 'string' ? f.strength.trim() : '',
                  dose: typeof f.dose === 'string' ? f.dose.trim() : '',
                  route: typeof f.route === 'string' ? f.route.trim() : '',
                  frequency: typeof f.frequency === 'string' ? f.frequency.trim() : '',
                }))
              : [],
            brandPrices: Array.isArray(d.brandPrices)
              ? d.brandPrices
                  .filter((bp: any) => bp && typeof bp === 'object')
                  .map((bp: any, idx: number) => ({
                    id: typeof bp.id === 'string' && bp.id ? bp.id : `bp-${idx + 1}`,
                    brandName: typeof bp.brandName === 'string' ? bp.brandName.trim() : '',
                    price: typeof bp.price === 'string' ? bp.price.trim() : '',
                    ...(typeof bp.formulationId === 'string' && bp.formulationId
                      ? { formulationId: bp.formulationId }
                      : {}),
                  }))
                  .filter((bp: any) => bp.brandName || bp.price)
              : undefined,
            price: typeof d.price === 'string' ? d.price.trim() : '',
            indication: typeof d.indication === 'string' ? d.indication.trim() : '',
            contraindication: typeof d.contraindication === 'string' ? d.contraindication.trim() : '',
            sideEffects: typeof d.sideEffects === 'string' ? d.sideEffects.trim() : '',
            createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString(),
            updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : new Date().toISOString(),
          }))
      : [];

    const validGuidelines: Guideline[] = Array.isArray(data.guidelines)
      ? data.guidelines
          .filter(
            (g: any) =>
              g &&
              typeof g === 'object' &&
              typeof g.id === 'string' &&
              typeof g.name === 'string' &&
              (typeof g.url === 'string' || g.sourceType === 'pdf' || typeof g.pdfFileId === 'string')
          )
          .map((g: any) => {
            const isPdf = g.sourceType === 'pdf' || (!g.url && typeof g.pdfFileId === 'string');
            return {
              id: g.id,
              name: g.name.trim(),
              sourceType: isPdf ? 'pdf' : 'link',
              ...(typeof g.url === 'string' && g.url.trim() ? { url: g.url.trim() } : {}),
              ...(typeof g.pdfFileId === 'string' && g.pdfFileId ? { pdfFileId: g.pdfFileId } : {}),
              ...(typeof g.pdfFileName === 'string' && g.pdfFileName ? { pdfFileName: g.pdfFileName } : {}),
              ...(typeof g.pdfFileSize === 'number' && Number.isFinite(g.pdfFileSize) ? { pdfFileSize: g.pdfFileSize } : {}),
              ...(typeof g.pdfPageCount === 'number' && Number.isFinite(g.pdfPageCount) ? { pdfPageCount: g.pdfPageCount } : {}),
              category:
                g.category === 'international'
                  ? 'international'
                  : g.category === 'local'
                  ? 'local'
                  : 'national',
              createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
              updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : new Date().toISOString(),
            };
          })
      : [];

    const validSnippets: ProtocolSnippet[] = Array.isArray(data.snippets)
      ? data.snippets
          .filter(
            (s: any) =>
              s &&
              typeof s === 'object' &&
              typeof s.id === 'string' &&
              typeof s.title === 'string' &&
              typeof s.html === 'string'
          )
          .map((s: any) => ({
            id: s.id,
            title: s.title.trim() || 'Untitled Snippet',
            html: sanitizeRichText(s.html),
            ...(typeof s.sourceProtocolTitle === 'string' && s.sourceProtocolTitle.trim()
              ? { sourceProtocolTitle: s.sourceProtocolTitle.trim() }
              : {}),
            createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
            updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : new Date().toISOString(),
          }))
      : [];

    if (mode === 'replace') {
      saveProtocols(validProtocols);
      saveDrugs(validDrugs);
      saveGuidelines(validGuidelines);
      saveSnippets(validSnippets);
      saveDepartments(validDepartments);
      saveSpecialties(validSpecialties);

      if (data.settings && typeof data.settings === 'object') {
        saveSettings({
          appName: typeof data.settings.appName === 'string' ? data.settings.appName : DEFAULT_SETTINGS.appName,
          appSubtitle:
            typeof data.settings.appSubtitle === 'string'
              ? data.settings.appSubtitle
              : DEFAULT_SETTINGS.appSubtitle,
          theme: ['light', 'dark', 'system'].includes(data.settings.theme)
            ? data.settings.theme
            : DEFAULT_SETTINGS.theme,
          accentColor: ['blue', 'emerald', 'indigo', 'rose', 'teal', 'amber', 'slate', 'violet'].includes(
            data.settings.accentColor
          )
            ? data.settings.accentColor
            : DEFAULT_SETTINGS.accentColor,
          fontSize: ['normal', 'large'].includes(data.settings.fontSize)
            ? data.settings.fontSize
            : DEFAULT_SETTINGS.fontSize,
        });
      }

      safeSetItem(STORAGE_KEYS.FAVORITES, validFavorites);
      safeSetItem(STORAGE_KEYS.RECENTLY_VIEWED, validRecentlyViewed);
    } else {
      // Merge mode
      const currentProtocols = loadProtocols();
      const currentDrugs = loadDrugs();
      const currentGuidelines = loadGuidelines();
      const currentSnippets = loadSnippets();
      const currentDepts = loadDepartments();
      const currentSpecs = loadSpecialties();
      const currentFavs = loadFavorites();
      const currentRecent = loadRecentlyViewed();

      const existingProtIds = new Set(currentProtocols.map((p) => p.id));
      const existingDrugIds = new Set(currentDrugs.map((d) => d.id));
      const existingGuidelineIds = new Set(currentGuidelines.map((g) => g.id));
      const existingSnippetIds = new Set(currentSnippets.map((s) => s.id));
      const existingDeptIds = new Set(currentDepts.map((d) => d.id));
      const existingSpecIds = new Set(currentSpecs.map((s) => s.id));

      const mergedProtocols = [...currentProtocols];
      validProtocols.forEach((p) => {
        if (!existingProtIds.has(p.id)) {
          mergedProtocols.push(p);
        }
      });

      const mergedDrugs = [...currentDrugs];
      validDrugs.forEach((d) => {
        if (!existingDrugIds.has(d.id)) {
          mergedDrugs.push(d);
        }
      });

      const mergedGuidelines = [...currentGuidelines];
      validGuidelines.forEach((g) => {
        if (!existingGuidelineIds.has(g.id)) {
          mergedGuidelines.push(g);
        }
      });

      const mergedSnippets = [...currentSnippets];
      validSnippets.forEach((s) => {
        if (!existingSnippetIds.has(s.id)) {
          mergedSnippets.push(s);
        }
      });

      const mergedDepts = [...currentDepts];
      validDepartments.forEach((d) => {
        if (!existingDeptIds.has(d.id)) {
          mergedDepts.push(d);
        }
      });

      const mergedSpecs = [...currentSpecs];
      validSpecialties.forEach((s) => {
        if (!existingSpecIds.has(s.id)) {
          mergedSpecs.push(s);
        }
      });

      const mergedFavs = Array.from(new Set([...currentFavs, ...validFavorites]));
      const mergedRecent = Array.from(new Set([...currentRecent, ...validRecentlyViewed])).slice(0, 10);

      saveProtocols(mergedProtocols);
      saveDrugs(mergedDrugs);
      saveGuidelines(mergedGuidelines);
      saveSnippets(mergedSnippets);
      saveDepartments(mergedDepts);
      saveSpecialties(mergedSpecs);
      safeSetItem(STORAGE_KEYS.FAVORITES, mergedFavs);
      safeSetItem(STORAGE_KEYS.RECENTLY_VIEWED, mergedRecent);
    }

    return {
      success: true,
      message: 'Data imported successfully.',
      importedProtocolsCount: validProtocols.length,
      importedDrugsCount: validDrugs.length,
      importedDepartmentsCount: validDepartments.length,
      importedSpecialtiesCount: validSpecialties.length,
      importedCategoriesCount: validSpecialties.length,
    };
  } catch (err: any) {
    return {
      success: false,
      message: 'Invalid JSON backup file. Please select a JSON file exported from Rx Protocol.',
    };
  }
}

// Reset/Wipe all data to empty state
export function resetToDefaultData(): void {
  safeSetItem(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
  safeSetItem(STORAGE_KEYS.DEPARTMENTS, []);
  safeSetItem(STORAGE_KEYS.SPECIALTIES, []);
  safeSetItem(STORAGE_KEYS.CATEGORIES_LEGACY, []);
  safeSetItem(STORAGE_KEYS.PROTOCOLS, []);
  safeSetItem(STORAGE_KEYS.DRUGS, []);
  safeSetItem(STORAGE_KEYS.GUIDELINES, []);
  safeSetItem(STORAGE_KEYS.SNIPPETS, []);
  safeSetItem(STORAGE_KEYS.FAVORITES, []);
  safeSetItem(STORAGE_KEYS.RECENTLY_VIEWED, []);
  try {
    localStorage.removeItem(STORAGE_KEYS.LAST_MANUAL_BACKUP_AT);
  } catch (err) {
    console.warn('Could not clear last manual backup timestamp:', err);
  }
  clearAllGuidelinePdfsOffline().catch((err) =>
    console.warn('Clear offline guideline PDFs error:', err)
  );
}

export function clearAllProtocolsData(): void {
  safeSetItem(STORAGE_KEYS.PROTOCOLS, []);
  safeSetItem(STORAGE_KEYS.FAVORITES, []);
  safeSetItem(STORAGE_KEYS.RECENTLY_VIEWED, []);
}

// Editor Draft Persistence
export interface ProtocolEditorDraft {
  protocolId?: string;
  isNew: boolean;
  title: string;
  departmentId: string;
  specialtyId: string;
  synonyms: string[];
  keywords: string[];
  sections: any[];
  pinned?: boolean;
  savedAt: string;
}

export function saveProtocolDraft(draft: ProtocolEditorDraft): void {
  safeSetItem(STORAGE_KEYS.DRAFT, draft);
}

export function loadProtocolDraft(): ProtocolEditorDraft | null {
  return safeGetItem<ProtocolEditorDraft | null>(STORAGE_KEYS.DRAFT, null);
}

export function clearProtocolDraft(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.DRAFT);
  } catch (err) {
    console.warn('Could not clear protocol draft:', err);
  }
}

/**
 * Restore an automated backup snapshot from IndexedDB.
 */
export async function restoreFromAutoSnapshot(snapshotId: string): Promise<ImportResult> {
  const data = await idbGetSnapshotById(snapshotId);
  if (!data) {
    return {
      success: false,
      message: 'Automated snapshot could not be found.',
    };
  }
  return validateAndImportData(JSON.stringify(data), 'merge');
}

/**
 * List all available automated rolling backup snapshots.
 */
export async function getAvailableSnapshots(): Promise<BackupSnapshotItem[]> {
  return await idbGetSnapshots();
}

/**
 * Get device storage health and persistence verification.
 */
export async function getStorageHealthInfo(): Promise<StorageHealth> {
  const protocols = loadProtocols();
  const drugs = loadDrugs();
  return await getStorageHealth(protocols.length, drugs.length);
}

// Recent Master Search Queries
const MAX_RECENT_SEARCHES = 6;

export function loadRecentSearches(): string[] {
  const list = safeGetItem<string[]>(STORAGE_KEYS.RECENT_SEARCHES, []);
  return Array.isArray(list) ? list.filter((s) => typeof s === 'string' && s.trim().length > 0) : [];
}

export function recordRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (clean.length < 2) return loadRecentSearches();
  const existing = loadRecentSearches();
  const filtered = existing.filter((item) => item.toLowerCase() !== clean.toLowerCase());
  const updated = [clean, ...filtered].slice(0, MAX_RECENT_SEARCHES);
  safeSetItem(STORAGE_KEYS.RECENT_SEARCHES, updated);
  return updated;
}

export function removeRecentSearch(term: string): string[] {
  const updated = loadRecentSearches().filter((item) => item.toLowerCase() !== term.toLowerCase());
  safeSetItem(STORAGE_KEYS.RECENT_SEARCHES, updated);
  return updated;
}

export function clearRecentSearches(): string[] {
  safeSetItem(STORAGE_KEYS.RECENT_SEARCHES, []);
  return [];
}

// Last Manual Backup Reminder Tracking
export function getLastManualBackupAt(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_MANUAL_BACKUP_AT);
    if (!raw) return null;
    const parsed = raw.startsWith('"') ? JSON.parse(raw) : raw;
    if (typeof parsed !== 'string' || Number.isNaN(Date.parse(parsed))) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function recordManualBackupTimestamp(date: Date = new Date()): string {
  const iso = date.toISOString();
  try {
    localStorage.setItem(STORAGE_KEYS.LAST_MANUAL_BACKUP_AT, iso);
  } catch (err) {
    console.warn('Could not store last manual backup timestamp:', err);
  }
  return iso;
}
