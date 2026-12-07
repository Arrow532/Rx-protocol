import React, { useMemo, useState } from 'react';
import { CheckSquare, Square, RotateCcw, Copy, Check } from 'lucide-react';
import { formatInitialRichText } from '../utils/sanitize';
import { triggerHaptic } from '../utils/haptics';

interface FormattedContentProps {
  content: string;
  variant?: 'text' | 'warning';
  className?: string;
  paperMode?: boolean;
  linkedDrugNames?: string[];
  onStrongTextClick?: (text: string) => void;
  checkedItems?: Record<string, boolean>;
  onToggleChecklistItem?: (key: string) => void;
  onResetChecklistGroup?: (keys: string[]) => void;
  checklistPrefix?: string;
  checklistGroupOffset?: number;
  highlightQuery?: string;
  accentTextClass?: string;
  accentBgClass?: string;
  onCopySuccess?: (msg: string) => void;
}

function extractPlainTextFromHtml(fragment: string): string {
  return fragment
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .trim();
}

function extractTableTsvFromHtml(tableHtml: string): string {
  if (typeof document === 'undefined') return '';
  const container = document.createElement('div');
  container.innerHTML = tableHtml;
  const rows = Array.from(container.querySelectorAll('tr'));
  return rows
    .map((tr) =>
      Array.from(tr.querySelectorAll('th, td'))
        .map((cell) => (cell.textContent || '').replace(/\s+/g, ' ').trim())
        .join('\t')
    )
    .filter((line) => line.length > 0)
    .join('\n');
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function highlightHtmlTextNodes(html: string, query: string): string {
  const clean = query.trim();
  if (!clean) return html;
  const regex = new RegExp(`(${escapeRegExp(clean)})`, 'gi');
  return html
    .split(/(<[^>]+>)/g)
    .map((segment) => {
      if (segment.startsWith('<')) return segment;
      return segment.replace(regex, '<mark class="rx-find-match">$1</mark>');
    })
    .join('');
}

function renderHighlightedPlainText(text: string, query?: string): React.ReactNode {
  const clean = query?.trim();
  if (!clean) return text;
  const regex = new RegExp(`(${escapeRegExp(clean)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="rx-find-match">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

interface ParsedContentPart {
  kind: 'html' | 'checklist' | 'table';
  html: string;
  items?: string[];
  groupIndex?: number;
}

const FormattedContentInner: React.FC<FormattedContentProps> = ({
  content,
  variant = 'text',
  className = '',
  paperMode = false,
  linkedDrugNames,
  onStrongTextClick,
  checkedItems,
  onToggleChecklistItem,
  onResetChecklistGroup,
  checklistPrefix = 'rich',
  checklistGroupOffset = 0,
  highlightQuery = '',
  accentTextClass = 'text-[#007AFF] dark:text-[#409CFF]',
  accentBgClass = 'bg-[#007AFF] dark:bg-[#0A84FF]',
  onCopySuccess,
}) => {
  const [copiedTableKey, setCopiedTableKey] = useState<string | null>(null);

  const normalizedDrugNames = useMemo(() => {
    if (!linkedDrugNames || linkedDrugNames.length === 0) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const raw of linkedDrugNames) {
      const normalized = raw.trim().toLowerCase();
      if (normalized.length >= 2 && !seen.has(normalized)) {
        seen.add(normalized);
        list.push(normalized);
      }
    }
    list.sort((a, b) => b.length - a.length);
    return list;
  }, [linkedDrugNames]);

  const sanitizedHtml = useMemo(() => {
    if (!content) return '';
    let html = formatInitialRichText(content);

    if (onStrongTextClick && normalizedDrugNames.length > 0) {
      html = html.replace(
        /<(strong|b)\b([^>]*)>([\s\S]*?)<\/\1>/gi,
        (fullMatch, tag: string, attrs: string, inner: string) => {
          const plainLower = extractPlainTextFromHtml(inner).toLowerCase();
          if (!plainLower) return fullMatch;
          const isMatchedDrug = normalizedDrugNames.some((name) =>
            plainLower.includes(name)
          );
          if (!isMatchedDrug) return fullMatch;

          let nextAttrs = attrs || '';
          if (/\bclass\s*=\s*["']([^"']*)["']/i.test(nextAttrs)) {
            nextAttrs = nextAttrs.replace(
              /\bclass\s*=\s*(["'])([^"']*)\1/i,
              (_m, q: string, existing: string) =>
                `class=${q}${existing} rx-drug-mention${q}`
            );
          } else {
            nextAttrs = `${nextAttrs} class="rx-drug-mention"`;
          }

          if (!/\btitle\s*=/i.test(nextAttrs)) {
            nextAttrs = `${nextAttrs} title="View drug dosing & formulations"`;
          }

          return `<${tag}${nextAttrs}>${inner}</${tag}>`;
        }
      );
    }

    if (!paperMode && html.includes('<br')) {
      html = html.replace(
        /<p(?:\s+[^>]*)?>\s*(<(strong|b)\b([^>]*)>([\s\S]*?)<\/\2>)\s*<br\s*\/?>\s*(?:&nbsp;|\u00a0|\s)*([\s\S]*?)<\/p>/gi,
        (fullMatch, strongEl: string, _tag: string, attrs: string, inner: string, doseLine: string) => {
          const plainHeader = extractPlainTextFromHtml(inner);
          const cleanDose = doseLine.replace(/^(?:&nbsp;|\u00a0|\s)+/g, '').trim();
          const isDrugBlock =
            /rx-drug-mention/i.test(attrs) ||
            /^(?:tab\.?|cap\.?|inj\.?|inf\.?|syp\.?|drops|cream|ointment|inhaler|supp\.?)\s+/i.test(
              plainHeader
            );
          if (!isDrugBlock || !cleanDose) return fullMatch;
          return `<div class="rx-regimen-block"><div class="rx-regimen-header">${strongEl}</div><div class="rx-regimen-dose">${cleanDose}</div></div>`;
        }
      );
    }

    if (html.includes('<table')) {
      html = html.replace(/<div class="table-responsive-wrapper">([\s\S]*?)<\/div>/gi, '$1');
      if (paperMode) {
        html = html.replace(
          /<table([\s\S]*?)<\/table>/gi,
          '<div class="my-2"><div class="table-scroll-shell"><div class="table-responsive-wrapper"><table$1</table></div></div></div>'
        );
      }
    }
    return html;
  }, [content, normalizedDrugNames, onStrongTextClick, paperMode]);

  const parsedParts = useMemo<ParsedContentPart[]>(() => {
    if (!sanitizedHtml) return [];

    const hasInteractiveChecklists =
      !paperMode && Boolean(onToggleChecklistItem) && /clinical-checklist/i.test(sanitizedHtml);
    const hasTables = !paperMode && /<table\b/i.test(sanitizedHtml);

    if (hasInteractiveChecklists || hasTables) {
      const splitPattern = hasInteractiveChecklists
        ? /(<ul\b[^>]*class=["'][^"']*clinical-checklist[^"']*["'][^>]*>[\s\S]*?<\/ul>|<table\b[^>]*>[\s\S]*?<\/table>)/gi
        : /(<table\b[^>]*>[\s\S]*?<\/table>)/gi;

      const chunks = sanitizedHtml.split(splitPattern);
      const parts: ParsedContentPart[] = [];
      let checklistGroupIdx = 0;

      for (const chunk of chunks) {
        if (!chunk) continue;

        if (
          hasInteractiveChecklists &&
          /^<ul\b[^>]*class=["'][^"']*clinical-checklist[^"']*["']/i.test(chunk)
        ) {
          const items: string[] = [];
          const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
          let match: RegExpExecArray | null;
          while ((match = liRegex.exec(chunk)) !== null) {
            const rawText = extractPlainTextFromHtml(match[1])
              .replace(/^\[(?: |x|X)\]\s*/, '')
              .trim();
            if (rawText) items.push(rawText);
          }
          if (items.length > 0) {
            parts.push({
              kind: 'checklist',
              html: chunk,
              items,
              groupIndex: checklistGroupIdx++,
            });
            continue;
          }
        }

        if (hasTables && /^<table\b/i.test(chunk)) {
          const highlightedTable = highlightQuery
            ? highlightHtmlTextNodes(chunk, highlightQuery)
            : chunk;
          parts.push({
            kind: 'table',
            html: highlightedTable,
          });
          continue;
        }

        const finalHtml = highlightQuery
          ? highlightHtmlTextNodes(chunk, highlightQuery)
          : chunk;
        parts.push({ kind: 'html', html: finalHtml });
      }
      return parts;
    }

    return [
      {
        kind: 'html',
        html: highlightQuery
          ? highlightHtmlTextNodes(sanitizedHtml, highlightQuery)
          : sanitizedHtml,
      },
    ];
  }, [sanitizedHtml, paperMode, onToggleChecklistItem, highlightQuery]);

  if (!sanitizedHtml) {
    return <span className="text-[var(--text-tertiary)] italic">No content</span>;
  }

  const hasExplicitDrugList = linkedDrugNames !== undefined;

  const handleCopyRichTable = async (tableHtml: string, key: string) => {
    const tsv = extractTableTsvFromHtml(tableHtml);
    if (!tsv) return;
    try {
      await navigator.clipboard.writeText(tsv);
      triggerHaptic('light');
      setCopiedTableKey(key);
      onCopySuccess?.('Table copied to clipboard');
      window.setTimeout(() => {
        setCopiedTableKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      onCopySuccess?.('Unable to copy table');
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'A' || target.closest('a')) {
      e.stopPropagation();
      return;
    }

    if (onStrongTextClick) {
      const strongEl = target.closest('strong, b');
      if (
        strongEl &&
        (!hasExplicitDrugList || strongEl.classList.contains('rx-drug-mention'))
      ) {
        const strongText = strongEl.textContent?.trim();
        if (strongText) {
          onStrongTextClick(strongText);
        }
      }
    }
  };

  return (
    <div
      onClick={handleClick}
      className={`rich-text-content ${
        variant === 'warning'
          ? paperMode
            ? 'text-amber-950 font-medium'
            : 'text-amber-800 dark:text-amber-200 font-medium print:text-amber-950'
          : paperMode
          ? 'text-slate-900'
          : 'text-[var(--text-primary)]'
      } ${
        onStrongTextClick && !hasExplicitDrugList
          ? '[&_strong]:cursor-pointer'
          : ''
      } ${className}`}
    >
      {parsedParts.map((part, partIdx) => {
        if (part.kind === 'checklist' && part.items && onToggleChecklistItem) {
          const items = part.items;
          const groupKeys = items.map(
            (_t, i) =>
              `${checklistPrefix}-inline-${checklistGroupOffset + (part.groupIndex ?? partIdx)}-${i}`
          );
          const doneCount = groupKeys.filter((k) => Boolean(checkedItems?.[k])).length;
          const allDone = doneCount === items.length;
          const pct = Math.round((doneCount / items.length) * 100);

          return (
            <div
              key={`cl-${partIdx}`}
              className="glass-capsule-checklist overflow-hidden my-4 not-prose"
            >
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--separator)]/70 print:hidden">
                <span
                  className={`text-[11.5px] font-medium tabular-nums ${
                    allDone
                      ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'text-[var(--text-tertiary)]'
                  }`}
                >
                  {allDone
                    ? `All ${items.length} completed`
                    : `${doneCount}/${items.length} completed`}
                </span>
                {doneCount > 0 && onResetChecklistGroup && (
                  <button
                    type="button"
                    onClick={() => onResetChecklistGroup(groupKeys)}
                    className={`inline-flex items-center gap-1 text-[11.5px] font-medium ${accentTextClass} hover:underline cursor-pointer`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>
              <div
                aria-hidden="true"
                className="h-[2px] w-full bg-[var(--bg-secondary)] overflow-hidden print:hidden"
              >
                <div
                  style={{ width: `${pct}%` }}
                  className={`h-full ${
                    allDone ? 'bg-emerald-500' : accentBgClass
                  } transition-[width] duration-300 ease-out`}
                />
              </div>
              <ul className="!list-none !p-0 !m-0 divide-y divide-[var(--separator)]/70">
                {items.map((text, itemIdx) => {
                  const key = groupKeys[itemIdx];
                  const isChecked = Boolean(checkedItems?.[key]);
                  return (
                    <li key={key} className="!m-0 !p-0 !block">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isChecked}
                        onClick={() => onToggleChecklistItem(key)}
                        className={`w-full flex items-start gap-3 px-4 py-2.5 min-h-[44px] text-left transition-colors active:bg-[var(--bg-secondary)]/70 cursor-pointer ${
                          isChecked
                            ? 'text-[var(--text-tertiary)]'
                            : 'hover:bg-[var(--bg-secondary)]/35 text-[var(--text-primary)]'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare
                            className={`w-[18px] h-[18px] ${accentTextClass} mt-0.5 shrink-0`}
                            aria-hidden="true"
                          />
                        ) : (
                          <Square
                            className="w-[18px] h-[18px] text-[var(--text-tertiary)] mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`text-[0.96em] leading-relaxed ${
                            isChecked ? 'line-through' : ''
                          }`}
                        >
                          {renderHighlightedPlainText(text, highlightQuery)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        }

        if (part.kind === 'table') {
          const tableKey = `tbl-${partIdx}`;
          const isCopied = copiedTableKey === tableKey;
          return (
            <div key={tableKey} className="my-3.5 space-y-1.5 not-prose">
              <div className="flex justify-end print:hidden">
                <button
                  type="button"
                  onClick={() => handleCopyRichTable(part.html, tableKey)}
                  className="inline-flex items-center gap-1 px-2 h-6 rounded-[7px] text-[11.5px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-secondary)] transition-colors cursor-pointer"
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Copied
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy table</span>
                    </>
                  )}
                </button>
              </div>
              <div className="table-scroll-shell">
                <div
                  className="table-responsive-wrapper"
                  dangerouslySetInnerHTML={{ __html: part.html }}
                />
              </div>
            </div>
          );
        }

        return (
          <div
            key={`html-${partIdx}`}
            dangerouslySetInnerHTML={{ __html: part.html }}
          />
        );
      })}
    </div>
  );
};

export const FormattedContent = React.memo(FormattedContentInner);

