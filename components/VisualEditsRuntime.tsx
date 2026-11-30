'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Move, RotateCcw, Type as TypeIcon } from 'lucide-react';
import {
  EMPTY_VISUAL_EDITS_DOC,
  VISUAL_EDITS_STORAGE_KEY,
  buildTranslateTransform,
  computeResizedGeometry,
  normalizeRoutePath,
  readStoredVisualEdits,
  snapOffset,
  type EditableTextAlign,
  type ElementPatch,
  type ResizeDirection,
  type VisualSiteEditsDocument,
} from '@/lib/visual-editor-model';
import {
  DESIGNER_CHROME_ATTR,
  DRAGGING_ATTR,
  EDITING_ATTR,
  HIGHLIGHT_ATTR,
  ORIGINAL_TEXT_ATTR,
  RESIZING_ATTR,
  applyPageEditsToDocument,
  applyTextPreservingChildren,
  collectEditableTextElements,
  computeStableElementSelector,
  extractEditableText,
  getFriendlyElementLabel,
  getInlineEditTarget,
  isDesignerChromeNode,
  isElementDraggable,
  isElementTextEditable,
  resolveElementBySelector,
  resolveSelectableElement,
  rgbToHex,
} from '@/lib/visual-editor-dom';
import type {
  DesignerMode,
  RuntimeToStudioMessage,
  SelectedElementSnapshot,
  StudioToRuntimeMessage,
} from '@/lib/visual-editor-bridge';
import { fetchSharedStoreState } from '@/lib/realtime-client';

interface OverlayRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SINGLE_LINE_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'A', 'BUTTON', 'SPAN', 'LI']);

function isInsideStudioIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.parent === window) return false;
    if (window.parent.location.origin !== window.location.origin) return false;
    return (
      window.location.search.includes('tc_designer=1') ||
      window.parent.location.pathname.startsWith('/shopkeeper')
    );
  } catch {
    return false;
  }
}

function buildSelectedSnapshot(
  el: HTMLElement,
  selector: string,
  isEditingInline: boolean
): SelectedElementSnapshot {
  const computed = window.getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  const parentDisplay = el.parentElement ? window.getComputedStyle(el.parentElement).display : '';
  const alignRaw = computed.textAlign;
  const computedTextAlign: EditableTextAlign =
    alignRaw === 'center' ? 'center' : alignRaw === 'right' || alignRaw === 'end' ? 'right' : 'left';
  const currentText = extractEditableText(el);
  const originalText = el.getAttribute(ORIGINAL_TEXT_ATTR) ?? currentText;

  return {
    selector,
    tagName: el.tagName.toLowerCase(),
    label: getFriendlyElementLabel(el),
    isTextEditable: isElementTextEditable(el),
    isDraggable: isElementDraggable(el),
    currentText,
    originalText,
    computedColor: rgbToHex(computed.color),
    computedBackground:
      computed.backgroundColor === 'rgba(0, 0, 0, 0)' || computed.backgroundColor === 'transparent'
        ? ''
        : rgbToHex(computed.backgroundColor),
    computedFontSize: Math.round(parseFloat(computed.fontSize) || 16),
    computedFontWeight: computed.fontWeight || '400',
    computedBorderRadius: Math.round(parseFloat(computed.borderRadius) || 0),
    computedWidth: Math.round(rect.width),
    computedHeight: Math.round(rect.height),
    computedTextAlign,
    hasFlexOrGridParent: parentDisplay.includes('flex') || parentDisplay.includes('grid'),
    isEditingInline,
  };
}

export default function VisualEditsRuntime() {
  const pathname = usePathname() || '/';
  const route = normalizeRoutePath(pathname);

  const [inStudio, setInStudio] = useState(false);
  const [mode, setMode] = useState<DesignerMode>('browse');
  const [highlightAllText, setHighlightAllText] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [docState, setDocState] = useState<VisualSiteEditsDocument>(EMPTY_VISUAL_EDITS_DOC);
  const [selectedSelector, setSelectedSelector] = useState<string | null>(null);
  const [selectedRect, setSelectedRect] = useState<OverlayRect | null>(null);
  const [hoverRect, setHoverRect] = useState<OverlayRect | null>(null);
  const [hoverLabel, setHoverLabel] = useState<string>('');
  const [selectedLabel, setSelectedLabel] = useState<string>('');
  const [selectedIsTextEditable, setSelectedIsTextEditable] = useState<boolean>(false);
  const [isEditingInline, setIsEditingInline] = useState<boolean>(false);
  const [dragReadout, setDragReadout] = useState<{ dx: number; dy: number } | null>(null);
  const [resizeReadout, setResizeReadout] = useState<{ width: number; height: number } | null>(null);

  const routeRef = useRef(route);
  const modeRef = useRef(mode);
  const highlightAllRef = useRef(highlightAllText);
  const snapRef = useRef(snapToGrid);
  const docRef = useRef(docState);
  const selectedSelectorRef = useRef<string | null>(selectedSelector);
  const inlineEditingElRef = useRef<{
    owner: HTMLElement;
    target: HTMLElement;
    selector: string;
    originalText: string;
    label: string;
  } | null>(null);
  const isApplyingRef = useRef(false);
  const resizeStateRef = useRef<{
    el: HTMLElement;
    selector: string;
    label: string;
    originalText: string;
    direction: ResizeDirection;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    startDx: number;
    startDy: number;
    lastWidth?: number;
    lastHeight?: number;
    lastDx: number;
    lastDy: number;
  } | null>(null);
  const dragStateRef = useRef<{
    el: HTMLElement;
    selector: string;
    label: string;
    originalText: string;
    startX: number;
    startY: number;
    baseDx: number;
    baseDy: number;
    lastDx: number;
    lastDy: number;
    moved: boolean;
    fromHandle: boolean;
    pointerId: number;
  } | null>(null);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    highlightAllRef.current = highlightAllText;
  }, [highlightAllText]);
  useEffect(() => {
    snapRef.current = snapToGrid;
  }, [snapToGrid]);
  useEffect(() => {
    docRef.current = docState;
  }, [docState]);
  useEffect(() => {
    selectedSelectorRef.current = selectedSelector;
  }, [selectedSelector]);

  const postToStudio = useCallback((msg: RuntimeToStudioMessage) => {
    if (typeof window === 'undefined' || window.parent === window) return;
    try {
      window.parent.postMessage(msg, window.location.origin);
    } catch {
      // Ignore postMessage errors
    }
  }, []);

  const refreshSelectedOverlay = useCallback(() => {
    const sel = selectedSelectorRef.current;
    if (!sel || modeRef.current !== 'edit') {
      setSelectedRect(null);
      return;
    }
    const el = resolveElementBySelector(document, sel);
    if (!el) {
      setSelectedRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    setSelectedRect({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
    });
    setSelectedLabel(getFriendlyElementLabel(el));
    setSelectedIsTextEditable(isElementTextEditable(el));
  }, []);

  const syncAllTextHighlights = useCallback(() => {
    const prev = document.querySelectorAll(`[${HIGHLIGHT_ATTR}="1"]`);
    for (const node of Array.from(prev)) {
      node.removeAttribute(HIGHLIGHT_ATTR);
    }

    if (!inStudio || modeRef.current !== 'edit' || !highlightAllRef.current) {
      return 0;
    }

    const editables = collectEditableTextElements(document);
    for (const el of editables) {
      el.setAttribute(HIGHLIGHT_ATTR, '1');
    }
    return editables.length;
  }, [inStudio]);

  const applyCurrentPageEdits = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (routeRef.current.startsWith('/shopkeeper')) return;

    // Never stomp an element while the shopkeeper is actively typing inside it
    const activeEditingSelector = inlineEditingElRef.current?.selector;
    const rawPageEdits = docRef.current.pages[routeRef.current];
    let pageEditsToApply = rawPageEdits;
    if (activeEditingSelector && rawPageEdits && activeEditingSelector in rawPageEdits) {
      const cloned = { ...rawPageEdits };
      const { text: _ignoredText, ...restPatch } = cloned[activeEditingSelector];
      void _ignoredText;
      cloned[activeEditingSelector] = restPatch;
      pageEditsToApply = cloned;
    }

    isApplyingRef.current = true;
    try {
      applyPageEditsToDocument(document, pageEditsToApply, {
        showHiddenAsDimmed: inStudio && modeRef.current === 'edit',
      });
    } finally {
      isApplyingRef.current = false;
    }
  }, [inStudio]);

  const commitInlineEdit = useCallback(() => {
    const active = inlineEditingElRef.current;
    if (!active) return;

    const { owner, target, selector, originalText, label } = active;
    inlineEditingElRef.current = null;

    const nextText = (target.textContent ?? '').replace(/\s+\n/g, '\n').trim();
    target.contentEditable = 'false';
    target.removeAttribute('spellcheck');
    owner.removeAttribute(EDITING_ATTR);
    setIsEditingInline(false);

    if (nextText) {
      applyTextPreservingChildren(owner, nextText);
      postToStudio({
        type: 'tc-ve:patch',
        route: routeRef.current,
        selector,
        patch: { text: nextText },
        label,
        originalText,
      });
      postToStudio({
        type: 'tc-ve:selected',
        route: routeRef.current,
        info: buildSelectedSnapshot(owner, selector, false),
      });
    } else {
      // Restore non-empty original text if user cleared everything accidentally
      applyTextPreservingChildren(owner, originalText);
    }

    requestAnimationFrame(() => refreshSelectedOverlay());
  }, [postToStudio, refreshSelectedOverlay]);

  const beginInlineEdit = useCallback(
    (owner: HTMLElement, selector: string, selectAll = true) => {
      if (!isElementTextEditable(owner)) return;

      if (inlineEditingElRef.current && inlineEditingElRef.current.owner !== owner) {
        commitInlineEdit();
      }

      const target = getInlineEditTarget(owner);
      const currentText = extractEditableText(owner);
      const originalText = owner.getAttribute(ORIGINAL_TEXT_ATTR) ?? currentText;
      if (!owner.hasAttribute(ORIGINAL_TEXT_ATTR)) {
        owner.setAttribute(ORIGINAL_TEXT_ATTR, originalText);
      }

      const label = getFriendlyElementLabel(owner);
      inlineEditingElRef.current = {
        owner,
        target,
        selector,
        originalText,
        label,
      };

      target.contentEditable = 'true';
      target.setAttribute('spellcheck', 'false');
      owner.setAttribute(EDITING_ATTR, '1');
      setIsEditingInline(true);
      window.focus();
      target.focus({ preventScroll: true });

      // For concise labels/headings/buttons (<= 48 chars), select all so user can immediately type replacement
      try {
        const selection = window.getSelection();
        if (selection) {
          const range = document.createRange();
          range.selectNodeContents(target);
          if (!selectAll || currentText.length > 48) {
            range.collapse(false);
          }
          selection.removeAllRanges();
          selection.addRange(range);
        }
      } catch {
        // Ignore selection errors
      }

      postToStudio({
        type: 'tc-ve:selected',
        route: routeRef.current,
        info: buildSelectedSnapshot(owner, selector, true),
      });
      requestAnimationFrame(() => refreshSelectedOverlay());
    },
    [commitInlineEdit, postToStudio, refreshSelectedOverlay]
  );

  const selectElementNode = useCallback(
    (el: HTMLElement | null, options?: { startInlineEdit?: boolean }) => {
      if (!el) {
        commitInlineEdit();
        setSelectedSelector(null);
        setSelectedRect(null);
        setSelectedLabel('');
        setSelectedIsTextEditable(false);
        postToStudio({
          type: 'tc-ve:selected',
          route: routeRef.current,
          info: null,
        });
        return;
      }

      const selector = computeStableElementSelector(el);
      if (inlineEditingElRef.current && inlineEditingElRef.current.selector !== selector) {
        commitInlineEdit();
      }

      setSelectedSelector(selector);
      selectedSelectorRef.current = selector;
      setHoverRect(null);

      const rect = el.getBoundingClientRect();
      setSelectedRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
      setSelectedLabel(getFriendlyElementLabel(el));
      setSelectedIsTextEditable(isElementTextEditable(el));

      postToStudio({
        type: 'tc-ve:selected',
        route: routeRef.current,
        info: buildSelectedSnapshot(el, selector, false),
      });

      if (options?.startInlineEdit && isElementTextEditable(el)) {
        beginInlineEdit(el, selector, true);
      }
    },
    [beginInlineEdit, commitInlineEdit, postToStudio]
  );

  const [pageHydrated, setPageHydrated] = useState(false);

  // Detect studio iframe mode, hydrate initial stored edits, and wait until page load settles
  useEffect(() => {
    if (route.startsWith('/shopkeeper')) return;

    let active = true;
    const studioFlag = isInsideStudioIframe();
    queueMicrotask(() => {
      if (!active) return;
      setInStudio(studioFlag);
      setDocState(readStoredVisualEdits());
    });

    if (!studioFlag) {
      void fetchSharedStoreState().then((shared) => {
        if (!active || !shared?.visualEdits) return;
        const pages = shared.visualEdits.pages;
        if (pages && Object.keys(pages).length > 0) {
          setDocState(shared.visualEdits);
        }
      });
    }

    let timerId: number | null = null;
    const markHydrated = () => {
      // Allow all streamed Next.js client boundaries to complete hydration before touching DOM attributes
      timerId = window.setTimeout(() => {
        setPageHydrated(true);
      }, studioFlag ? 450 : 120);
    };

    if (document.readyState === 'complete') {
      markHydrated();
    } else {
      window.addEventListener('load', markHydrated, { once: true });
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === VISUAL_EDITS_STORAGE_KEY) {
        setDocState(readStoredVisualEdits());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener('load', markHydrated);
      window.removeEventListener('storage', handleStorage);
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [route]);

  // Apply edits whenever docState, route, or mode changes + observe client re-renders only when needed
  useEffect(() => {
    if (route.startsWith('/shopkeeper')) return;
    if (!pageHydrated) return;

    const routePatches = docState.pages[route];
    const hasPatchesForRoute = Boolean(routePatches && Object.keys(routePatches).length > 0);

    // Performance fast-path: normal public storefront visitors with zero saved visual edits incur 0 DOM observer overhead
    if (!inStudio && !hasPatchesForRoute) {
      return;
    }

    let initRafId: number | null = requestAnimationFrame(() => {
      initRafId = null;
      applyCurrentPageEdits();
      const count = syncAllTextHighlights();
      if (inStudio) {
        postToStudio({ type: 'tc-ve:ready', route, editableCount: count });
      }
      refreshSelectedOverlay();
    });

    let rafId: number | null = null;
    const observer = new MutationObserver(() => {
      if (isApplyingRef.current) return;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        applyCurrentPageEdits();
        if (inStudio && modeRef.current === 'edit') {
          syncAllTextHighlights();
          refreshSelectedOverlay();
        }
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      if (initRafId !== null) cancelAnimationFrame(initRafId);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [
    applyCurrentPageEdits,
    docState,
    highlightAllText,
    inStudio,
    mode,
    pageHydrated,
    postToStudio,
    refreshSelectedOverlay,
    route,
    syncAllTextHighlights,
  ]);

  // Listen for Studio messages when embedded inside /shopkeeper
  useEffect(() => {
    if (!inStudio) return;

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as StudioToRuntimeMessage | null;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      if (data.type === 'tc-ve:sync-state') {
        if (data.mode !== 'edit') {
          commitInlineEdit();
          setHoverRect(null);
          setSelectedRect(null);
        }
        setMode(data.mode);
        setHighlightAllText(data.highlightAllText);
        setSnapToGrid(data.snapToGrid);
        setDocState(data.doc);
        if (data.selectedSelector !== selectedSelectorRef.current) {
          setSelectedSelector(data.selectedSelector);
          if (data.selectedSelector) {
            const target = resolveElementBySelector(document, data.selectedSelector);
            if (target) {
              postToStudio({
                type: 'tc-ve:selected',
                route: routeRef.current,
                info: buildSelectedSnapshot(target, data.selectedSelector, false),
              });
            }
          }
        }
        requestAnimationFrame(() => refreshSelectedOverlay());
      } else if (data.type === 'tc-ve:select-element') {
        if (!data.selector) {
          selectElementNode(null);
        } else {
          const el = resolveElementBySelector(document, data.selector);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            selectElementNode(el, { startInlineEdit: data.startInlineEdit });
          }
        }
      } else if (data.type === 'tc-ve:focus-inline-edit') {
        const el = resolveElementBySelector(document, data.selector);
        if (el) {
          beginInlineEdit(el, data.selector, true);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [beginInlineEdit, commitInlineEdit, inStudio, postToStudio, refreshSelectedOverlay, selectElementNode]);

  // Interactive pointer, keyboard, hover, drag & scroll listeners while in Studio Edit Mode
  useEffect(() => {
    if (!inStudio || mode !== 'edit') {
      document.body.classList.remove('tc-ve-edit-mode');
      return;
    }

    document.body.classList.add('tc-ve-edit-mode');

    const handlePointerMove = (e: PointerEvent) => {
      const resize = resizeStateRef.current;
      if (resize) {
        e.preventDefault();
        const geom = computeResizedGeometry({
          direction: resize.direction,
          startWidth: resize.startWidth,
          startHeight: resize.startHeight,
          startDx: resize.startDx,
          startDy: resize.startDy,
          deltaX: e.clientX - resize.startX,
          deltaY: e.clientY - resize.startY,
          snapGrid: 8,
          snapEnabled: snapRef.current,
        });

        resize.lastWidth = geom.width;
        resize.lastHeight = geom.height;
        resize.lastDx = geom.dx;
        resize.lastDy = geom.dy;

        const computedDisplay = window.getComputedStyle(resize.el).display;
        if (computedDisplay === 'inline') {
          resize.el.style.display = 'inline-block';
        }
        resize.el.style.boxSizing = 'border-box';

        if (geom.width !== undefined) {
          resize.el.style.width = `${geom.width}px`;
        }
        if (geom.height !== undefined) {
          resize.el.style.height = `${geom.height}px`;
        }
        if (geom.dx !== resize.startDx || geom.dy !== resize.startDy) {
          resize.el.style.transform = buildTranslateTransform(geom.dx, geom.dy);
          resize.el.style.position = resize.el.style.position || 'relative';
          resize.el.style.zIndex = '5';
        }

        const rect = resize.el.getBoundingClientRect();
        setSelectedRect({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        });
        setResizeReadout({
          width: geom.width ?? Math.round(rect.width),
          height: geom.height ?? Math.round(rect.height),
        });
        return;
      }

      const drag = dragStateRef.current;
      if (drag) {
        const deltaX = e.clientX - drag.startX;
        const deltaY = e.clientY - drag.startY;
        if (!drag.moved && (drag.fromHandle || Math.hypot(deltaX, deltaY) > 6)) {
          drag.moved = true;
          commitInlineEdit();
          setHoverRect(null);
          drag.el.setAttribute(DRAGGING_ATTR, '1');
          document.body.style.userSelect = 'none';
        }
        if (drag.moved) {
          e.preventDefault();
          const nextDx = snapOffset(drag.baseDx + deltaX, 8, snapRef.current);
          const nextDy = snapOffset(drag.baseDy + deltaY, 8, snapRef.current);
          drag.lastDx = nextDx;
          drag.lastDy = nextDy;
          drag.el.style.transform = buildTranslateTransform(nextDx, nextDy);
          drag.el.style.position = drag.el.style.position || 'relative';
          drag.el.style.zIndex = '5';
          setDragReadout({ dx: nextDx, dy: nextDy });
          const rect = drag.el.getBoundingClientRect();
          setSelectedRect({
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          });
        }
        return;
      }

      if (isDesignerChromeNode(e.target)) {
        setHoverRect(null);
        return;
      }

      const candidate = resolveSelectableElement(e.target);
      if (!candidate) {
        setHoverRect(null);
        return;
      }

      const sel = computeStableElementSelector(candidate);
      if (sel === selectedSelectorRef.current) {
        setHoverRect(null);
        return;
      }

      const rect = candidate.getBoundingClientRect();
      setHoverRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
      setHoverLabel(getFriendlyElementLabel(candidate));
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (isDesignerChromeNode(e.target)) return;

      // If user clicked inside currently active inline-editing text, let normal caret placement work!
      const activeEdit = inlineEditingElRef.current;
      if (
        activeEdit &&
        e.target instanceof Node &&
        (activeEdit.target === e.target || activeEdit.target.contains(e.target))
      ) {
        return;
      }

      const candidate = resolveSelectableElement(e.target);
      if (!candidate) {
        selectElementNode(null);
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setHoverRect(null);

      const selector = computeStableElementSelector(candidate);
      const existingPatch = docRef.current.pages[routeRef.current]?.[selector];
      const baseDx = existingPatch?.dx ?? 0;
      const baseDy = existingPatch?.dy ?? 0;
      const currentText = extractEditableText(candidate);
      const originalText = candidate.getAttribute(ORIGINAL_TEXT_ATTR) ?? currentText;

      dragStateRef.current = {
        el: candidate,
        selector,
        label: getFriendlyElementLabel(candidate),
        originalText,
        startX: e.clientX,
        startY: e.clientY,
        baseDx,
        baseDy,
        lastDx: baseDx,
        lastDy: baseDy,
        moved: false,
        fromHandle: false,
        pointerId: e.pointerId,
      };
    };

    const handlePointerUp = () => {
      const resize = resizeStateRef.current;
      if (resize) {
        resizeStateRef.current = null;
        document.body.style.userSelect = '';
        resize.el.removeAttribute(RESIZING_ATTR);
        setResizeReadout(null);

        const patch: Partial<ElementPatch> = {};
        if (resize.lastWidth !== undefined) patch.width = resize.lastWidth;
        if (resize.lastHeight !== undefined) patch.height = resize.lastHeight;
        if (resize.lastDx !== resize.startDx) patch.dx = resize.lastDx;
        if (resize.lastDy !== resize.startDy) patch.dy = resize.lastDy;

        if (Object.keys(patch).length > 0) {
          postToStudio({
            type: 'tc-ve:patch',
            route: routeRef.current,
            selector: resize.selector,
            patch,
            label: resize.label,
            originalText: resize.originalText,
          });
        }
        selectElementNode(resize.el, { startInlineEdit: false });
        return;
      }

      const drag = dragStateRef.current;
      if (!drag) return;
      dragStateRef.current = null;
      document.body.style.userSelect = '';

      if (drag.moved) {
        drag.el.removeAttribute(DRAGGING_ATTR);
        setDragReadout(null);
        selectElementNode(drag.el, { startInlineEdit: false });
        postToStudio({
          type: 'tc-ve:patch',
          route: routeRef.current,
          selector: drag.selector,
          patch: { dx: drag.lastDx, dy: drag.lastDy },
          label: drag.label,
          originalText: drag.originalText,
        });
        return;
      }

      // Single click without dragging -> select AND immediately allow keyboard typing on text elements!
      selectElementNode(drag.el, { startInlineEdit: isElementTextEditable(drag.el) });
    };

    const handleClickCapture = (e: MouseEvent) => {
      if (isDesignerChromeNode(e.target)) return;
      // Prevent links/buttons from navigating or submitting while designing
      e.preventDefault();
      e.stopPropagation();
    };

    const handleInput = () => {
      const active = inlineEditingElRef.current;
      if (!active) return;
      const text = active.target.textContent ?? '';
      postToStudio({
        type: 'tc-ve:live-text',
        route: routeRef.current,
        selector: active.selector,
        text,
      });
      requestAnimationFrame(() => refreshSelectedOverlay());
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const active = inlineEditingElRef.current;
      if (active) {
        if (e.key === 'Escape') {
          e.preventDefault();
          commitInlineEdit();
          return;
        }
        if (e.key === 'Enter' && !e.shiftKey && SINGLE_LINE_TAGS.has(active.owner.tagName)) {
          e.preventDefault();
          commitInlineEdit();
          return;
        }
        return;
      }

      if (e.key === 'Escape' && selectedSelectorRef.current) {
        selectElementNode(null);
      }
    };

    const handleBlurCapture = (e: FocusEvent) => {
      const active = inlineEditingElRef.current;
      if (active && e.target === active.target) {
        commitInlineEdit();
      }
    };

    const handleViewportUpdate = () => {
      refreshSelectedOverlay();
    };

    document.addEventListener('pointermove', handlePointerMove, true);
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('pointerup', handlePointerUp, true);
    document.addEventListener('click', handleClickCapture, true);
    document.addEventListener('input', handleInput, true);
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('blur', handleBlurCapture, true);
    window.addEventListener('scroll', handleViewportUpdate, true);
    window.addEventListener('resize', handleViewportUpdate);

    return () => {
      document.body.classList.remove('tc-ve-edit-mode');
      document.body.style.userSelect = '';
      document.removeEventListener('pointermove', handlePointerMove, true);
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('pointerup', handlePointerUp, true);
      document.removeEventListener('click', handleClickCapture, true);
      document.removeEventListener('input', handleInput, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('blur', handleBlurCapture, true);
      window.removeEventListener('scroll', handleViewportUpdate, true);
      window.removeEventListener('resize', handleViewportUpdate);
    };
  }, [commitInlineEdit, inStudio, mode, postToStudio, refreshSelectedOverlay, selectElementNode]);

  const handleDragGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = selectedSelectorRef.current;
    if (!sel) return;
    const el = resolveElementBySelector(document, sel);
    if (!el) return;

    commitInlineEdit();
    const existingPatch = docRef.current.pages[routeRef.current]?.[sel];
    const baseDx = existingPatch?.dx ?? 0;
    const baseDy = existingPatch?.dy ?? 0;
    const currentText = extractEditableText(el);
    const originalText = el.getAttribute(ORIGINAL_TEXT_ATTR) ?? currentText;

    dragStateRef.current = {
      el,
      selector: sel,
      label: getFriendlyElementLabel(el),
      originalText,
      startX: e.clientX,
      startY: e.clientY,
      baseDx,
      baseDy,
      lastDx: baseDx,
      lastDy: baseDy,
      moved: true,
      fromHandle: true,
      pointerId: e.pointerId,
    };
    el.setAttribute(DRAGGING_ATTR, '1');
    setHoverRect(null);
    document.body.style.userSelect = 'none';
    setDragReadout({ dx: baseDx, dy: baseDy });
  };

  const handleResizePointerDown = (
    direction: ResizeDirection,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = selectedSelectorRef.current;
    if (!sel) return;
    const el = resolveElementBySelector(document, sel);
    if (!el) return;

    commitInlineEdit();
    const existingPatch = docRef.current.pages[routeRef.current]?.[sel];
    const rect = el.getBoundingClientRect();
    const startDx = existingPatch?.dx ?? 0;
    const startDy = existingPatch?.dy ?? 0;
    const startWidth = Math.round(rect.width);
    const startHeight = Math.round(rect.height);
    const currentText = extractEditableText(el);
    const originalText = el.getAttribute(ORIGINAL_TEXT_ATTR) ?? currentText;

    resizeStateRef.current = {
      el,
      selector: sel,
      label: getFriendlyElementLabel(el),
      originalText,
      direction,
      startX: e.clientX,
      startY: e.clientY,
      startWidth,
      startHeight,
      startDx,
      startDy,
      lastDx: startDx,
      lastDy: startDy,
    };

    el.setAttribute(RESIZING_ATTR, '1');
    setHoverRect(null);
    document.body.style.userSelect = 'none';
    setResizeReadout({ width: startWidth, height: startHeight });
  };

  const handleQuickEditText = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = selectedSelectorRef.current;
    if (!sel) return;
    const el = resolveElementBySelector(document, sel);
    if (el) beginInlineEdit(el, sel, true);
  };

  const handleQuickResetPosition = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = selectedSelectorRef.current;
    if (!sel) return;
    const el = resolveElementBySelector(document, sel);
    if (!el) return;
    postToStudio({
      type: 'tc-ve:patch',
      route: routeRef.current,
      selector: sel,
      patch: { dx: 0, dy: 0 },
      label: getFriendlyElementLabel(el),
    });
  };

  const handleQuickResetSize = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const sel = selectedSelectorRef.current;
    if (!sel) return;
    const el = resolveElementBySelector(document, sel);
    if (!el) return;
    postToStudio({
      type: 'tc-ve:patch',
      route: routeRef.current,
      selector: sel,
      patch: { width: undefined, height: undefined },
      label: getFriendlyElementLabel(el),
    });
  };

  // Render zero visible chrome on the public storefront or in Browse mode
  if (!inStudio || mode !== 'edit') {
    return null;
  }

  const activePatch: ElementPatch | undefined = selectedSelector
    ? docState.pages[route]?.[selectedSelector]
    : undefined;
  const hasOffset = Boolean((activePatch?.dx ?? 0) !== 0 || (activePatch?.dy ?? 0) !== 0);
  const hasCustomSize = Boolean(activePatch?.width !== undefined || activePatch?.height !== undefined);

  return (
    <div
      {...{ [DESIGNER_CHROME_ATTR]: 'true' }}
      className="fixed inset-0 pointer-events-none z-[9999]"
      aria-hidden="true"
    >
      {/* Hover Highlight Box */}
      {hoverRect && !dragReadout && !resizeReadout && (
        <div
          style={{
            top: `${hoverRect.top - 2}px`,
            left: `${hoverRect.left - 2}px`,
            width: `${hoverRect.width + 4}px`,
            height: `${hoverRect.height + 4}px`,
          }}
          className="fixed border-2 border-[#2563EB] bg-[#2563EB]/5 rounded-md pointer-events-none transition-[top,left,width,height] duration-75"
        >
          <span className="absolute -top-6 left-0 px-2 py-0.5 rounded bg-[#172554] text-[#F7F5EE] text-[10px] font-mono font-semibold whitespace-nowrap shadow-sm">
            {hoverLabel}
          </span>
        </div>
      )}

      {/* Selected Element Frame + Edge/Corner Resize Handles + Floating Action Bar */}
      {selectedRect && (
        <div
          style={{
            top: `${selectedRect.top - 3}px`,
            left: `${selectedRect.left - 3}px`,
            width: `${selectedRect.width + 6}px`,
            height: `${selectedRect.height + 6}px`,
          }}
          className={`fixed rounded-md pointer-events-none ${
            isEditingInline
              ? 'border-2 border-[#0F766E] shadow-[0_0_0_3px_rgba(15,118,110,0.22)]'
              : 'border-2 border-[#2563EB] shadow-[0_0_0_3px_rgba(37,99,235,0.2)]'
          }`}
        >
          {/* Interactive Edge Resize Handles (Top, Bottom, Left, Right) */}
          <button
            type="button"
            data-resize-handle="n"
            aria-label="Resize top edge"
            title="Drag top edge to resize height"
            onPointerDown={(e) => handleResizePointerDown('n', e)}
            className="absolute -top-2 left-3 right-3 h-3.5 flex items-center justify-center cursor-ns-resize pointer-events-auto group"
          >
            <span className="w-7 h-1.5 rounded-full bg-white border border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] shadow-sm transition-colors" />
          </button>

          <button
            type="button"
            data-resize-handle="s"
            aria-label="Resize bottom edge"
            title="Drag bottom edge to resize height"
            onPointerDown={(e) => handleResizePointerDown('s', e)}
            className="absolute -bottom-2 left-3 right-3 h-3.5 flex items-center justify-center cursor-ns-resize pointer-events-auto group"
          >
            <span className="w-7 h-1.5 rounded-full bg-white border border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] shadow-sm transition-colors" />
          </button>

          <button
            type="button"
            data-resize-handle="w"
            aria-label="Resize left edge"
            title="Drag left edge to resize width"
            onPointerDown={(e) => handleResizePointerDown('w', e)}
            className="absolute top-3 bottom-3 -left-2 w-3.5 flex items-center justify-center cursor-ew-resize pointer-events-auto group"
          >
            <span className="h-6 w-1.5 rounded-full bg-white border border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] shadow-sm transition-colors" />
          </button>

          <button
            type="button"
            data-resize-handle="e"
            aria-label="Resize right edge"
            title="Drag right edge to resize width"
            onPointerDown={(e) => handleResizePointerDown('e', e)}
            className="absolute top-3 bottom-3 -right-2 w-3.5 flex items-center justify-center cursor-ew-resize pointer-events-auto group"
          >
            <span className="h-6 w-1.5 rounded-full bg-white border border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] shadow-sm transition-colors" />
          </button>

          {/* Interactive Corner Resize Handles */}
          <button
            type="button"
            data-resize-handle="nw"
            aria-label="Resize top-left corner"
            title="Drag corner to resize width and height"
            onPointerDown={(e) => handleResizePointerDown('nw', e)}
            className="absolute -top-2 -left-2 w-3.5 h-3.5 flex items-center justify-center cursor-nwse-resize pointer-events-auto group"
          >
            <span className="w-2.5 h-2.5 bg-white border-2 border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] rounded-full shadow-sm" />
          </button>

          <button
            type="button"
            data-resize-handle="ne"
            aria-label="Resize top-right corner"
            title="Drag corner to resize width and height"
            onPointerDown={(e) => handleResizePointerDown('ne', e)}
            className="absolute -top-2 -right-2 w-3.5 h-3.5 flex items-center justify-center cursor-nesw-resize pointer-events-auto group"
          >
            <span className="w-2.5 h-2.5 bg-white border-2 border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] rounded-full shadow-sm" />
          </button>

          <button
            type="button"
            data-resize-handle="sw"
            aria-label="Resize bottom-left corner"
            title="Drag corner to resize width and height"
            onPointerDown={(e) => handleResizePointerDown('sw', e)}
            className="absolute -bottom-2 -left-2 w-3.5 h-3.5 flex items-center justify-center cursor-nesw-resize pointer-events-auto group"
          >
            <span className="w-2.5 h-2.5 bg-white border-2 border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] rounded-full shadow-sm" />
          </button>

          <button
            type="button"
            data-resize-handle="se"
            aria-label="Resize bottom-right corner"
            title="Drag corner to resize width and height"
            onPointerDown={(e) => handleResizePointerDown('se', e)}
            className="absolute -bottom-2 -right-2 w-3.5 h-3.5 flex items-center justify-center cursor-nwse-resize pointer-events-auto group"
          >
            <span className="w-2.5 h-2.5 bg-white border-2 border-[#2563EB] group-hover:bg-[#D9F238] group-hover:border-[#111827] rounded-full shadow-sm" />
          </button>

          {/* Floating interactive action bar above (or below if near top edge) */}
          <div
            {...{ [DESIGNER_CHROME_ATTR]: 'true' }}
            style={{
              top: selectedRect.top < 46 ? `${selectedRect.height + 14}px` : '-38px',
            }}
            className="absolute left-0 flex items-center gap-1 bg-[#0F172A] text-[#F7F5EE] px-1.5 py-1 rounded-md shadow-lg border border-[#334155] pointer-events-auto whitespace-nowrap"
          >
            <button
              type="button"
              onPointerDown={handleDragGripPointerDown}
              title="Drag to move this element anywhere"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#D9F238] text-[#111827] text-[10px] font-bold cursor-grab active:cursor-grabbing"
            >
              <Move className="w-3 h-3" />
              <span>Move</span>
            </button>

            {selectedIsTextEditable && (
              <button
                type="button"
                onClick={handleQuickEditText}
                title="Type to edit text directly"
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  isEditingInline
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <TypeIcon className="w-3 h-3" />
                <span>{isEditingInline ? 'Typing…' : 'Type'}</span>
              </button>
            )}

            {hasOffset && (
              <button
                type="button"
                onClick={handleQuickResetPosition}
                title="Reset dragged position"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-mono text-[#FDE68A] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Pos</span>
              </button>
            )}

            {hasCustomSize && (
              <button
                type="button"
                onClick={handleQuickResetSize}
                title="Reset custom width and height back to auto"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-mono text-[#93C5FD] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Size</span>
              </button>
            )}

            <span className="px-1.5 text-[10px] font-mono text-[#CBD5E1] max-w-[180px] truncate">
              {selectedLabel}
            </span>
          </div>

          {/* Live drag X/Y coordinate readout */}
          {dragReadout && (
            <div className="absolute -bottom-9 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-[#111827] text-[#D9F238] text-[11px] font-mono font-bold tabular-nums shadow-md border border-[#334155] whitespace-nowrap">
              X: {dragReadout.dx >= 0 ? `+${dragReadout.dx}` : dragReadout.dx}px · Y:{' '}
              {dragReadout.dy >= 0 ? `+${dragReadout.dy}` : dragReadout.dy}px
            </div>
          )}

          {/* Live resize W × H dimension readout */}
          {resizeReadout && (
            <div className="absolute -bottom-9 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-[#111827] text-[#D9F238] text-[11px] font-mono font-bold tabular-nums shadow-md border border-[#334155] whitespace-nowrap">
              W: {resizeReadout.width}px × H: {resizeReadout.height}px
            </div>
          )}
        </div>
      )}
    </div>
  );
}
