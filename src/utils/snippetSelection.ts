import { htmlToPlainText, sanitizeRichText } from './sanitize';

export interface CapturedSelectionSnippet {
  html: string;
  plainText: string;
  suggestedTitle: string;
  rect: {
    top: number;
    left: number;
    right: number;
    bottom: number;
    width: number;
    height: number;
  };
}

function closestElement(node: Node | null): HTMLElement | null {
  if (!node) return null;
  return node.nodeType === Node.ELEMENT_NODE
    ? (node as HTMLElement)
    : node.parentElement;
}

function buildSuggestedTitle(html: string, fallbackPlainText: string): string {
  const plain = (htmlToPlainText(html) || fallbackPlainText || '').trim();
  if (!plain) return 'Saved Snippet';

  const firstLine =
    plain
      .split(/\r?\n/)
      .map((line) => line.replace(/^[•\-*]\s*/, '').trim())
      .find((line) => line.length > 0) || plain;

  const cleaned = firstLine.replace(/[:.\-–—\s]+$/, '').trim();
  if (!cleaned) return 'Saved Snippet';
  if (cleaned.length <= 46) return cleaned;

  const sliced = cleaned.slice(0, 46);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function normalizeFragmentHtml(
  fragment: DocumentFragment,
  commonAncestor: Node | null
): string {
  const wrapper = document.createElement('div');
  wrapper.appendChild(fragment);

  // 1. Unwrap in-protocol Find highlights
  wrapper.querySelectorAll('mark.rx-find-match').forEach((markEl) => {
    const parent = markEl.parentNode;
    if (!parent) return;
    while (markEl.firstChild) {
      parent.insertBefore(markEl.firstChild, markEl);
    }
    parent.removeChild(markEl);
  });

  // 2. Clean transient drug-link styling & heading DOM ids
  wrapper.querySelectorAll('strong, b').forEach((el) => {
    el.classList.remove('rx-drug-mention');
    if (el.getAttribute('class') === '') el.removeAttribute('class');
    if (el.getAttribute('title') === 'View drug dosing & formulations') {
      el.removeAttribute('title');
    }
  });
  wrapper.querySelectorAll('[id^="protocol-heading-"]').forEach((el) => {
    el.removeAttribute('id');
  });

  // 3. Convert interactive ProtocolView checklist cards back into clean .clinical-checklist lists
  wrapper.querySelectorAll('.glass-capsule-checklist').forEach((cardEl) => {
    const checkboxes = Array.from(cardEl.querySelectorAll('[role="checkbox"]'));
    if (checkboxes.length === 0) {
      cardEl.remove();
      return;
    }
    const ul = document.createElement('ul');
    ul.className = 'clinical-checklist';
    checkboxes.forEach((btn) => {
      const spans = Array.from(btn.querySelectorAll('span'));
      const textSource = spans[spans.length - 1] || btn;
      const text = (textSource.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) {
        const li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      }
    });
    if (ul.children.length > 0) {
      cardEl.replaceWith(ul);
    } else {
      cardEl.remove();
    }
  });

  // Handle partial selection inside a single checklist card (buttons without outer .glass-capsule-checklist)
  const orphanCheckboxes = Array.from(
    wrapper.querySelectorAll('[role="checkbox"]')
  );
  if (orphanCheckboxes.length > 0) {
    const ul = document.createElement('ul');
    ul.className = 'clinical-checklist';
    orphanCheckboxes.forEach((btn) => {
      const text = (btn.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) {
        const li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      }
      const parentLi = btn.closest('li');
      if (parentLi) parentLi.remove();
      else btn.remove();
    });
    if (ul.children.length > 0) {
      wrapper.appendChild(ul);
    }
  }

  // Remove any leftover UI buttons (e.g. "Copy table" / "Reset" bars inside cloned wrappers)
  wrapper.querySelectorAll('button').forEach((btn) => btn.remove());

  // 4. Normalize tables so they have clean .table-responsive-wrapper
  wrapper.querySelectorAll('table').forEach((table) => {
    table.removeAttribute('class');
    if (!table.closest('.table-responsive-wrapper')) {
      const shell = document.createElement('div');
      shell.className = 'table-responsive-wrapper';
      table.parentNode?.insertBefore(shell, table);
      shell.appendChild(table);
    }
  });

  // Unwrap .table-scroll-shell if present so NotionEditor handles tables uniformly
  wrapper.querySelectorAll('.table-scroll-shell').forEach((shell) => {
    const parent = shell.parentNode;
    if (!parent) return;
    while (shell.firstChild) {
      parent.insertBefore(shell.firstChild, shell);
    }
    parent.removeChild(shell);
  });

  // 5. If bare <li> elements exist directly under wrapper, wrap them in <ul>/<ol>
  const ancestorEl = closestElement(commonAncestor);
  const directLis = Array.from(wrapper.children).filter(
    (child) => child.tagName === 'LI'
  );
  if (directLis.length > 0 && directLis.length === wrapper.children.length) {
    const ancestorList = ancestorEl?.closest('ul, ol');
    const listTag = ancestorList?.tagName === 'OL' ? 'ol' : 'ul';
    const listEl = document.createElement(listTag);
    if (ancestorList?.classList.contains('clinical-checklist')) {
      listEl.className = 'clinical-checklist';
    }
    directLis.forEach((li) => listEl.appendChild(li));
    wrapper.appendChild(listEl);
  }

  // 6. If bare <tr> or <td>/<th> exist directly under wrapper, wrap in table
  const directRows = Array.from(wrapper.children).filter(
    (child) => child.tagName === 'TR'
  );
  if (directRows.length > 0 && directRows.length === wrapper.children.length) {
    const shell = document.createElement('div');
    shell.className = 'table-responsive-wrapper';
    const table = document.createElement('table');
    const tbody = document.createElement('tbody');
    directRows.forEach((tr) => tbody.appendChild(tr));
    table.appendChild(tbody);
    shell.appendChild(table);
    wrapper.appendChild(shell);
  }

  // 7. Preserve callout blockquote styling if selection came cleanly from inside a clinical callout box
  const ancestorCallout = ancestorEl?.closest(
    'blockquote.clinical-callout-box, blockquote.clinical-callout-pearl, blockquote.clinical-callout-critical'
  ) as HTMLElement | null;
  if (
    ancestorCallout &&
    !wrapper.querySelector('blockquote') &&
    wrapper.textContent &&
    ancestorCallout.textContent &&
    wrapper.textContent.trim().length >= ancestorCallout.textContent.trim().length * 0.65
  ) {
    const bq = document.createElement('blockquote');
    bq.className = ancestorCallout.className;
    bq.innerHTML = wrapper.innerHTML;
    wrapper.innerHTML = '';
    wrapper.appendChild(bq);
  }

  return sanitizeRichText(wrapper.innerHTML).trim();
}

export function captureSelectionSnippet(
  container: HTMLElement | null,
  fallbackRange?: Range | null
): CapturedSelectionSnippet | null {
  if (typeof window === 'undefined' || !container) return null;

  const sel = window.getSelection();
  let range: Range | null = null;

  if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
    range = sel.getRangeAt(0);
  } else if (fallbackRange && !fallbackRange.collapsed) {
    range = fallbackRange;
  }

  if (!range || range.collapsed) return null;

  const commonEl = closestElement(range.commonAncestorContainer);
  const startEl = closestElement(range.startContainer);
  const endEl = closestElement(range.endContainer);

  const intersectsContainer =
    (commonEl && container.contains(commonEl)) ||
    (startEl && container.contains(startEl)) ||
    (endEl && container.contains(endEl));

  if (!intersectsContainer) return null;

  const plainText = range.toString().replace(/\s+/g, ' ').trim();
  if (!plainText) return null;

  const fragment = range.cloneContents();
  let cleanHtml = normalizeFragmentHtml(fragment, range.commonAncestorContainer);

  if (!cleanHtml) {
    cleanHtml = sanitizeRichText(`<p>${plainText}</p>`);
  }

  const domRect = range.getBoundingClientRect();
  const rect =
    domRect && (domRect.width > 0 || domRect.height > 0)
      ? {
          top: domRect.top,
          left: domRect.left,
          right: domRect.right,
          bottom: domRect.bottom,
          width: domRect.width,
          height: domRect.height,
        }
      : {
          top: window.innerHeight * 0.35,
          left: window.innerWidth * 0.5,
          right: window.innerWidth * 0.5,
          bottom: window.innerHeight * 0.35,
          width: 0,
          height: 0,
        };

  return {
    html: cleanHtml,
    plainText,
    suggestedTitle: buildSuggestedTitle(cleanHtml, plainText),
    rect,
  };
}
