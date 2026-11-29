export const VISUAL_EDITS_STORAGE_KEY = 'tc_visual_site_edits_v1';
export const VISUAL_EDITS_VERSION = 1;

export type EditableTextAlign = 'left' | 'center' | 'right';
export type EditableFontWeight = '400' | '500' | '600' | '700' | '800';

export interface ElementPatch {
  text?: string;
  originalText?: string;
  label?: string;
  dx?: number;
  dy?: number;
  color?: string;
  backgroundColor?: string;
  fontSize?: number;
  fontWeight?: EditableFontWeight;
  borderRadius?: number;
  textAlign?: EditableTextAlign;
  hidden?: boolean;
  order?: number;
}

export type PageVisualEdits = Record<string, ElementPatch>;

export interface VisualSiteEditsDocument {
  version: number;
  updatedAt: string;
  pages: Record<string, PageVisualEdits>;
}

export interface VisualEditsHistory {
  past: VisualSiteEditsDocument[];
  present: VisualSiteEditsDocument;
  future: VisualSiteEditsDocument[];
}

export const EMPTY_VISUAL_EDITS_DOC: VisualSiteEditsDocument = {
  version: VISUAL_EDITS_VERSION,
  updatedAt: '',
  pages: {},
};

const MAX_HISTORY_ENTRIES = 50;
const MAX_OFFSET_PX = 2400;
const MIN_FONT_SIZE = 10;
const MAX_FONT_SIZE = 96;
const MAX_BORDER_RADIUS = 999;
const MAX_TEXT_LENGTH = 2000;
const MAX_SELECTOR_LENGTH = 500;
const ALLOWED_WEIGHTS = new Set<EditableFontWeight>(['400', '500', '600', '700', '800']);
const ALLOWED_ALIGNS = new Set<EditableTextAlign>(['left', 'center', 'right']);
const SAFE_COLOR_RE =
  /^(#[0-9a-fA-F]{3,8}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\)|transparent)$/;

export function normalizeRoutePath(pathname: string): string {
  const raw = (pathname || '/').split('?')[0].split('#')[0].trim();
  if (!raw || raw === '/') return '/';
  const prefixed = raw.startsWith('/') ? raw : `/${raw}`;
  const trimmed = prefixed.replace(/\/+$/, '');
  return trimmed || '/';
}

export function snapOffset(value: number, gridSize = 8, enabled = false): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, value));
  if (!enabled || gridSize <= 1) return Math.round(clamped);
  return Math.round(clamped / gridSize) * gridSize;
}

export function sanitizeCssColor(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || !SAFE_COLOR_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeElementPatch(raw: unknown): ElementPatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  const clean: ElementPatch = {};

  if (typeof rec.text === 'string') {
    clean.text = rec.text.slice(0, MAX_TEXT_LENGTH);
  }
  if (typeof rec.originalText === 'string') {
    clean.originalText = rec.originalText.slice(0, MAX_TEXT_LENGTH);
  }
  if (typeof rec.label === 'string' && rec.label.trim()) {
    clean.label = rec.label.trim().slice(0, 80);
  }
  if (typeof rec.dx === 'number' && Number.isFinite(rec.dx) && Math.round(rec.dx) !== 0) {
    clean.dx = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, Math.round(rec.dx)));
  }
  if (typeof rec.dy === 'number' && Number.isFinite(rec.dy) && Math.round(rec.dy) !== 0) {
    clean.dy = Math.max(-MAX_OFFSET_PX, Math.min(MAX_OFFSET_PX, Math.round(rec.dy)));
  }

  const color = sanitizeCssColor(rec.color);
  if (color) clean.color = color;

  const backgroundColor = sanitizeCssColor(rec.backgroundColor);
  if (backgroundColor) clean.backgroundColor = backgroundColor;

  if (typeof rec.fontSize === 'number' && Number.isFinite(rec.fontSize)) {
    const fs = Math.round(rec.fontSize);
    if (fs >= MIN_FONT_SIZE && fs <= MAX_FONT_SIZE) {
      clean.fontSize = fs;
    }
  }

  if (typeof rec.fontWeight === 'string' && ALLOWED_WEIGHTS.has(rec.fontWeight as EditableFontWeight)) {
    clean.fontWeight = rec.fontWeight as EditableFontWeight;
  }

  if (typeof rec.borderRadius === 'number' && Number.isFinite(rec.borderRadius)) {
    const br = Math.round(rec.borderRadius);
    if (br >= 0 && br <= MAX_BORDER_RADIUS) {
      clean.borderRadius = br;
    }
  }

  if (typeof rec.textAlign === 'string' && ALLOWED_ALIGNS.has(rec.textAlign as EditableTextAlign)) {
    clean.textAlign = rec.textAlign as EditableTextAlign;
  }

  if (rec.hidden === true) {
    clean.hidden = true;
  }

  if (typeof rec.order === 'number' && Number.isFinite(rec.order) && Math.round(rec.order) !== 0) {
    clean.order = Math.max(-50, Math.min(50, Math.round(rec.order)));
  }

  if (!hasEffectiveChanges(clean)) return null;
  return clean;
}

export function hasEffectiveChanges(patch: ElementPatch): boolean {
  return (
    patch.text !== undefined ||
    (patch.dx !== undefined && patch.dx !== 0) ||
    (patch.dy !== undefined && patch.dy !== 0) ||
    patch.color !== undefined ||
    patch.backgroundColor !== undefined ||
    patch.fontSize !== undefined ||
    patch.fontWeight !== undefined ||
    patch.borderRadius !== undefined ||
    patch.textAlign !== undefined ||
    patch.hidden === true ||
    (patch.order !== undefined && patch.order !== 0)
  );
}

export function sanitizeVisualEditsDocument(raw: unknown): VisualSiteEditsDocument {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...EMPTY_VISUAL_EDITS_DOC, pages: {} };
  }
  const rec = raw as Record<string, unknown>;
  const pagesRaw = rec.pages;
  const pages: Record<string, PageVisualEdits> = {};

  if (pagesRaw && typeof pagesRaw === 'object' && !Array.isArray(pagesRaw)) {
    for (const [routeKey, entries] of Object.entries(pagesRaw as Record<string, unknown>)) {
      if (routeKey === '__proto__' || routeKey === 'constructor' || routeKey === 'prototype') {
        continue;
      }
      const normRoute = normalizeRoutePath(routeKey);
      if (normRoute.startsWith('/shopkeeper')) continue;
      if (!entries || typeof entries !== 'object' || Array.isArray(entries)) continue;

      const cleanPage: PageVisualEdits = {};
      for (const [selector, patchVal] of Object.entries(entries as Record<string, unknown>)) {
        if (
          !selector ||
          selector.length > MAX_SELECTOR_LENGTH ||
          selector === '__proto__' ||
          selector === 'constructor' ||
          selector === 'prototype'
        ) {
          continue;
        }
        const cleanPatch = sanitizeElementPatch(patchVal);
        if (cleanPatch) {
          cleanPage[selector] = cleanPatch;
        }
      }
      if (Object.keys(cleanPage).length > 0) {
        pages[normRoute] = cleanPage;
      }
    }
  }

  return {
    version: VISUAL_EDITS_VERSION,
    updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : '',
    pages,
  };
}

export function mergeElementPatch(
  doc: VisualSiteEditsDocument,
  route: string,
  selector: string,
  patch: Partial<ElementPatch>
): VisualSiteEditsDocument {
  const normRoute = normalizeRoutePath(route);
  if (!selector || selector.length > MAX_SELECTOR_LENGTH || normRoute.startsWith('/shopkeeper')) {
    return doc;
  }

  const prevPage = doc.pages[normRoute] ?? {};
  const prevPatch = prevPage[selector] ?? {};
  const combined: ElementPatch = { ...prevPatch, ...patch };

  // Clean cleared/default fields
  if (patch.dx === 0) delete combined.dx;
  if (patch.dy === 0) delete combined.dy;
  if (patch.hidden === false) delete combined.hidden;
  if (patch.order === 0) delete combined.order;
  if (patch.color === '') delete combined.color;
  if (patch.backgroundColor === '') delete combined.backgroundColor;
  if (patch.fontSize === undefined && 'fontSize' in patch) delete combined.fontSize;
  if (patch.fontWeight === undefined && 'fontWeight' in patch) delete combined.fontWeight;
  if (patch.borderRadius === undefined && 'borderRadius' in patch) delete combined.borderRadius;
  if (patch.textAlign === undefined && 'textAlign' in patch) delete combined.textAlign;
  if (patch.text !== undefined && combined.originalText !== undefined && patch.text === combined.originalText) {
    delete combined.text;
  }

  const sanitized = sanitizeElementPatch(combined);
  const nextPage: PageVisualEdits = { ...prevPage };
  if (sanitized) {
    nextPage[selector] = sanitized;
  } else {
    delete nextPage[selector];
  }

  const nextPages: Record<string, PageVisualEdits> = { ...doc.pages };
  if (Object.keys(nextPage).length > 0) {
    nextPages[normRoute] = nextPage;
  } else {
    delete nextPages[normRoute];
  }

  return {
    version: VISUAL_EDITS_VERSION,
    updatedAt: new Date().toISOString(),
    pages: nextPages,
  };
}

export function removeElementPatch(
  doc: VisualSiteEditsDocument,
  route: string,
  selector: string
): VisualSiteEditsDocument {
  const normRoute = normalizeRoutePath(route);
  const prevPage = doc.pages[normRoute];
  if (!prevPage || !(selector in prevPage)) return doc;

  const nextPage: PageVisualEdits = { ...prevPage };
  delete nextPage[selector];

  const nextPages: Record<string, PageVisualEdits> = { ...doc.pages };
  if (Object.keys(nextPage).length > 0) {
    nextPages[normRoute] = nextPage;
  } else {
    delete nextPages[normRoute];
  }

  return {
    version: VISUAL_EDITS_VERSION,
    updatedAt: new Date().toISOString(),
    pages: nextPages,
  };
}

export function resetPageEdits(
  doc: VisualSiteEditsDocument,
  route: string
): VisualSiteEditsDocument {
  const normRoute = normalizeRoutePath(route);
  if (!(normRoute in doc.pages)) return doc;
  const nextPages: Record<string, PageVisualEdits> = { ...doc.pages };
  delete nextPages[normRoute];
  return {
    version: VISUAL_EDITS_VERSION,
    updatedAt: new Date().toISOString(),
    pages: nextPages,
  };
}

export function resetAllEdits(): VisualSiteEditsDocument {
  return {
    version: VISUAL_EDITS_VERSION,
    updatedAt: new Date().toISOString(),
    pages: {},
  };
}

export function countPageEdits(doc: VisualSiteEditsDocument, route: string): number {
  const normRoute = normalizeRoutePath(route);
  return Object.keys(doc.pages[normRoute] ?? {}).length;
}

export function countTotalEdits(doc: VisualSiteEditsDocument): number {
  return Object.values(doc.pages).reduce((sum, page) => sum + Object.keys(page).length, 0);
}

export function buildTranslateTransform(dx = 0, dy = 0): string {
  const x = Math.round(dx || 0);
  const y = Math.round(dy || 0);
  if (x === 0 && y === 0) return '';
  return `translate3d(${x}px, ${y}px, 0)`;
}

export function createInitialHistory(doc: VisualSiteEditsDocument): VisualEditsHistory {
  return {
    past: [],
    present: doc,
    future: [],
  };
}

export function pushHistoryState(
  history: VisualEditsHistory,
  nextDoc: VisualSiteEditsDocument
): VisualEditsHistory {
  if (history.present === nextDoc) return history;
  const nextPast = [...history.past, history.present].slice(-MAX_HISTORY_ENTRIES);
  return {
    past: nextPast,
    present: nextDoc,
    future: [],
  };
}

export function undoHistory(history: VisualEditsHistory): VisualEditsHistory {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  const nextPast = history.past.slice(0, -1);
  return {
    past: nextPast,
    present: previous,
    future: [history.present, ...history.future].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function redoHistory(history: VisualEditsHistory): VisualEditsHistory {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  const nextFuture = history.future.slice(1);
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY_ENTRIES),
    present: next,
    future: nextFuture,
  };
}

export function readStoredVisualEdits(): VisualSiteEditsDocument {
  if (typeof window === 'undefined') {
    return { ...EMPTY_VISUAL_EDITS_DOC, pages: {} };
  }
  try {
    const raw = window.localStorage.getItem(VISUAL_EDITS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_VISUAL_EDITS_DOC, pages: {} };
    return sanitizeVisualEditsDocument(JSON.parse(raw));
  } catch {
    return { ...EMPTY_VISUAL_EDITS_DOC, pages: {} };
  }
}

export function saveStoredVisualEdits(doc: VisualSiteEditsDocument): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeVisualEditsDocument(doc);
    window.localStorage.setItem(VISUAL_EDITS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}
