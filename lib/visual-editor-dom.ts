import {
  buildTranslateTransform,
  type ElementPatch,
  type PageVisualEdits,
} from './visual-editor-model';

export const DESIGNER_CHROME_ATTR = 'data-tc-ve-chrome';
export const ORIGINAL_TEXT_ATTR = 'data-tc-ve-orig-text';
export const APPLIED_PATCH_ATTR = 'data-tc-ve-applied';
export const HIGHLIGHT_ATTR = 'data-tc-ve-hl';
export const EDITING_ATTR = 'data-tc-ve-editing';
export const DRAGGING_ATTR = 'data-tc-ve-dragging';
export const RESIZING_ATTR = 'data-tc-ve-resizing';
const INLINE_PROMOTED_ATTR = 'data-tc-ve-inline-block';

const NON_SELECTABLE_TAGS = new Set([
  'HTML',
  'BODY',
  'SCRIPT',
  'STYLE',
  'LINK',
  'META',
  'NOSCRIPT',
  'HEAD',
  'SVG',
  'PATH',
  'CIRCLE',
  'RECT',
  'LINE',
  'POLYLINE',
  'POLYGON',
  'G',
  'DEFS',
  'USE',
  'BR',
  'HR',
]);

const TEXT_EDITABLE_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'SPAN',
  'A',
  'BUTTON',
  'LI',
  'LABEL',
  'STRONG',
  'EM',
  'SMALL',
  'FIGCAPTION',
  'BLOCKQUOTE',
  'DT',
  'DD',
  'TH',
  'TD',
]);

const DRAGGABLE_TAGS = new Set([
  'A',
  'BUTTON',
  'H1',
  'H2',
  'H3',
  'H4',
  'P',
  'SPAN',
  'ARTICLE',
  'IMG',
  'FIGURE',
  'DIV',
  'SECTION',
  'LI',
]);

export function isDesignerChromeNode(node: EventTarget | null): boolean {
  if (!(node instanceof Element)) return false;
  return Boolean(node.closest(`[${DESIGNER_CHROME_ATTR}="true"]`));
}

/**
 * Resolves the best interactive element for a pointer target inside the website DOM.
 * Walks up from SVG icons to their owning button/link, and prefers concise text/button targets.
 */
export function resolveSelectableElement(rawTarget: EventTarget | null): HTMLElement | null {
  if (!(rawTarget instanceof Element)) return null;
  if (isDesignerChromeNode(rawTarget)) return null;

  let cur: Element | null = rawTarget;

  // Walk out of SVG/non-HTML elements (SVG elements have lowercase tagName in HTML documents)
  while (
    cur &&
    (NON_SELECTABLE_TAGS.has(cur.tagName.toUpperCase()) || !(cur instanceof HTMLElement))
  ) {
    cur = cur.parentElement;
  }
  if (!cur || !(cur instanceof HTMLElement)) return null;
  if (cur.tagName === 'BODY' || cur.tagName === 'HTML') return null;

  // If clicking a tiny decorative span inside a button or link (like an icon wrapper or short label inside button),
  // prefer the button/link itself so the user can BOTH edit the button label AND drag the whole button cleanly!
  const owningAction = cur.closest('button, a');
  if (owningAction instanceof HTMLElement && !isDesignerChromeNode(owningAction)) {
    const rect = owningAction.getBoundingClientRect();
    // Large card-links (> 320px tall) keep inner heading/paragraph selectable individually
    if (rect.height <= 120) {
      return owningAction;
    }
  }

  // If user clicked a layout wrapper div that has only a single text block inside, pick it; otherwise allow selecting the element if reasonable size
  if (cur.tagName === 'DIV' || cur.tagName === 'SECTION' || cur.tagName === 'HEADER' || cur.tagName === 'MAIN') {
    const rect = cur.getBoundingClientRect();
    // Avoid accidentally selecting the entire page root container
    if (rect.width > window.innerWidth * 0.94 && rect.height > window.innerHeight * 0.85) {
      return null;
    }
  }

  return cur;
}

export function isElementTextEditable(el: HTMLElement): boolean {
  const upperTag = el.tagName.toUpperCase();
  if (NON_SELECTABLE_TAGS.has(upperTag)) return false;
  if (upperTag === 'INPUT' || upperTag === 'TEXTAREA' || upperTag === 'SELECT') return false;
  if (el.querySelector('input, textarea, select, iframe, video')) return false;

  const text = extractEditableText(el);
  if (!text) return false;

  if (TEXT_EDITABLE_TAGS.has(upperTag)) {
    // Allow buttons/links with SVG icons + text, or headings/paragraphs/spans with direct text
    const nonIconChildren = Array.from(el.children).filter((child) => {
      const t = child.tagName.toUpperCase();
      return t !== 'SVG' && t !== 'BR';
    });
    if (nonIconChildren.length === 0) return true;
    // Allow simple 1-2 child span wrappers (e.g. <Link><svg/><span>Shop Stationery</span><svg/></Link>)
    if (
      (upperTag === 'A' || upperTag === 'BUTTON' || upperTag === 'LI') &&
      nonIconChildren.length <= 2 &&
      nonIconChildren.every((c) => c.tagName.toUpperCase() === 'SPAN' && c.children.length === 0)
    ) {
      return true;
    }
    if (
      upperTag === 'P' ||
      upperTag === 'H1' ||
      upperTag === 'H2' ||
      upperTag === 'H3' ||
      upperTag === 'H4'
    ) {
      return nonIconChildren.every((c) => {
        const ct = c.tagName.toUpperCase();
        return (ct === 'SPAN' || ct === 'STRONG' || ct === 'EM') && c.children.length === 0;
      });
    }
  }

  return false;
}

export function isElementDraggable(el: HTMLElement): boolean {
  const upperTag = el.tagName.toUpperCase();
  if (!DRAGGABLE_TAGS.has(upperTag)) return false;
  if (upperTag === 'BODY' || upperTag === 'HTML') return false;
  const rect = el.getBoundingClientRect();
  return rect.width >= 16 && rect.height >= 14;
}

/**
 * Finds the primary text target inside an element (e.g., the text <span> inside an icon+label button),
 * or returns the element itself if it holds direct text.
 */
function findInnerTextSpan(el: HTMLElement): HTMLElement | null {
  const nonIconChildren = Array.from(el.children).filter((c) => {
    const t = c.tagName.toUpperCase();
    return t !== 'SVG' && t !== 'BR';
  });
  if (nonIconChildren.length === 0) return null;

  // If element has a direct non-whitespace text node, edit the element directly
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE && (child.nodeValue ?? '').trim().length > 0) {
      return null;
    }
  }

  // Pick the longest leaf text span (e.g., button label span, ignoring badge/icon spans)
  const textSpans = nonIconChildren.filter(
    (c): c is HTMLElement =>
      c instanceof HTMLElement &&
      c.tagName.toUpperCase() === 'SPAN' &&
      c.children.length === 0 &&
      (c.textContent ?? '').trim().length > 0
  );
  if (textSpans.length === 1) return textSpans[0];
  if (textSpans.length === 2) {
    // e.g. brand link: "TC" + "True Colors" -> prefer the longer text label
    return textSpans[1].textContent!.trim().length >= textSpans[0].textContent!.trim().length
      ? textSpans[1]
      : textSpans[0];
  }
  return null;
}

export function extractEditableText(el: HTMLElement): string {
  const innerSpan = findInnerTextSpan(el);
  if (innerSpan) {
    return (innerSpan.textContent ?? '').trim();
  }

  const directTextParts: string[] = [];
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const val = (child.nodeValue ?? '').trim();
      if (val) directTextParts.push(val);
    }
  }
  if (directTextParts.length > 0) {
    return directTextParts.join(' ');
  }

  return (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function getInlineEditTarget(el: HTMLElement): HTMLElement {
  return findInnerTextSpan(el) ?? el;
}

export function applyTextPreservingChildren(el: HTMLElement, newText: string): void {
  if (!el.hasAttribute(ORIGINAL_TEXT_ATTR)) {
    el.setAttribute(ORIGINAL_TEXT_ATTR, extractEditableText(el));
  }

  const innerSpan = findInnerTextSpan(el);
  if (innerSpan) {
    if (innerSpan.textContent !== newText) {
      innerSpan.textContent = newText;
    }
    return;
  }

  const hasElementChildren = el.children.length > 0;
  if (!hasElementChildren) {
    if (el.textContent !== newText) {
      el.textContent = newText;
    }
    return;
  }

  // Update the first meaningful direct text node while keeping SVG icons intact
  const textNodes = Array.from(el.childNodes).filter(
    (n): n is Text => n.nodeType === Node.TEXT_NODE && (n.nodeValue ?? '').trim().length > 0
  );
  if (textNodes.length > 0) {
    textNodes[0].nodeValue = newText;
    for (let i = 1; i < textNodes.length; i += 1) {
      textNodes[i].nodeValue = '';
    }
    return;
  }

  // Fallback: prepend text node before first SVG
  const firstChild = el.firstChild;
  const textNode = el.ownerDocument.createTextNode(newText);
  if (firstChild) {
    el.insertBefore(textNode, firstChild);
  } else {
    el.appendChild(textNode);
  }
}

export function restoreOriginalText(el: HTMLElement): void {
  const orig = el.getAttribute(ORIGINAL_TEXT_ATTR);
  if (orig !== null) {
    applyTextPreservingChildren(el, orig);
    el.removeAttribute(ORIGINAL_TEXT_ATTR);
  }
}

function escapeCssIdent(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/[^a-zA-Z0-9_-]/g, '\\$&');
}

/**
 * Computes a deterministic CSS selector for any DOM element on the current page.
 * Anchors to a stable element `id` when present, otherwise walks up to `body`.
 */
export function computeStableElementSelector(el: HTMLElement): string {
  const segments: string[] = [];
  let cur: HTMLElement | null = el;

  while (cur && cur.tagName !== 'BODY' && cur.tagName !== 'HTML') {
    if (cur.id && !cur.id.startsWith('__next') && !cur.id.startsWith(':r')) {
      segments.unshift(`#${escapeCssIdent(cur.id)}`);
      break;
    }

    const tag = cur.tagName.toLowerCase();
    const parent: HTMLElement | null = cur.parentElement;
    if (!parent) {
      segments.unshift(tag);
      break;
    }

    const sameTagSiblings = Array.from(parent.children).filter(
      (child) => child.tagName === cur!.tagName && !isDesignerChromeNode(child)
    );
    const index = sameTagSiblings.indexOf(cur) + 1;
    segments.unshift(`${tag}:nth-of-type(${Math.max(1, index)})`);
    cur = parent;
  }

  return segments.join('>');
}

export function resolveElementBySelector(doc: Document, selector: string): HTMLElement | null {
  try {
    const found = doc.querySelector(selector);
    if (found instanceof HTMLElement && !isDesignerChromeNode(found)) {
      return found;
    }
  } catch {
    // Ignore malformed selectors
  }
  return null;
}

export function getFriendlyElementLabel(el: HTMLElement): string {
  const tagMap: Record<string, string> = {
    H1: 'Main Heading',
    H2: 'Section Heading',
    H3: 'Card Heading',
    H4: 'Subheading',
    P: 'Paragraph',
    A: 'Link Button',
    BUTTON: 'Button',
    SPAN: 'Text Label',
    LI: 'List Item',
    ARTICLE: 'Card',
    IMG: 'Image',
    DIV: 'Block',
    SECTION: 'Section',
  };
  const base = tagMap[el.tagName] ?? el.tagName.toLowerCase();
  const text = extractEditableText(el);
  if (text) {
    const short = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    return `${base} · "${short}"`;
  }
  return base;
}

export function collectEditableTextElements(doc: Document): HTMLElement[] {
  const results: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  const candidates = doc.querySelectorAll(
    'h1, h2, h3, h4, p, a, button, li, figcaption, blockquote'
  );

  for (const node of Array.from(candidates)) {
    if (!(node instanceof HTMLElement)) continue;
    if (isDesignerChromeNode(node)) continue;
    if (seen.has(node)) continue;

    // Skip hidden/off-screen zero-sized elements and Next.js dev tools button
    const ariaLabel = node.getAttribute('aria-label') ?? '';
    if (/Next\.js Dev Tools/i.test(ariaLabel)) continue;

    const rect = node.getBoundingClientRect();
    if (rect.width < 12 || rect.height < 10) continue;

    // Skip if inside a marquee track that animates continuously (avoid jittery overlays)
    if (node.closest('.tc-marquee-track')) continue;

    if (!isElementTextEditable(node)) continue;

    // Avoid highlighting both a button and its inner span
    const parentAction = node.parentElement?.closest('button, a');
    if (parentAction instanceof HTMLElement && seen.has(parentAction)) continue;

    seen.add(node);
    results.push(node);
  }

  return results;
}

export function applyPatchToElement(el: HTMLElement, patch: ElementPatch): void {
  el.setAttribute(APPLIED_PATCH_ATTR, '1');

  if (patch.text !== undefined) {
    applyTextPreservingChildren(el, patch.text);
  } else if (el.hasAttribute(ORIGINAL_TEXT_ATTR)) {
    restoreOriginalText(el);
  }

  const translate = buildTranslateTransform(patch.dx, patch.dy);
  if (translate) {
    el.style.transform = translate;
    el.style.position = el.style.position || 'relative';
    el.style.zIndex = el.style.zIndex || '2';
  } else {
    el.style.transform = '';
  }

  const hasCustomSize = patch.width !== undefined || patch.height !== undefined;
  el.style.width = patch.width !== undefined ? `${patch.width}px` : '';
  el.style.height = patch.height !== undefined ? `${patch.height}px` : '';
  el.style.boxSizing = hasCustomSize ? 'border-box' : '';

  el.style.color = patch.color ?? '';
  el.style.backgroundColor = patch.backgroundColor ?? '';
  el.style.fontSize = patch.fontSize ? `${patch.fontSize}px` : '';
  el.style.fontWeight = patch.fontWeight ?? '';
  el.style.borderRadius = patch.borderRadius !== undefined ? `${patch.borderRadius}px` : '';
  el.style.textAlign = patch.textAlign ?? '';
  el.style.order = patch.order !== undefined ? String(patch.order) : '';

  if (patch.hidden) {
    el.style.display = 'none';
  } else if (hasCustomSize) {
    const computedDisplay =
      typeof window !== 'undefined' ? window.getComputedStyle(el).display : '';
    if (computedDisplay === 'inline') {
      el.setAttribute(INLINE_PROMOTED_ATTR, '1');
      el.style.display = 'inline-block';
    } else if (el.style.display === 'none') {
      el.style.display = '';
    }
  } else {
    if (el.hasAttribute(INLINE_PROMOTED_ATTR)) {
      el.removeAttribute(INLINE_PROMOTED_ATTR);
    }
    el.style.display = '';
  }
}

export function clearPatchFromElement(el: HTMLElement): void {
  restoreOriginalText(el);
  el.style.transform = '';
  el.style.width = '';
  el.style.height = '';
  el.style.boxSizing = '';
  el.style.color = '';
  el.style.backgroundColor = '';
  el.style.fontSize = '';
  el.style.fontWeight = '';
  el.style.borderRadius = '';
  el.style.textAlign = '';
  el.style.order = '';
  el.style.display = '';
  el.removeAttribute(INLINE_PROMOTED_ATTR);
  el.removeAttribute(APPLIED_PATCH_ATTR);
}

export function applyPageEditsToDocument(
  doc: Document,
  pageEdits: PageVisualEdits | undefined,
  options?: { showHiddenAsDimmed?: boolean }
): void {
  const activeSelectors = new Set(Object.keys(pageEdits ?? {}));

  // Clear previously patched elements whose patch was removed (e.g. Undo / Reset)
  const previouslyPatched = doc.querySelectorAll(`[${APPLIED_PATCH_ATTR}="1"]`);
  for (const node of Array.from(previouslyPatched)) {
    if (!(node instanceof HTMLElement)) continue;
    const sel = computeStableElementSelector(node);
    if (!activeSelectors.has(sel)) {
      clearPatchFromElement(node);
    }
  }

  if (!pageEdits) return;

  for (const [selector, patch] of Object.entries(pageEdits)) {
    const el = resolveElementBySelector(doc, selector);
    if (!el) continue;
    if (patch.hidden && options?.showHiddenAsDimmed) {
      applyPatchToElement(el, { ...patch, hidden: false });
      el.style.opacity = '0.28';
      el.style.filter = 'grayscale(1)';
    } else {
      el.style.opacity = '';
      el.style.filter = '';
      applyPatchToElement(el, patch);
    }
  }
}

export function rgbToHex(rgb: string): string {
  const match = rgb.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!match) return '#111827';
  const r = Math.min(255, Number(match[1])).toString(16).padStart(2, '0');
  const g = Math.min(255, Number(match[2])).toString(16).padStart(2, '0');
  const b = Math.min(255, Number(match[3])).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}
