import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Printer,
  X,
  Check,
  AlertTriangle,
  Square,
  Info,
  Loader2,
} from 'lucide-react';
import {
  AppSettings,
  Department,
  Protocol,
  Specialty,
  TableContent,
} from '../types';
import { FormattedContent } from './FormattedContent';
import { exportProtocolToPdf } from '../utils/protocolPdf';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import {
  isAndroidAppRuntime,
  isAndroidDevice,
  isPrintDialogSupported,
} from '../utils/androidRuntime';

interface ProtocolPrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  protocol: Protocol;
  department?: Department;
  specialty?: Specialty;
  settings: AppSettings;
  onNotify?: (msg: string) => void;
}

export const ProtocolPrintPreviewModal: React.FC<ProtocolPrintPreviewModalProps> = ({
  isOpen,
  onClose,
  protocol,
  department,
  specialty,
  settings,
  onNotify,
}) => {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setStatusBanner(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isAndroidRuntime = isAndroidAppRuntime() || isAndroidDevice();
  const canPrint = isPrintDialogSupported();

  const accent =
    ACCENT_COLOR_CLASSES[settings.accentColor] ||
    ACCENT_COLOR_CLASSES.violet ||
    ACCENT_COLOR_CLASSES.blue;

  const sortedSections = [...(protocol.sections || [])].sort(
    (a, b) => a.order - b.order
  );

  const formattedDate = new Date(
    protocol.updatedAt || protocol.createdAt
  ).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const printedDateLabel = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    setStatusBanner(null);
    try {
      const { filename, pageCount, method } = await exportProtocolToPdf({
        protocol,
        department,
        specialty,
        settings,
      });
      if (method === 'cancelled') {
        return;
      }
      const msg =
        method === 'shared'
          ? `Shared ${filename} (${pageCount} page${pageCount === 1 ? '' : 's'})`
          : `Saved ${filename} (${pageCount} page${pageCount === 1 ? '' : 's'})`;
      setStatusBanner({ tone: 'success', text: msg });
      onNotify?.(msg);
    } catch {
      setStatusBanner({
        tone: 'error',
        text: 'Could not generate PDF file on this device.',
      });
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleNativePrint = () => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    setStatusBanner(null);

    const previousTitle = document.title;
    const brandName = settings.appName || 'Rx Protocol';
    document.title = `${protocol.title} — ${brandName}`;

    let printTriggered = false;
    let restored = false;

    const onBeforePrint = () => {
      printTriggered = true;
    };

    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      document.title = previousTitle;
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', restoreTitle);
    };

    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    window.addEventListener('afterprint', restoreTitle, { once: true });

    try {
      window.print();
    } catch {
      printTriggered = false;
    }

    setTimeout(() => {
      if (!printTriggered) {
        setStatusBanner({
          tone: 'info',
          text: 'System print dialog is unavailable here — use Save / Share PDF instead.',
        });
      }
      restoreTitle();
    }, 450);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex flex-col glass-backdrop print:hidden"
      onClick={onClose}
    >
      {/* Modal Action Header */}
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Clinical Document Print and PDF Preview"
        className="w-full max-w-[880px] mx-auto my-0 sm:my-5 flex-1 min-h-0 flex flex-col glass-layer-modal sm:rounded-[20px] sm:border overflow-hidden apple-modal-enter"
      >
        <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-[var(--separator)] bg-[var(--bg-surface)] md:bg-[var(--glass-bg-3-header)] md:backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-[15.5px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate">
              {isAndroidRuntime ? 'Clinical Document (PDF)' : 'Clinical Document (Print / PDF)'}
            </h2>
            <p className="text-[12px] text-[var(--text-secondary)] truncate">
              Standardized light-paper A4 layout · {isAndroidRuntime ? 'Ready to save or share' : 'Ready to save or print'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canPrint && (
              <button
                type="button"
                onClick={handleNativePrint}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-[10px] border border-[var(--separator-strong)] bg-[var(--bg-secondary)] hover:bg-[var(--bg-tertiary)] text-[13px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer active:scale-95"
              >
                <Printer className="w-4 h-4 text-[var(--text-secondary)]" />
                <span>Print</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-[10px] text-[13px] font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-60 ${accent.button}`}
            >
              {isGeneratingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {isGeneratingPdf
                  ? 'Generating...'
                  : isAndroidRuntime
                  ? 'Save / Share PDF'
                  : 'Download PDF'}
              </span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-[10px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors cursor-pointer"
              aria-label="Close preview"
              title="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Feedback Banner */}
        {statusBanner && (
          <div
            role="status"
            className={`shrink-0 px-4 sm:px-6 py-2.5 text-[12.5px] font-medium flex items-center gap-2 border-b ${
              statusBanner.tone === 'success'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                : statusBanner.tone === 'error'
                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25'
                : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
            }`}
          >
            {statusBanner.tone === 'success' ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {/* Standardized A4 Light-Paper Preview Canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-200/80 dark:bg-slate-950/75 p-3 sm:p-7">
          <div className="clinical-paper-light max-w-[760px] mx-auto bg-white text-slate-900 rounded-md shadow-lg border border-slate-300 px-5 sm:px-10 py-6 sm:py-9 space-y-5">
            {/* Letterhead */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-3.5">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[14px] font-bold tracking-tight text-slate-900 uppercase">
                  {settings.appName || 'Rx Protocol'}
                </div>
                <div className="text-[11.5px] text-slate-600">
                  {settings.appSubtitle || 'Standardized Clinical Reference Protocol'}
                </div>
              </div>
              <div className="text-left sm:text-right text-[11.5px] text-slate-700 tabular-nums leading-snug shrink-0">
                <div>
                  <span className="font-semibold text-slate-900">Department:</span>{' '}
                  {department ? department.name : 'General'}
                  {specialty ? ` / ${specialty.name}` : ''}
                </div>
                <div>
                  <span className="font-semibold text-slate-900">Updated:</span>{' '}
                  {formattedDate}
                  <span className="mx-1.5 text-slate-400">·</span>
                  <span className="font-semibold text-slate-900">Printed:</span>{' '}
                  {printedDateLabel}
                </div>
              </div>
            </div>

            {/* Title & Keywords */}
            <header className="space-y-2 border-b border-slate-300 pb-3.5">
              <h1 className="font-display font-bold text-[22px] sm:text-[26px] text-slate-950 tracking-[-0.02em] leading-[1.15]">
                {protocol.title}
              </h1>
              {protocol.keywords && protocol.keywords.length > 0 && (
                <p className="text-[12px] text-slate-600 leading-relaxed">
                  <span className="font-semibold text-slate-700">Keywords: </span>
                  {protocol.keywords.join(' · ')}
                </p>
              )}
            </header>

            {/* Standardized Light-Paper Body */}
            <div className="space-y-5 text-slate-900">
              {sortedSections.map((section, idx) => {
                const hasExplicitTitle =
                  section.title &&
                  section.title !== 'Clinical Protocol' &&
                  section.title !== 'Protocol Guidance' &&
                  sortedSections.length > 1;
                const isWarning = section.type === 'warning';

                return (
                  <section
                    key={section.id || idx}
                    className={
                      isWarning
                        ? 'rounded-lg border border-amber-500/60 bg-amber-50 px-4 py-3 space-y-1.5'
                        : 'space-y-2'
                    }
                  >
                    {hasExplicitTitle && (
                      <h2
                        className={
                          isWarning
                            ? 'flex items-center gap-1.5 font-display text-[14.5px] font-bold text-amber-900'
                            : 'font-display text-[15.5px] font-bold text-slate-900 border-b border-slate-200 pb-1'
                        }
                      >
                        {isWarning && (
                          <AlertTriangle
                            className="w-4 h-4 shrink-0 text-amber-700"
                            aria-hidden="true"
                          />
                        )}
                        <span>{section.title}</span>
                      </h2>
                    )}

                    {section.type !== 'checklist' &&
                      section.type !== 'table' &&
                      !Array.isArray(section.content) &&
                      (section.type === 'text' ||
                        section.type === 'warning' ||
                        typeof section.content === 'string') && (
                        <div className="text-slate-900">
                          <FormattedContent
                            content={String(section.content || '')}
                            variant={isWarning ? 'warning' : 'text'}
                            paperMode
                            className="text-[13.5px] leading-[1.6]"
                          />
                        </div>
                      )}

                    {Array.isArray(section.content) && (
                      section.type === 'numbered' ? (
                        <ol className="list-decimal pl-5 space-y-1 text-[13.5px] text-slate-900">
                          {section.content.map((item, i) => (
                            <li key={i} className="leading-relaxed">
                              {item}
                            </li>
                          ))}
                        </ol>
                      ) : (
                        <ul className="list-disc pl-5 space-y-1 text-[13.5px] text-slate-900">
                          {section.content.map((item, i) => (
                            <li key={i} className="leading-relaxed">
                              {item}
                            </li>
                          ))}
                        </ul>
                      )
                    )}

                    {section.type === 'table' &&
                      typeof section.content === 'object' &&
                      !Array.isArray(section.content) && (
                        <div className="overflow-x-auto rounded border border-slate-300 my-2">
                          {(() => {
                            const table = section.content as TableContent;
                            const headers = table.headers || [];
                            const rows = table.rows || [];
                            return (
                              <table className="w-full text-[12.5px] text-left border-collapse tabular-nums">
                                {headers.length > 0 && (
                                  <thead>
                                    <tr className="bg-slate-100 border-b border-slate-300">
                                      {headers.map((h, i) => (
                                        <th
                                          key={i}
                                          className="px-3 py-2 text-left font-semibold text-slate-900 border-r last:border-r-0 border-slate-300"
                                        >
                                          {h}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                )}
                                <tbody className="divide-y divide-slate-200">
                                  {rows.map((row, rIdx) => (
                                    <tr key={rIdx} className="even:bg-slate-50/70">
                                      {row.map((cell, cIdx) => (
                                        <td
                                          key={cIdx}
                                          className="px-3 py-2 text-left text-slate-900 border-r last:border-r-0 border-slate-200 align-top"
                                        >
                                          {cell}
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            );
                          })()}
                        </div>
                      )}

                    {section.type === 'checklist' && section.checklistItems && (
                      <ul className="space-y-1.5 my-1">
                        {section.checklistItems.map((item, i) => (
                          <li
                            key={item.id || i}
                            className="flex items-start gap-2 text-[13.5px] text-slate-900"
                          >
                            <Square
                              className="w-3.5 h-3.5 text-slate-500 mt-1 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="leading-relaxed">{item.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                );
              })}
            </div>

            {/* Footer */}
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-300 pt-3 mt-6 text-[11px] text-slate-600">
              <span>
                Clinical Reference Document · Verify patient-specific dosing, renal function, and allergies prior to administration.
              </span>
              <span className="font-mono shrink-0">
                {settings.appName || 'Rx Protocol'} · {formattedDate}
              </span>
            </footer>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
