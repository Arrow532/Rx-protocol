import {
  Protocol,
  TableContent,
  Department,
  Specialty,
} from '../types';
import { htmlToPlainText } from './sanitize';

const GENERIC_SECTION_TITLES = new Set([
  'clinical protocol',
  'protocol guidance',
]);

function isGenericSectionTitle(title?: string): boolean {
  if (!title) return true;
  return GENERIC_SECTION_TITLES.has(title.trim().toLowerCase());
}

/**
 * Converts rich-text HTML into clean WhatsApp-formatted text (*bold*, _italic_, clean bullets).
 */
function htmlToWhatsAppText(html: string): string {
  if (!html) return '';
  if (typeof html !== 'string') return String(html);
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return html.trim();
  }

  let text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `\n*${clean}*\n` : '\n';
    })
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, (_, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `*${clean}*` : '';
    })
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, (_, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `*${clean}*` : '';
    })
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, (_, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `_${clean}_` : '';
    })
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, (_, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `_${clean}_` : '';
    })
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<a[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<[^>]+>/g, '');

  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatTableForWhatsApp(table: TableContent): string[] {
  const headers = Array.isArray(table.headers) ? table.headers.map((h) => h.trim()) : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const lines: string[] = [];

  if (headers.length === 2) {
    rows.forEach((row) => {
      const left = (row[0] || '').trim();
      const right = (row[1] || '').trim();
      if (left || right) {
        lines.push(left && right ? `• *${left}:* ${right}` : `• ${left || right}`);
      }
    });
    return lines;
  }

  rows.forEach((row) => {
    const parts: string[] = [];
    row.forEach((cell, idx) => {
      const val = (cell || '').trim();
      if (!val) return;
      const header = headers[idx];
      if (idx === 0) {
        parts.push(`*${val}*`);
      } else if (header) {
        parts.push(`${header}: ${val}`);
      } else {
        parts.push(val);
      }
    });
    if (parts.length > 0) {
      lines.push(`• ${parts.join(' · ')}`);
    }
  });

  return lines;
}

function formatTableForPlainText(table: TableContent): string[] {
  const headers = Array.isArray(table.headers) ? table.headers.map((h) => h.trim()) : [];
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const lines: string[] = [];

  if (headers.some(Boolean)) {
    lines.push(headers.join(' | '));
    lines.push(headers.map((h) => '-'.repeat(Math.max(3, Math.min(18, h.length)))).join('-+-'));
  }
  rows.forEach((row) => {
    const cleaned = row.map((c) => (c || '').trim());
    if (cleaned.some(Boolean)) {
      lines.push(cleaned.join(' | '));
    }
  });
  return lines;
}

/**
 * Formats a protocol into clean WhatsApp-ready clinical text with bold headings,
 * readable bullets, checklists, algorithm steps, and phone-friendly tables.
 */
export function formatProtocolForWhatsApp(
  protocol: Protocol,
  department?: Department,
  specialty?: Specialty
): string {
  const lines: string[] = [];
  lines.push(`*${protocol.title.trim()}*`);

  const meta = [department?.name, specialty?.name].filter(Boolean).join(' · ');
  if (meta) {
    lines.push(`_${meta}_`);
  }
  lines.push('');

  const sortedSections = [...(protocol.sections || [])].sort(
    (a, b) => a.order - b.order
  );

  sortedSections.forEach((sec) => {
    const hasTitle = !isGenericSectionTitle(sec.title);
    if (hasTitle) {
      const prefix = sec.type === 'warning' ? '⚠ ' : '';
      lines.push(`${prefix}*${sec.title.trim()}*`);
    }

    if (sec.type === 'checklist' && Array.isArray(sec.checklistItems)) {
      sec.checklistItems.forEach((item) => {
        const note = item.note?.trim() ? ` — _${item.note.trim()}_` : '';
        lines.push(`☐ ${item.text.trim()}${note}`);
      });
    } else if (sec.type === 'algorithm' && Array.isArray(sec.algorithmSteps)) {
      sec.algorithmSteps.forEach((step, idx) => {
        const num = step.stepNumber || idx + 1;
        const urgent = step.isUrgent ? ' [URGENT]' : '';
        lines.push(`${num}. *${step.title.trim()}*${urgent}`);
        if (step.criteria?.trim()) {
          lines.push(`   _${step.criteria.trim()}_`);
        }
        if (step.action?.trim()) {
          lines.push(`   → ${step.action.trim()}`);
        }
        if (step.branch?.trim()) {
          lines.push(`   ↳ ${step.branch.trim()}`);
        }
      });
    } else if (sec.type === 'table' && sec.content && typeof sec.content === 'object' && !Array.isArray(sec.content)) {
      lines.push(...formatTableForWhatsApp(sec.content as TableContent));
    } else if (Array.isArray(sec.content)) {
      if (sec.type === 'numbered') {
        sec.content.forEach((item, idx) => {
          const clean = htmlToWhatsAppText(item);
          if (clean) lines.push(`${idx + 1}. ${clean}`);
        });
      } else {
        sec.content.forEach((item) => {
          const clean = htmlToWhatsAppText(item);
          if (clean) lines.push(`• ${clean}`);
        });
      }
    } else if (typeof sec.content === 'string') {
      const clean = htmlToWhatsAppText(sec.content);
      if (clean) lines.push(clean);
    }

    lines.push('');
  });

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Formats a protocol into crisp, symbol-free plain text for EHR notes, discharge summaries, or email.
 */
export function formatProtocolForPlainText(
  protocol: Protocol,
  department?: Department,
  specialty?: Specialty
): string {
  const lines: string[] = [];
  lines.push(protocol.title.trim().toUpperCase());

  const meta = [department?.name, specialty?.name].filter(Boolean).join(' / ');
  if (meta) {
    lines.push(meta);
  }
  lines.push('');

  const sortedSections = [...(protocol.sections || [])].sort(
    (a, b) => a.order - b.order
  );

  sortedSections.forEach((sec) => {
    const hasTitle = !isGenericSectionTitle(sec.title);
    if (hasTitle) {
      const prefix = sec.type === 'warning' ? '[WARNING] ' : '';
      lines.push(`${prefix}${sec.title.trim()}`);
    }

    if (sec.type === 'checklist' && Array.isArray(sec.checklistItems)) {
      sec.checklistItems.forEach((item) => {
        const note = item.note?.trim() ? ` (${item.note.trim()})` : '';
        lines.push(`[ ] ${item.text.trim()}${note}`);
      });
    } else if (sec.type === 'algorithm' && Array.isArray(sec.algorithmSteps)) {
      sec.algorithmSteps.forEach((step, idx) => {
        const num = step.stepNumber || idx + 1;
        const urgent = step.isUrgent ? ' [URGENT]' : '';
        lines.push(`${num}. ${step.title.trim()}${urgent}`);
        if (step.criteria?.trim()) {
          lines.push(`   Criteria: ${step.criteria.trim()}`);
        }
        if (step.action?.trim()) {
          lines.push(`   Action: ${step.action.trim()}`);
        }
        if (step.branch?.trim()) {
          lines.push(`   Branch: ${step.branch.trim()}`);
        }
      });
    } else if (sec.type === 'table' && sec.content && typeof sec.content === 'object' && !Array.isArray(sec.content)) {
      lines.push(...formatTableForPlainText(sec.content as TableContent));
    } else if (Array.isArray(sec.content)) {
      if (sec.type === 'numbered') {
        sec.content.forEach((item, idx) => {
          const clean = htmlToPlainText(item);
          if (clean) lines.push(`${idx + 1}. ${clean}`);
        });
      } else {
        sec.content.forEach((item) => {
          const clean = htmlToPlainText(item);
          if (clean) lines.push(`- ${clean}`);
        });
      }
    } else if (typeof sec.content === 'string') {
      const clean = htmlToPlainText(sec.content);
      if (clean) lines.push(clean);
    }

    lines.push('');
  });

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
