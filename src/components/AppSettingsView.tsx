import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import {
  Download,
  Upload,
  RotateCcw,
  Trash2,
  Check,
  AlertTriangle,
  Sun,
  Moon,
  Monitor,
  Type,
  FileJson,
  Send,
  ExternalLink,
  X,
  Layers,
  ClipboardCopy,
  FileCode,
  ShieldCheck,
  History,
  Smartphone,
  Wifi,
  WifiOff,
  Share,
  ChevronRight,
} from 'lucide-react';
import { AppSettings, AccentColor, AppTheme, ReadingFontSize } from '../types';
import { useBackHandler } from '../contexts/BackNavigationContext';
import {
  downloadBackupFile,
  shareBackupFile,
  canUseNativeFileShare,
  validateAndImportData,
  inspectBackupData,
  BackupInspection,
  resetToDefaultData,
  clearAllProtocolsData,
  exportAllDataJson,
  getStorageHealthInfo,
  getAvailableSnapshots,
  restoreFromAutoSnapshot,
  getLastManualBackupAt,
  recordManualBackupTimestamp,
  StorageHealth,
  BackupSnapshotItem,
} from '../services/storage';
import { VioletDotsLogo } from './Header';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { APP_DISPLAY_VERSION, APP_NAME, APP_VENDOR } from '../utils/appInfo';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';
import { useVisualViewport } from '../hooks/useVisualViewport';
import { triggerHaptic } from '../utils/haptics';
import { openExternalUrlAndroidSafe } from '../utils/androidRuntime';
import {
  SPRING_TAP,
  SPRING_CARD,
  SPRING_GLIDE,
  TAP_CARD,
  TAP_CHIP,
} from '../utils/springs';

interface AppSettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => void;
  onDataReloadRequired: () => void;
}

export const AppSettingsView: React.FC<AppSettingsViewProps> = ({
  settings,
  onSaveSettings,
  onDataReloadRequired,
}) => {
  const [theme, setTheme] = useState<AppTheme>(settings.theme);
  const [accentColor, setAccentColor] = useState<AccentColor>(settings.accentColor);
  const [fontSize, setFontSize] = useState<ReadingFontSize>(settings.fontSize);

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [showIOSInstallGuide, setShowIOSInstallGuide] = useState(false);

  useEffect(() => {
    setTheme(settings.theme);
    setAccentColor(settings.accentColor);
    setFontSize(settings.fontSize);
  }, [settings]);

  const [importStatus, setImportStatus] = useState<{
    success: boolean;
    message: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    rawJson: string;
    fileName: string;
    inspection: BackupInspection;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [pastedJsonText, setPastedJsonText] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    getLastManualBackupAt()
  );
  const pasteViewport = useVisualViewport(showPasteModal);

  useBackHandler(showResetConfirm, () => setShowResetConfirm(false), 100);
  useBackHandler(showClearConfirm, () => setShowClearConfirm(false), 100);
  useBackHandler(Boolean(pendingImport), () => setPendingImport(null), 100);
  useBackHandler(showPasteModal, () => setShowPasteModal(false), 80);
  useBackHandler(showIOSInstallGuide, () => setShowIOSInstallGuide(false), 80);

  const [storageHealth, setStorageHealth] = useState<StorageHealth | null>(null);
  const [autoSnapshots, setAutoSnapshots] = useState<BackupSnapshotItem[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string>('');
  const [isRestoringSnapshot, setIsRestoringSnapshot] = useState(false);

  useEffect(() => {
    getStorageHealthInfo()
      .then((h) => setStorageHealth(h))
      .catch(console.warn);
    getAvailableSnapshots()
      .then((s) => {
        setAutoSnapshots(s);
        if (s.length > 0) setSelectedSnapshotId(s[0].id);
      })
      .catch(console.warn);
  }, []);

  // Escape key closes whichever modal is open
  useEffect(() => {
    if (
      !showPasteModal &&
      !pendingImport &&
      !showIOSInstallGuide &&
      !showResetConfirm &&
      !showClearConfirm
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showPasteModal) setShowPasteModal(false);
        else if (pendingImport) setPendingImport(null);
        else if (showIOSInstallGuide) setShowIOSInstallGuide(false);
        else if (showResetConfirm) setShowResetConfirm(false);
        else if (showClearConfirm) setShowClearConfirm(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showPasteModal,
    pendingImport,
    showIOSInstallGuide,
    showResetConfirm,
    showClearConfirm,
  ]);

  const handleRestoreSnapshot = async () => {
    if (!selectedSnapshotId) return;
    triggerHaptic('medium');
    setIsRestoringSnapshot(true);
    try {
      const res = await restoreFromAutoSnapshot(selectedSnapshotId);
      if (res.success) {
        setImportStatus({
          success: true,
          message: `Restored snapshot successfully: ${res.importedProtocolsCount || 0} protocols retrieved.`,
        });
        onDataReloadRequired();
        const updatedHealth = await getStorageHealthInfo();
        setStorageHealth(updatedHealth);
        const updatedSnaps = await getAvailableSnapshots();
        setAutoSnapshots(updatedSnaps);
      } else {
        setImportStatus({
          success: false,
          message: res.message || 'Could not restore snapshot.',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setImportStatus({
        success: false,
        message: `Failed to restore snapshot: ${msg}`,
      });
    } finally {
      setIsRestoringSnapshot(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAccentChange = (color: AccentColor) => {
    triggerHaptic('light');
    setAccentColor(color);
    onSaveSettings({ ...settings, accentColor: color });
  };

  const handleThemeChange = (newTheme: AppTheme) => {
    triggerHaptic('light');
    setTheme(newTheme);
    onSaveSettings({ ...settings, theme: newTheme });
  };

  const handleFontSizeChange = (size: ReadingFontSize) => {
    triggerHaptic('light');
    setFontSize(size);
    onSaveSettings({ ...settings, fontSize: size });
  };

  const supportsNativeShare = canUseNativeFileShare();

  const formatSizeKb = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  };

  const handleExportDownload = async () => {
    triggerHaptic('light');
    const result = await downloadBackupFile();
    if (!result.success) {
      setImportStatus({
        success: false,
        message:
          result.errorMessage ||
          'Could not download backup file. Try Share Backup File or Copy Backup JSON below.',
      });
      return;
    }

    if (result.method === 'cancelled') {
      return;
    }

    setLastBackupAt(getLastManualBackupAt());
    const summary = `${result.protocolsCount} protocols, ${result.drugsCount} drugs (${formatSizeKb(result.sizeBytes)})`;
    setImportStatus({
      success: true,
      message:
        result.method === 'share'
          ? `Backup shared (${result.filename}) · ${summary}.`
          : `Backup exported: ${result.filename} · ${summary}. Check your Downloads folder.`,
    });
  };

  const handleShareBackup = async () => {
    triggerHaptic('light');
    const result = await shareBackupFile();
    if (!result.success) {
      setImportStatus({
        success: false,
        message:
          result.errorMessage ||
          'Could not open Share sheet. Try Export Backup File or Copy Backup JSON.',
      });
      return;
    }
    if (result.method === 'cancelled') {
      return;
    }
    setLastBackupAt(getLastManualBackupAt());
    setImportStatus({
      success: true,
      message:
        result.method === 'share'
          ? `Backup ready to save or send (${result.protocolsCount} protocols, ${result.drugsCount} drugs).`
          : `Backup downloaded: ${result.filename}.`,
    });
  };

  const handleCopyBackupJson = async () => {
    triggerHaptic('light');
    try {
      const json = exportAllDataJson();
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(json);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = json;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setLastBackupAt(recordManualBackupTimestamp());
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2200);
    } catch {
      setImportStatus({
        success: false,
        message: 'Could not copy backup to clipboard. Try Share Backup File instead.',
      });
    }
  };

  const processFile = (file: File) => {
    setImportStatus(null);
    const reader = new FileReader();
    reader.onerror = () => {
      setImportStatus({
        success: false,
        message:
          'Could not read the selected file. Please select a valid JSON backup.',
      });
    };
    reader.onload = (event) => {
      const content = event.target?.result as string;
      handleAnalyzeJson(content, file.name || 'backup.json');
    };
    reader.readAsText(file);
  };

  const handleAnalyzeJson = (content: string, sourceName: string) => {
    if (!content || !content.trim()) {
      setImportStatus({
        success: false,
        message:
          'The selected JSON is empty. Please select a valid backup file.',
      });
      return;
    }

    const inspection = inspectBackupData(content);
    if (!inspection.isValid) {
      setImportStatus({
        success: false,
        message: inspection.errorMessage || 'Invalid JSON backup format.',
      });
      return;
    }

    setPendingImport({
      rawJson: content,
      fileName: sourceName,
      inspection,
    });
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmRestore = (mode: 'replace' | 'merge') => {
    if (!pendingImport) return;
    triggerHaptic('medium');
    const result = validateAndImportData(pendingImport.rawJson, mode);
    setPendingImport(null);
    setImportStatus(result);
    if (result.success) {
      onDataReloadRequired();
    }
  };

  const handleResetData = () => {
    triggerHaptic('medium');
    resetToDefaultData();
    setLastBackupAt(getLastManualBackupAt());
    setShowResetConfirm(false);
    onDataReloadRequired();
    setImportStatus({
      success: true,
      message: 'All data cleared. Library has been reset to default state.',
    });
  };

  const backupStatusInfo = (() => {
    const hasContent =
      (storageHealth?.protocolsCount ?? 0) > 0 ||
      (storageHealth?.drugsCount ?? 0) > 0;
    if (!lastBackupAt) {
      return {
        label: 'No manual backup yet',
        isDue: hasContent,
        reminderText:
          'No manual backup saved yet. Export a copy to safeguard your clinical library.',
      };
    }
    const parsedMs = Date.parse(lastBackupAt);
    if (Number.isNaN(parsedMs)) {
      return {
        label: 'No manual backup yet',
        isDue: hasContent,
        reminderText:
          'No manual backup saved yet. Export a copy to safeguard your clinical library.',
      };
    }
    const diffDays = Math.floor(
      Math.max(0, Date.now() - parsedMs) / (1000 * 60 * 60 * 24)
    );
    const formattedDate = new Date(parsedMs).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const relativeLabel =
      diffDays === 0
        ? 'Today'
        : diffDays === 1
        ? 'Yesterday'
        : `${diffDays} days ago`;
    return {
      label: `Last backup: ${relativeLabel} (${formattedDate})`,
      isDue: hasContent && diffDays >= 7,
      reminderText: `Last backup was ${diffDays} days ago (${formattedDate}). Export a fresh copy?`,
    };
  })();

  const handleClearData = () => {
    triggerHaptic('medium');
    clearAllProtocolsData();
    setShowClearConfirm(false);
    onDataReloadRequired();
    setImportStatus({
      success: true,
      message:
        'All protocols and favorites cleared. Departments and specialties preserved.',
    });
  };

  const colorsList: {
    key: AccentColor;
    label: string;
    orb: string;
    tint: string;
  }[] = [
    {
      key: 'violet',
      label: 'Violet',
      orb: 'bg-gradient-to-b from-[#A78BFA] to-[#7C3AED]',
      tint: 'bg-[#8B5CF6]/10 border-[#8B5CF6]/40',
    },
    {
      key: 'blue',
      label: 'Clinical Blue',
      orb: 'bg-gradient-to-b from-[#38BDF8] to-[#007AFF]',
      tint: 'bg-[#007AFF]/10 border-[#007AFF]/40',
    },
    {
      key: 'emerald',
      label: 'Emerald',
      orb: 'bg-gradient-to-b from-[#34D399] to-[#059669]',
      tint: 'bg-[#10B981]/10 border-[#10B981]/40',
    },
    {
      key: 'indigo',
      label: 'Indigo',
      orb: 'bg-gradient-to-b from-[#818CF8] to-[#4F46E5]',
      tint: 'bg-[#6366F1]/10 border-[#6366F1]/40',
    },
    {
      key: 'teal',
      label: 'Teal',
      orb: 'bg-gradient-to-b from-[#2DD4BF] to-[#0D9488]',
      tint: 'bg-[#0D9488]/10 border-[#0D9488]/40',
    },
    {
      key: 'rose',
      label: 'Rose',
      orb: 'bg-gradient-to-b from-[#FB7185] to-[#E11D48]',
      tint: 'bg-[#F43F5E]/10 border-[#F43F5E]/40',
    },
    {
      key: 'amber',
      label: 'Amber',
      orb: 'bg-gradient-to-b from-[#FBBF24] to-[#D97706]',
      tint: 'bg-[#F59E0B]/12 border-[#F59E0B]/40',
    },
    {
      key: 'slate',
      label: 'Graphite',
      orb: 'bg-gradient-to-b from-[#94A3B8] to-[#334155]',
      tint: 'bg-[#64748B]/12 border-[#64748B]/40',
    },
  ];

  const activeOrbClass =
    colorsList.find((c) => c.key === accentColor)?.orb ||
    'bg-gradient-to-b from-[#38BDF8] to-[#007AFF]';

  return (
    <div className="space-y-6 w-full apple-enter">
      {/* 1. Appearance — 2026 Visual Mini-App Theme & Accent Preview */}
      <section className="space-y-2">
        <h3 className="apple-section-label px-1">Appearance</h3>
        <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
          {/* Display Mode Row */}
          <div className="p-4 sm:px-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Display Mode
              </div>
              <span className="text-[12px] font-medium text-[var(--text-secondary)] capitalize">
                {theme}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
              {/* Light Mini-App Preview */}
              <motion.button
                type="button"
                whileTap={TAP_CARD}
                transition={SPRING_CARD}
                onClick={() => handleThemeChange('light')}
                className={`group text-left rounded-[16px] p-2.5 border transition-colors cursor-pointer ${
                  theme === 'light'
                    ? `${accent.border} bg-[var(--bg-secondary)]/55 ring-2 ${accent.focusRing}`
                    : 'border-[var(--separator)] bg-[var(--bg-secondary)]/20 hover:border-[var(--separator-strong)]'
                }`}
              >
                <div className="relative h-[66px] sm:h-[74px] rounded-[11px] bg-[#F5F7FA] border border-slate-900/10 p-1.5 flex flex-col justify-between overflow-hidden mb-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="h-1.5 w-8 rounded-full bg-slate-800/75" />
                    <span className={`w-2.5 h-2.5 rounded-full ${activeOrbClass}`} />
                  </div>
                  <div className="grid grid-cols-2 gap-1 my-1">
                    <div className="h-4 rounded-[4px] bg-white border border-slate-900/5 p-0.5 flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500/80 shrink-0" />
                      <span className="h-1 flex-1 rounded-full bg-slate-300" />
                    </div>
                    <div className="h-4 rounded-[4px] bg-white border border-slate-900/5 p-0.5 flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 shrink-0" />
                      <span className="h-1 flex-1 rounded-full bg-slate-300" />
                    </div>
                  </div>
                  {/* Mini Floating Glass Dock */}
                  <div className="mx-auto w-4/5 h-2.5 rounded-full bg-white/90 border border-slate-900/10 shadow-xs flex items-center justify-around px-1">
                    <span className={`w-2 h-1 rounded-full ${activeOrbClass}`} />
                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]">
                    <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Light</span>
                  </span>
                  {theme === 'light' && (
                    <span
                      className={`w-4 h-4 rounded-full ${accent.bg} text-white flex items-center justify-center shrink-0`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </motion.button>

              {/* Dark Mini-App Preview (Cool Deep Midnight) */}
              <motion.button
                type="button"
                whileTap={TAP_CARD}
                transition={SPRING_CARD}
                onClick={() => handleThemeChange('dark')}
                className={`group text-left rounded-[16px] p-2.5 border transition-colors cursor-pointer ${
                  theme === 'dark'
                    ? `${accent.border} bg-[var(--bg-secondary)]/55 ring-2 ${accent.focusRing}`
                    : 'border-[var(--separator)] bg-[var(--bg-secondary)]/20 hover:border-[var(--separator-strong)]'
                }`}
              >
                <div className="relative h-[66px] sm:h-[74px] rounded-[11px] bg-[#0F1420] border border-white/12 p-1.5 flex flex-col justify-between overflow-hidden mb-2.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="h-1.5 w-8 rounded-full bg-slate-100/80" />
                    <span className={`w-2.5 h-2.5 rounded-full ${activeOrbClass}`} />
                  </div>
                  <div className="grid grid-cols-2 gap-1 my-1">
                    <div className="h-4 rounded-[4px] bg-[#172032] border border-white/8 p-0.5 flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400/85 shrink-0" />
                      <span className="h-1 flex-1 rounded-full bg-slate-500/70" />
                    </div>
                    <div className="h-4 rounded-[4px] bg-[#172032] border border-white/8 p-0.5 flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400/85 shrink-0" />
                      <span className="h-1 flex-1 rounded-full bg-slate-500/70" />
                    </div>
                  </div>
                  {/* Mini Floating Midnight Glass Dock */}
                  <div className="mx-auto w-4/5 h-2.5 rounded-full bg-[#1D283D]/95 border border-white/12 flex items-center justify-around px-1">
                    <span className={`w-2 h-1 rounded-full ${activeOrbClass}`} />
                    <span className="w-1 h-1 rounded-full bg-slate-500" />
                    <span className="w-1 h-1 rounded-full bg-slate-500" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]">
                    <Moon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Dark</span>
                  </span>
                  {theme === 'dark' && (
                    <span
                      className={`w-4 h-4 rounded-full ${accent.bg} text-white flex items-center justify-center shrink-0`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </motion.button>

              {/* System Auto Split Preview */}
              <motion.button
                type="button"
                whileTap={TAP_CARD}
                transition={SPRING_CARD}
                onClick={() => handleThemeChange('system')}
                className={`group text-left rounded-[16px] p-2.5 border transition-colors cursor-pointer ${
                  theme === 'system'
                    ? `${accent.border} bg-[var(--bg-secondary)]/55 ring-2 ${accent.focusRing}`
                    : 'border-[var(--separator)] bg-[var(--bg-secondary)]/20 hover:border-[var(--separator-strong)]'
                }`}
              >
                <div className="h-[66px] sm:h-[74px] rounded-[11px] border border-[var(--separator-strong)] overflow-hidden grid grid-cols-2 mb-2.5">
                  <div className="bg-[#F5F7FA] p-1.5 flex flex-col justify-between">
                    <span className="h-1.5 w-4 rounded-full bg-slate-800/70" />
                    <div className="h-4 rounded-[4px] bg-white border border-slate-900/5" />
                    <div className="h-2 w-full rounded-full bg-white/90 border border-slate-900/10" />
                  </div>
                  <div className="bg-[#0F1420] p-1.5 flex flex-col justify-between">
                    <span className="h-1.5 w-4 rounded-full bg-slate-100/80 ml-auto" />
                    <div className="h-4 rounded-[4px] bg-[#172032] border border-white/10" />
                    <div className="h-2 w-full rounded-full bg-[#1D283D]/95 border border-white/12" />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--text-primary)]">
                    <Monitor className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
                    <span>Auto</span>
                  </span>
                  {theme === 'system' && (
                    <span
                      className={`w-4 h-4 rounded-full ${accent.bg} text-white flex items-center justify-center shrink-0`}
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
                </div>
              </motion.button>
            </div>
          </div>

          {/* Accent Color Visual Swatch Grid */}
          <div className="p-4 sm:px-5 space-y-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Accent Color
              </div>
              <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                {colorsList.find((c) => c.key === accentColor)?.label ||
                  'Violet'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {colorsList.map((c) => {
                const isSelected = accentColor === c.key;
                return (
                  <motion.button
                    key={c.key}
                    type="button"
                    whileTap={TAP_CHIP}
                    transition={SPRING_TAP}
                    onClick={() => handleAccentChange(c.key)}
                    className={`px-3 py-2.5 rounded-[14px] border flex items-center gap-2.5 text-[12.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? `${c.tint} text-[var(--text-primary)] font-semibold shadow-[var(--shadow-xs)]`
                        : 'border-[var(--separator)] bg-[var(--bg-secondary)]/25 text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]/60 hover:text-[var(--text-primary)] font-medium'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full ${c.orb} shrink-0 flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.35)]`}
                    >
                      {isSelected && (
                        <Check className="w-3 h-3 text-white stroke-[3]" />
                      )}
                    </span>
                    <span className="truncate">{c.label}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Reading Font Size Row */}
          <div className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Reading Font Size
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
                Default clinical document scale during protocol reading
              </p>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 segmented-track rounded-[12px] shrink-0 sm:w-[276px]">
              <motion.button
                type="button"
                whileTap={TAP_CHIP}
                transition={SPRING_TAP}
                onClick={() => handleFontSizeChange('normal')}
                className={`relative px-2.5 h-[32px] rounded-[9px] flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  fontSize === 'normal'
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {fontSize === 'normal' && (
                  <motion.div
                    layoutId="settings-font-pill"
                    transition={SPRING_GLIDE}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[9px] segmented-thumb"
                  />
                )}
                <Type className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10">Standard</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={TAP_CHIP}
                transition={SPRING_TAP}
                onClick={() => handleFontSizeChange('large')}
                className={`relative px-2.5 h-[32px] rounded-[9px] flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  fontSize === 'large'
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {fontSize === 'large' && (
                  <motion.div
                    layoutId="settings-font-pill"
                    transition={SPRING_GLIDE}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[9px] segmented-thumb"
                  />
                )}
                <Type className="relative z-10 w-3.5 h-3.5 shrink-0" />
                <span className="relative z-10">Large (Ward)</span>
              </motion.button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Backup & Storage — iOS Grouped List Action Rows */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="apple-section-label">Data Backup &amp; Storage</h3>
          {storageHealth && (
            <span className="text-[11.5px] font-medium text-[var(--text-tertiary)] tabular-nums">
              {storageHealth.protocolsCount} protocols · {autoSnapshots.length}{' '}
              snapshots
            </span>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.txt,application/json,text/plain,text/json,application/octet-stream,text/*"
          onChange={handleFileSelected}
          onClick={(e) => {
            (e.target as HTMLInputElement).value = '';
          }}
          className="hidden"
          id="json-file-input"
        />

        {importStatus && (
          <div
            className={`p-3.5 rounded-2xl text-[13px] font-medium flex items-center gap-2.5 ${
              importStatus.success
                ? 'bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300'
            }`}
          >
            {importStatus.success ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="flex-1 leading-relaxed">
              {importStatus.message}
            </span>
            <button
              type="button"
              onClick={() => setImportStatus(null)}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[var(--text-tertiary)] cursor-pointer"
              aria-label="Dismiss message"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {backupStatusInfo.isDue && (
          <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <p className="text-[12.5px] font-medium text-amber-800 dark:text-amber-200 leading-snug">
                {backupStatusInfo.reminderText}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportDownload}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-full bg-amber-500 text-white hover:bg-amber-600 text-[12px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup Now</span>
            </button>
          </div>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const file = e.dataTransfer.files?.[0];
            if (file) {
              processFile(file);
            }
          }}
          className={`surface-card divide-y divide-[var(--separator)] overflow-hidden transition-colors ${
            isDraggingFile ? 'ring-2 ring-emerald-500 border-emerald-500' : ''
          }`}
        >
          {/* Storage Engine Status Row */}
          <div className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20 squircle-icon flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                  Local IndexedDB Vault
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  100% offline · {backupStatusInfo.label}
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-secondary)] text-[12px] font-medium text-[var(--text-secondary)] shrink-0">
              {isOnline ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                  <span>Offline</span>
                </>
              )}
            </span>
          </div>

          {/* Row 1: Download Backup (.json) */}
          <button
            type="button"
            onClick={handleExportDownload}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-9 h-9 rounded-[11px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
              >
                <Download className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Export Backup File
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Download all protocols, drugs &amp; guidelines as .json
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          {/* Row 1b: Share Backup File (Native Phone Share Sheet — Drive, Files, WhatsApp, Telegram) */}
          {supportsNativeShare && (
            <button
              type="button"
              onClick={handleShareBackup}
              className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-[11px] bg-indigo-500/14 text-indigo-600 dark:text-indigo-400 ring-1 ring-inset ring-indigo-500/20 squircle-icon flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Share Backup File
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate">
                    Save to Drive, Files, WhatsApp or Telegram directly
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
            </button>
          )}

          {/* Row 2: Copy Backup JSON */}
          <button
            type="button"
            onClick={handleCopyBackupJson}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-[#007AFF]/14 text-[#007AFF] dark:text-[#38BDF8] ring-1 ring-inset ring-[#007AFF]/20 squircle-icon flex items-center justify-center shrink-0">
                {copiedJson ? (
                  <Check className="w-4 h-4 text-emerald-500" />
                ) : (
                  <ClipboardCopy className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {copiedJson
                    ? 'Copied Backup to Clipboard'
                    : 'Copy Backup JSON'}
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Copy raw backup text to share or save in Notes
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          {/* Row 3: Import Backup File */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-emerald-500/14 text-emerald-600 dark:text-emerald-400 ring-1 ring-inset ring-emerald-500/20 squircle-icon flex items-center justify-center shrink-0">
                <Upload className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Import Backup File...
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Restore or merge from a saved .json file (or drag &amp; drop)
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          {/* Row 4: Paste JSON Text */}
          <button
            type="button"
            onClick={() => setShowPasteModal(true)}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-amber-500/14 text-amber-600 dark:text-amber-400 ring-1 ring-inset ring-amber-500/20 squircle-icon flex items-center justify-center shrink-0">
                <FileCode className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Restore from Clipboard JSON
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Paste exported JSON text directly to inspect and restore
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          {/* Optional PWA Install Row */}
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              onClick={
                isIOS && !isInstallable
                  ? () => setShowIOSInstallGuide(true)
                  : install
              }
              className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-secondary)]/55 active:bg-[var(--bg-secondary)] transition-colors cursor-pointer group"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-9 h-9 rounded-[11px] ${accent.softBg} ${accent.text} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.1] squircle-icon flex items-center justify-center shrink-0`}
                >
                  <Smartphone className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Install App on This Device
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)] truncate">
                    Launch full-screen from Home Screen with instant offline access
                  </div>
                </div>
              </div>
              <span
                className={`text-[12.5px] font-semibold ${accent.text} shrink-0 flex items-center gap-1`}
              >
                <span>{isIOS && !isInstallable ? 'How to Install' : 'Install'}</span>
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          )}

          {/* Auto-Snapshots Recovery Row */}
          {autoSnapshots.length > 0 && (
            <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 bg-[var(--bg-secondary)]/20">
              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                <span className="w-8 h-8 rounded-[9px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </span>
                <select
                  value={selectedSnapshotId}
                  onChange={(e) => setSelectedSnapshotId(e.target.value)}
                  aria-label="Select device auto-backup snapshot"
                  className={`w-full px-3 h-9 text-[13px] rounded-[9px] bg-[var(--bg-surface)] border border-[var(--separator)] text-[var(--text-primary)] focus:outline-none focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                >
                  {autoSnapshots.map((snap) => (
                    <option key={snap.id} value={snap.id}>
                      Auto-Snapshot: {snap.dateFormatted} ({snap.protocolsCount}{' '}
                      protocols)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleRestoreSnapshot}
                disabled={isRestoringSnapshot || !selectedSnapshotId}
                className={`px-3.5 h-9 rounded-[9px] text-[13px] font-semibold ${accent.button} disabled:opacity-50 transition-colors shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {isRestoringSnapshot ? 'Restoring...' : 'Restore Snapshot'}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 3. Reset & Cleanup — iOS Destructive Action Rows */}
      <section className="space-y-2">
        <h3 className="apple-section-label px-1">Reset &amp; Cleanup</h3>
        <div className="surface-card divide-y divide-[var(--separator)] overflow-hidden">
          <button
            type="button"
            onClick={() => setShowClearConfirm(true)}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-rose-500/[0.04] active:bg-rose-500/[0.08] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-rose-500/14 text-rose-500 ring-1 ring-inset ring-rose-500/20 squircle-icon flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-rose-600 dark:text-rose-400">
                  Clear Stored Protocols
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Delete all protocols &amp; favorites while keeping departments
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="w-full px-4 sm:px-5 py-3.5 min-h-[54px] flex items-center justify-between gap-3 text-left hover:bg-rose-500/[0.04] active:bg-rose-500/[0.08] transition-colors cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-[11px] bg-[var(--bg-secondary)] text-[var(--text-secondary)] ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.09] squircle-icon flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Factory Reset All Data
                </div>
                <div className="text-[12px] text-[var(--text-secondary)] truncate">
                  Erase protocols, drugs, guidelines, departments &amp; settings
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--text-tertiary)] group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
        </div>
      </section>

      {/* 4. About Violet Dots */}
      <section className="space-y-2">
        <h3 className="apple-section-label px-1">About</h3>
        <div className="surface-card p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div
                className={`w-11 h-11 rounded-[14px] ${accent.badgeBg} ${accent.badgeText} ring-1 ring-inset ring-black/[0.06] dark:ring-white/[0.12] squircle-icon flex items-center justify-center shrink-0`}
              >
                <VioletDotsLogo className="w-6 h-6" />
              </div>

              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h4 className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                    {APP_VENDOR}
                  </h4>
                  <span className="text-[12px] text-[var(--text-tertiary)]">
                    ·
                  </span>
                  <span className="text-[12.5px] font-medium text-[var(--text-secondary)] tabular-nums">
                    {APP_NAME} {APP_DISPLAY_VERSION}
                    {isInstalled ? ' · Installed' : ''}
                  </span>
                </div>
                <p className={`text-[12.5px] font-medium ${accent.text}`}>
                  Where ideas become possibilities
                </p>
                <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)] max-w-lg">
                  Violet Dots builds focused offline clinical software that turns everyday ward workflows into fast, reliable tools.
                </p>
              </div>
            </div>

            <a
              href="https://t.me/VioletDots"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (openExternalUrlAndroidSafe('https://t.me/VioletDots', { skipFallbackAnchor: true })) {
                  e.preventDefault();
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 h-[36px] rounded-[10px] border border-[var(--separator)] bg-[var(--bg-secondary)]/55 hover:border-[var(--separator-strong)] text-[var(--text-primary)] transition-colors group cursor-pointer shrink-0 self-start sm:self-center"
              title="Official Telegram Channel: @VioletDots"
            >
              <Send className="w-3.5 h-3.5 text-[#007AFF] dark:text-[#0A84FF] shrink-0" />
              <span className="text-[12.5px] font-medium text-[#007AFF] dark:text-[#409CFF] group-hover:underline">
                @VioletDots
              </span>
              <ExternalLink className="w-3.5 h-3.5 text-[var(--text-tertiary)] shrink-0" />
            </a>
          </div>
        </div>
      </section>

      {/* MODAL 1: Paste JSON Text Sheet/Modal (Portaled & Keyboard-Aware) */}
      {showPasteModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setShowPasteModal(false)}
            style={
              pasteViewport.height !== null
                ? {
                    top: `${pasteViewport.top}px`,
                    height: `${pasteViewport.height}px`,
                  }
                : undefined
            }
            className="fixed inset-x-0 top-0 h-[100dvh] z-[75] flex items-start sm:items-center justify-center p-3 pt-[max(12px,env(safe-area-inset-top))] sm:p-4 glass-backdrop"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Paste Backup JSON Text"
              className="glass-layer-modal rounded-[22px] max-w-lg w-full max-h-full sm:max-h-[88vh] border flex flex-col overflow-hidden apple-modal-enter"
            >
              <div className="shrink-0 flex items-center justify-between px-5 py-3.5 border-b border-[var(--separator)]">
                <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] flex items-center gap-2">
                  <FileCode className="w-4 h-4 text-amber-500" />
                  <span>Paste Backup JSON Text</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-3">
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  Paste the exported JSON text from your clipboard below to inspect and restore your clinical protocols.
                </p>
                <textarea
                  rows={6}
                  autoFocus
                  value={pastedJsonText}
                  onChange={(e) => setPastedJsonText(e.target.value)}
                  placeholder='Paste {"version": 1, "protocols": [...]} here...'
                  className={`w-full p-3 rounded-xl border border-[var(--separator)] bg-[var(--bg-secondary)]/75 text-[var(--text-primary)] font-mono text-[16px] sm:text-[12px] focus:outline-none focus:bg-[var(--bg-surface)] focus:ring-2 ${accent.focusRing} ${accent.focusBorder}`}
                />
              </div>
              <div className="shrink-0 flex justify-end gap-2 px-5 py-3.5 border-t border-[var(--separator)]">
                <button
                  type="button"
                  onClick={() => setShowPasteModal(false)}
                  className="px-4 h-10 rounded-xl text-[13.5px] font-medium bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasteModal(false);
                    handleAnalyzeJson(pastedJsonText, 'Pasted JSON');
                  }}
                  disabled={!pastedJsonText.trim()}
                  className={`px-4 h-10 rounded-xl text-[13.5px] font-semibold ${accent.button} disabled:opacity-30 cursor-pointer`}
                >
                  Inspect &amp; Restore
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* MODAL 2: Backup Inspection & Confirmation Action Sheet */}
      {pendingImport && (
        <div
          onClick={() => setPendingImport(null)}
          className="fixed inset-0 z-50 glass-backdrop flex items-end sm:items-center justify-center sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="glass-layer-modal rounded-t-[24px] sm:rounded-[22px] max-w-md w-full p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t sm:border space-y-3.5 apple-sheet-enter sm:apple-modal-enter"
          >
            <div className="w-9 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-1 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center shrink-0">
                <FileJson className="w-5 h-5" />
              </div>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                aria-label="Close modal"
                className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Restore Data Backup
              </h3>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5">
                Source:{' '}
                <span className="font-mono text-[var(--text-primary)]">
                  {pendingImport.fileName}
                </span>
              </p>
            </div>

            <div className="surface-well p-3.5 text-[12.5px] space-y-2">
              <p className="font-semibold text-[var(--text-primary)]">
                Backup Content Detected:
              </p>
              <div className="grid grid-cols-2 gap-1.5 text-[var(--text-secondary)] tabular-nums">
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.protocolsCount}
                  </strong>{' '}
                  Protocols
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.drugsCount ?? 0}
                  </strong>{' '}
                  Drugs
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.guidelinesCount ?? 0}
                  </strong>{' '}
                  Guidelines
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.departmentsCount}
                  </strong>{' '}
                  Departments
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.specialtiesCount}
                  </strong>{' '}
                  Specialties
                </span>
                <span>
                  <strong className="text-[var(--text-primary)]">
                    {pendingImport.inspection.favoritesCount}
                  </strong>{' '}
                  Favorites
                </span>
              </div>

              {pendingImport.inspection.protocolTitles &&
                pendingImport.inspection.protocolTitles.length > 0 && (
                  <div className="pt-2 border-t border-[var(--separator)]">
                    <span className="text-[11.5px] font-medium text-[var(--text-secondary)] block mb-1">
                      Protocols included:
                    </span>
                    <div className="max-h-24 overflow-y-auto space-y-0.5 text-[12px] text-[var(--text-secondary)]">
                      {pendingImport.inspection.protocolTitles.map((t, idx) => (
                        <div key={idx} className="truncate">
                          • {t}
                        </div>
                      ))}
                      {pendingImport.inspection.protocolsCount > 15 && (
                        <div className="text-[var(--text-tertiary)] italic">
                          ...and {pendingImport.inspection.protocolsCount - 15}{' '}
                          more
                        </div>
                      )}
                    </div>
                  </div>
                )}
            </div>

            <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
              Choose how to apply this backup. Existing data won&apos;t be modified until confirmed.
            </p>

            <div className="flex flex-col gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => handleConfirmRestore('replace')}
                className="w-full px-4 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Restore &amp; Replace (Recommended)</span>
              </button>
              <button
                type="button"
                onClick={() => handleConfirmRestore('merge')}
                className="w-full px-4 h-11 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[var(--text-primary)] font-medium text-[13.5px] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Layers className="w-4 h-4" />
                <span>Merge with Existing</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingImport(null)}
                className="w-full px-4 h-11 rounded-xl border border-[var(--separator)] hover:bg-[var(--bg-secondary)] text-[var(--text-secondary)] font-medium text-[13.5px] transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: iOS Safari Install Guide */}
      {showIOSInstallGuide && (
        <div
          onClick={() => setShowIOSInstallGuide(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 glass-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            className="glass-layer-modal rounded-t-[24px] sm:rounded-[22px] max-w-sm w-full p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t sm:border space-y-4 apple-sheet-enter sm:apple-modal-enter"
          >
            <div className="w-9 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-1.5 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] flex items-center gap-2">
                <Smartphone className={`w-4 h-4 ${accent.text}`} />
                <span>Install on iPhone / iPad</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSInstallGuide(false)}
                aria-label="Close"
                className="w-8 h-8 flex items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-3 text-[13px] text-[var(--text-secondary)] leading-relaxed">
              <li className="flex items-start gap-2.5">
                <span
                  className={`w-5 h-5 rounded-full ${accent.softBg} ${accent.text} text-[11.5px] font-bold flex items-center justify-center shrink-0 tabular-nums`}
                >
                  1
                </span>
                <span>
                  Tap the{' '}
                  <Share className="w-3.5 h-3.5 inline mx-0.5 text-[var(--text-primary)]" />{' '}
                  <strong className="text-[var(--text-primary)]">Share</strong>{' '}
                  button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span
                  className={`w-5 h-5 rounded-full ${accent.softBg} ${accent.text} text-[11.5px] font-bold flex items-center justify-center shrink-0 tabular-nums`}
                >
                  2
                </span>
                <span>
                  Scroll down and tap{' '}
                  <strong className="text-[var(--text-primary)]">
                    Add to Home Screen
                  </strong>
                  , then confirm{' '}
                  <strong className="text-[var(--text-primary)]">Add</strong>.
                </span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSInstallGuide(false)}
              className={`w-full h-11 rounded-xl text-[13.5px] font-semibold ${accent.button} cursor-pointer`}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* MODAL 4: Factory Reset Native Bottom Sheet / Dialog */}
      {showResetConfirm && (
        <div
          onClick={() => setShowResetConfirm(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 glass-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            className="glass-layer-modal rounded-t-[24px] sm:rounded-[22px] max-w-sm w-full p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t sm:border space-y-4 apple-sheet-enter sm:apple-modal-enter"
          >
            <div className="w-9 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-1 sm:hidden" />
            <div className="text-center space-y-1.5">
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Wipe all data and factory reset?
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                This will erase all protocols, drugs, guidelines, departments, specialties, and favorites, resetting the library to an empty state.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleResetData}
                className="flex-1 px-4 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer"
              >
                Wipe Everything
              </button>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 px-4 h-11 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13.5px] font-medium text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Clear All Protocols Native Bottom Sheet / Dialog */}
      {showClearConfirm && (
        <div
          onClick={() => setShowClearConfirm(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 glass-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            className="glass-layer-modal rounded-t-[24px] sm:rounded-[22px] max-w-sm w-full p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] border-t sm:border space-y-4 apple-sheet-enter sm:apple-modal-enter"
          >
            <div className="w-9 h-1 bg-[var(--separator-strong)] rounded-full mx-auto -mt-1 sm:hidden" />
            <div className="w-11 h-11 rounded-2xl bg-rose-500/12 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <div className="text-center space-y-1.5">
              <h3 className="font-display text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Clear All Protocols?
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                All stored clinical protocols and favorites will be cleared. Your custom departments and specialties will be preserved.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleClearData}
                className="flex-1 px-4 h-11 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[13.5px] transition-colors cursor-pointer"
              >
                Yes, Clear All
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="flex-1 px-4 h-11 rounded-xl bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13.5px] font-medium text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
