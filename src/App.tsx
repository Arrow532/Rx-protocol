/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import { Check, Plus, FileText, Search, RotateCcw } from 'lucide-react';
import {
  AppSettings,
  AppTheme,
  Department,
  Specialty,
  Protocol,
  ProtocolSnippet,
  Drug,
  Guideline,
  GuidelineCategory,
  ActiveTab,
  ManageSubTab,
} from './types';
import {
  initializeStorage,
  loadSettings,
  saveSettings,
  loadDepartments,
  saveDepartments,
  loadSpecialties,
  saveSpecialties,
  loadProtocols,
  saveProtocols,
  loadDrugs,
  saveDrugs,
  loadGuidelines,
  saveGuidelines,
  loadSnippets,
  saveSnippets,
  loadFavorites,
  toggleFavorite,
} from './services/storage';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomePage } from './components/HomePage';
import { SearchPage } from './components/SearchPage';
import { DrugDatabasePage } from './components/DrugDatabasePage';
import { GuidelinesPage } from './components/GuidelinesPage';
import { ProtocolView } from './components/ProtocolView';
import { CommandPalette } from './components/CommandPalette';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import {
  ActiveTray,
  TrayProtocolItem,
  TrayPdfItem,
} from './components/ActiveTray';
import { ACCENT_COLOR_CLASSES } from './utils/theme';
import { triggerHaptic } from './utils/haptics';
import { runViewTransition } from './utils/viewTransition';
import { SPRING_TAP, SPRING_POP, TAP_BUTTON } from './utils/springs';
import {
  BackNavigationProvider,
  useBackNavigation,
  useBackHandler,
} from './contexts/BackNavigationContext';

const GuidelinePdfViewerModal = lazy(() =>
  import('./components/GuidelinePdfViewerModal').then((m) => ({
    default: m.GuidelinePdfViewerModal,
  }))
);
const ManageView = lazy(() =>
  import('./components/ManageView').then((m) => ({
    default: m.ManageView,
  }))
);
const ProtocolEditor = lazy(() =>
  import('./components/ProtocolEditor').then((m) => ({
    default: m.ProtocolEditor,
  }))
);
const KeyboardShortcutsModal = lazy(() =>
  import('./components/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);

interface ToastState {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

function syncThemeColorMeta(isDark: boolean) {
  if (typeof document === 'undefined') return;
  const meta = document.getElementById('theme-color-meta');
  if (meta) {
    meta.setAttribute('content', isDark ? '#0B0F17' : '#F5F7FA');
  }
}

interface ActivitySnapshot {
  activeTab: ActiveTab;
  viewingProtocolId: string | null;
  searchDeptFilter: string;
  searchSpecFilter: string;
  searchQuery: string;
  searchPinnedOnly: boolean;
  drugSearchQuery: string;
  drugSelectedClass: string;
  guidelinesCategory: 'all' | GuidelineCategory;
  manageSubTab: ManageSubTab;
  scrollY: number;
}

function isSameActivitySnapshot(a: ActivitySnapshot, b: ActivitySnapshot): boolean {
  return (
    a.activeTab === b.activeTab &&
    a.viewingProtocolId === b.viewingProtocolId &&
    a.searchDeptFilter === b.searchDeptFilter &&
    a.searchSpecFilter === b.searchSpecFilter &&
    a.searchQuery === b.searchQuery &&
    a.searchPinnedOnly === b.searchPinnedOnly &&
    a.drugSearchQuery === b.drugSearchQuery &&
    a.drugSelectedClass === b.drugSelectedClass &&
    a.guidelinesCategory === b.guidelinesCategory &&
    a.manageSubTab === b.manageSubTab
  );
}

function AppShell() {
  const backNav = useBackNavigation();
  // 1. Storage & State Initialization
  const [isInitialized, setIsInitialized] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [departments, setDepartments] = useState<Department[]>(loadDepartments);
  const [specialties, setSpecialties] = useState<Specialty[]>(loadSpecialties);
  const [protocols, setProtocols] = useState<Protocol[]>(loadProtocols);
  const [drugs, setDrugs] = useState<Drug[]>(loadDrugs);
  const [guidelines, setGuidelines] = useState<Guideline[]>(loadGuidelines);
  const [snippets, setSnippets] = useState<ProtocolSnippet[]>(loadSnippets);
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);

  // 2. Navigation & View State (persisted in sessionStorage so mobile file-picker reloads stay on the current tab)
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window === 'undefined') return 'home';
    try {
      const saved = window.sessionStorage.getItem('rx_protocol_active_tab');
      if (
        saved === 'home' ||
        saved === 'search' ||
        saved === 'drugs' ||
        saved === 'guidelines' ||
        saved === 'manage'
      ) {
        return saved;
      }
    } catch {
      // ignore storage restrictions
    }
    return 'home';
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem('rx_protocol_active_tab', activeTab);
    } catch {
      // ignore storage restrictions
    }
  }, [activeTab]);
  const [viewingProtocol, setViewingProtocol] = useState<Protocol | null>(null);
  const [editingProtocol, setEditingProtocol] = useState<Protocol | null | 'new'>(null);

  // Search & Sub-view parameters when navigated from Home / Master Search / Tabs
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDeptFilter, setSearchDeptFilter] = useState('');
  const [searchSpecFilter, setSearchSpecFilter] = useState('');
  const [searchPinnedOnly, setSearchPinnedOnly] = useState(false);
  const [drugSearchQuery, setDrugSearchQuery] = useState('');
  const [drugSelectedClass, setDrugSelectedClass] = useState('');
  const [guidelinesCategory, setGuidelinesCategory] = useState<'all' | GuidelineCategory>('all');
  const [manageSubTab, setManageSubTab] = useState<ManageSubTab>('departments');
  const [drugsTabTapCount, setDrugsTabTapCount] = useState(0);
  const [protocolsTabTapCount, setProtocolsTabTapCount] = useState(0);
  const [addDrugSignal, setAddDrugSignal] = useState(0);
  const [addGuidelineSignal, setAddGuidelineSignal] = useState(0);

  // Modals & Global FAB
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isFabMenuOpen, setIsFabMenuOpen] = useState(false);
  const [viewingPdfGuideline, setViewingPdfGuideline] = useState<Guideline | null>(null);
  const [pdfInitialPage, setPdfInitialPage] = useState<number | undefined>(undefined);

  // Dynamic Island / Active Tray Session State + Persistent Protocol Checklists
  const [checkedItemsByProtocol, setCheckedItemsByProtocol] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [trayProtocolMeta, setTrayProtocolMeta] = useState<{
    protocolId: string;
    updatedAt: number;
  } | null>(null);
  const [trayPdf, setTrayPdf] = useState<TrayPdfItem | null>(null);

  // Desktop Master-Detail Split View detection (lg >= 1024px)
  const [isDesktopSplit, setIsDesktopSplit] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktopSplit(e.matches);
    setIsDesktopSplit(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Desktop Sidebar Collapse state (persisted in localStorage, toggled via button or Cmd+\)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('rx_protocol_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleSidebarCollapse = useCallback(() => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('rx_protocol_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Back-navigation activity history stack
  const activityStackRef = useRef<ActivitySnapshot[]>([]);
  const newProtocolHadViewingRef = useRef<Protocol | null>(null);
  const exitArmedRef = useRef<boolean>(false);
  const exitTimeoutRef = useRef<number | null>(null);
  const historySeqRef = useRef<number>(
    typeof window !== 'undefined' && typeof window.history.state?.rxIdx === 'number'
      ? window.history.state.rxIdx
      : 0
  );
  const ignoringRootSyncUntilRef = useRef<number>(0);
  const hasUserActivatedHistoryRef = useRef<boolean>(false);
  const pendingGesturePushRef = useRef<number | null>(null);
  const protocolEditorBackHandlerRef = useRef<(() => boolean) | null>(null);
  const registerProtocolEditorBackHandler = useCallback(
    (handler: (() => boolean) | null) => {
      protocolEditorBackHandlerRef.current = handler;
    },
    []
  );

  const latestNavStateRef = useRef({
    activeTab,
    viewingProtocol,
    editingProtocol,
    searchDeptFilter,
    searchSpecFilter,
    searchQuery,
    searchPinnedOnly,
    drugSearchQuery,
    drugSelectedClass,
    guidelinesCategory,
    manageSubTab,
    protocols,
    specialties,
  });
  latestNavStateRef.current = {
    activeTab,
    viewingProtocol,
    editingProtocol,
    searchDeptFilter,
    searchSpecFilter,
    searchQuery,
    searchPinnedOnly,
    drugSearchQuery,
    drugSelectedClass,
    guidelinesCategory,
    manageSubTab,
    protocols,
    specialties,
  };

  // Interactive Toast notifications (supports optional Undo action)
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (msg: string, options?: { undoLabel?: string; onUndo?: () => void }) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now() + Math.random();
      const duration = options?.onUndo ? 4800 : 2600;
      setToast({
        id,
        message: msg,
        undoLabel: options?.undoLabel || 'Undo',
        onUndo: options?.onUndo,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((current) => (current?.id === id ? null : current));
        toastTimerRef.current = null;
      }, duration);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (exitTimeoutRef.current !== null) {
        window.clearTimeout(exitTimeoutRef.current);
      }
      if (pendingGesturePushRef.current !== null) {
        window.clearTimeout(pendingGesturePushRef.current);
      }
    };
  }, []);

  // Reload all data from storage (after import / reset)
  const reloadAllData = useCallback(() => {
    setSettings(loadSettings());
    setDepartments(loadDepartments());
    setSpecialties(loadSpecialties());
    const loadedProtocols = loadProtocols();
    setProtocols(loadedProtocols);
    setDrugs(loadDrugs());
    setGuidelines(loadGuidelines());
    setSnippets(loadSnippets());
    setFavorites(loadFavorites());

    setViewingProtocol((current) => {
      if (!current) return null;
      return loadedProtocols.find((p) => p.id === current.id) || null;
    });
  }, []);

  // Initial load
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        await initializeStorage();
      } catch (err) {
        console.warn('Storage initialization note:', err);
      }
      if (mounted) {
        reloadAllData();
        setIsInitialized(true);
      }
    };
    init();
    return () => {
      mounted = false;
    };
  }, [reloadAllData]);

  // Theme synchronization with html root class & status bar theme-color
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const currentSettings = loadSettings();
    if (currentSettings.theme === 'dark') return true;
    if (currentSettings.theme === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    let shouldBeDark = false;
    if (settings.theme === 'dark') {
      shouldBeDark = true;
    } else if (settings.theme === 'light') {
      shouldBeDark = false;
    } else {
      shouldBeDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }

    setIsDarkMode(shouldBeDark);
    if (shouldBeDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    syncThemeColorMeta(shouldBeDark);

    if (settings.theme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = (e: MediaQueryListEvent) => {
        setIsDarkMode(e.matches);
        if (e.matches) {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        syncThemeColorMeta(e.matches);
      };
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [settings.theme]);

  const handleToggleTheme = () => {
    const nextIsDark = !isDarkMode;
    const nextTheme: AppTheme = nextIsDark ? 'dark' : 'light';

    runViewTransition(() => {
      if (nextIsDark) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      syncThemeColorMeta(nextIsDark);

      setIsDarkMode(nextIsDark);
      const updated: AppSettings = { ...settings, theme: nextTheme };
      setSettings(updated);
      saveSettings(updated);
    }, 'theme');
  };

  // Department / Specialty / Settings Mutators
  const handleSaveDepartments = (newDepts: Department[]) => {
    setDepartments(newDepts);
    saveDepartments(newDepts);
    showToast('Departments updated');
  };

  const handleSaveSpecialties = (newSpecs: Specialty[]) => {
    setSpecialties(newSpecs);
    saveSpecialties(newSpecs);
    showToast('Specialties updated');
  };

  const handleSaveSettings = (newSettings: AppSettings) => {
    setSettings(newSettings);
    saveSettings(newSettings);
    showToast('Settings saved');
  };

  const handleSaveDrugs = (updatedDrugs: Drug[]) => {
    setDrugs(updatedDrugs);
    saveDrugs(updatedDrugs);
  };

  const handleSaveGuidelines = (updatedGuidelines: Guideline[]) => {
    setGuidelines(updatedGuidelines);
    saveGuidelines(updatedGuidelines);
    showToast('Guidelines updated');
  };

  const handleUpdateSingleGuideline = useCallback((updated: Guideline, silent = false) => {
    setGuidelines((prev) => {
      const next = prev.map((g) => (g.id === updated.id ? updated : g));
      saveGuidelines(next);
      return next;
    });
    setViewingPdfGuideline((current) =>
      current && current.id === updated.id ? updated : current
    );
    if (!silent) {
      showToast('Offline PDF saved');
    }
  }, [showToast]);

  const handleQuickCreateDrug = useCallback(
    (newDrug: Drug) => {
      setDrugs((prev) => {
        const updated = [newDrug, ...prev];
        saveDrugs(updated);
        return updated;
      });
      showToast(`Saved "${newDrug.name}" to Drug Database`);
    },
    [showToast]
  );

  const handleSaveSnippet = useCallback(
    (payload: { title: string; html: string; sourceProtocolTitle?: string }) => {
      const now = new Date().toISOString();
      const newSnippet: ProtocolSnippet = {
        id: `snip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: payload.title.trim() || 'Untitled Snippet',
        html: payload.html,
        ...(payload.sourceProtocolTitle
          ? { sourceProtocolTitle: payload.sourceProtocolTitle }
          : {}),
        createdAt: now,
        updatedAt: now,
      };
      setSnippets((prev) => {
        const updated = [newSnippet, ...prev];
        saveSnippets(updated);
        return updated;
      });
      showToast(`Saved snippet "${newSnippet.title}"`);
    },
    [showToast]
  );

  const handleDeleteSnippet = useCallback(
    (snippetId: string) => {
      const deletedIdx = snippets.findIndex((s) => s.id === snippetId);
      const deletedSnippet = deletedIdx >= 0 ? snippets[deletedIdx] : null;
      const updated = snippets.filter((s) => s.id !== snippetId);
      setSnippets(updated);
      saveSnippets(updated);

      if (deletedSnippet) {
        showToast(`Deleted snippet "${deletedSnippet.title}"`, {
          undoLabel: 'Undo',
          onUndo: () => {
            setSnippets((curr) => {
              if (curr.some((s) => s.id === deletedSnippet.id)) return curr;
              const restored = [...curr];
              const insertAt = Math.min(Math.max(0, deletedIdx), restored.length);
              restored.splice(insertAt, 0, deletedSnippet);
              saveSnippets(restored);
              return restored;
            });
            showToast('Snippet restored');
          },
        });
      }
    },
    [snippets, showToast]
  );

  const handleRenameSnippet = useCallback(
    (snippetId: string, nextTitle: string) => {
      const clean = nextTitle.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      setSnippets((prev) => {
        const updated = prev.map((s) =>
          s.id === snippetId ? { ...s, title: clean, updatedAt: now } : s
        );
        saveSnippets(updated);
        return updated;
      });
      showToast('Snippet renamed');
    },
    [showToast]
  );

  const triggerNativeAndroidExit = useCallback(() => {
    if (typeof window === 'undefined') return;
    const win = window as Window & {
      Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
      Android?: { exitApp?: () => void };
      AndroidBridge?: { exitApp?: () => void };
    };
    const nav = navigator as Navigator & { app?: { exitApp?: () => void } };

    if (typeof win.Capacitor?.Plugins?.App?.exitApp === 'function') {
      win.Capacitor.Plugins.App.exitApp();
      return;
    }
    if (typeof nav.app?.exitApp === 'function') {
      nav.app.exitApp();
      return;
    }
    if (typeof win.Android?.exitApp === 'function') {
      win.Android.exitApp();
      return;
    }
    if (typeof win.AndroidBridge?.exitApp === 'function') {
      win.AndroidBridge.exitApp();
      return;
    }

    const idx = window.history.state?.rxIdx;
    if (typeof idx === 'number' && idx >= 0) {
      window.history.go(-(idx + 1));
    }
  }, []);

  /**
   * Pushes an incremental history entry so Android WebView canGoBack() and
   * predictive-back navigation always stay synchronized with in-app state.
   */
  const pushHistoryEntry = useCallback((isRootGuard = false) => {
    if (typeof window === 'undefined') return;
    if (pendingGesturePushRef.current !== null) {
      window.clearTimeout(pendingGesturePushRef.current);
      pendingGesturePushRef.current = null;
    }
    if (exitTimeoutRef.current !== null) {
      window.clearTimeout(exitTimeoutRef.current);
      exitTimeoutRef.current = null;
    }
    exitArmedRef.current = false;

    const currentIdx =
      typeof window.history.state?.rxIdx === 'number'
        ? window.history.state.rxIdx
        : historySeqRef.current;

    const nextIdx = Math.max(historySeqRef.current, currentIdx, 0) + 1;
    historySeqRef.current = nextIdx;

    try {
      window.history.pushState(
        isRootGuard
          ? { rxGuard: true, rxApp: true, rxIdx: nextIdx }
          : { rxApp: true, rxIdx: nextIdx },
        ''
      );
    } catch {
      // ignore sandboxed history restrictions
    }
  }, []);

  const captureActivitySnapshot = useCallback((): ActivitySnapshot => {
    const s = latestNavStateRef.current;
    return {
      activeTab: s.activeTab,
      viewingProtocolId: s.viewingProtocol?.id ?? null,
      searchDeptFilter: s.searchDeptFilter,
      searchSpecFilter: s.searchSpecFilter,
      searchQuery: s.searchQuery,
      searchPinnedOnly: s.searchPinnedOnly,
      drugSearchQuery: s.drugSearchQuery,
      drugSelectedClass: s.drugSelectedClass,
      guidelinesCategory: s.guidelinesCategory,
      manageSubTab: s.manageSubTab,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    };
  }, []);

  const pushActivity = useCallback(
    (snapshot: ActivitySnapshot) => {
      const stack = activityStackRef.current;
      const top = stack[stack.length - 1];
      if (!top || !isSameActivitySnapshot(top, snapshot)) {
        stack.push(snapshot);
        if (stack.length > 50) {
          stack.shift();
        }
      }
      pushHistoryEntry();
    },
    [pushHistoryEntry]
  );

  const clearAddSignals = useCallback(() => {
    setAddDrugSignal(0);
    setAddGuidelineSignal(0);
  }, []);

  const restoreActivitySnapshot = useCallback(
    (entry: ActivitySnapshot) => {
      clearAddSignals();
      setIsFabMenuOpen(false);
      const targetProtocol = entry.viewingProtocolId
        ? latestNavStateRef.current.protocols.find(
            (p) => p.id === entry.viewingProtocolId
          ) || null
        : null;

      setActiveTab(entry.activeTab);
      setViewingProtocol(targetProtocol);
      setEditingProtocol(null);
      setSearchDeptFilter(entry.searchDeptFilter);
      setSearchSpecFilter(entry.searchSpecFilter);
      setSearchQuery(entry.searchQuery);
      setSearchPinnedOnly(entry.searchPinnedOnly);
      setDrugSearchQuery(entry.drugSearchQuery);
      setDrugSelectedClass(entry.drugSelectedClass);
      setGuidelinesCategory(entry.guidelinesCategory);
      setManageSubTab(entry.manageSubTab);

      if (typeof window !== 'undefined') {
        const restoreY = entry.scrollY || 0;
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: restoreY, behavior: 'auto' });
        });
      }
    },
    [clearAddSignals]
  );

  // Protocol Actions
  const handleSelectProtocol = (protocol: Protocol) => {
    const currentSnapshot = captureActivitySnapshot();
    const isSameProtocol = currentSnapshot.viewingProtocolId === protocol.id;
    const isUsingSplit = isDesktopSplit && activeTab === 'search';

    if (!isSameProtocol) {
      pushActivity(currentSnapshot);
    } else if ((window.history.state?.rxIdx ?? 0) === 0) {
      pushHistoryEntry();
    }

    const applySelect = () => {
      setViewingProtocol(protocol);
      setEditingProtocol(null);
      setTrayProtocolMeta({ protocolId: protocol.id, updatedAt: Date.now() });
    };
    if (isUsingSplit) {
      applySelect();
    } else {
      runViewTransition(applySelect, 'zoom-in');
      if (typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
    }
  };

  const handleOpenPdf = useCallback(
    (guideline: Guideline, page?: number) => {
      pushHistoryEntry();
      setPdfInitialPage(page);
      setViewingPdfGuideline(guideline);
    },
    [pushHistoryEntry]
  );

  const handlePdfReadingProgress = useCallback(
    (guideline: Guideline, page: number, totalPages: number) => {
      setTrayPdf({
        guideline,
        page,
        totalPages,
        updatedAt: Date.now(),
      });
    },
    []
  );

  const handleProtocolCheckedChange = useCallback(
    (protocolId: string, next: Record<string, boolean>) => {
      setCheckedItemsByProtocol((prev) => ({
        ...prev,
        [protocolId]: next,
      }));
      setTrayProtocolMeta({ protocolId, updatedAt: Date.now() });
    },
    []
  );

  const handleCloseProtocol = useCallback(() => {
    const stack = activityStackRef.current;
    const currentViewingId = latestNavStateRef.current.viewingProtocol?.id ?? null;

    if (stack.length > 0) {
      let popped: ActivitySnapshot | undefined;
      while (stack.length > 0) {
        const candidate = stack.pop()!;
        if (
          candidate.viewingProtocolId &&
          !latestNavStateRef.current.protocols.some(
            (p) => p.id === candidate.viewingProtocolId
          )
        ) {
          continue;
        }
        if (
          candidate.viewingProtocolId &&
          candidate.viewingProtocolId === currentViewingId
        ) {
          continue;
        }
        popped = candidate;
        break;
      }

      if (popped) {
        runViewTransition(() => {
          restoreActivitySnapshot(popped!);
        }, 'zoom-out');
        return;
      }
    }

    runViewTransition(() => {
      setViewingProtocol(null);
    }, 'zoom-out');
  }, [restoreActivitySnapshot]);

  const handleToggleFavoriteProtocol = (id: string) => {
    triggerHaptic('light');
    const updated = toggleFavorite(id);
    setFavorites(updated);
    const isNowFav = updated.includes(id);
    if (isNowFav) {
      showToast('Pinned to Home');
    } else {
      showToast('Removed from pinned', {
        undoLabel: 'Undo',
        onUndo: () => {
          const restored = toggleFavorite(id);
          setFavorites(restored);
          showToast('Restored to pinned');
        },
      });
    }
  };

  const handleSaveProtocol = (protocolToSave: Protocol) => {
    const exists = protocols.some((p) => p.id === protocolToSave.id);
    const updated = exists
      ? protocols.map((p) => (p.id === protocolToSave.id ? protocolToSave : p))
      : [protocolToSave, ...protocols];

    newProtocolHadViewingRef.current = null;
    setProtocols(updated);
    saveProtocols(updated);
    setEditingProtocol(null);
    setViewingProtocol(protocolToSave);
    showToast(exists ? 'Protocol changes saved' : 'New protocol created');
    window.scrollTo(0, 0);
  };

  const handleDeleteProtocol = (protocolId: string) => {
    const deletedIndex = protocols.findIndex((p) => p.id === protocolId);
    const deletedProtocol = deletedIndex >= 0 ? protocols[deletedIndex] : null;
    const wasFavorite = favorites.includes(protocolId);

    const updated = protocols.filter((p) => p.id !== protocolId);
    setProtocols(updated);
    saveProtocols(updated);

    setFavorites((prev) => prev.filter((id) => id !== protocolId));

    activityStackRef.current = activityStackRef.current.filter(
      (item) => item.viewingProtocolId !== protocolId
    );
    newProtocolHadViewingRef.current = null;
    setViewingProtocol(null);
    setEditingProtocol(null);
    setTrayProtocolMeta((prev) => (prev?.protocolId === protocolId ? null : prev));

    if (deletedProtocol) {
      showToast(`Deleted "${deletedProtocol.title}"`, {
        undoLabel: 'Undo',
        onUndo: () => {
          setProtocols((current) => {
            if (current.some((p) => p.id === deletedProtocol.id)) return current;
            const restored = [...current];
            const insertAt = Math.min(Math.max(0, deletedIndex), restored.length);
            restored.splice(insertAt, 0, deletedProtocol);
            saveProtocols(restored);
            return restored;
          });
          if (wasFavorite) {
            const nextFavs = toggleFavorite(deletedProtocol.id);
            if (!nextFavs.includes(deletedProtocol.id)) {
              setFavorites(toggleFavorite(deletedProtocol.id));
            } else {
              setFavorites(nextFavs);
            }
          }
          showToast('Protocol restored');
        },
      });
    } else {
      showToast('Protocol deleted');
    }
  };

  const handleDuplicateProtocol = (protocol: Protocol) => {
    const newId = `prot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const duplicated: Protocol = {
      ...protocol,
      id: newId,
      title: `${protocol.title} (Copy)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [duplicated, ...protocols];
    setProtocols(updated);
    saveProtocols(updated);
    setViewingProtocol(duplicated);
    setEditingProtocol(null);
    showToast('Protocol duplicated');
    window.scrollTo(0, 0);
  };

  // Navigations from Home / Master Search
  const handleSelectDepartmentFromHome = (deptId: string) => {
    pushActivity(captureActivitySnapshot());
    setSearchDeptFilter(deptId);
    setSearchSpecFilter('');
    setSearchQuery('');
    setSearchPinnedOnly(false);
    setViewingProtocol(null);
    setEditingProtocol(null);
    setActiveTab('search');
    window.scrollTo(0, 0);
  };

  const handleSelectSpecialtyFromHome = (specId: string) => {
    pushActivity(captureActivitySnapshot());
    setSearchSpecFilter(specId);
    setSearchDeptFilter('');
    setSearchQuery('');
    setSearchPinnedOnly(false);
    setViewingProtocol(null);
    setEditingProtocol(null);
    setActiveTab('search');
    window.scrollTo(0, 0);
  };

  const handleSelectDrugFromSearch = (drug: Drug) => {
    pushActivity(captureActivitySnapshot());
    setDrugSearchQuery(drug.name);
    setDrugSelectedClass('');
    setViewingProtocol(null);
    setEditingProtocol(null);
    setActiveTab('drugs');
    window.scrollTo(0, 0);
  };

  const handleTabChange = (tab: ActiveTab) => {
    clearAddSignals();
    setIsFabMenuOpen(false);
    const isSwitchingTab =
      tab !== activeTab || viewingProtocol !== null || editingProtocol !== null;

    if (tab === 'home') {
      activityStackRef.current = [];
      if ((window.history.state?.rxIdx ?? 0) === 0) {
        pushHistoryEntry(true);
      }
      const applyHome = () => {
        setActiveTab('home');
        setViewingProtocol(null);
        setEditingProtocol(null);
      };
      if (isSwitchingTab) {
        runViewTransition(applyHome, 'tab');
      } else {
        applyHome();
      }
      window.scrollTo(0, 0);
      return;
    }

    if (isSwitchingTab) {
      pushActivity(captureActivitySnapshot());
    } else if ((window.history.state?.rxIdx ?? 0) === 0) {
      pushHistoryEntry();
    }

    const applyTab = () => {
      if (tab === 'drugs') {
        setDrugSearchQuery('');
        setDrugSelectedClass('');
        setDrugsTabTapCount((c) => c + 1);
      }
      if (tab === 'search') {
        setSearchQuery('');
        setSearchDeptFilter('');
        setSearchSpecFilter('');
        setSearchPinnedOnly(false);
        setProtocolsTabTapCount((c) => c + 1);
      }
      setActiveTab(tab);
      setViewingProtocol(null);
      setEditingProtocol(null);
    };
    if (isSwitchingTab) {
      runViewTransition(applyTab, 'tab');
    } else {
      applyTab();
    }
    window.scrollTo(0, 0);
  };

  const handleNewProtocol = () => {
    clearAddSignals();
    setIsFabMenuOpen(false);
    newProtocolHadViewingRef.current = viewingProtocol;
    if (!viewingProtocol) {
      pushActivity(captureActivitySnapshot());
    } else {
      pushHistoryEntry();
    }
    setViewingProtocol(null);
    setEditingProtocol('new');
    window.scrollTo(0, 0);
  };

  const handleStartAddDrug = () => {
    clearAddSignals();
    setIsFabMenuOpen(false);
    if (activeTab !== 'drugs' || viewingProtocol !== null || editingProtocol !== null) {
      pushActivity(captureActivitySnapshot());
    } else {
      pushHistoryEntry();
    }
    setDrugSearchQuery('');
    setDrugSelectedClass('');
    setViewingProtocol(null);
    setEditingProtocol(null);
    setActiveTab('drugs');
    setAddDrugSignal(Date.now());
    window.scrollTo(0, 0);
  };

  const handleStartAddGuideline = () => {
    clearAddSignals();
    setIsFabMenuOpen(false);
    if (
      activeTab !== 'guidelines' ||
      viewingProtocol !== null ||
      editingProtocol !== null
    ) {
      pushActivity(captureActivitySnapshot());
    } else {
      pushHistoryEntry();
    }
    setViewingProtocol(null);
    setEditingProtocol(null);
    setActiveTab('guidelines');
    setAddGuidelineSignal(Date.now());
    window.scrollTo(0, 0);
  };

  const handleEditProtocol = (protocol: Protocol) => {
    pushHistoryEntry();
    newProtocolHadViewingRef.current = null;
    setViewingProtocol(null);
    setEditingProtocol(protocol);
    window.scrollTo(0, 0);
  };

  const handleCancelEditProtocol = useCallback(() => {
    const currentEditing = latestNavStateRef.current.editingProtocol;
    if (currentEditing && currentEditing !== 'new') {
      setViewingProtocol(currentEditing);
      setEditingProtocol(null);
      return;
    }
    if (newProtocolHadViewingRef.current) {
      setViewingProtocol(newProtocolHadViewingRef.current);
      newProtocolHadViewingRef.current = null;
      setEditingProtocol(null);
      return;
    }
    setEditingProtocol(null);
    const stack = activityStackRef.current;
    if (stack.length > 0) {
      const top = stack.pop()!;
      restoreActivitySnapshot(top);
    }
  }, [restoreActivitySnapshot]);

  // Sub-view / filter navigation callbacks synced with Activity History Stack
  const handleSearchDeptChange = useCallback(
    (deptId: string) => {
      const s = latestNavStateRef.current;
      if (deptId === s.searchDeptFilter) return;
      pushActivity(captureActivitySnapshot());
      setSearchDeptFilter(deptId);
      if (deptId && s.searchSpecFilter) {
        const stillValid = s.specialties.some(
          (sp) =>
            sp.id === s.searchSpecFilter &&
            (!sp.departmentId || sp.departmentId === deptId)
        );
        if (!stillValid) setSearchSpecFilter('');
      } else if (!deptId) {
        setSearchSpecFilter('');
      }
    },
    [captureActivitySnapshot, pushActivity]
  );

  const handleSearchSpecChange = useCallback(
    (specId: string) => {
      const s = latestNavStateRef.current;
      if (specId === s.searchSpecFilter) return;
      pushActivity(captureActivitySnapshot());
      setSearchSpecFilter(specId);
    },
    [captureActivitySnapshot, pushActivity]
  );

  const handleSearchPinnedOnlyChange = useCallback(
    (pinned: boolean) => {
      const s = latestNavStateRef.current;
      if (pinned === s.searchPinnedOnly) return;
      pushActivity(captureActivitySnapshot());
      setSearchPinnedOnly(pinned);
    },
    [captureActivitySnapshot, pushActivity]
  );

  const handleSearchClearFilters = useCallback(() => {
    const s = latestNavStateRef.current;
    if (
      s.searchQuery ||
      s.searchDeptFilter ||
      s.searchSpecFilter ||
      s.searchPinnedOnly
    ) {
      pushActivity(captureActivitySnapshot());
    }
    setSearchQuery('');
    setSearchDeptFilter('');
    setSearchSpecFilter('');
    setSearchPinnedOnly(false);
  }, [captureActivitySnapshot, pushActivity]);

  const handleDrugClassChange = useCallback(
    (cls: string) => {
      const s = latestNavStateRef.current;
      if (cls === s.drugSelectedClass) return;
      pushActivity(captureActivitySnapshot());
      setDrugSelectedClass(cls);
    },
    [captureActivitySnapshot, pushActivity]
  );

  const handleDrugClearFilters = useCallback(() => {
    const s = latestNavStateRef.current;
    if (s.drugSearchQuery || s.drugSelectedClass) {
      pushActivity(captureActivitySnapshot());
    }
    setDrugSearchQuery('');
    setDrugSelectedClass('');
  }, [captureActivitySnapshot, pushActivity]);

  const handleGuidelinesCategoryChange = useCallback(
    (category: 'all' | GuidelineCategory) => {
      const s = latestNavStateRef.current;
      if (category === s.guidelinesCategory) return;
      pushActivity(captureActivitySnapshot());
      setGuidelinesCategory(category);
    },
    [captureActivitySnapshot, pushActivity]
  );

  const handleManageSubTabChange = useCallback(
    (next: ManageSubTab) => {
      const s = latestNavStateRef.current;
      if (next === s.manageSubTab) return;
      pushActivity(captureActivitySnapshot());
      setManageSubTab(next);
    },
    [captureActivitySnapshot, pushActivity]
  );

  // Global keyboard shortcuts: "/" or Ctrl/Cmd+K for Command Palette, Ctrl/Cmd+\ for Desktop Sidebar, "?" for Shortcuts Guide
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        handleToggleSidebarCollapse();
      } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsCommandPaletteOpen(true);
      } else if (e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToggleSidebarCollapse]);

  useEffect(() => {
    if (!isFabMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFabMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFabMenuOpen]);

  // Native Back-Gesture / Hardware Back Button Stack
  const isInSplitProtocolMode = isDesktopSplit && activeTab === 'search';

  useBackHandler(isFabMenuOpen, () => setIsFabMenuOpen(false), 95);
  useBackHandler(isShortcutsOpen, () => setIsShortcutsOpen(false), 95);
  useBackHandler(
    isCommandPaletteOpen,
    () => setIsCommandPaletteOpen(false),
    92
  );
  useBackHandler(
    Boolean(viewingPdfGuideline),
    () => {
      setViewingPdfGuideline(null);
      setPdfInitialPage(undefined);
    },
    90
  );
  useBackHandler(
    editingProtocol !== null,
    () => {
      const intercepted = protocolEditorBackHandlerRef.current?.() ?? false;
      if (intercepted) return true;
      handleCancelEditProtocol();
      return true;
    },
    60
  );

  const handleBackStep = useCallback((): boolean => {
    const stack = activityStackRef.current;

    // 1. Pop previous activity snapshot if available
    while (stack.length > 0) {
      const prev = stack.pop()!;
      if (
        prev.viewingProtocolId &&
        !latestNavStateRef.current.protocols.some(
          (p) => p.id === prev.viewingProtocolId
        )
      ) {
        continue;
      }

      const wasViewing = latestNavStateRef.current.viewingProtocol !== null;
      const isChangingTab =
        prev.activeTab !== latestNavStateRef.current.activeTab;

      if (wasViewing && !prev.viewingProtocolId) {
        runViewTransition(() => restoreActivitySnapshot(prev), 'zoom-out');
      } else if (isChangingTab) {
        runViewTransition(() => restoreActivitySnapshot(prev), 'tab');
      } else {
        restoreActivitySnapshot(prev);
      }
      return true;
    }

    // 2. Fallback step-back from non-root states (e.g. after session restore or new protocol)
    const s = latestNavStateRef.current;
    if (s.viewingProtocol !== null) {
      handleCloseProtocol();
      return true;
    }
    if (s.activeTab === 'search' && s.searchSpecFilter) {
      setSearchSpecFilter('');
      return true;
    }
    if (
      s.activeTab === 'search' &&
      (s.searchDeptFilter || s.searchQuery || s.searchPinnedOnly)
    ) {
      setSearchDeptFilter('');
      setSearchQuery('');
      setSearchPinnedOnly(false);
      return true;
    }
    if (s.activeTab === 'drugs' && (s.drugSelectedClass || s.drugSearchQuery)) {
      setDrugSelectedClass('');
      setDrugSearchQuery('');
      return true;
    }
    if (s.activeTab === 'guidelines' && s.guidelinesCategory !== 'all') {
      setGuidelinesCategory('all');
      return true;
    }
    if (s.activeTab === 'manage' && s.manageSubTab !== 'departments') {
      setManageSubTab('departments');
      return true;
    }
    if (s.activeTab !== 'home') {
      runViewTransition(() => {
        clearAddSignals();
        setActiveTab('home');
      }, 'tab');
      if (typeof window !== 'undefined') {
        window.scrollTo(0, 0);
      }
      return true;
    }

    // 3. Already at Root Home
    return false;
  }, [clearAddSignals, handleCloseProtocol, restoreActivitySnapshot]);

  const armDoubleBackExit = useCallback(() => {
    exitArmedRef.current = true;
    showToast('Press back again to exit');
    if (exitTimeoutRef.current !== null) {
      window.clearTimeout(exitTimeoutRef.current);
    }
    exitTimeoutRef.current = window.setTimeout(() => {
      exitArmedRef.current = false;
      exitTimeoutRef.current = null;
      if (typeof window !== 'undefined') {
        const idx =
          typeof window.history.state?.rxIdx === 'number'
            ? window.history.state.rxIdx
            : 0;
        if (idx <= 0) {
          pushHistoryEntry(true);
        }
      }
    }, 2200);
  }, [pushHistoryEntry, showToast]);

  const handleBackStepRef = useRef(handleBackStep);
  handleBackStepRef.current = handleBackStep;
  const armDoubleBackExitRef = useRef(armDoubleBackExit);
  armDoubleBackExitRef.current = armDoubleBackExit;
  const triggerNativeAndroidExitRef = useRef(triggerNativeAndroidExit);
  triggerNativeAndroidExitRef.current = triggerNativeAndroidExit;
  const backNavRef = useRef(backNav);
  backNavRef.current = backNav;
  const pushHistoryEntryRef = useRef(pushHistoryEntry);
  pushHistoryEntryRef.current = pushHistoryEntry;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    backNavRef.current?.setOnLayerActivated(() => {
      pushHistoryEntryRef.current();
    });

    // Establish base root anchor (rxIdx: 0) and initial in-app guard (rxIdx: 1)
    // so Android WebView canGoBack() is true from launch.
    try {
      const existingIdx = window.history.state?.rxIdx;
      if (typeof existingIdx !== 'number') {
        window.history.replaceState({ rxRoot: true, rxIdx: 0 }, '');
        window.history.pushState({ rxGuard: true, rxApp: true, rxIdx: 1 }, '');
        historySeqRef.current = 1;
      } else if (existingIdx <= 0) {
        window.history.pushState({ rxGuard: true, rxApp: true, rxIdx: 1 }, '');
        historySeqRef.current = 1;
      } else {
        historySeqRef.current = existingIdx;
      }
    } catch {
      // ignore sandboxed history restrictions
    }

    const handleNativeBackDispatch = (): boolean => {
      if (exitArmedRef.current) {
        exitArmedRef.current = false;
        if (exitTimeoutRef.current !== null) {
          window.clearTimeout(exitTimeoutRef.current);
          exitTimeoutRef.current = null;
        }
        triggerNativeAndroidExitRef.current();
        return true;
      }

      if (backNavRef.current?.dispatchBack()) {
        return true;
      }
      if (handleBackStepRef.current()) {
        return true;
      }

      armDoubleBackExitRef.current();
      return true;
    };

    const ensureRootGuardOnGesture = () => {
      if (exitArmedRef.current) return;
      const currentIdx =
        typeof window.history.state?.rxIdx === 'number'
          ? window.history.state.rxIdx
          : 0;
      if (currentIdx === 0) {
        hasUserActivatedHistoryRef.current = true;
        pushHistoryEntryRef.current(true);
        return;
      }
      if (!hasUserActivatedHistoryRef.current && currentIdx === 1) {
        hasUserActivatedHistoryRef.current = true;
        pushHistoryEntryRef.current(true);
      }
    };

    const onPopState = () => {
      if (pendingGesturePushRef.current !== null) {
        window.clearTimeout(pendingGesturePushRef.current);
        pendingGesturePushRef.current = null;
      }

      if (
        ignoringRootSyncUntilRef.current > Date.now() &&
        window.history.state?.rxRoot
      ) {
        ignoringRootSyncUntilRef.current = 0;
        return;
      }
      ignoringRootSyncUntilRef.current = 0;

      if (exitArmedRef.current) {
        exitArmedRef.current = false;
        if (exitTimeoutRef.current !== null) {
          window.clearTimeout(exitTimeoutRef.current);
          exitTimeoutRef.current = null;
        }
        triggerNativeAndroidExitRef.current();
        return;
      }

      const handled =
        Boolean(backNavRef.current?.dispatchBack()) ||
        handleBackStepRef.current();

      const landedIdx =
        typeof window.history.state?.rxIdx === 'number'
          ? window.history.state.rxIdx
          : 0;

      if (handled) {
        // Keep Android WebView canGoBack() true whenever we remain inside the app
        if (landedIdx <= 0) {
          historySeqRef.current = 0;
          pushHistoryEntryRef.current(true);
        }
        return;
      }

      // Already at Root Home: show double-back toast and align WebView to rxRoot (rxIdx: 0)
      armDoubleBackExitRef.current();
      if (landedIdx > 0) {
        ignoringRootSyncUntilRef.current = Date.now() + 250;
        try {
          window.history.go(-landedIdx);
        } catch {
          ignoringRootSyncUntilRef.current = 0;
        }
      }
    };

    const onNativeBackEvent = (e: Event) => {
      if (typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      handleNativeBackDispatch();
    };

    window.addEventListener('popstate', onPopState);
    document.addEventListener('backbutton', onNativeBackEvent, false);
    window.addEventListener('touchend', ensureRootGuardOnGesture, {
      passive: true,
      capture: true,
    });
    window.addEventListener('click', ensureRootGuardOnGesture, {
      passive: true,
      capture: true,
    });
    window.addEventListener('keydown', ensureRootGuardOnGesture, {
      passive: true,
      capture: true,
    });

    // Register Capacitor Android hardware back listener when running inside Capacitor shell
    let disposed = false;
    let capacitorListenerHandle: { remove?: () => Promise<void> | void } | null = null;
    const capApp = (
      window as Window & {
        Capacitor?: {
          Plugins?: {
            App?: {
              addListener?: (
                eventName: 'backButton',
                cb: () => void
              ) =>
                | Promise<{ remove?: () => Promise<void> | void }>
                | { remove?: () => Promise<void> | void };
            };
          };
        };
      }
    ).Capacitor?.Plugins?.App;

    if (capApp?.addListener) {
      Promise.resolve(capApp.addListener('backButton', handleNativeBackDispatch))
        .then((handle) => {
          if (disposed) {
            void handle?.remove?.();
          } else {
            capacitorListenerHandle = handle || null;
          }
        })
        .catch(() => {
          // ignore if Capacitor App plugin is not registered
        });
    }

    const win = window as Window & {
      __rxHandleAndroidBack?: () => boolean;
    };
    win.__rxHandleAndroidBack = handleNativeBackDispatch;

    return () => {
      disposed = true;
      backNavRef.current?.setOnLayerActivated(null);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('backbutton', onNativeBackEvent, false);
      window.removeEventListener('touchend', ensureRootGuardOnGesture, true);
      window.removeEventListener('click', ensureRootGuardOnGesture, true);
      window.removeEventListener('keydown', ensureRootGuardOnGesture, true);
      void capacitorListenerHandle?.remove?.();
      if (win.__rxHandleAndroidBack === handleNativeBackDispatch) {
        delete win.__rxHandleAndroidBack;
      }
    };
  }, []);

  if (!isInitialized) {
    return <div className="min-h-screen bg-[var(--bg-canvas)]" />;
  }

  const isEditing = editingProtocol !== null;

  return (
    <MotionConfig reducedMotion="user">
      {/* iOS-Style Spatial Stacked Depth Stage (recedes smoothly whenever a sheet or modal opens) */}
      <div className="app-spatial-stage min-h-screen flex flex-col md:flex-row bg-[var(--bg-canvas)] text-[var(--text-primary)] relative">
        {/* Living Workspace-Aware Ambient Illumination */}
        {!isEditing && <AmbientBackdrop activeTab={activeTab} />}

        {/* Persistent Sidebar (Desktop) & Top App Bar (Mobile) — hidden in distraction-free editor */}
        {!isEditing && (
          <Header
            settings={settings}
            activeTab={activeTab}
            onNavigate={handleTabChange}
            onToggleTheme={handleToggleTheme}
            isDark={isDarkMode}
            isSidebarCollapsed={isSidebarCollapsed}
            onToggleSidebarCollapse={handleToggleSidebarCollapse}
            totalProtocolsCount={protocols.length}
            drugsCount={drugs.length}
            guidelinesCount={guidelines.length}
            viewingProtocolTitle={isInSplitProtocolMode ? null : viewingProtocol?.title}
            isEditingProtocol={false}
            onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
            isCreateMenuOpen={isFabMenuOpen}
            onCreateMenuOpenChange={setIsFabMenuOpen}
            onNewProtocol={handleNewProtocol}
            onNewDrug={handleStartAddDrug}
            onNewGuideline={handleStartAddGuideline}
          />
        )}

        {/* Mobile Bottom Navigation (Hidden when editing or reading a protocol for distraction-free focus) */}
        {!isEditing && (
          <Navigation
            activeTab={activeTab}
            onNavigate={handleTabChange}
            accentColor={settings.accentColor}
            hiddenOnMobile={Boolean(viewingProtocol)}
            isCreateMenuOpen={isFabMenuOpen}
            onToggleCreateMenu={() => setIsFabMenuOpen((prev) => !prev)}
          />
        )}

        {/* Main Content Workspace */}
        <main className="relative z-10 flex-1 min-w-0 flex flex-col">
        {isEditing ? (
          <Suspense fallback={null}>
            <ProtocolEditor
              initialProtocol={editingProtocol === 'new' ? null : editingProtocol}
              departments={departments}
              specialties={specialties}
              drugs={drugs}
              snippets={snippets}
              settings={settings}
              onSave={handleSaveProtocol}
              onQuickCreateDrug={handleQuickCreateDrug}
              onSaveSnippet={handleSaveSnippet}
              onDeleteSnippet={handleDeleteSnippet}
              onRenameSnippet={handleRenameSnippet}
              registerBackHandler={registerProtocolEditorBackHandler}
              onCancel={handleCancelEditProtocol}
            />
          </Suspense>
        ) : viewingProtocol !== null && !isInSplitProtocolMode ? (
          <ProtocolView
            protocol={viewingProtocol}
            departments={departments}
            specialties={specialties}
            drugs={drugs}
            settings={settings}
            isFavorite={favorites.includes(viewingProtocol.id)}
            backLabel={(() => {
              const prev = activityStackRef.current[activityStackRef.current.length - 1];
              if (prev?.viewingProtocolId) return 'Back';
              const tabForLabel = prev?.activeTab ?? activeTab;
              if (tabForLabel === 'search') return 'Protocols';
              if (tabForLabel === 'drugs') return 'Drugs';
              if (tabForLabel === 'guidelines') return 'Guidelines';
              if (tabForLabel === 'manage') return 'Manage';
              return 'Home';
            })()}
            onBack={handleCloseProtocol}
            onToggleFavorite={handleToggleFavoriteProtocol}
            onOpenDrugsTab={() => handleTabChange('drugs')}
            onCopySuccess={showToast}
            onEdit={handleEditProtocol}
            onDuplicate={handleDuplicateProtocol}
            onDelete={handleDeleteProtocol}
            checkedItems={checkedItemsByProtocol[viewingProtocol.id] || {}}
            onCheckedItemsChange={(next) =>
              handleProtocolCheckedChange(viewingProtocol.id, next)
            }
            disableEscapeBack={
              isCommandPaletteOpen ||
              isShortcutsOpen ||
              Boolean(viewingPdfGuideline)
            }
          />
        ) : (
          <div className="w-full flex-1 flex flex-col">
            {activeTab === 'home' && (
              <HomePage
                protocols={protocols}
                drugs={drugs}
                guidelines={guidelines}
                departments={departments}
                specialties={specialties}
                settings={settings}
                favorites={favorites}
                onSelectProtocol={handleSelectProtocol}
                onSelectDrug={handleSelectDrugFromSearch}
                onOpenPdfGuideline={(g) => handleOpenPdf(g)}
                onToggleFavorite={handleToggleFavoriteProtocol}
                onNavigateToTab={(tab) => handleTabChange(tab)}
                onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
                onNewProtocol={handleNewProtocol}
                onCopySuccess={showToast}
              />
            )}

            {activeTab === 'search' &&
              (isDesktopSplit ? (
                /* Desktop / iPad Landscape Master-Detail Split View */
                <div className="flex-1 flex min-w-0 h-screen overflow-hidden">
                  <div className="w-[360px] xl:w-[400px] shrink-0 border-r border-[var(--separator)] overflow-y-auto bg-transparent print:hidden">
                    <SearchPage
                      protocols={protocols}
                      departments={departments}
                      specialties={specialties}
                      settings={settings}
                      favorites={favorites}
                      initialQuery={searchQuery}
                      initialDepartmentId={searchDeptFilter}
                      initialSpecialtyId={searchSpecFilter}
                      initialPinnedOnly={searchPinnedOnly}
                      selectedProtocolId={viewingProtocol?.id}
                      splitPane
                      resetViewSignal={protocolsTabTapCount}
                      onDepartmentChange={handleSearchDeptChange}
                      onSpecialtyChange={handleSearchSpecChange}
                      onPinnedOnlyChange={handleSearchPinnedOnlyChange}
                      onClearAllFilters={handleSearchClearFilters}
                      onSelectProtocol={handleSelectProtocol}
                      onToggleFavorite={handleToggleFavoriteProtocol}
                      onNewProtocol={handleNewProtocol}
                    />
                  </div>
                  <div className="flex-1 min-w-0 overflow-y-auto bg-transparent">
                    {viewingProtocol ? (
                      <ProtocolView
                        protocol={viewingProtocol}
                        departments={departments}
                        specialties={specialties}
                        drugs={drugs}
                        settings={settings}
                        isFavorite={favorites.includes(viewingProtocol.id)}
                        backLabel="Protocols"
                        embeddedInSplit
                        onBack={handleCloseProtocol}
                        onToggleFavorite={handleToggleFavoriteProtocol}
                        onOpenDrugsTab={() => handleTabChange('drugs')}
                        onCopySuccess={showToast}
                        onEdit={handleEditProtocol}
                        onDuplicate={handleDuplicateProtocol}
                        onDelete={handleDeleteProtocol}
                        checkedItems={checkedItemsByProtocol[viewingProtocol.id] || {}}
                        onCheckedItemsChange={(next) =>
                          handleProtocolCheckedChange(viewingProtocol.id, next)
                        }
                        disableEscapeBack={
                          isCommandPaletteOpen ||
                          isShortcutsOpen ||
                          Boolean(viewingPdfGuideline)
                        }
                      />
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center px-8 text-center select-none">
                        <div className="w-12 h-12 rounded-full bg-[var(--bg-surface)] border border-[var(--separator)] flex items-center justify-center text-[var(--text-tertiary)] mb-4 shadow-[var(--shadow-xs)]">
                          <FileText className="w-5 h-5 stroke-[1.75]" />
                        </div>
                        <h2 className="font-display text-[18px] font-bold tracking-[-0.025em] text-[var(--text-primary)]">
                          Select a Protocol
                        </h2>
                        <p className="text-[13px] text-[var(--text-secondary)] max-w-xs mt-1.5 leading-relaxed">
                          Choose any protocol from the list to view dosing, tables, and checklists side by side.
                        </p>
                        <div className="flex items-center gap-2.5 mt-5">
                          <button
                            type="button"
                            onClick={handleNewProtocol}
                            className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-full text-[13px] font-semibold transition-all cursor-pointer ${
                              (
                                ACCENT_COLOR_CLASSES[settings.accentColor] ||
                                ACCENT_COLOR_CLASSES.violet ||
                                ACCENT_COLOR_CLASSES.blue
                              ).button
                            }`}
                          >
                            <Plus className="w-4 h-4 stroke-[2.2]" />
                            <span>New Protocol</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsCommandPaletteOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full border border-[var(--separator)] bg-[var(--bg-surface)] hover:bg-[var(--bg-secondary)] text-[13px] font-medium text-[var(--text-primary)] cursor-pointer transition-colors"
                          >
                            <Search className="w-3.5 h-3.5 text-[var(--text-tertiary)]" />
                            <span>Search</span>
                            <kbd className="hidden sm:inline ml-1 font-mono text-[10.5px] text-[var(--text-tertiary)]">
                              ⌘K
                            </kbd>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <SearchPage
                  protocols={protocols}
                  departments={departments}
                  specialties={specialties}
                  settings={settings}
                  favorites={favorites}
                  initialQuery={searchQuery}
                  initialDepartmentId={searchDeptFilter}
                  initialSpecialtyId={searchSpecFilter}
                  initialPinnedOnly={searchPinnedOnly}
                  resetViewSignal={protocolsTabTapCount}
                  onDepartmentChange={handleSearchDeptChange}
                  onSpecialtyChange={handleSearchSpecChange}
                  onPinnedOnlyChange={handleSearchPinnedOnlyChange}
                  onClearAllFilters={handleSearchClearFilters}
                  onSelectProtocol={handleSelectProtocol}
                  onToggleFavorite={handleToggleFavoriteProtocol}
                  onNewProtocol={handleNewProtocol}
                />
              ))}

            {activeTab === 'drugs' && (
              <DrugDatabasePage
                drugs={drugs}
                settings={settings}
                initialQuery={drugSearchQuery}
                initialSelectedClass={drugSelectedClass}
                resetViewSignal={drugsTabTapCount}
                openAddSignal={addDrugSignal}
                onSelectedClassChange={handleDrugClassChange}
                onClearAllFilters={handleDrugClearFilters}
                onSaveDrugs={handleSaveDrugs}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'guidelines' && (
              <GuidelinesPage
                guidelines={guidelines}
                settings={settings}
                openAddSignal={addGuidelineSignal}
                categoryFilter={guidelinesCategory}
                onCategoryFilterChange={handleGuidelinesCategoryChange}
                onSaveGuidelines={handleSaveGuidelines}
                onOpenPdfGuideline={(g) => handleOpenPdf(g)}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'manage' && (
              <Suspense fallback={null}>
                <ManageView
                  departments={departments}
                  specialties={specialties}
                  protocols={protocols}
                  settings={settings}
                  subTab={manageSubTab}
                  onSubTabChange={handleManageSubTabChange}
                  onSaveDepartments={handleSaveDepartments}
                  onSaveSpecialties={handleSaveSpecialties}
                  onSaveSettings={handleSaveSettings}
                  onDataReloadRequired={reloadAllData}
                />
              </Suspense>
            )}
          </div>
        )}
      </main>
      </div>

      {/* Global Master Search (⌘K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        protocols={protocols}
        drugs={drugs}
        guidelines={guidelines}
        departments={departments}
        specialties={specialties}
        accentColor={settings.accentColor}
        onSelectProtocol={handleSelectProtocol}
        onSelectDepartment={handleSelectDepartmentFromHome}
        onSelectSpecialty={handleSelectSpecialtyFromHome}
        onSelectDrug={handleSelectDrugFromSearch}
        onOpenPdfGuideline={(g) => handleOpenPdf(g)}
        onNavigateToTab={handleTabChange}
      />

      {/* Offline In-App Clinical Guideline PDF Viewer */}
      {viewingPdfGuideline && (
        <Suspense fallback={null}>
          <GuidelinePdfViewerModal
            guideline={viewingPdfGuideline}
            settings={settings}
            initialPage={pdfInitialPage}
            onClose={() => {
              setViewingPdfGuideline(null);
              setPdfInitialPage(undefined);
            }}
            onGuidelineUpdated={handleUpdateSingleGuideline}
            onReadingProgress={handlePdfReadingProgress}
          />
        </Suspense>
      )}

      {/* Desktop Keyboard Shortcuts Guide (?) */}
      {isShortcutsOpen && (
        <Suspense fallback={null}>
          <KeyboardShortcutsModal
            isOpen={isShortcutsOpen}
            onClose={() => setIsShortcutsOpen(false)}
            accentColor={settings.accentColor}
          />
        </Suspense>
      )}

      {/* Dynamic Island / Floating Active Context Tray */}
      {(() => {
        let trayProtocolItem: TrayProtocolItem | null = null;
        if (trayProtocolMeta && viewingProtocol?.id !== trayProtocolMeta.protocolId) {
          const foundProtocol = protocols.find((p) => p.id === trayProtocolMeta.protocolId);
          if (foundProtocol) {
            const deptName = departments.find((d) => d.id === foundProtocol.departmentId)?.name;
            const checkedMap = checkedItemsByProtocol[foundProtocol.id] || {};
            let totalChecklistCount = 0;
            let checkedCount = 0;
            (foundProtocol.sections || []).forEach((sec, idx) => {
              if (sec.type === 'checklist' && sec.checklistItems) {
                const secPrefix = sec.id || String(idx);
                sec.checklistItems.forEach((item, i) => {
                  totalChecklistCount += 1;
                  if (checkedMap[`${secPrefix}-${item.id || i}`]) {
                    checkedCount += 1;
                  }
                });
              }
            });
            trayProtocolItem = {
              protocol: foundProtocol,
              departmentName: deptName,
              checkedCount,
              totalChecklistCount,
              updatedAt: trayProtocolMeta.updatedAt,
            };
          }
        }

        const activeTrayPdf =
          trayPdf && guidelines.some((g) => g.id === trayPdf.guideline.id)
            ? trayPdf
            : null;

        const hideTray =
          isEditing ||
          isCommandPaletteOpen ||
          isShortcutsOpen ||
          Boolean(viewingPdfGuideline);

        return (
          <ActiveTray
            protocolItem={trayProtocolItem}
            pdfItem={activeTrayPdf}
            accentColor={settings.accentColor}
            isSidebarCollapsed={isSidebarCollapsed}
            isMobileNavVisible={!isEditing && !viewingProtocol}
            hidden={hideTray}
            onResumeProtocol={handleSelectProtocol}
            onDismissProtocol={() => setTrayProtocolMeta(null)}
            onResumePdf={(g, page) => handleOpenPdf(g, page)}
            onDismissPdf={() => setTrayPdf(null)}
            onDismissAll={() => {
              setTrayProtocolMeta(null);
              setTrayPdf(null);
            }}
          />
        );
      })()}

      {/* Offline Status Pill (auto-shown only when offline) */}
      <OfflineIndicator />

      {/* Interactive Floating Toast Notification (with optional Undo button) */}
      <AnimatePresence>
        {toast && (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`fixed ${
              !isEditing &&
              !isCommandPaletteOpen &&
              !isShortcutsOpen &&
              !isFabMenuOpen &&
              !viewingPdfGuideline &&
              Boolean(
                (trayProtocolMeta && viewingProtocol?.id !== trayProtocolMeta.protocolId) ||
                  trayPdf
              )
                ? 'bottom-[136px] md:bottom-[64px]'
                : 'bottom-[98px] md:bottom-5'
            } ${
              isEditing
                ? 'left-1/2'
                : isSidebarCollapsed
                ? 'left-1/2 md:left-[calc(50%+36px)]'
                : 'left-1/2 md:left-[calc(50%+122px)] lg:left-[calc(50%+126px)]'
            } -translate-x-1/2 z-[90] pointer-events-none px-4 w-full max-w-md flex justify-center print:hidden transition-[left,bottom] duration-300`}
          >
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={SPRING_POP}
              className="pointer-events-auto pl-3.5 pr-2.5 py-2 rounded-full bg-[#111928]/95 text-[#F1F5F9] dark:bg-[#192336]/96 dark:text-[#F1F5F9] text-[13px] font-medium shadow-[0_12px_32px_-8px_rgba(2,6,16,0.48)] backdrop-blur-sm flex items-center gap-2.5 border border-white/12 max-w-full"
            >
              <Check className="w-3.5 h-3.5 text-[#30D158] shrink-0" />
              <span className="truncate pr-1">{toast.message}</span>
              {toast.onUndo && (
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => {
                    triggerHaptic('light');
                    const undoFn = toast.onUndo;
                    setToast(null);
                    if (toastTimerRef.current !== null) {
                      window.clearTimeout(toastTimerRef.current);
                      toastTimerRef.current = null;
                    }
                    undoFn?.();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 h-7 rounded-full bg-white/15 hover:bg-white/24 text-white text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3 h-3 stroke-[2.2]" />
                  <span>{toast.undoLabel || 'Undo'}</span>
                </motion.button>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default function App() {
  return (
    <BackNavigationProvider>
      <AppShell />
    </BackNavigationProvider>
  );
}
