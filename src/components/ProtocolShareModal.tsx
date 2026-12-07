import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Share2,
  X,
  Copy,
  Check,
  MessageSquare,
  FileText,
} from 'lucide-react';
import { Protocol, Department, Specialty, AccentColor } from '../types';
import { ACCENT_COLOR_CLASSES } from '../utils/theme';
import { useSpatialDepth } from '../utils/spatialDepth';
import { triggerHaptic } from '../utils/haptics';
import {
  formatProtocolForWhatsApp,
  formatProtocolForPlainText,
} from '../utils/protocolShare';

interface ProtocolShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  protocol: Protocol;
  department?: Department;
  specialty?: Specialty;
  accentColor?: AccentColor;
  onNotify?: (msg: string) => void;
}

type CopyFormatMode = 'whatsapp' | 'plain';

export const ProtocolShareModal: React.FC<ProtocolShareModalProps> = ({
  isOpen,
  onClose,
  protocol,
  department,
  specialty,
  accentColor = 'blue',
  onNotify,
}) => {
  const accent =
    ACCENT_COLOR_CLASSES[accentColor] || ACCENT_COLOR_CLASSES.blue;

  const [formatMode, setFormatMode] = useState<CopyFormatMode>('whatsapp');
  const [copiedText, setCopiedText] = useState(false);

  useSpatialDepth(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setCopiedText(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  const formattedText = useMemo(() => {
    if (!isOpen) return '';
    return formatMode === 'whatsapp'
      ? formatProtocolForWhatsApp(protocol, department, specialty)
      : formatProtocolForPlainText(protocol, department, specialty);
  }, [isOpen, formatMode, protocol, department, specialty]);

  const canNativeShareText =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCopyCleanText = () => {
    triggerHaptic('light');
    navigator.clipboard?.writeText(formattedText).catch(() => {});
    setCopiedText(true);
    onNotify?.(
      formatMode === 'whatsapp'
        ? 'Copied WhatsApp-ready protocol'
        : 'Copied clean plain text'
    );
    window.setTimeout(() => setCopiedText(false), 1800);
  };

  const handleNativeShareText = async () => {
    if (!canNativeShareText) return;
    triggerHaptic('light');
    try {
      await navigator.share({
        title: protocol.title,
        text: formattedText,
      });
    } catch {
      // user cancelled native share sheet
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center sm:p-5 glass-backdrop print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="protocol-share-title"
        className="w-full sm:max-w-[540px] max-h-[90dvh] flex flex-col rounded-t-[26px] sm:rounded-[24px] glass-layer-modal border-t sm:border overflow-hidden safe-area-inset-bottom apple-sheet-enter sm:apple-modal-enter"
      >
        {/* Mobile grab indicator */}
        <div className="sm:hidden pt-2.5 pb-0.5 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--separator-strong)]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 sm:py-4 border-b border-[var(--separator)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-full ${accent.softBg} ${accent.text} flex items-center justify-center shrink-0`}
            >
              <Share2 className="w-[17px] h-[17px] stroke-[2.1]" />
            </div>
            <div className="min-w-0">
              <h2
                id="protocol-share-title"
                className="font-display text-[17px] font-bold tracking-[-0.02em] text-[var(--text-primary)] leading-tight"
              >
                Share &amp; Clean Copy
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)] truncate mt-0.5">
                {protocol.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Section 1: Clean Formatted Text Copy */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="apple-section-label">Clean Text Format</span>

              {/* 2-Mode Format Switcher */}
              <div
                role="tablist"
                aria-label="Text copy format"
                className="inline-flex items-center p-0.5 rounded-[10px] bg-[var(--bg-secondary)] border border-[var(--separator)]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={formatMode === 'whatsapp'}
                  onClick={() => {
                    triggerHaptic('light');
                    setFormatMode('whatsapp');
                    setCopiedText(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-[28px] rounded-[8px] text-[12px] font-semibold transition-all cursor-pointer ${
                    formatMode === 'whatsapp'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={formatMode === 'plain'}
                  onClick={() => {
                    triggerHaptic('light');
                    setFormatMode('plain');
                    setCopiedText(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-[28px] rounded-[8px] text-[12px] font-semibold transition-all cursor-pointer ${
                    formatMode === 'plain'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Plain / EHR</span>
                </button>
              </div>
            </div>

            {/* Live Formatted Preview */}
            <div className="surface-well p-3.5 max-h-[200px] overflow-y-auto">
              <pre className="whitespace-pre-wrap break-words font-mono text-[12px] leading-[1.55] text-[var(--text-primary)] select-all">
                {formattedText}
              </pre>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCleanText}
                className={`flex-1 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-[12px] text-[13.5px] font-semibold transition-all active:scale-[0.99] cursor-pointer ${
                  copiedText
                    ? 'bg-emerald-600 text-white'
                    : accent.button
                }`}
              >
                {copiedText ? (
                  <>
                    <Check className="w-4 h-4 stroke-[2.4]" />
                    <span>Copied to Clipboard</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>
                      {formatMode === 'whatsapp'
                        ? 'Copy for WhatsApp'
                        : 'Copy Plain Text'}
                    </span>
                  </>
                )}
              </button>

              {canNativeShareText && (
                <button
                  type="button"
                  onClick={handleNativeShareText}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-[12px] bg-[var(--bg-secondary)] border border-[var(--separator)] hover:border-[var(--separator-strong)] text-[13px] font-semibold text-[var(--text-primary)] transition-colors cursor-pointer shrink-0"
                  title="Share text via system sheet"
                >
                  <Share2 className="w-4 h-4 text-[var(--text-secondary)]" />
                  <span>Share</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
};
