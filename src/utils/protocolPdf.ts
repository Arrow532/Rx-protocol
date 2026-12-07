import {
  AppSettings,
  Department,
  Protocol,
  ProtocolSection,
  Specialty,
  TableContent,
} from '../types';
import { sanitizeRichText } from './sanitize';
import { deliverFileForAndroid } from './androidRuntime';

export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  code?: boolean;
}

export type PdfBlock =
  | { kind: 'heading'; level: 1 | 2 | 3; runs: TextRun[] }
  | { kind: 'paragraph'; runs: TextRun[] }
  | { kind: 'list'; ordered: boolean; items: { runs: TextRun[]; depth: number }[] }
  | { kind: 'callout'; isAlert: boolean; runs: TextRun[] }
  | { kind: 'table'; headers: string[]; rows: string[][] }
  | { kind: 'hr' };

export interface ExportProtocolPdfOptions {
  protocol: Protocol;
  department?: Department;
  specialty?: Specialty;
  settings: AppSettings;
}

export interface ExportProtocolPdfResult {
  filename: string;
  pageCount: number;
  method: 'shared' | 'downloaded' | 'cancelled';
}

/**
 * Normalizes characters outside WinAnsiEncoding so standard PDF fonts
 * render clinical symbols cleanly without garbled glyphs.
 */
export function normalizePdfText(input: string): string {
  if (!input) return '';
  return input
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[‐‑‒]/g, '-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~')
    .replace(/[→➔➜➝]/g, '->')
    .replace(/←/g, '<-')
    .replace(/↔/g, '<->')
    .replace(/✓|✔|☑/g, '[x]')
    .replace(/☐/g, '[ ]');
}

export function buildSafePdfFilename(title: string): string {
  const cleaned = normalizePdfText(title || '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96)
    .replace(/\s+/g, '-');
  return `${cleaned || 'Clinical-Protocol'}.pdf`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&middot;/gi, '·')
    .replace(/&bull;/gi, '•')
    .replace(/&ge;/gi, '>=')
    .replace(/&le;/gi, '<=')
    .replace(/&deg;/gi, '°')
    .replace(/&plusmn;/gi, '±')
    .replace(/&times;/gi, '×')
    .replace(/&micro;/gi, 'µ');
}

function mergeAdjacentRuns(runs: TextRun[]): TextRun[] {
  const merged: TextRun[] = [];
  for (const run of runs) {
    const normalized = normalizePdfText(run.text);
    if (!normalized) continue;
    const prev = merged[merged.length - 1];
    if (
      prev &&
      Boolean(prev.bold) === Boolean(run.bold) &&
      Boolean(prev.italic) === Boolean(run.italic) &&
      Boolean(prev.underline) === Boolean(run.underline) &&
      Boolean(prev.code) === Boolean(run.code)
    ) {
      prev.text += normalized;
    } else {
      merged.push({
        text: normalized,
        bold: run.bold,
        italic: run.italic,
        underline: run.underline,
        code: run.code,
      });
    }
  }
  return merged;
}

function extractInlineRunsFromDom(
  node: Node,
  style: { bold?: boolean; italic?: boolean; underline?: boolean; code?: boolean } = {}
): TextRun[] {
  if (node.nodeType === 3) {
    const val = (node.textContent || '').replace(/\s+/g, ' ');
    return val ? [{ text: val, ...style }] : [];
  }
  if (node.nodeType !== 1) return [];

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    return [{ text: '\n', ...style }];
  }

  const nextStyle = {
    bold: style.bold || tag === 'strong' || tag === 'b',
    italic: style.italic || tag === 'em' || tag === 'i',
    underline: style.underline || tag === 'u',
    code: style.code || tag === 'code',
  };

  const out: TextRun[] = [];
  el.childNodes.forEach((child) => {
    out.push(...extractInlineRunsFromDom(child, nextStyle));
  });

  if (tag === 'a') {
    const href = el.getAttribute('href');
    if (href && /^https?:\/\//i.test(href)) {
      const linkText = el.textContent?.trim() || '';
      if (linkText && !linkText.includes(href)) {
        out.push({ text: ` (${href})`, italic: true });
      }
    }
  }

  return out;
}

function parseTableFromDom(tableEl: Element): { headers: string[]; rows: string[][] } {
  const headers: string[] = [];
  const rows: string[][] = [];

  const theadRow = tableEl.querySelector('thead tr');
  if (theadRow) {
    theadRow.querySelectorAll('th, td').forEach((cell) => {
      headers.push(normalizePdfText((cell.textContent || '').replace(/\s+/g, ' ').trim()));
    });
  }

  const bodyRows = tableEl.querySelectorAll('tbody tr');
  const allRows = bodyRows.length > 0 ? Array.from(bodyRows) : Array.from(tableEl.querySelectorAll('tr'));

  allRows.forEach((tr, idx) => {
    if (theadRow && tr === theadRow) return;
    const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) =>
      normalizePdfText((cell.textContent || '').replace(/\s+/g, ' ').trim())
    );
    if (cells.length === 0) return;

    const isAllTh = Array.from(tr.children).every((c) => c.tagName.toLowerCase() === 'th');
    if (!theadRow && idx === 0 && isAllTh && headers.length === 0) {
      headers.push(...cells);
    } else {
      rows.push(cells);
    }
  });

  return { headers, rows };
}

function collectListItemsFromDom(
  listEl: Element,
  depth = 0
): { runs: TextRun[]; depth: number }[] {
  const items: { runs: TextRun[]; depth: number }[] = [];
  Array.from(listEl.children).forEach((child) => {
    if (child.tagName.toLowerCase() !== 'li') return;
    const inlineRuns: TextRun[] = [];
    const nestedLists: Element[] = [];

    child.childNodes.forEach((grandChild) => {
      if (
        grandChild.nodeType === 1 &&
        ['ul', 'ol'].includes((grandChild as Element).tagName.toLowerCase())
      ) {
        nestedLists.push(grandChild as Element);
      } else {
        inlineRuns.push(...extractInlineRunsFromDom(grandChild));
      }
    });

    const cleaned = trimRuns(mergeAdjacentRuns(inlineRuns));
    if (cleaned.length > 0) {
      items.push({ runs: cleaned, depth });
    }
    nestedLists.forEach((nested) => {
      items.push(...collectListItemsFromDom(nested, depth + 1));
    });
  });
  return items;
}

function trimRuns(runs: TextRun[]): TextRun[] {
  if (runs.length === 0) return [];
  const copy = runs.map((r) => ({ ...r }));
  copy[0].text = copy[0].text.replace(/^\s+/, '');
  copy[copy.length - 1].text = copy[copy.length - 1].text.replace(/\s+$/, '');
  return copy.filter((r) => r.text.length > 0);
}

/**
 * Fallback parser used in non-DOM environments (such as Node unit tests)
 * or when DOMParser is unavailable.
 */
function parseHtmlBlocksFallback(html: string): PdfBlock[] {
  if (!html) return [];
  const sanitized = sanitizeRichText(html);
  const blocks: PdfBlock[] = [];

  const stripInlineToRuns = (fragment: string): TextRun[] => {
    const runs: TextRun[] = [];
    const tokenRegex =
      /(<\/?(?:strong|b|em|i|u|code|br)\b[^>]*>|[^<]+|<[^>]+>)/gi;
    let bold = 0;
    let italic = 0;
    let underline = 0;
    let code = 0;

    let match: RegExpExecArray | null;
    while ((match = tokenRegex.exec(fragment)) !== null) {
      const token = match[0];
      const lower = token.toLowerCase();
      if (lower.startsWith('<br')) {
        runs.push({ text: '\n', bold: bold > 0, italic: italic > 0 });
      } else if (lower.startsWith('<strong') || lower.startsWith('<b')) {
        bold++;
      } else if (lower === '</strong>' || lower === '</b>') {
        bold = Math.max(0, bold - 1);
      } else if (lower.startsWith('<em') || lower.startsWith('<i')) {
        italic++;
      } else if (lower === '</em>' || lower === '</i>') {
        italic = Math.max(0, italic - 1);
      } else if (lower.startsWith('<u')) {
        underline++;
      } else if (lower === '</u>') {
        underline = Math.max(0, underline - 1);
      } else if (lower.startsWith('<code')) {
        code++;
      } else if (lower === '</code>') {
        code = Math.max(0, code - 1);
      } else if (!token.startsWith('<')) {
        const decoded = decodeHtmlEntities(token).replace(/\s+/g, ' ');
        if (decoded) {
          runs.push({
            text: decoded,
            bold: bold > 0,
            italic: italic > 0,
            underline: underline > 0,
            code: code > 0,
          });
        }
      }
    }
    return trimRuns(mergeAdjacentRuns(runs));
  };

  const blockRegex =
    /<(h1|h2|h3|p|ul|ol|blockquote|table|hr)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = blockRegex.exec(sanitized)) !== null) {
    const leading = sanitized.slice(lastIndex, match.index).trim();
    if (leading) {
      const runs = stripInlineToRuns(leading);
      if (runs.length > 0) blocks.push({ kind: 'paragraph', runs });
    }
    lastIndex = blockRegex.lastIndex;

    const fullTag = match[0].toLowerCase();
    if (fullTag.startsWith('<hr')) {
      blocks.push({ kind: 'hr' });
      continue;
    }

    const tag = match[1].toLowerCase();
    const inner = match[2] || '';

    if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      const runs = stripInlineToRuns(inner);
      if (runs.length > 0) {
        blocks.push({
          kind: 'heading',
          level: tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3,
          runs,
        });
      }
    } else if (tag === 'p') {
      const runs = stripInlineToRuns(inner);
      if (runs.length > 0) blocks.push({ kind: 'paragraph', runs });
    } else if (tag === 'blockquote') {
      const isAlert = /clinical-callout-box/i.test(match[0]);
      const runs = stripInlineToRuns(inner);
      if (runs.length > 0) blocks.push({ kind: 'callout', isAlert, runs });
    } else if (tag === 'ul' || tag === 'ol') {
      const items: { runs: TextRun[]; depth: number }[] = [];
      const liRegex = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let liMatch: RegExpExecArray | null;
      while ((liMatch = liRegex.exec(inner)) !== null) {
        const runs = stripInlineToRuns(liMatch[1]);
        if (runs.length > 0) items.push({ runs, depth: 0 });
      }
      if (items.length > 0) {
        blocks.push({ kind: 'list', ordered: tag === 'ol', items });
      }
    } else if (tag === 'table') {
      const headers: string[] = [];
      const rows: string[][] = [];
      const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let trMatch: RegExpExecArray | null;
      let rowIndex = 0;
      while ((trMatch = trRegex.exec(inner)) !== null) {
        const rowHtml = trMatch[1];
        const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
        const cells: string[] = [];
        let hasTh = false;
        let cellMatch: RegExpExecArray | null;
        while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
          if (cellMatch[1].toLowerCase() === 'th') hasTh = true;
          cells.push(
            normalizePdfText(
              decodeHtmlEntities(cellMatch[2].replace(/<[^>]+>/g, ''))
                .replace(/\s+/g, ' ')
                .trim()
            )
          );
        }
        if (cells.length > 0) {
          if (rowIndex === 0 && hasTh && headers.length === 0) {
            headers.push(...cells);
          } else {
            rows.push(cells);
          }
          rowIndex++;
        }
      }
      if (headers.length > 0 || rows.length > 0) {
        blocks.push({ kind: 'table', headers, rows });
      }
    }
  }

  const trailing = sanitized.slice(lastIndex).trim();
  if (trailing) {
    const runs = stripInlineToRuns(trailing);
    if (runs.length > 0) blocks.push({ kind: 'paragraph', runs });
  }

  if (blocks.length === 0) {
    const plain = stripInlineToRuns(sanitized);
    if (plain.length > 0) blocks.push({ kind: 'paragraph', runs: plain });
  }

  return blocks;
}

/**
 * Parses rich-text HTML or plain text from a protocol section into structured PDF blocks.
 */
export function parseHtmlToPdfBlocks(content: string): PdfBlock[] {
  if (!content) return [];
  const trimmed = content.trim();
  if (!trimmed) return [];

  if (!/<[a-z][\s\S]*>/i.test(trimmed)) {
    return trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => ({
        kind: 'paragraph' as const,
        runs: [{ text: normalizePdfText(line) }],
      }));
  }

  if (typeof DOMParser === 'undefined') {
    return parseHtmlBlocksFallback(trimmed);
  }

  const sanitized = sanitizeRichText(trimmed);
  const parser = new DOMParser();
  const doc = parser.parseFromString(sanitized, 'text/html');
  const blocks: PdfBlock[] = [];

  const visitContainer = (container: Element) => {
    let inlineBuffer: TextRun[] = [];

    const flushInline = () => {
      const cleaned = trimRuns(mergeAdjacentRuns(inlineBuffer));
      if (cleaned.length > 0) {
        blocks.push({ kind: 'paragraph', runs: cleaned });
      }
      inlineBuffer = [];
    };

    container.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        const val = (child.textContent || '').replace(/\s+/g, ' ');
        if (val.trim()) inlineBuffer.push({ text: val });
        return;
      }
      if (child.nodeType !== 1) return;

      const el = child as Element;
      const tag = el.tagName.toLowerCase();

      if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
        flushInline();
        const runs = trimRuns(mergeAdjacentRuns(extractInlineRunsFromDom(el)));
        if (runs.length > 0) {
          blocks.push({
            kind: 'heading',
            level: tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3,
            runs,
          });
        }
      } else if (tag === 'p') {
        flushInline();
        const nestedTable = el.querySelector('table');
        if (nestedTable) {
          const tableData = parseTableFromDom(nestedTable);
          if (tableData.headers.length > 0 || tableData.rows.length > 0) {
            blocks.push({ kind: 'table', ...tableData });
          }
          return;
        }
        const runs = trimRuns(mergeAdjacentRuns(extractInlineRunsFromDom(el)));
        if (runs.length > 0) {
          blocks.push({ kind: 'paragraph', runs });
        }
      } else if (tag === 'ul' || tag === 'ol') {
        flushInline();
        const items = collectListItemsFromDom(el);
        if (items.length > 0) {
          blocks.push({ kind: 'list', ordered: tag === 'ol', items });
        }
      } else if (tag === 'blockquote') {
        flushInline();
        const isAlert = el.classList.contains('clinical-callout-box');
        const runs = trimRuns(mergeAdjacentRuns(extractInlineRunsFromDom(el)));
        if (runs.length > 0) {
          blocks.push({ kind: 'callout', isAlert, runs });
        }
      } else if (tag === 'table') {
        flushInline();
        const tableData = parseTableFromDom(el);
        if (tableData.headers.length > 0 || tableData.rows.length > 0) {
          blocks.push({ kind: 'table', ...tableData });
        }
      } else if (tag === 'hr') {
        flushInline();
        blocks.push({ kind: 'hr' });
      } else if (tag === 'div' || tag === 'section') {
        flushInline();
        visitContainer(el);
      } else {
        inlineBuffer.push(...extractInlineRunsFromDom(el));
      }
    });

    flushInline();
  };

  visitContainer(doc.body);
  return blocks;
}

type FontStyle = 'normal' | 'bold' | 'italic' | 'bolditalic';

interface StyledToken {
  text: string;
  font: 'helvetica' | 'courier';
  style: FontStyle;
  underline: boolean;
  isNewline?: boolean;
}

function runsToTokens(runs: TextRun[]): StyledToken[] {
  const tokens: StyledToken[] = [];
  for (const run of runs) {
    const font: 'helvetica' | 'courier' = run.code ? 'courier' : 'helvetica';
    const style: FontStyle =
      run.bold && run.italic
        ? 'bolditalic'
        : run.bold
        ? 'bold'
        : run.italic
        ? 'italic'
        : 'normal';

    const lineParts = run.text.split('\n');
    lineParts.forEach((part, lineIdx) => {
      if (lineIdx > 0) {
        tokens.push({
          text: '',
          font,
          style,
          underline: false,
          isNewline: true,
        });
      }
      const chunks = part.split(/(\s+)/);
      for (const chunk of chunks) {
        if (!chunk) continue;
        tokens.push({
          text: chunk,
          font,
          style,
          underline: Boolean(run.underline),
        });
      }
    });
  }
  return tokens;
}

export async function buildProtocolPdfDocument({
  protocol,
  department,
  specialty,
  settings,
}: ExportProtocolPdfOptions) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const topMargin = 16;
  const bottomMargin = 20;
  const contentWidth = pageWidth - marginX * 2;
  const maxY = pageHeight - bottomMargin;

  let cursorY = topMargin;

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > maxY) {
      doc.addPage();
      cursorY = topMargin;
    }
  };

  const renderStyledRuns = (
    runs: TextRun[],
    x: number,
    maxWidth: number,
    fontSizePt: number,
    lineHeightMm: number,
    color: [number, number, number] = [15, 23, 42]
  ) => {
    const tokens = runsToTokens(runs);
    if (tokens.length === 0) return;

    const lines: StyledToken[][] = [[]];
    let currentLineWidth = 0;

    const measureToken = (token: StyledToken): number => {
      doc.setFont(token.font, token.style);
      doc.setFontSize(fontSizePt);
      return doc.getTextWidth(token.text);
    };

    for (const token of tokens) {
      if (token.isNewline) {
        lines.push([]);
        currentLineWidth = 0;
        continue;
      }

      const isSpace = /^\s+$/.test(token.text);
      const currentLine = lines[lines.length - 1];
      if (isSpace && currentLine.length === 0) continue;

      const w = measureToken(token);
      if (!isSpace && currentLineWidth + w > maxWidth && currentLine.length > 0) {
        lines.push([token]);
        currentLineWidth = w;
      } else {
        currentLine.push(token);
        currentLineWidth += w;
      }
    }

    doc.setTextColor(color[0], color[1], color[2]);

    for (const line of lines) {
      ensureSpace(lineHeightMm);
      let drawX = x;
      for (const token of line) {
        doc.setFont(token.font, token.style);
        doc.setFontSize(fontSizePt);
        const tokenWidth = doc.getTextWidth(token.text);
        doc.text(token.text, drawX, cursorY);
        if (token.underline && token.text.trim()) {
          doc.setDrawColor(color[0], color[1], color[2]);
          doc.setLineWidth(0.2);
          doc.line(drawX, cursorY + 0.7, drawX + tokenWidth, cursorY + 0.7);
        }
        drawX += tokenWidth;
      }
      cursorY += lineHeightMm;
    }
  };

  const measureStyledRunsHeight = (
    runs: TextRun[],
    maxWidth: number,
    fontSizePt: number,
    lineHeightMm: number
  ): number => {
    const tokens = runsToTokens(runs);
    if (tokens.length === 0) return 0;
    let lineCount = 1;
    let currentLineWidth = 0;
    let lineHasTokens = false;

    for (const token of tokens) {
      if (token.isNewline) {
        lineCount++;
        currentLineWidth = 0;
        lineHasTokens = false;
        continue;
      }
      const isSpace = /^\s+$/.test(token.text);
      if (isSpace && !lineHasTokens) continue;
      doc.setFont(token.font, token.style);
      doc.setFontSize(fontSizePt);
      const w = doc.getTextWidth(token.text);
      if (!isSpace && currentLineWidth + w > maxWidth && lineHasTokens) {
        lineCount++;
        currentLineWidth = w;
        lineHasTokens = true;
      } else {
        currentLineWidth += w;
        lineHasTokens = true;
      }
    }
    return lineCount * lineHeightMm;
  };

  const renderTable = (headers: string[], rows: string[][]) => {
    const normalizedHeaders = headers.map((h) => normalizePdfText(h));
    const normalizedRows = rows.map((row) => row.map((cell) => normalizePdfText(cell)));

    ensureSpace(16);
    autoTable(doc, {
      startY: cursorY,
      head: normalizedHeaders.length > 0 ? [normalizedHeaders] : undefined,
      body: normalizedRows,
      margin: { left: marginX, right: marginX, top: topMargin, bottom: bottomMargin },
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 8.5,
        cellPadding: { top: 2.2, right: 2.8, bottom: 2.2, left: 2.8 },
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
        overflow: 'linebreak',
        valign: 'top',
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 8.5,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
    });

    const lastY = (doc as unknown as { lastAutoTable?: { finalY?: number } })
      .lastAutoTable?.finalY;
    cursorY = (lastY ?? cursorY + 12) + 4.5;
  };

  // ── 1. Standardized Clinical Letterhead ──────────────────────────────────
  const brandName = normalizePdfText(settings.appName || 'Rx Protocol');
  const subtitle = normalizePdfText(
    settings.appSubtitle || 'Standardized Clinical Reference Protocol'
  );
  const formattedDate = normalizePdfText(
    new Date(protocol.updatedAt || protocol.createdAt).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  );
  const printedDate = normalizePdfText(
    new Date().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(brandName.toUpperCase(), marginX, cursorY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, marginX, cursorY + 4.2);

  const deptLabel = normalizePdfText(
    `Department: ${department ? department.name : 'General'}${
      specialty ? ` / ${specialty.name}` : ''
    }`
  );
  const dateLabel = `Updated: ${formattedDate} · Printed: ${printedDate}`;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  doc.text(deptLabel, pageWidth - marginX, cursorY, { align: 'right' });
  doc.text(dateLabel, pageWidth - marginX, cursorY + 4.2, { align: 'right' });

  cursorY += 7.5;
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.55);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 6.5;

  // ── 2. Protocol Title & Keywords ─────────────────────────────────────────
  const titleText = normalizePdfText(protocol.title || 'Clinical Protocol');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(titleText, contentWidth) as string[];
  for (const line of titleLines) {
    ensureSpace(7.5);
    doc.text(line, marginX, cursorY);
    cursorY += 7;
  }

  if (protocol.keywords && protocol.keywords.length > 0) {
    cursorY += 0.5;
    renderStyledRuns(
      [
        { text: 'Keywords: ', bold: true },
        { text: protocol.keywords.join(' · ') },
      ],
      marginX,
      contentWidth,
      8.5,
      4.2,
      [71, 85, 105]
    );
  }

  cursorY += 1.5;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);
  cursorY += 6;

  // ── 3. Clinical Sections ─────────────────────────────────────────────────
  const sortedSections: ProtocolSection[] = [...(protocol.sections || [])].sort(
    (a, b) => a.order - b.order
  );

  for (const section of sortedSections) {
    const hasExplicitTitle =
      Boolean(section.title) &&
      section.title !== 'Clinical Protocol' &&
      section.title !== 'Protocol Guidance' &&
      sortedSections.length > 1;
    const isWarning = section.type === 'warning';

    if (isWarning) {
      const warningRuns: TextRun[] = [];
      if (hasExplicitTitle) {
        warningRuns.push({ text: `! ${section.title}\n`, bold: true });
      }
      const blocks =
        typeof section.content === 'string'
          ? parseHtmlToPdfBlocks(section.content)
          : [];
      if (blocks.length > 0) {
        blocks.forEach((b, idx) => {
          if (idx > 0) warningRuns.push({ text: '\n' });
          if ('runs' in b) {
            warningRuns.push(...b.runs);
          }
        });
      } else if (typeof section.content === 'string' && section.content.trim()) {
        warningRuns.push({ text: section.content.trim() });
      }

      if (warningRuns.length > 0) {
        const innerWidth = contentWidth - 8;
        const textHeight = measureStyledRunsHeight(warningRuns, innerWidth, 9.5, 4.6);
        const boxHeight = textHeight + 6;
        ensureSpace(Math.min(boxHeight + 4, 42));

        const boxStartY = cursorY;
        doc.setFillColor(255, 251, 235);
        doc.setDrawColor(245, 158, 11);
        doc.setLineWidth(0.35);
        doc.roundedRect(marginX, boxStartY, contentWidth, boxHeight, 2, 2, 'FD');

        cursorY = boxStartY + 5;
        renderStyledRuns(
          warningRuns,
          marginX + 4,
          innerWidth,
          9.5,
          4.6,
          [120, 53, 15]
        );
        cursorY = Math.max(cursorY + 2, boxStartY + boxHeight + 4);
      }
      continue;
    }

    if (hasExplicitTitle) {
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      const secHeadingLines = doc.splitTextToSize(
        normalizePdfText(section.title),
        contentWidth
      ) as string[];
      for (const line of secHeadingLines) {
        ensureSpace(5.5);
        doc.text(line, marginX, cursorY);
        cursorY += 5.2;
      }
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.line(marginX, cursorY - 2, pageWidth - marginX, cursorY - 2);
      cursorY += 3;
    }

    if (section.type === 'table' && typeof section.content === 'object') {
      const table = section.content as TableContent;
      renderTable(table.headers || [], table.rows || []);
      continue;
    }

    if (section.type === 'checklist' && section.checklistItems) {
      for (const item of section.checklistItems) {
        ensureSpace(6);
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.rect(marginX + 1, cursorY - 3, 3.1, 3.1);
        renderStyledRuns(
          [{ text: item.text }],
          marginX + 6.5,
          contentWidth - 6.5,
          10,
          4.8,
          [15, 23, 42]
        );
        cursorY += 1;
      }
      cursorY += 2.5;
      continue;
    }

    if (Array.isArray(section.content)) {
      section.content.forEach((entry, idx) => {
        const marker = section.type === 'numbered' ? `${idx + 1}.` : '•';
        ensureSpace(5.5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);
        doc.text(marker, marginX + 1.5, cursorY);
        renderStyledRuns(
          [{ text: String(entry) }],
          marginX + 7,
          contentWidth - 7,
          10,
          4.8,
          [15, 23, 42]
        );
        cursorY += 0.8;
      });
      cursorY += 2.5;
      continue;
    }

    if (typeof section.content === 'string') {
      const blocks = parseHtmlToPdfBlocks(section.content);
      for (const block of blocks) {
        if (block.kind === 'heading') {
          const size = block.level === 1 ? 12.5 : block.level === 2 ? 11 : 10.2;
          ensureSpace(10);
          cursorY += 1.5;
          renderStyledRuns(
            block.runs.map((r) => ({ ...r, bold: true })),
            marginX,
            contentWidth,
            size,
            5.2,
            [15, 23, 42]
          );
          cursorY += 1;
        } else if (block.kind === 'paragraph') {
          renderStyledRuns(block.runs, marginX, contentWidth, 10, 4.9, [15, 23, 42]);
          cursorY += 2;
        } else if (block.kind === 'list') {
          block.items.forEach((item, idx) => {
            const indent = marginX + item.depth * 5;
            const marker = block.ordered ? `${idx + 1}.` : '•';
            ensureSpace(5.5);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(10);
            doc.setTextColor(51, 65, 85);
            doc.text(marker, indent + 1.5, cursorY);
            renderStyledRuns(
              item.runs,
              indent + 7,
              contentWidth - item.depth * 5 - 7,
              10,
              4.8,
              [15, 23, 42]
            );
            cursorY += 0.6;
          });
          cursorY += 2;
        } else if (block.kind === 'callout') {
          const innerWidth = contentWidth - 8;
          const textHeight = measureStyledRunsHeight(block.runs, innerWidth, 9.5, 4.6);
          const boxHeight = textHeight + 5;
          ensureSpace(Math.min(boxHeight + 3, 40));

          const startY = cursorY;
          if (block.isAlert) {
            doc.setFillColor(255, 251, 235);
            doc.setDrawColor(245, 158, 11);
          } else {
            doc.setFillColor(248, 250, 252);
            doc.setDrawColor(203, 213, 225);
          }
          doc.setLineWidth(0.3);
          doc.roundedRect(marginX, startY, contentWidth, boxHeight, 2, 2, 'FD');
          cursorY = startY + 4.5;
          renderStyledRuns(
            block.runs,
            marginX + 4,
            innerWidth,
            9.5,
            4.6,
            block.isAlert ? [120, 53, 15] : [15, 23, 42]
          );
          cursorY = Math.max(cursorY + 1.5, startY + boxHeight + 3);
        } else if (block.kind === 'table') {
          renderTable(block.headers, block.rows);
        } else if (block.kind === 'hr') {
          ensureSpace(5);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.25);
          doc.line(marginX, cursorY + 1, pageWidth - marginX, cursorY + 1);
          cursorY += 4.5;
        }
      }
      cursorY += 2.5;
    }
  }

  // ── 4. Standardized Clinical Footer on All Pages ─────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const footerLineY = pageHeight - 13.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerLineY, pageWidth - marginX, footerLineY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Clinical Reference Document · Verify patient-specific dosing, renal function, and allergies prior to administration.',
      marginX,
      footerLineY + 4.2
    );

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(
      `${brandName} · Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      footerLineY + 4.2,
      { align: 'right' }
    );
  }

  const filename = buildSafePdfFilename(protocol.title);
  return {
    doc,
    filename,
    pageCount: totalPages,
  };
}

export async function exportProtocolToPdf(
  options: ExportProtocolPdfOptions
): Promise<ExportProtocolPdfResult> {
  const { doc, filename, pageCount } = await buildProtocolPdfDocument(options);
  const pdfBlob = doc.output('blob');
  const method = await deliverFileForAndroid(pdfBlob, filename, {
    title: options.protocol.title || filename,
  });
  return {
    filename,
    pageCount,
    method,
  };
}
