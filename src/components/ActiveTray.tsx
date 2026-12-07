import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  FileText,
  BookOpen,
  X,
  ChevronUp,
  ChevronDown,
  ArrowUpRight,
} from 'lucide-react';
import { AccentColor, Guideline, Protocol } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { triggerHaptic } from '../utils/haptics';
import { useSpecularSpotlight } from '../hooks/useSpecularSpotlight';
import {
  SPRING_TAP,
  SPRING_POP,
  SPRING_ROW,
  TAP_BUTTON,
  TAP_ICON,
  TAP_ROW,
} from '../utils/springs';

export interface TrayProtocolItem {
  protocol: Protocol;
  departmentName?: string;
  checkedCount: number;
  totalChecklistCount: number;
  updatedAt: number;
}

export interface TrayPdfItem {
  guideline: Guideline;
  page: number;
  totalPages: number;
  updatedAt: number;
}

interface ActiveTrayProps {
  protocolItem: TrayProtocolItem | null;
  pdfItem: TrayPdfItem | null;
  accentColor: AccentColor;
  isSidebarCollapsed: boolean;
  isMobileNavVisible: boolean;
  hidden: boolean;
  onResumeProtocol: (protocol: Protocol) => void;
  onDismissProtocol: () => void;
  onResumePdf: (guideline: Guideline, page: number) => void;
  onDismissPdf: () => void;
  onDismissAll: () => void;
}

type TrayEntry =
  | { kind: 'protocol'; updatedAt: number; data: TrayProtocolItem }
  | { kind: 'pdf'; updatedAt: number; data: TrayPdfItem };

export const ActiveTray: React.FC<ActiveTrayProps> = ({
  protocolItem,
  pdfItem,
  accentColor,
  isSidebarCollapsed,
  isMobileNavVisible,
  hidden,
  onResumeProtocol,
  onDismissProtocol,
  onResumePdf,
  onDismissPdf,
  onDismissAll,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const spotlight = useSpecularSpotlight();

  const accent =
    ACCENT_COLOR_CLASSES[accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const entries: TrayEntry[] = [];
  if (protocolItem) {
    entries.push({ kind: 'protocol', updatedAt: protocolItem.updatedAt, data: protocolItem });
  }
  if (pdfItem) {
    entries.push({ kind: 'pdf', updatedAt: pdfItem.updatedAt, data: pdfItem });
  }

  entries.sort((a, b) => b.updatedAt - a.updatedAt);

  useEffect(() => {
    if (entries.length === 0 || hidden) {
      setIsExpanded(false);
    }
  }, [entries.length, hidden]);

  useEffect(() => {
    if (!isExpanded) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsExpanded(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isExpanded]);

  if (hidden || entries.length === 0) return null;

  const primary = entries[0];
  const extraCount = entries.length - 1;

  const handlePrimaryQuickAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic('light');
    if (primary.kind === 'protocol') {
      setIsExpanded(false);
      onResumeProtocol(primary.data.protocol);
    } else {
      setIsExpanded(false);
      onResumePdf(primary.data.guideline, primary.data.page);
    }
  };

  const renderPrimaryCompact = () => {
    if (primary.kind === 'protocol') {
      const { protocol, departmentName, checkedCount, totalChecklistCount } = primary.data;
      const meta =
        totalChecklistCount > 0
          ? `${checkedCount}/${totalChecklistCount} done`
          : departmentName || 'Protocol';
      return {
        icon: FileText,
        iconBg: `${accent.softBg} ${accent.text}`,
        title: protocol.title,
        meta,
        quickLabel: 'Resume',
      };
    }

    const { guideline, page, totalPages } = primary.data;
    const meta = totalPages > 0 ? `p. ${page}/${totalPages}` : 'PDF';
    return {
      icon: BookOpen,
      iconBg: 'bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300',
      title: guideline.name,
      meta,
      quickLabel: 'Resume',
    };
  };

  const compact = renderPrimaryCompact();
  const PrimaryIcon = compact.icon;

  const positionClass = isMobileNavVisible
    ? 'bottom-[calc(max(12px,env(safe-area-inset-bottom))+82px)] md:bottom-4'
    : 'bottom-[max(14px,env(safe-area-inset-bottom))] md:bottom-4';

  const centerOffsetClass = isSidebarCollapsed
    ? 'left-1/2 md:left-[calc(50%+36px)]'
    : 'left-1/2 md:left-[calc(50%+122px)] lg:left-[calc(50%+126px)]';

  return (
    <div
      ref={containerRef}
      className={`fixed ${positionClass} ${centerOffsetClass} -translate-x-1/2 z-[45] px-3 w-full max-w-[400px] flex justify-center pointer-events-none print:hidden transition-[left,bottom] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
    >
      <AnimatePresence mode="wait" initial={false}>
      {isExpanded ? (
        /* Expanded Dynamic Island Card */
        <motion.div
          key="active-tray-expanded"
          role="region"
          aria-label="Active Clinical Session"
          initial={{ opacity: 0, y: 12, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.95 }}
          transition={SPRING_POP}
          {...spotlight}
          className="pointer-events-auto w-full rounded-[26px] glass-dock specular-card overflow-hidden origin-bottom"
        >
          {/* Header */}
          <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3 pb-2.5 border-b border-[var(--separator)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-[13px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                Active Session
              </span>
              <span className="text-[12px] text-[var(--text-tertiary)] tabular-nums">
                · {entries.length} {entries.length === 1 ? 'item' : 'items'}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {entries.length > 1 && (
                <motion.button
                  type="button"
                  whileTap={TAP_BUTTON}
                  transition={SPRING_TAP}
                  onClick={() => {
                    triggerHaptic('light');
                    setIsExpanded(false);
                    onDismissAll();
                  }}
                  className="px-2.5 h-7 rounded-full text-[11.5px] font-medium text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Clear all
                </motion.button>
              )}
              <motion.button
                type="button"
                whileTap={TAP_ICON}
                transition={SPRING_TAP}
                onClick={() => {
                  triggerHaptic('light');
                  setIsExpanded(false);
                }}
                aria-label="Collapse active tray"
                className="w-7 h-7 rounded-full bg-[var(--bg-secondary)]/85 hover:bg-[var(--bg-tertiary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.button>
            </div>
          </div>

          {/* Active Session Items */}
          <div className="relative z-10 divide-y divide-[var(--separator)] max-h-[52dvh] overflow-y-auto">
            {entries.map((entry) => {
              if (entry.kind === 'protocol') {
                const { protocol, departmentName, checkedCount, totalChecklistCount } = entry.data;
                const progressPct =
                  totalChecklistCount > 0
                    ? Math.round((checkedCount / totalChecklistCount) * 100)
                    : 0;
                return (
                  <div key={`tray-prot-${protocol.id}`} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2.5">
                      <motion.button
                        type="button"
                        whileTap={TAP_ROW}
                        transition={SPRING_ROW}
                        onClick={() => {
                          triggerHaptic('light');
                          setIsExpanded(false);
                          onResumeProtocol(protocol);
                        }}
                        className="flex items-start gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                      >
                        <span
                          className={`w-9 h-9 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0 mt-0.5`}
                        >
                          <FileText className="w-4 h-4 stroke-[1.9]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block font-display text-[14px] font-semibold text-[var(--text-primary)] group-hover:underline truncate">
                            {protocol.title}
                          </span>
                          <span className="block text-[12px] text-[var(--text-secondary)] truncate tabular-nums mt-0.5">
                            {departmentName || 'Clinical Protocol'}
                            {totalChecklistCount > 0 && (
                              <>
                                <span aria-hidden="true" className="mx-1.5 text-[var(--text-tertiary)]">
                                  ·
                                </span>
                                <span>
                                  {checkedCount}/{totalChecklistCount} steps checked
                                </span>
                              </>
                            )}
                          </span>
                        </div>
                      </motion.button>

                      <div className="flex items-center gap-1 shrink-0">
                        <motion.button
                          type="button"
                          whileTap={TAP_BUTTON}
                          transition={SPRING_TAP}
                          onClick={() => {
                            triggerHaptic('light');
                            setIsExpanded(false);
                            onResumeProtocol(protocol);
                          }}
                          className={`inline-flex items-center gap-1 px-3 h-8 rounded-full ${accent.button} text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap`}
                        >
                          <span>Resume</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={TAP_ICON}
                          transition={SPRING_TAP}
                          onClick={() => {
                            triggerHaptic('light');
                            onDismissProtocol();
                          }}
                          aria-label="Remove protocol from active tray"
                          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </motion.button>
                      </div>
                    </div>

                    {totalChecklistCount > 0 && (
                      <div className="pl-12 pr-1">
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-secondary)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${accent.bg} transition-[width] duration-300`}
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              const { guideline, page, totalPages } = entry.data;
              return (
                <div
                  key={`tray-pdf-${guideline.id}`}
                  className="p-3.5 flex items-center justify-between gap-2.5"
                >
                  <motion.button
                    type="button"
                    whileTap={TAP_ROW}
                    transition={SPRING_ROW}
                    onClick={() => {
                      triggerHaptic('light');
                      setIsExpanded(false);
                      onResumePdf(guideline, page);
                    }}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left group cursor-pointer"
                  >
                    <span className="w-9 h-9 rounded-full bg-indigo-500/12 text-indigo-600 dark:bg-indigo-400/18 dark:text-indigo-300 flex items-center justify-center shrink-0">
                      <BookOpen className="w-4 h-4 stroke-[1.9]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block font-display text-[14px] font-semibold text-[var(--text-primary)] group-hover:underline truncate">
                        {guideline.name}
                      </span>
                      <span className="block text-[12px] text-[var(--text-secondary)] tabular-nums mt-0.5">
                        Offline PDF
                        {totalPages > 0 ? ` · Page ${page} of ${totalPages}` : ''}
                      </span>
                    </div>
                  </motion.button>

                  <div className="flex items-center gap-1 shrink-0">
                    <motion.button
                      type="button"
                      whileTap={TAP_BUTTON}
                      transition={SPRING_TAP}
                      onClick={() => {
                        triggerHaptic('light');
                        setIsExpanded(false);
                        onResumePdf(guideline, page);
                      }}
                      className="inline-flex items-center gap-1 px-3 h-8 rounded-full bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={TAP_ICON}
                      transition={SPRING_TAP}
                      onClick={() => {
                        triggerHaptic('light');
                        onDismissPdf();
                      }}
                      aria-label="Remove PDF from active tray"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </motion.button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        /* Compact Floating Dynamic Island Pill */
        <motion.div
          key="active-tray-compact"
          initial={{ opacity: 0, y: 12, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.94 }}
          whileTap={TAP_ROW}
          transition={SPRING_POP}
          {...spotlight}
          onClick={() => {
            triggerHaptic('light');
            setIsExpanded(true);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerHaptic('light');
              setIsExpanded(true);
            }
          }}
          aria-label={`Active session: ${compact.title}. Tap to expand.`}
          className={`pointer-events-auto inline-flex items-center gap-1.5 pl-1.5 pr-1 min-h-[38px] sm:min-h-[40px] max-w-full rounded-full glass-dock specular-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${accent.ring}`}
        >
          {/* Icon */}
          <span
            className={`relative z-10 w-6 h-6 rounded-full ${compact.iconBg} flex items-center justify-center shrink-0`}
          >
            <PrimaryIcon className="w-3.5 h-3.5 stroke-[2.1]" />
          </span>

          {/* Title & Unboxed Quiet Metadata */}
          <div className="relative z-10 flex items-center gap-1.5 min-w-0 pr-0.5">
            <span className="font-display text-[13px] font-semibold tracking-[-0.01em] text-[var(--text-primary)] truncate max-w-[138px] sm:max-w-[180px]">
              {compact.title}
            </span>
            <span
              aria-hidden="true"
              className="text-[var(--text-tertiary)] text-[11px] shrink-0"
            >
              ·
            </span>
            <span className="text-[11.5px] font-medium text-[var(--text-secondary)] tabular-nums whitespace-nowrap shrink-0">
              {compact.meta}
            </span>
            {extraCount > 0 && (
              <span className="text-[11px] font-semibold text-[var(--text-tertiary)] tabular-nums whitespace-nowrap shrink-0">
                +{extraCount}
              </span>
            )}
          </div>

          {/* 1-Tap Quick Action (Resume) */}
          <motion.button
            type="button"
            whileTap={TAP_BUTTON}
            transition={SPRING_TAP}
            onClick={handlePrimaryQuickAction}
            className={`relative z-10 inline-flex items-center gap-1 px-2.5 h-7 rounded-full text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${accent.softBg} ${accent.text} hover:opacity-90`}
            aria-label={compact.quickLabel}
          >
            <ArrowUpRight className="w-3 h-3" />
            <span>{compact.quickLabel}</span>
          </motion.button>

          {/* Expand hint chevron */}
          <span
            aria-hidden="true"
            className="relative z-10 hidden sm:inline-flex items-center justify-center w-5 h-5 text-[var(--text-tertiary)] shrink-0"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </span>

          {/* Dismiss Button */}
          <motion.button
            type="button"
            whileTap={TAP_ICON}
            transition={SPRING_TAP}
            onClick={(e) => {
              e.stopPropagation();
              triggerHaptic('light');
              if (entries.length === 1) {
                onDismissAll();
              } else if (primary.kind === 'protocol') {
                onDismissProtocol();
              } else {
                onDismissPdf();
              }
            }}
            aria-label="Dismiss active tray"
            className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </motion.button>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
