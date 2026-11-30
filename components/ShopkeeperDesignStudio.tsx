'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Compass,
  Eye,
  EyeOff,
  Highlighter,
  LogOut,
  Magnet,
  Maximize2,
  Minimize2,
  Monitor,
  MousePointerClick,
  Paintbrush,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  RotateCcw,
  Save,
  Smartphone,
  Tablet,
  Trash2,
  Type as TypeIcon,
  Undo2,
} from 'lucide-react';
import {
  EMPTY_VISUAL_EDITS_DOC,
  countPageEdits,
  countTotalEdits,
  createInitialHistory,
  mergeElementPatch,
  normalizeRoutePath,
  pushHistoryState,
  readStoredVisualEdits,
  redoHistory,
  removeElementPatch,
  resetPageEdits,
  saveStoredVisualEdits,
  undoHistory,
  type EditableFontWeight,
  type EditableTextAlign,
  type ElementPatch,
  type VisualEditsHistory,
  type VisualSiteEditsDocument,
} from '@/lib/visual-editor-model';
import type {
  DesignerMode,
  RuntimeToStudioMessage,
  SelectedElementSnapshot,
  StudioToRuntimeMessage,
} from '@/lib/visual-editor-bridge';
import { publishSharedStoreState } from '@/lib/realtime-client';

const STORE_ROUTES = [
  { route: '/', label: 'Home' },
  { route: '/stationery', label: 'Stationery' },
  { route: '/print', label: 'Print Studio' },
  { route: '/gifts', label: 'Gifts' },
] as const;

const COLOR_SWATCHES = [
  '#111827',
  '#F7F5EE',
  '#FFFFFF',
  '#172554',
  '#0F766E',
  '#701A75',
  '#D9F238',
  '#DC2626',
] as const;

const WEIGHT_OPTIONS: { value: EditableFontWeight; label: string }[] = [
  { value: '400', label: 'Reg' },
  { value: '600', label: 'Semi' },
  { value: '700', label: 'Bold' },
  { value: '800', label: 'Black' },
];

type ViewportPreset = 'desktop' | 'tablet' | 'mobile';

interface ShopkeeperDesignStudioProps {
  onLock: () => void;
  initialFullscreen?: boolean;
  csrfToken?: string;
  onRefreshCsrf?: () => Promise<string>;
  onExitDesign?: () => void;
}

export default function ShopkeeperDesignStudio({
  onLock,
  initialFullscreen = false,
  csrfToken = '',
  onRefreshCsrf,
  onExitDesign,
}: ShopkeeperDesignStudioProps) {
  const [isDesignFullscreen, setIsDesignFullscreen] = useState(initialFullscreen);
  const [mode, setMode] = useState<DesignerMode>(initialFullscreen ? 'edit' : 'browse');
  const [highlightAllText, setHighlightAllText] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const [viewport, setViewport] = useState<ViewportPreset>('desktop');
  const [inspectorOpen, setInspectorOpen] = useState(true);

  const [activeRoute, setActiveRoute] = useState<string>('/');
  const [iframeSrc, setIframeSrc] = useState<string>('/?tc_designer=1');
  const [editableCount, setEditableCount] = useState<number>(0);

  const [history, setHistory] = useState<VisualEditsHistory>(() =>
    createInitialHistory(EMPTY_VISUAL_EDITS_DOC)
  );
  const [selectedInfo, setSelectedInfo] = useState<SelectedElementSnapshot | null>(null);
  const [draftText, setDraftText] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydratedRef = useRef(false);

  const doc = history.present;
  const currentPageEdits = useMemo(() => doc.pages[activeRoute] ?? {}, [doc.pages, activeRoute]);
  const selectedPatch: ElementPatch | undefined = selectedInfo
    ? currentPageEdits[selectedInfo.selector]
    : undefined;

  const pageEditCount = countPageEdits(doc, activeRoute);
  const totalEditCount = countTotalEdits(doc);

  const flashNotice = useCallback((msg: string) => {
    setSavedNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setSavedNotice(null), 2400);
  }, []);

  // Load saved edits once on client mount
  useEffect(() => {
    const loaded = readStoredVisualEdits();
    hydratedRef.current = true;
    queueMicrotask(() => {
      setHistory(createInitialHistory(loaded));
    });
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  // Persist to localStorage automatically whenever present doc changes after hydration
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveStoredVisualEdits(doc);
  }, [doc]);

  const sendToIframe = useCallback((message: StudioToRuntimeMessage) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(message, window.location.origin);
    } catch {
      // Ignore transient load errors
    }
  }, []);

  // Push studio state to iframe whenever mode, highlights, snap, doc, or selection changes
  useEffect(() => {
    sendToIframe({
      type: 'tc-ve:sync-state',
      mode: isDesignFullscreen ? mode : 'browse',
      highlightAllText: isDesignFullscreen && mode === 'edit' && highlightAllText,
      snapToGrid,
      doc,
      selectedSelector: isDesignFullscreen && mode === 'edit' ? selectedInfo?.selector ?? null : null,
    });
  }, [doc, highlightAllText, isDesignFullscreen, mode, selectedInfo?.selector, sendToIframe, snapToGrid]);

  const commitDocUpdate = useCallback((updater: (prev: VisualSiteEditsDocument) => VisualSiteEditsDocument) => {
    setHistory((prev) => {
      const next = updater(prev.present);
      if (next === prev.present) return prev;
      return pushHistoryState(prev, next);
    });
  }, []);

  // Receive live events from VisualEditsRuntime inside the website iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data as RuntimeToStudioMessage | null;
      if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;

      if (data.type === 'tc-ve:ready') {
        const norm = normalizeRoutePath(data.route);
        setActiveRoute(norm);
        setEditableCount(data.editableCount);
        sendToIframe({
          type: 'tc-ve:sync-state',
          mode: isDesignFullscreen ? mode : 'browse',
          highlightAllText: isDesignFullscreen && mode === 'edit' && highlightAllText,
          snapToGrid,
          doc,
          selectedSelector:
            isDesignFullscreen && mode === 'edit' ? selectedInfo?.selector ?? null : null,
        });
      } else if (data.type === 'tc-ve:selected') {
        setSelectedInfo(data.info);
        setDraftText(data.info?.currentText ?? '');
      } else if (data.type === 'tc-ve:live-text') {
        setDraftText(data.text);
      } else if (data.type === 'tc-ve:patch') {
        const normRoute = normalizeRoutePath(data.route);
        commitDocUpdate((prev) =>
          mergeElementPatch(prev, normRoute, data.selector, {
            ...data.patch,
            label: data.label,
            ...(data.originalText !== undefined ? { originalText: data.originalText } : {}),
          })
        );
        if (data.patch.text !== undefined) {
          setDraftText(data.patch.text);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    commitDocUpdate,
    doc,
    highlightAllText,
    isDesignFullscreen,
    mode,
    selectedInfo?.selector,
    sendToIframe,
    snapToGrid,
  ]);

  // Global keyboard shortcuts (Undo / Redo / Escape) in Design Mode
  useEffect(() => {
    if (!isDesignFullscreen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !isInput) {
        e.preventDefault();
        if (e.shiftKey) {
          setHistory((h) => redoHistory(h));
        } else {
          setHistory((h) => undoHistory(h));
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !isInput) {
        e.preventDefault();
        setHistory((h) => redoHistory(h));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesignFullscreen]);

  const enterDesignMode = () => {
    setIsDesignFullscreen(true);
    setMode('edit');
    setHighlightAllText(true);
    setInspectorOpen(true);

    // Request real browser full-screen if permitted (graceful fallback if inside preview iframe)
    if (
      typeof document !== 'undefined' &&
      document.fullscreenEnabled &&
      !document.fullscreenElement &&
      typeof document.documentElement.requestFullscreen === 'function'
    ) {
      void document.documentElement.requestFullscreen().catch(() => {
        // Full-viewport fixed overlay remains active even if fullscreen API is restricted
      });
    }
  };

  const exitDesignMode = () => {
    setIsDesignFullscreen(false);
    setMode('browse');
    setSelectedInfo(null);
    sendToIframe({ type: 'tc-ve:select-element', selector: null });

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {
        // Ignore
      });
    }

    if (onExitDesign) {
      onExitDesign();
    }
  };

  const navigateStageTo = (route: string) => {
    const norm = normalizeRoutePath(route);
    setActiveRoute(norm);
    setSelectedInfo(null);
    setIframeSrc(`${norm}?tc_designer=1`);
  };

  const updateSelectedPatch = (patch: Partial<ElementPatch>) => {
    if (!selectedInfo) return;
    commitDocUpdate((prev) =>
      mergeElementPatch(prev, activeRoute, selectedInfo.selector, {
        ...patch,
        label: selectedInfo.label,
        originalText: selectedInfo.originalText,
      })
    );
  };

  const handleResetSelectedElement = () => {
    if (!selectedInfo) return;
    commitDocUpdate((prev) => removeElementPatch(prev, activeRoute, selectedInfo.selector));
    setDraftText(selectedInfo.originalText);
    flashNotice('Element reset to default');
  };

  const handleResetCurrentPage = () => {
    commitDocUpdate((prev) => resetPageEdits(prev, activeRoute));
    setSelectedInfo(null);
    sendToIframe({ type: 'tc-ve:select-element', selector: null });
    flashNotice('Page restored to original design');
  };

  const handlePublish = () => {
    saveStoredVisualEdits(doc);
    void publishSharedStoreState({ visualEdits: doc }, csrfToken, onRefreshCsrf);
    flashNotice('Design saved live to your website for all visitors');
  };

  const handleUndo = () => {
    setHistory((h) => undoHistory(h));
  };

  const handleRedo = () => {
    setHistory((h) => redoHistory(h));
  };

  const stageWidthClass =
    !isDesignFullscreen || viewport === 'desktop'
      ? 'w-full h-full'
      : viewport === 'tablet'
        ? 'w-[768px] max-w-full h-full border-x border-[#334155] shadow-2xl'
        : 'w-[390px] max-w-full h-full border-x border-[#334155] shadow-2xl';

  const effectiveFontSize = selectedPatch?.fontSize ?? selectedInfo?.computedFontSize ?? 16;
  const effectiveBorderRadius =
    selectedPatch?.borderRadius ?? selectedInfo?.computedBorderRadius ?? 0;
  const effectiveDx = selectedPatch?.dx ?? 0;
  const effectiveDy = selectedPatch?.dy ?? 0;
  const effectiveWidth = selectedPatch?.width;
  const effectiveHeight = selectedPatch?.height;
  const effectiveOrder = selectedPatch?.order ?? 0;
  const effectiveColor = selectedPatch?.color ?? selectedInfo?.computedColor ?? '#111827';
  const effectiveBg = selectedPatch?.backgroundColor ?? selectedInfo?.computedBackground ?? '';
  const effectiveAlign: EditableTextAlign =
    selectedPatch?.textAlign ?? selectedInfo?.computedTextAlign ?? 'left';
  const effectiveWeight = selectedPatch?.fontWeight ?? selectedInfo?.computedFontWeight ?? '400';

  const pageEditedEntries = Object.entries(currentPageEdits);

  return (
    <div
      className={
        isDesignFullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0F172A] text-[#F1F5F9]'
          : 'h-screen flex flex-col bg-[#0F172A] text-[#F1F5F9] overflow-hidden'
      }
    >
      {/* ===================================================================
          TOP BAR: Clean Shopkeeper View vs Full-Screen Design Toolbar
         =================================================================== */}
      {!isDesignFullscreen ? (
        <header className="h-14 shrink-0 bg-[#0F172A] border-b border-[#1E293B] px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Brand Zone */}
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <span className="w-8 h-8 rounded-lg bg-[#D9F238] text-[#111827] font-display text-sm font-extrabold flex items-center justify-center">
              TC
            </span>
            <span className="font-display text-base font-extrabold tracking-tight text-white">
              True Colors
            </span>
            <span className="text-xs text-[#94A3B8] hidden sm:inline">· Shopkeeper</span>
          </div>

          {/* Center Page Navigation */}
          <nav
            aria-label="Website pages"
            className="hidden md:flex items-center gap-1 bg-[#1E293B] p-1 rounded-lg"
          >
            {STORE_ROUTES.map((item) => {
              const active = activeRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => navigateStageTo(item.route)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-[#0F172A]'
                      : 'text-[#CBD5E1] hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Primary Action: Design Section Button + Quiet Utilities */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={enterDesignMode}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D9F238] hover:bg-[#E5FA60] text-[#111827] text-xs font-extrabold tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Design</span>
              <Maximize2 className="w-3 h-3 opacity-75" />
            </button>

            <Link
              href={activeRoute}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:text-white hover:bg-[#1E293B] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Live Site</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={onLock}
              aria-label="Lock shopkeeper portal"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#FCA5A5] hover:text-white hover:bg-[#7F1D1D] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </header>
      ) : (
        <header
          aria-label="Full-screen visual website designer toolbar"
          className="h-12 shrink-0 bg-[#0F172A] border-b border-[#1E293B] px-3 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
        >
          {/* Left: Exit + Page Switcher */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={exitDesignMode}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#F1F5F9] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>

            <div className="h-4 w-px bg-[#334155]" aria-hidden="true" />

            <div className="flex items-center gap-0.5 bg-[#1E293B] p-0.5 rounded-md">
              {STORE_ROUTES.map((item) => {
                const active = activeRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => navigateStageTo(item.route)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active ? 'bg-[#D9F238] text-[#111827]' : 'text-[#CBD5E1] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Edit vs Browse + Highlight All Text + Snap + Viewport */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Interaction mode"
              className="flex items-center gap-0.5 bg-[#1E293B] p-0.5 rounded-md"
            >
              <button
                type="button"
                onClick={() => setMode('edit')}
                aria-pressed={mode === 'edit'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === 'edit' ? 'bg-[#2563EB] text-white' : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                <MousePointerClick className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('browse');
                  setSelectedInfo(null);
                }}
                aria-pressed={mode === 'browse'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === 'browse' ? 'bg-[#0F766E] text-white' : 'text-[#CBD5E1] hover:text-white'
                }`}
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Browse</span>
              </button>
            </div>

            {mode === 'edit' && (
              <>
                <button
                  type="button"
                  onClick={() => setHighlightAllText((v) => !v)}
                  aria-pressed={highlightAllText}
                  title="Highlight every editable text block on the page"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    highlightAllText
                      ? 'bg-[#1D4ED8]/30 text-[#93C5FD] border border-[#3B82F6]/60'
                      : 'bg-[#1E293B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>All Text</span>
                  {editableCount > 0 && (
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      ({editableCount})
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSnapToGrid((v) => !v)}
                  aria-pressed={snapToGrid}
                  title="Snap dragged elements to 8px grid"
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    snapToGrid
                      ? 'bg-[#D9F238]/20 text-[#D9F238] border border-[#D9F238]/50'
                      : 'bg-[#1E293B] text-[#94A3B8] hover:text-white'
                  }`}
                >
                  <Magnet className="w-3.5 h-3.5" />
                  <span>Snap</span>
                </button>
              </>
            )}

            <div className="hidden lg:flex items-center gap-0.5 bg-[#1E293B] p-0.5 rounded-md">
              {(
                [
                  { id: 'desktop', label: 'Desktop preview', icon: Monitor },
                  { id: 'tablet', label: 'Tablet preview', icon: Tablet },
                  { id: 'mobile', label: 'Mobile preview', icon: Smartphone },
                ] as const
              ).map((vp) => {
                const Icon = vp.icon;
                const active = viewport === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    aria-label={vp.label}
                    aria-pressed={active}
                    onClick={() => setViewport(vp.id)}
                    className={`p-1.5 rounded transition-colors cursor-pointer ${
                      active ? 'bg-white text-[#0F172A]' : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Undo/Redo + Reset + Save + Inspector Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.past.length === 0}
              aria-label="Undo last edit"
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={history.future.length === 0}
              aria-label="Redo edit"
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleResetCurrentPage}
              disabled={pageEditCount === 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#1E293B] hover:bg-[#7F1D1D] text-xs font-semibold text-[#CBD5E1] hover:text-white disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handlePublish}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#D9F238] hover:bg-[#E5FA60] text-[#111827] text-xs font-extrabold cursor-pointer whitespace-nowrap shrink-0"
            >
              {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedNotice ? 'Saved Live' : `Save (${totalEditCount})`}</span>
            </button>

            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              aria-label={inspectorOpen ? 'Hide design inspector' : 'Show design inspector'}
              className="p-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#F1F5F9] cursor-pointer"
            >
              {inspectorOpen ? (
                <PanelRightClose className="w-4 h-4" />
              ) : (
                <PanelRightOpen className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* ===================================================================
          LIVE WEBSITE CANVAS + COLLAPSIBLE DESIGN INSPECTOR
         =================================================================== */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Live Interactive Website Viewport (persistent iframe — zero reload on Design enter/exit) */}
        <div className="flex-1 min-w-0 h-full bg-[#1E293B] flex justify-center overflow-auto relative">
          <iframe
            ref={iframeRef}
            src={iframeSrc}
            title="True Colors Live Interactive Website"
            className={`${stageWidthClass} bg-[#F7F5EE] border-0 transition-[width] duration-200`}
          />

          {/* Subtle status confirmation toast inside design stage */}
          {savedNotice && (
            <div
              role="status"
              className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 rounded-lg bg-[#0F172A] text-[#D9F238] text-xs font-semibold border border-[#334155] shadow-lg pointer-events-none"
            >
              {savedNotice}
            </div>
          )}
        </div>

        {/* Right Design Inspector (Visible only in Full-Screen Design Mode when open) */}
        {isDesignFullscreen && inspectorOpen && (
          <aside
            aria-label="Element design inspector"
            className="w-[296px] shrink-0 bg-[#0F172A] border-l border-[#1E293B] flex flex-col overflow-y-auto"
          >
            {mode === 'browse' ? (
              <div className="p-4 space-y-4">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">Browse Mode Active</h2>
                  <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
                    Use the website normally: click store links, test search, or open product pages.
                    Switch back to Edit whenever you want to type over text or drag buttons.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMode('edit')}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                >
                  Switch to Edit Mode
                </button>
              </div>
            ) : !selectedInfo ? (
              <div className="p-4 space-y-5">
                <div>
                  <h2 className="font-display text-sm font-bold text-white">Visual Website Designer</h2>
                  <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
                    All editable text on the page is highlighted. Point and click any line to edit it
                    directly with your keyboard, or grab any button or block and drag it anywhere on
                    the page.
                  </p>
                </div>

                <div className="border-t border-[#1E293B] pt-4 space-y-2.5 text-xs text-[#CBD5E1]">
                  <p className="font-semibold text-white">Quick actions</p>
                  <p className="text-[#94A3B8]">
                    1. Click any heading, link, or button to type a new name (for example,
                    &ldquo;Stationary Customer&rdquo;).
                  </p>
                  <p className="text-[#94A3B8]">
                    2. Drag any button or card to move it, or pull its edge and corner handles to
                    resize its width and height.
                  </p>
                  <p className="text-[#94A3B8]">
                    3. Changes auto-save and appear on the live website right away.
                  </p>
                </div>

                {/* Edited Elements List for current page */}
                <div className="border-t border-[#1E293B] pt-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">
                      Changes on {activeRoute === '/' ? 'Home' : activeRoute}
                    </span>
                    <span className="text-xs font-mono text-[#94A3B8] tabular-nums">
                      {pageEditedEntries.length}
                    </span>
                  </div>

                  {pageEditedEntries.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      No edits on this page yet. Click any element on the website to start.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {pageEditedEntries.map(([selector, patch]) => (
                        <div
                          key={selector}
                          className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#1E293B] text-xs"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              sendToIframe({
                                type: 'tc-ve:select-element',
                                selector,
                                startInlineEdit: false,
                              })
                            }
                            className="text-left min-w-0 flex-1 truncate text-[#E2E8F0] hover:text-[#D9F238] cursor-pointer"
                          >
                            {patch.text ?? patch.label ?? selector}
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove edit for ${patch.label ?? selector}`}
                            onClick={() =>
                              commitDocUpdate((prev) => removeElementPatch(prev, activeRoute, selector))
                            }
                            className="p-1 text-[#94A3B8] hover:text-[#FCA5A5] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-5">
                {/* Selected Element Header */}
                <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#1E293B]">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-[#93C5FD] uppercase">
                      {selectedInfo.tagName}
                    </p>
                    <h2 className="font-display text-sm font-bold text-white truncate mt-0.5">
                      {selectedInfo.label}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetSelectedElement}
                    title="Reset this element back to default"
                    className="p-1.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] cursor-pointer shrink-0"
                    aria-label="Reset selected element"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Live Text Editor */}
                {selectedInfo.isTextEditable && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="ve-text-input" className="text-xs font-semibold text-white">
                        Text Content
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          sendToIframe({
                            type: 'tc-ve:focus-inline-edit',
                            selector: selectedInfo.selector,
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D9F238] hover:underline cursor-pointer"
                      >
                        <TypeIcon className="w-3 h-3" />
                        <span>Type on Page</span>
                      </button>
                    </div>
                    <textarea
                      id="ve-text-input"
                      rows={3}
                      value={draftText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDraftText(val);
                        updateSelectedPatch({ text: val });
                      }}
                      placeholder="Type new text..."
                      className="w-full px-3 py-2 rounded-lg bg-[#1E293B] border border-[#334155] text-xs text-white focus:outline-none focus:border-[#D9F238] resize-y"
                    />
                  </div>
                )}

                {/* Size (Width & Height) Controls */}
                <div className="space-y-2.5 pt-3 border-t border-[#1E293B]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Size (W × H)</span>
                    {(effectiveWidth !== undefined || effectiveHeight !== undefined) && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSelectedPatch({ width: undefined, height: undefined })
                        }
                        className="text-[11px] font-semibold text-[#93C5FD] hover:underline cursor-pointer"
                      >
                        Reset Size
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="block text-[11px] font-mono text-[#94A3B8]">Width (px)</span>
                      <input
                        type="number"
                        min={24}
                        max={2400}
                        placeholder={String(selectedInfo.computedWidth || '')}
                        value={effectiveWidth ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateSelectedPatch({
                            width: raw === '' ? undefined : Number(raw),
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#1E293B] border border-[#334155] text-xs font-mono tabular-nums text-white placeholder:text-[#64748B]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11px] font-mono text-[#94A3B8]">Height (px)</span>
                      <input
                        type="number"
                        min={20}
                        max={2400}
                        placeholder={String(selectedInfo.computedHeight || '')}
                        value={effectiveHeight ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          updateSelectedPatch({
                            height: raw === '' ? undefined : Number(raw),
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#1E293B] border border-[#334155] text-xs font-mono tabular-nums text-white placeholder:text-[#64748B]"
                      />
                    </label>
                  </div>
                </div>

                {/* Position & Drag Controls */}
                <div className="space-y-2.5 pt-3 border-t border-[#1E293B]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-white">Position &amp; Move</span>
                    {(effectiveDx !== 0 || effectiveDy !== 0 || effectiveOrder !== 0) && (
                      <button
                        type="button"
                        onClick={() => updateSelectedPatch({ dx: 0, dy: 0, order: 0 })}
                        className="text-[11px] font-semibold text-[#FDE68A] hover:underline cursor-pointer"
                      >
                        Reset Pos
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="block text-[11px] font-mono text-[#94A3B8]">X Offset (px)</span>
                      <input
                        type="number"
                        value={effectiveDx}
                        onChange={(e) => updateSelectedPatch({ dx: Number(e.target.value) || 0 })}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#1E293B] border border-[#334155] text-xs font-mono tabular-nums text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11px] font-mono text-[#94A3B8]">Y Offset (px)</span>
                      <input
                        type="number"
                        value={effectiveDy}
                        onChange={(e) => updateSelectedPatch({ dy: Number(e.target.value) || 0 })}
                        className="w-full px-2.5 py-1.5 rounded-md bg-[#1E293B] border border-[#334155] text-xs font-mono tabular-nums text-white"
                      />
                    </label>
                  </div>

                  {selectedInfo.hasFlexOrGridParent && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => updateSelectedPatch({ order: effectiveOrder - 1 })}
                        className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#E2E8F0] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Move Left</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSelectedPatch({ order: effectiveOrder + 1 })}
                        className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#1E293B] hover:bg-[#334155] text-xs font-semibold text-[#E2E8F0] cursor-pointer"
                      >
                        <span>Move Right</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Typography */}
                <div className="space-y-3 pt-3 border-t border-[#1E293B]">
                  <span className="block text-xs font-semibold text-white">Typography</span>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8]">Font Size</span>
                      <span className="font-mono tabular-nums text-white">{effectiveFontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={11}
                      max={72}
                      value={Math.min(72, Math.max(11, effectiveFontSize))}
                      onChange={(e) => updateSelectedPatch({ fontSize: Number(e.target.value) })}
                      aria-label="Font size"
                      className="w-full accent-[#D9F238]"
                    />
                  </div>

                  <div className="grid grid-cols-4 gap-1 bg-[#1E293B] p-1 rounded-md">
                    {WEIGHT_OPTIONS.map((w) => (
                      <button
                        key={w.value}
                        type="button"
                        onClick={() => updateSelectedPatch({ fontWeight: w.value })}
                        className={`py-1 text-[11px] font-semibold rounded cursor-pointer ${
                          effectiveWeight === w.value
                            ? 'bg-white text-[#0F172A]'
                            : 'text-[#CBD5E1] hover:text-white'
                        }`}
                      >
                        {w.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-1 bg-[#1E293B] p-1 rounded-md">
                    {(
                      [
                        { id: 'left', icon: AlignLeft, label: 'Align left' },
                        { id: 'center', icon: AlignCenter, label: 'Align center' },
                        { id: 'right', icon: AlignRight, label: 'Align right' },
                      ] as const
                    ).map((al) => {
                      const Icon = al.icon;
                      return (
                        <button
                          key={al.id}
                          type="button"
                          aria-label={al.label}
                          onClick={() => updateSelectedPatch({ textAlign: al.id })}
                          className={`py-1.5 flex items-center justify-center rounded cursor-pointer ${
                            effectiveAlign === al.id
                              ? 'bg-white text-[#0F172A]'
                              : 'text-[#CBD5E1] hover:text-white'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>

                  {/* Text Color */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8]">Text Color</span>
                      {selectedPatch?.color && (
                        <button
                          type="button"
                          onClick={() => updateSelectedPatch({ color: '' })}
                          className="text-[#93C5FD] hover:underline cursor-pointer"
                        >
                          Default
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={`fg-${hex}`}
                          type="button"
                          aria-label={`Set text color ${hex}`}
                          onClick={() => updateSelectedPatch({ color: hex })}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-md border cursor-pointer ${
                            effectiveColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-[#D9F238] ring-2 ring-[#D9F238]'
                              : 'border-[#475569]'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom text color"
                        value={effectiveColor.startsWith('#') ? effectiveColor : '#111827'}
                        onChange={(e) => updateSelectedPatch({ color: e.target.value })}
                        className="w-6 h-6 rounded bg-transparent cursor-pointer border-0 p-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Surface & Visibility */}
                <div className="space-y-3 pt-3 border-t border-[#1E293B]">
                  <span className="block text-xs font-semibold text-white">Surface &amp; Shape</span>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8]">Background Fill</span>
                      {selectedPatch?.backgroundColor && (
                        <button
                          type="button"
                          onClick={() => updateSelectedPatch({ backgroundColor: '' })}
                          className="text-[#93C5FD] hover:underline cursor-pointer"
                        >
                          Default
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {COLOR_SWATCHES.map((hex) => (
                        <button
                          key={`bg-${hex}`}
                          type="button"
                          aria-label={`Set background color ${hex}`}
                          onClick={() => updateSelectedPatch({ backgroundColor: hex })}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-md border cursor-pointer ${
                            effectiveBg.toLowerCase() === hex.toLowerCase()
                              ? 'border-[#D9F238] ring-2 ring-[#D9F238]'
                              : 'border-[#475569]'
                          }`}
                        />
                      ))}
                      <input
                        type="color"
                        aria-label="Custom background color"
                        value={effectiveBg.startsWith('#') ? effectiveBg : '#172554'}
                        onChange={(e) => updateSelectedPatch({ backgroundColor: e.target.value })}
                        className="w-6 h-6 rounded bg-transparent cursor-pointer border-0 p-0"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94A3B8]">Corner Radius</span>
                      <span className="font-mono tabular-nums text-white">
                        {effectiveBorderRadius >= 999 ? 'Full' : `${effectiveBorderRadius}px`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={40}
                      value={Math.min(40, Math.max(0, effectiveBorderRadius))}
                      onChange={(e) =>
                        updateSelectedPatch({ borderRadius: Number(e.target.value) })
                      }
                      aria-label="Corner radius"
                      className="w-full accent-[#D9F238]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => updateSelectedPatch({ hidden: !selectedPatch?.hidden })}
                    className={`w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                      selectedPatch?.hidden
                        ? 'bg-[#0F766E] text-white'
                        : 'bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]'
                    }`}
                  >
                    {selectedPatch?.hidden ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Element on Live Site</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Element on Live Site</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
