import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'p',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'br',
  'span',
  'div',
  'a',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'blockquote',
  'hr',
  'code',
  'mark',
];

const ALLOWED_ATTR = [
  'href',
  'target',
  'rel',
  'class',
  'title',
];

let purifyInstance: any = null;

function getPurify(): any {
  if (purifyInstance) return purifyInstance;

  try {
    if (typeof window !== 'undefined') {
      if (typeof (DOMPurify as any)?.sanitize === 'function') {
        purifyInstance = DOMPurify;
      } else if (typeof DOMPurify === 'function') {
        purifyInstance = (DOMPurify as any)(window);
      }
    } else if (typeof (DOMPurify as any)?.sanitize === 'function') {
      purifyInstance = DOMPurify;
    }

    if (purifyInstance && typeof purifyInstance.addHook === 'function') {
      purifyInstance.addHook('afterSanitizeAttributes', (node: any) => {
        if (node.tagName === 'A') {
          // Only allow http, https, mailto, tel
          const href = node.getAttribute('href');
          if (href && !/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
            if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(href)) {
              node.setAttribute('href', `https://${href}`);
            } else {
              node.removeAttribute('href');
            }
          }
          node.setAttribute('target', '_blank');
          node.setAttribute('rel', 'noopener noreferrer');
        }

        if (node.classList && node.classList.contains('rx-drug-mention')) {
          node.classList.remove('rx-drug-mention');
          if (node.getAttribute('class') === '') {
            node.removeAttribute('class');
          }
        }
        if (node.getAttribute?.('title') === 'View drug dosing & formulations') {
          node.removeAttribute('title');
        }
      });
    }
  } catch (e) {
    console.warn('DOMPurify initialization note:', e);
  }

  return purifyInstance;
}

/**
 * Sanitize rich text HTML to prevent any XSS or unsafe HTML injections.
 * Only allows formatting tags and safe attributes.
 */
export function sanitizeRichText(dirtyHtml: string): string {
  if (!dirtyHtml) return '';
  const purify = getPurify();
  if (purify && typeof purify.sanitize === 'function') {
    return purify.sanitize(dirtyHtml, {
      ALLOWED_TAGS,
      ALLOWED_ATTR,
      ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
      KEEP_CONTENT: true,
    });
  }

  // Fallback stripping for non-DOM/test contexts
  return dirtyHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>[\s\S]*?<\/embed>/gi, '')
    .replace(/\son\w+=("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href=["']javascript:[^"']*["']/gi, 'href="#"');
}

/**
 * Converts rich-text HTML into clean, human-readable plain text
 * for search indexing, snippet extraction, and clipboard copying.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof html !== 'string') return String(html);

  // If no HTML tags are present, return trimmed
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    return html.trim();
  }

  let text = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<a[^>]*href=["']([^"']*)["'][^>]*>(.*?)<\/a>/gi, '$2 ($1)')
    .replace(/<strong>(.*?)<\/strong>/gi, '$1')
    .replace(/<b>(.*?)<\/b>/gi, '$1')
    .replace(/<em>(.*?)<\/em>/gi, '$1')
    .replace(/<i>(.*?)<\/i>/gi, '$1')
    .replace(/<u>(.*?)<\/u>/gi, '$1')
    .replace(/<[^>]+>/g, '');

  // Decode common HTML entities
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // Collapse 3+ newlines to double newlines
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Prepares initial content for the Rich Text Editor.
 * If content is plain text with newlines, convert to clean HTML paragraphs.
 * If already HTML, sanitize and return.
 */
export function formatInitialRichText(content: string): string {
  if (!content) return '';
  if (typeof content !== 'string') return String(content);

  const hasHtml = /<[a-z][\s\S]*>/i.test(content);
  if (hasHtml) {
    return sanitizeRichText(content);
  }

  // Convert plain text lines into paragraphs
  const lines = content.split(/\r?\n/);
  return lines
    .map((line) => {
      const trimmed = line.trim();
      return trimmed ? `<p>${escapeHtml(trimmed)}</p>` : '<p><br></p>';
    })
    .join('');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

