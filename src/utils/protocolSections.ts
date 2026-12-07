import { formatInitialRichText, htmlToPlainText, sanitizeRichText } from './sanitize';

export interface ProtocolHtmlModule {
  id: string;
  title: string | null;
  isWarning: boolean;
  html: string;
  checklistCount: number;
  checklistOffset: number;
}

export type SectionSemanticKind =
  | 'warning'
  | 'assessment'
  | 'labs'
  | 'management'
  | 'medication'
  | 'checklist'
  | 'table'
  | 'default';

const VOID_HTML_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const WARNING_TITLE_REGEX =
  /\b(warning|warnings|caution|red\s*flag|red\s*flags|contraindication|contraindications|contra-indication|alert|critical|danger|do\s+not|avoid|black\s*box|precaution|precautions)\b/i;

const DRUG_PREFIX_REGEX =
  /^(?:tab\.?|cap\.?|inj\.?|inf\.?|syp\.?|drops|cream|ointment|inhaler|supp\.?)\s+/i;

export function isWarningSectionTitle(title: string): boolean {
  if (!title) return false;
  return title.includes('⚠') || WARNING_TITLE_REGEX.test(title);
}

export function getSectionSemanticKind(
  title: string | null | undefined,
  explicitType?: string
): SectionSemanticKind {
  if (explicitType === 'warning' || (title && isWarningSectionTitle(title))) {
    return 'warning';
  }
  if (explicitType === 'checklist') return 'checklist';
  if (explicitType === 'table') return 'table';
  if (!title) return 'default';

  const t = title.toLowerCase();
  if (
    /\b(drug|drugs|medication|medications|dosing|dose|doses|regimen|regimens|antibiotic|antibiotics|rx|pharmacotherapy|prescription|infusion)\b/.test(
      t
    )
  ) {
    return 'medication';
  }
  if (
    /\b(lab|labs|laboratory|investigation|investigations|workup|imaging|diagnostic|diagnostics|monitoring|monitor|vitals|follow[\s-]?up|discharge|disposition)\b/.test(
      t
    )
  ) {
    return 'labs';
  }
  if (
    /\b(assessment|diagnosis|clinical\s*features|presentation|history|examination|evaluation|criteria|classification|grading|staging|etiology|overview|definition|indication|indications)\b/.test(
      t
    )
  ) {
    return 'assessment';
  }
  if (
    /\b(management|treatment|therapy|resuscitation|emergency|initial\s*care|protocol|procedure|approach|intervention|supportive|prevention|prophylaxis|steps)\b/.test(
      t
    )
  ) {
    return 'management';
  }
  if (/\b(checklist|bundle|verify|verification)\b/.test(t)) {
    return 'checklist';
  }
  return 'default';
}

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'");
}

/**
 * Splits a sanitized rich-text HTML string into an array of top-level element/text blocks.
 * Works identically in browser and Node environments without requiring DOMParser.
 */
export function splitTopLevelHtmlBlocks(html: string): string[] {
  const blocks: string[] = [];
  const len = html.length;
  let i = 0;

  while (i < len) {
    if (/\s/.test(html[i])) {
      i++;
      continue;
    }

    if (html[i] !== '<') {
      const nextTag = html.indexOf('<', i);
      const rawText = (nextTag === -1 ? html.slice(i) : html.slice(i, nextTag)).trim();
      if (rawText) {
        blocks.push(`<p>${rawText}</p>`);
      }
      i = nextTag === -1 ? len : nextTag;
      continue;
    }

    if (html.startsWith('<!--', i)) {
      const endComment = html.indexOf('-->', i + 4);
      i = endComment === -1 ? len : endComment + 3;
      continue;
    }
    if (html[i + 1] === '/') {
      const closeBracket = html.indexOf('>', i);
      i = closeBracket === -1 ? len : closeBracket + 1;
      continue;
    }

    const startTagMatch = /^<([a-zA-Z0-9-]+)(?:\s[^>]*)?(\/?)>/i.exec(html.slice(i));
    if (!startTagMatch) {
      i++;
      continue;
    }

    const tagName = startTagMatch[1].toLowerCase();
    const isSelfClosing = Boolean(startTagMatch[2]) || VOID_HTML_TAGS.has(tagName);
    const openEnd = i + startTagMatch[0].length;

    if (isSelfClosing) {
      blocks.push(html.slice(i, openEnd));
      i = openEnd;
      continue;
    }

    let depth = 1;
    const tagScanRegex = new RegExp(`<(/?)${tagName}(?=\\s|>|/)[^>]*>`, 'gi');
    tagScanRegex.lastIndex = openEnd;

    let match: RegExpExecArray | null;
    let blockEnd = len;

    while ((match = tagScanRegex.exec(html)) !== null) {
      const isClosing = match[1] === '/';
      const fullTag = match[0];
      const selfClose = fullTag.endsWith('/>');
      if (isClosing) {
        depth--;
        if (depth === 0) {
          blockEnd = match.index + fullTag.length;
          break;
        }
      } else if (!selfClose) {
        depth++;
      }
    }

    blocks.push(html.slice(i, blockEnd));
    i = blockEnd;
  }

  return blocks;
}

function getHeadingBlockInfo(block: string): { level: 1 | 2 | 3; title: string } | null {
  const match = /^<(h[123])\b[^>]*>([\s\S]*?)<\/\1>$/i.exec(block.trim());
  if (!match) return null;
  const level = Number(match[1].slice(1)) as 1 | 2 | 3;
  const title = decodeBasicHtmlEntities(htmlToPlainText(match[2]))
    .replace(/\s+/g, ' ')
    .trim();
  if (!title) return null;
  return { level, title };
}

function getBoldParagraphHeadingTitle(block: string): string | null {
  const trimmed = block.trim();
  const match = /^<p\b[^>]*>\s*<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>\s*(?::)?\s*<\/p>$/i.exec(
    trimmed
  );
  if (!match) return null;
  if (/<br\b/i.test(match[2])) return null;
  const cleanTitle = decodeBasicHtmlEntities(htmlToPlainText(match[2]))
    .replace(/\s+/g, ' ')
    .replace(/:\s*$/, '')
    .trim();
  if (!cleanTitle || cleanTitle.length < 3 || cleanTitle.length > 72) return null;
  if (/[.!?]$/.test(cleanTitle)) return null;
  if (DRUG_PREFIX_REGEX.test(cleanTitle)) return null;
  return cleanTitle;
}

function unwrapPlainDivBlocks(blocks: string[]): string[] {
  const out: string[] = [];
  for (const block of blocks) {
    const trimmed = block.trim();
    const divMatch = /^<div(?:\s+class=["']([^"']*)["'])?[^>]*>([\s\S]*)<\/div>$/i.exec(trimmed);
    if (divMatch) {
      const cls = divMatch[1] || '';
      const inner = divMatch[2] || '';
      const hasWrapperClass =
        cls.includes('table-responsive-wrapper') || cls.includes('table-scroll-shell');
      if (!hasWrapperClass && /<(?:h[123]|p|ul|ol|blockquote|table)\b/i.test(inner)) {
        out.push(...unwrapPlainDivBlocks(splitTopLevelHtmlBlocks(inner)));
        continue;
      }
    }
    out.push(block);
  }
  return out;
}

function isEmptyHtmlBlock(block: string): boolean {
  const trimmed = block.trim();
  if (!trimmed) return true;
  if (/^<hr\b[^>]*\/?>$/i.test(trimmed)) return true;
  const stripped = trimmed
    .replace(/<br\s*\/?>/gi, '')
    .replace(/&nbsp;/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
  return stripped.length === 0 && !/<table\b/i.test(trimmed);
}

function countClinicalChecklists(html: string): number {
  const matches = html.match(/<ul\b[^>]*class=["'][^"']*clinical-checklist[^"']*["'][^>]*>/gi);
  return matches ? matches.length : 0;
}

/**
 * Splits a single-section rich HTML protocol into clean section blocks by primary heading level
 * (or standalone bold headings when no HTML H1-H3 tags exist), preserving exact checklist offsets.
 */
export function splitProtocolHtmlIntoModules(
  rawContent: string,
  sectionPrefix: string
): ProtocolHtmlModule[] {
  if (!rawContent) return [];

  const sanitized = sanitizeRichText(formatInitialRichText(rawContent));
  if (!sanitized) return [];

  const blocks = unwrapPlainDivBlocks(splitTopLevelHtmlBlocks(sanitized));
  if (blocks.length === 0) {
    return [
      {
        id: `protocol-mod-${sectionPrefix}-0`,
        title: null,
        isWarning: false,
        html: sanitized,
        checklistCount: countClinicalChecklists(sanitized),
        checklistOffset: 0,
      },
    ];
  }

  let h1Count = 0;
  let h2Count = 0;
  let h3Count = 0;
  let boldHeadingCount = 0;
  for (const b of blocks) {
    const info = getHeadingBlockInfo(b);
    if (info) {
      if (info.level === 1) h1Count++;
      else if (info.level === 2) h2Count++;
      else if (info.level === 3) h3Count++;
    } else if (getBoldParagraphHeadingTitle(b)) {
      boldHeadingCount++;
    }
  }

  let splitLevels: Set<1 | 2 | 3> | null = null;
  let splitOnBoldParagraphs = false;

  if (h1Count >= 2) {
    splitLevels = new Set([1]);
  } else if (h2Count >= 2) {
    splitLevels = h1Count === 1 ? new Set([1, 2]) : new Set([2]);
  } else if (h1Count === 1 && h3Count >= 2) {
    splitLevels = new Set([1, 3]);
  } else if (h1Count + h2Count >= 1) {
    splitLevels = new Set([1, 2]);
  } else if (h3Count >= 2) {
    splitLevels = new Set([3]);
  } else if (h1Count === 0 && h2Count === 0 && h3Count === 0 && boldHeadingCount >= 2) {
    splitOnBoldParagraphs = true;
  }

  if (!splitLevels && !splitOnBoldParagraphs) {
    return [
      {
        id: `protocol-mod-${sectionPrefix}-0`,
        title: null,
        isWarning: false,
        html: sanitized,
        checklistCount: countClinicalChecklists(sanitized),
        checklistOffset: 0,
      },
    ];
  }

  const rawGroups: { title: string | null; blocks: string[] }[] = [];
  let currentGroup: { title: string | null; blocks: string[] } = {
    title: null,
    blocks: [],
  };

  for (const block of blocks) {
    const heading = getHeadingBlockInfo(block);
    const boldTitle = splitOnBoldParagraphs ? getBoldParagraphHeadingTitle(block) : null;
    const matchedTitle =
      heading && splitLevels?.has(heading.level) ? heading.title : boldTitle;

    if (matchedTitle) {
      if (currentGroup.title !== null || currentGroup.blocks.some((b) => !isEmptyHtmlBlock(b))) {
        rawGroups.push(currentGroup);
      }
      currentGroup = {
        title: matchedTitle,
        blocks: [],
      };
    } else {
      if (isEmptyHtmlBlock(block) && currentGroup.blocks.length === 0) {
        continue;
      }
      currentGroup.blocks.push(block);
    }
  }

  if (currentGroup.title !== null || currentGroup.blocks.some((b) => !isEmptyHtmlBlock(b))) {
    rawGroups.push(currentGroup);
  }

  const groupsWithContent = rawGroups.filter((g) =>
    g.blocks.some((b) => !isEmptyHtmlBlock(b))
  );
  const nonEmptyGroups =
    groupsWithContent.length > 0
      ? groupsWithContent
      : rawGroups.filter((g) => Boolean(g.title));

  if (nonEmptyGroups.length === 0) {
    return [
      {
        id: `protocol-mod-${sectionPrefix}-0`,
        title: null,
        isWarning: false,
        html: sanitized,
        checklistCount: countClinicalChecklists(sanitized),
        checklistOffset: 0,
      },
    ];
  }

  let runningChecklistOffset = 0;
  return nonEmptyGroups.map((group, idx) => {
    const trimmedBlocks = [...group.blocks];
    while (trimmedBlocks.length > 0 && isEmptyHtmlBlock(trimmedBlocks[trimmedBlocks.length - 1])) {
      trimmedBlocks.pop();
    }
    const bodyHtml = trimmedBlocks.join('');
    const checklistCount = countClinicalChecklists(bodyHtml);
    const mod: ProtocolHtmlModule = {
      id: `protocol-mod-${sectionPrefix}-${idx}`,
      title: group.title,
      isWarning: group.title ? isWarningSectionTitle(group.title) : false,
      html: bodyHtml,
      checklistCount,
      checklistOffset: runningChecklistOffset,
    };
    runningChecklistOffset += checklistCount;
    return mod;
  });
}
