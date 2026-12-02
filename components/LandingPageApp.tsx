'use client';

import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ArrowUpRight,
  BookOpen,
  Printer,
  Gift,
  User,
  UserCheck,
  ShieldCheck,
  Truck,
  MapPin,
  Phone,
  Mail,
  Clock,
  Star,
  CheckCircle2,
  Camera,
  Search,
  X,
  History,
  TrendingUp,
  AlertTriangle,
  Heart,
} from 'lucide-react';
import SafeProductImage from './SafeProductImage';
import OrderNotificationBell from './OrderNotificationBell';
import type { OrderNotification } from './OrderAlertToast';
import type { LegalTabId } from './LegalPolicyModal';
import {
  LiveSaleTicker,
  SaleBannerCarousel,
  MidSectionPromoBar,
} from './PromoStripAndCarousel';

const WhyTrueColorsSection = dynamic(() => import('./WhyTrueColorsSection'), {
  ssr: false,
  loading: () => <WhySectionSkeleton />,
});
const FaqSection = dynamic(() => import('./FaqSection'), {
  ssr: false,
  loading: () => (
    <div className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 min-h-[360px]" />
  ),
});
const UnifiedLoginModal = dynamic(() => import('./UnifiedLoginModal'), {
  ssr: false,
});
const OrderTrackerModal = dynamic(() => import('./OrderTrackerModal'), {
  ssr: false,
});
const LegalPolicyModal = dynamic(() => import('./LegalPolicyModal'), {
  ssr: false,
});
const WishlistModal = dynamic(() => import('./WishlistModal'), {
  ssr: false,
});
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LEGAL_CONFIG,
  DEFAULT_PROMO_CONFIG,
  IMAGE_PRESETS,
  PRODUCTS,
  STORE_THEMES,
  deserializeProducts,
  formatINR,
  getApprovedReviews,
  isProductAvailable,
  type Department,
  type OrderRecord,
  type Product,
  type PromoConfig,
  type StoreLegalConfig,
  type StorefrontDesignConfig,
} from '@/lib/catalog';
import { fetchSharedStoreState } from '@/lib/realtime-client';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  addRecentSearch,
  getStoreOrdersKey,
  readAllStoresOrdersAsync,
  readCustomerProfileAsync,
  readRecentSearches,
  readStoredCatalog,
  readStoredDesign,
  readStoredLegal,
  readStoredNotifications,
  readStoredPromo,
  saveCustomerProfile,
  saveRecentSearches,
  saveStoredNotifications,
  syncOrderStatusChangeNotifications,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';
import {
  WISHLIST_UPDATED_EVENT,
  clearStoreOrAllWishlists,
  createEmptyWishlistMap,
  isWishlistStorageKey,
  readAllWishlists,
  removeProductFromStoreWishlist,
  resolveWishlistEntries,
  type StoreWishlistMap,
} from '@/lib/wishlist';
import { scheduleIdleTask, useDebouncedValue } from '@/lib/use-debounced-value';
import { useVoiceSearch } from '@/hooks/use-voice-search';
import {
  SmartSearchInlineBanner,
  VoiceMicButton,
} from './VoiceSearchPanel';
import {
  matchBestProductForVoice,
  type VoiceCommandAction,
} from '@/lib/voice-commands';
import {
  resolveSmartMatchedProducts,
  type SmartSearchResponse,
} from '@/lib/smart-search-types';

function WhySectionSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center min-h-[460px]"
    >
      <div className="lg:col-span-6 space-y-5">
        <div className="space-y-3">
          <div className="h-3 w-48 rounded bg-[#111827]/10" />
          <div className="h-9 w-3/4 rounded-lg bg-[#111827]/10" />
          <div className="h-4 w-full rounded bg-[#111827]/10" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl border-2 border-[#111827]/15 bg-white/70"
            />
          ))}
        </div>
      </div>
      <div className="lg:col-span-6">
        <div className="h-[380px] rounded-2xl border-2 border-[#111827]/15 bg-white/70" />
      </div>
    </div>
  );
}

interface PopularCategoryShortcut {
  id: string;
  label: string;
  department: Department;
  query: string;
  href: string;
  matchSubcategory?: string;
}

const POPULAR_SEARCH_CATEGORIES: PopularCategoryShortcut[] = [
  {
    id: 'cat-bulk-paper',
    label: 'Bulk A4 Paper & Reams',
    department: 'stationery',
    query: 'Paper',
    href: '/stationery?filter=bulk',
    matchSubcategory: 'Bulk Paper',
  },
  {
    id: 'cat-notebooks',
    label: 'Archival Linen Notebooks',
    department: 'stationery',
    query: 'Notebook',
    href: '/stationery?q=Notebook',
    matchSubcategory: 'Notebooks & Journals',
  },
  {
    id: 'cat-tees',
    label: 'Custom Printed Tees',
    department: 'printing',
    query: 'T-Shirt',
    href: '/print?q=T-Shirt',
    matchSubcategory: 'Custom Apparel',
  },
  {
    id: 'cat-mugs',
    label: 'Ceramic Mugs & Cards',
    department: 'printing',
    query: 'Mug',
    href: '/print?q=Mug',
    matchSubcategory: 'Drinkware Printing',
  },
  {
    id: 'cat-ready-gifts',
    label: 'Ready-to-Gift Hampers',
    department: 'gifts',
    query: 'Gift Box',
    href: '/gifts?filter=gifts-ready',
    matchSubcategory: 'Ready-to-Gift Box',
  },
  {
    id: 'cat-custom-gifts',
    label: 'Custom Engraved Gifts',
    department: 'gifts',
    query: 'Personalized',
    href: '/gifts?filter=gifts-custom',
    matchSubcategory: 'Custom Personalized Gift',
  },
];

const STORE_PORTAL_CARDS: {
  key: Department;
  imageKey: 'notebooks' | 'apparel' | 'gifts';
  eyebrow: string;
  title: string;
  summary: string;
  highlights: string[];
  accentBg: string;
  accentText: string;
  chipBg: string;
}[] = [
  {
    key: 'stationery',
    imageKey: 'notebooks',
    eyebrow: 'Store 01 · Royal Indigo',
    title: 'Stationery & Bulk Paper',
    summary:
      '120gsm notebooks, smooth everyday pens, desk supplies, and bright A4 copier paper reams with clear 500 vs 2,500+ sheet pricing.',
    highlights: [
      'Live bulk rate calculator for paper & packs',
      'Built for schools, coaching centres & offices',
      'Separate stationery cart with GST billing',
    ],
    accentBg: '#1E40AF',
    accentText: '#1E40AF',
    chipBg: '#EFF6FF',
  },
  {
    key: 'printing',
    imageKey: 'apparel',
    eyebrow: 'Store 02 · Botanical Teal',
    title: 'Custom Print Studio',
    summary:
      'Preview your own text or logo on cotton T-shirts, mugs, canvas bags, and visiting cards — printed right at our Gwalior shop.',
    highlights: [
      'Type text or upload a logo to see a quick preview',
      'Order 1 piece or 200 pieces — no minimum',
      'Live order updates from print desk to delivery',
    ],
    accentBg: '#0F766E',
    accentText: '#0F766E',
    chipBg: '#F0FDFA',
  },
  {
    key: 'gifts',
    imageKey: 'gifts',
    eyebrow: 'Store 03 · Deep Plum',
    title: 'Ready & Custom Gifts',
    summary:
      'Ready-to-gift hampers and name-engraved keepsakes packed without price tags, with a free printed 300gsm gift note card.',
    highlights: [
      'Pick ready gift boxes or custom engraved pieces',
      'Free printed cotton gift-note card included',
      'Clean separate gifts cart for quick checkout',
    ],
    accentBg: '#701A75',
    accentText: '#701A75',
    chipBg: '#FDF2F8',
  },
];

export default function LandingPageApp() {
  const router = useRouter();
  const [catalog, setCatalog] = useState<Product[]>(PRODUCTS);
  const [promo, setPromo] = useState<PromoConfig>(DEFAULT_PROMO_CONFIG);
  const [legal, setLegal] = useState<StoreLegalConfig>(DEFAULT_LEGAL_CONFIG);
  const [design, setDesign] = useState<StorefrontDesignConfig>(DEFAULT_DESIGN_CONFIG);
  const [profile, setProfile] = useState<UnifiedCustomerProfile>(DEFAULT_CUSTOMER_PROFILE);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [trackerOrderId, setTrackerOrderId] = useState<string | null>(null);
  const [wishlistModalOpen, setWishlistModalOpen] = useState(false);
  const [allWishlists, setAllWishlists] = useState<StoreWishlistMap>(createEmptyWishlistMap);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTabId>('privacy');
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const [allStoreOrders, setAllStoreOrders] = useState<OrderRecord[]>([]);
  const [orderNotifications, setOrderNotifications] = useState<OrderNotification[]>([]);
  const prevOrderStatusMapRef = useRef<Record<string, 1 | 2 | 3 | 4>>({});

  // Global cross-department search state (Stationery, Print Studio, Gifts)
  const [globalQuery, setGlobalQuery] = useState('');
  const debouncedGlobalQuery = useDebouncedValue(globalQuery, 180);
  const [globalDeptFilter, setGlobalDeptFilter] = useState<'all' | Department>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Viewport-gated lazy mounting for below-the-fold heavy sections (Why True Colors & FAQ)
  const [whySectionVisible, setWhySectionVisible] = useState(false);
  const [faqSectionVisible, setFaqSectionVisible] = useState(false);
  const whySentinelRef = useRef<HTMLElement | null>(null);
  const faqSentinelRef = useRef<HTMLDivElement | null>(null);

  // Hydrate fast synchronous settings immediately via microtask, then decrypt orders & profile off the critical paint path
  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      setCatalog(readStoredCatalog());
      setPromo(readStoredPromo());
      setLegal(readStoredLegal());
      setDesign(readStoredDesign());
      setRecentSearches(readRecentSearches());
      setOrderNotifications(readStoredNotifications());
      setAllWishlists(readAllWishlists());
    });

    const hydrateEncrypted = async () => {
      const [loadedOrders, loadedProfile] = await Promise.all([
        readAllStoresOrdersAsync(),
        readCustomerProfileAsync(),
      ]);
      if (!active) return;

      const initialStatusMap: Record<string, 1 | 2 | 3 | 4> = {};
      for (const ord of loadedOrders) {
        initialStatusMap[ord.orderId] = ord.statusStep;
      }
      prevOrderStatusMapRef.current = initialStatusMap;

      setProfile(loadedProfile);
      setAllStoreOrders(loadedOrders);

      const shared = await fetchSharedStoreState();
      if (!active || !shared) return;
      if (Array.isArray(shared.catalog) && shared.catalog.length > 0) {
        setCatalog(deserializeProducts(shared.catalog));
      }
      if (shared.design) {
        setDesign((prev) => ({
          ...prev,
          ...shared.design,
          upi: { ...prev.upi, ...(shared.design?.upi ?? {}) },
        }));
      }
    };

    const cancelIdle = scheduleIdleTask(() => {
      void hydrateEncrypted();
    }, 220);

    const watchedOrderKeys = new Set([
      getStoreOrdersKey('stationery'),
      getStoreOrdersKey('printing'),
      getStoreOrdersKey('gifts'),
      'vp_store_orders_v1',
    ]);

    const onStorage = (e: StorageEvent) => {
      if (e.key === SHARED_STORAGE_KEYS.catalog) setCatalog(readStoredCatalog());
      else if (e.key === SHARED_STORAGE_KEYS.promo) setPromo(readStoredPromo());
      else if (e.key === SHARED_STORAGE_KEYS.legal) setLegal(readStoredLegal());
      else if (e.key === SHARED_STORAGE_KEYS.design) setDesign(readStoredDesign());
      else if (e.key === SHARED_STORAGE_KEYS.profile) {
        void readCustomerProfileAsync().then((loaded) => {
          if (active) setProfile(loaded);
        });
      } else if (e.key === SHARED_STORAGE_KEYS.recentSearches) {
        setRecentSearches(readRecentSearches());
      } else if (isWishlistStorageKey(e.key)) {
        setAllWishlists(readAllWishlists());
      } else if (
        e.key === SHARED_STORAGE_KEYS.notifications ||
        (e.key && watchedOrderKeys.has(e.key))
      ) {
        void readAllStoresOrdersAsync().then((freshOrders) => {
          if (!active) return;
          setAllStoreOrders(freshOrders);
          const { notifications: syncedNotes, nextStatusMap } =
            syncOrderStatusChangeNotifications(freshOrders, prevOrderStatusMapRef.current);
          prevOrderStatusMapRef.current = nextStatusMap;
          setOrderNotifications(syncedNotes);
        });
      }
    };
    const onWishlistUpdated = () => {
      if (active) setAllWishlists(readAllWishlists());
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(WISHLIST_UPDATED_EVENT, onWishlistUpdated);
    return () => {
      active = false;
      cancelIdle();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(WISHLIST_UPDATED_EVENT, onWishlistUpdated);
    };
  }, []);

  // Lazy-mount WhyTrueColorsSection & FaqSection only as the user approaches them
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (typeof IntersectionObserver === 'undefined') {
      const fallback = globalThis.setTimeout(() => {
        setWhySectionVisible(true);
        setFaqSectionVisible(true);
      }, 250);
      return () => globalThis.clearTimeout(fallback);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target === whySentinelRef.current) {
            setWhySectionVisible(true);
            observer.unobserve(entry.target);
          } else if (entry.target === faqSentinelRef.current) {
            setFaqSectionVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '280px 0px' }
    );

    if (whySentinelRef.current) observer.observe(whySentinelRef.current);
    if (faqSentinelRef.current) observer.observe(faqSentinelRef.current);

    return () => observer.disconnect();
  }, []);

  // Close global search dropdown on outside click or Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const recordSearchTerm = (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => addRecentSearch(clean, prev));
  };

  const handleRemoveRecentSearch = (term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      saveRecentSearches(next);
      return next;
    });
  };

  const handleClearRecentSearches = () => {
    setRecentSearches([]);
    saveRecentSearches([]);
  };

  // Pre-indexed lowercase search strings (computed once per catalog change, never per keystroke)
  const indexedCatalog = useMemo(
    () =>
      catalog.map((p) => {
        const specsText = p.specs.map((s) => `${s.label} ${s.value}`).join(' ');
        return {
          product: p,
          haystack:
            `${p.name} ${p.sku} ${p.departmentLabel} ${p.subcategory} ${p.shortDescription} ${p.description} ${specsText}`.toLowerCase(),
        };
      }),
    [catalog]
  );

  const showToast = useCallback((msg: string) => {
    setQuickToast(msg);
    setTimeout(() => {
      setQuickToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const handleDirectVoiceAction = useCallback(
    (action: VoiceCommandAction) => {
      if (action.type === 'navigate') {
        const params = new URLSearchParams();
        if (action.query) params.set('q', action.query);
        if (action.filter && action.filter !== 'all') params.set('filter', action.filter);
        const qs = params.toString();
        const url = qs ? `${action.route}?${qs}` : action.route;
        setSearchFocused(false);
        setMobileSearchOpen(false);
        showToast(action.spokenReply);
        router.push(url);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-tracker' || action.type === 'open-orders') {
        setTrackerOrderId(null);
        setTrackerModalOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-login') {
        setLoginModalOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-cart') {
        const msg =
          'Each store has its own cart — open Stationery, Print Studio, or Gifts to view its cart.';
        showToast(msg);
        return { spokenFeedback: msg };
      }

      if (action.type === 'clear-filters') {
        setGlobalQuery('');
        setGlobalDeptFilter('all');
        setSearchFocused(false);
        setMobileSearchOpen(false);
        showToast('Search cleared');
        return { spokenFeedback: action.spokenReply };
      }
      return undefined;
    },
    [router, showToast]
  );

  const handleSmartSearchResult = useCallback(
    (result: SmartSearchResponse, rawQuery: string) => {
      if (rawQuery.trim().length >= 2) {
        setRecentSearches((prev) => addRecentSearch(rawQuery.trim(), prev));
      }

      if (result.action === 'navigate') {
        const targetRoute =
          result.targetDepartment === 'stationery'
            ? '/stationery'
            : result.targetDepartment === 'printing'
              ? '/print'
              : result.targetDepartment === 'gifts'
                ? '/gifts'
                : '/';
        const params = new URLSearchParams();
        if (result.suggestedKeyword && targetRoute !== '/') {
          params.set('q', result.suggestedKeyword);
        }
        if (result.merchFilter && result.merchFilter !== 'all' && targetRoute !== '/') {
          params.set('filter', result.merchFilter);
        }
        const qs = params.toString();
        setSearchFocused(false);
        setMobileSearchOpen(false);
        showToast(result.understandingNote);
        router.push(qs ? `${targetRoute}?${qs}` : targetRoute);
        return;
      }

      if (result.action === 'open-tracker' || result.action === 'open-orders') {
        setTrackerOrderId(null);
        setTrackerModalOpen(true);
        return;
      }

      if (result.action === 'open-login') {
        setLoginModalOpen(true);
        return;
      }

      if (result.action === 'clear-filters') {
        setGlobalQuery('');
        setGlobalDeptFilter('all');
        setSearchFocused(false);
        setMobileSearchOpen(false);
        return;
      }

      if (result.action === 'open-product' || result.action === 'add-to-cart') {
        const primary =
          resolveSmartMatchedProducts(result.matchedProductIds, catalog)[0] ??
          matchBestProductForVoice(result.suggestedKeyword || rawQuery, catalog);
        if (primary) {
          const storeTheme = STORE_THEMES[primary.department];
          showToast(`Opening ${primary.name} in ${storeTheme.shortName}`);
          router.push(`${storeTheme.route}?product=${encodeURIComponent(primary.id)}`);
          return;
        }
      }

      setGlobalDeptFilter('all');
      setSearchFocused(true);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setMobileSearchOpen(true);
      }
    },
    [catalog, router, showToast]
  );

  const voice = useVoiceSearch({
    currentStore: 'landing',
    catalog,
    onTranscriptLive: (liveText) => {
      setGlobalQuery(liveText);
      setSearchFocused(true);
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setMobileSearchOpen(true);
      }
    },
    onDirectAction: handleDirectVoiceAction,
    onSmartResult: handleSmartSearchResult,
    onNotice: showToast,
  });

  // Combine Gemini Smart Search ranked results with debounced literal search
  const activeSmartMatches = useMemo(() => {
    if (!voice.smartResult) return [];
    if (voice.smartQuery.trim().toLowerCase() !== globalQuery.trim().toLowerCase()) {
      return [];
    }
    return resolveSmartMatchedProducts(voice.smartResult.matchedProductIds, catalog);
  }, [voice.smartResult, voice.smartQuery, globalQuery, catalog]);

  const globalSearchMatches = useMemo(() => {
    const q = debouncedGlobalQuery.trim().toLowerCase();
    const literalMatched: Product[] = [];
    if (q) {
      for (const entry of indexedCatalog) {
        if (entry.haystack.includes(q)) literalMatched.push(entry.product);
      }
    }
    if (activeSmartMatches.length === 0) return literalMatched;
    const seen = new Set(activeSmartMatches.map((p) => p.id));
    return [...activeSmartMatches, ...literalMatched.filter((p) => !seen.has(p.id))];
  }, [indexedCatalog, debouncedGlobalQuery, activeSmartMatches]);

  const filteredGlobalResults = useMemo(() => {
    if (globalDeptFilter === 'all') return globalSearchMatches;
    return globalSearchMatches.filter((p) => p.department === globalDeptFilter);
  }, [globalSearchMatches, globalDeptFilter]);

  const searchDeptCounts = useMemo(
    () => ({
      all: globalSearchMatches.length,
      stationery: globalSearchMatches.filter((p) => p.department === 'stationery').length,
      printing: globalSearchMatches.filter((p) => p.department === 'printing').length,
      gifts: globalSearchMatches.filter((p) => p.department === 'gifts').length,
    }),
    [globalSearchMatches]
  );

  // Compute live item counts for Popular Categories shown in the search dropdown
  const popularCategoriesWithCounts = useMemo(() => {
    return POPULAR_SEARCH_CATEGORIES.map((cat) => {
      const count = catalog.filter((p) => {
        if (p.department !== cat.department) return false;
        if (cat.id === 'cat-ready-gifts') return p.giftType === 'ready';
        if (cat.id === 'cat-custom-gifts') return p.giftType === 'custom';
        if (cat.id === 'cat-bulk-paper') return (p.bulkSlabs?.length ?? 0) > 0 || p.name.toLowerCase().includes('paper');
        const hay = `${p.name} ${p.subcategory} ${p.shortDescription}`.toLowerCase();
        return hay.includes(cat.query.toLowerCase());
      }).length;
      return { ...cat, itemCount: Math.max(count, 1) };
    });
  }, [catalog]);

  const hasActiveQuery = globalQuery.trim().length > 0;
  const showSearchDropdown =
    searchFocused || mobileSearchOpen || voice.isListening || voice.isAnalyzing;

  // Starting price per store computed dynamically from live catalog
  const storeStartingPrices = useMemo(() => {
    const minFor = (dept: Department) => {
      const prices = catalog.filter((p) => p.department === dept).map((p) => p.price);
      return prices.length > 0 ? Math.min(...prices) : 299;
    };
    return {
      stationery: minFor('stationery'),
      printing: minFor('printing'),
      gifts: minFor('gifts'),
    };
  }, [catalog]);

  // Pull verified approved reviews (prioritizing reviews with uploaded customer photos)
  const featuredReviews = useMemo(() => {
    const collected: {
      id: string;
      productName: string;
      storeRoute: string;
      storeLabel: string;
      author: string;
      role: string;
      rating: number;
      date: string;
      comment: string;
      photos?: string[];
    }[] = [];

    for (const prod of catalog) {
      const approved = getApprovedReviews(prod);
      for (const rev of approved) {
        collected.push({
          id: `${prod.id}-${rev.id}`,
          productName: prod.name,
          storeRoute: STORE_THEMES[prod.department].route,
          storeLabel: STORE_THEMES[prod.department].shortName,
          author: rev.author,
          role: rev.role,
          rating: rev.rating,
          date: rev.date,
          comment: rev.comment,
          photos: rev.photos,
        });
      }
    }

    collected.sort((a, b) => {
      const photoDiff = (b.photos?.length ?? 0) - (a.photos?.length ?? 0);
      if (photoDiff !== 0) return photoDiff;
      return b.rating - a.rating;
    });
    return collected.slice(0, 6);
  }, [catalog]);

  const totalWishlistCount = useMemo(
    () => resolveWishlistEntries(allWishlists, catalog, 'all').length,
    [allWishlists, catalog]
  );

  const openLegal = (tab: LegalTabId) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col">
        {/* Live Shop Closed Notice Bar (controlled from /shopkeeper Store Designer) */}
        {!design.shopOpen && (
          <div
            role="status"
            className="bg-[#FEF3C7] text-[#78350F] border-b-2 border-[#111827] px-4 py-2.5 text-xs font-bold"
          >
            <div className="max-w-[1360px] mx-auto flex items-center justify-center gap-2 text-center">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span>{design.closedNotice}</span>
            </div>
          </div>
        )}

        {/* Live Scrolling Offers & Sale Ticker */}
        <LiveSaleTicker items={promo.tickerItems} variant="dark" />

      {/* Clean Responsive Landing Header — Crisp Mobile + Tablet + Laptop + PC */}
      <header className="sticky top-0 z-40 bg-[#F7F5EE] md:bg-[#F7F5EE]/95 md:backdrop-blur-sm border-b-2 border-[#111827]">
        <div
          ref={searchBoxRef}
          className="relative max-w-[1360px] mx-auto px-3.5 sm:px-6 lg:px-8"
        >
          <div className="h-14 sm:h-[70px] flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
            {/* True Colors Brand Wordmark */}
            <Link href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0 group">
              <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#172554] border-2 border-[#111827] shadow-[3px_3px_0px_#D9F238] flex items-center justify-center font-display text-sm sm:text-lg font-extrabold text-[#D9F238] group-hover:scale-105 transition-transform">
                TC
              </span>
              <span className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-[#111827] whitespace-nowrap leading-none">
                True Colors
              </span>
            </Link>

            {/* Tablet / Laptop / Desktop Global Search Input with Inline Vibrating Voice Mic */}
            <div className="relative hidden md:block flex-1 max-w-sm lg:max-w-md">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  voice.clearSmartResult();
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalQuery.trim().length >= 2) {
                    e.preventDefault();
                    recordSearchTerm(globalQuery);
                    void voice.runSmartSearch(globalQuery, { speak: false });
                  }
                }}
                placeholder={
                  voice.isListening
                    ? 'Listening... speak now'
                    : 'Search or speak...'
                }
                aria-label="Search products across Stationery, Print Studio, and Gifts"
                className={`w-full pl-10 ${
                  voice.isListening
                    ? 'pr-[108px] bg-[#FFFDF5] ring-2 ring-[#D9F238] shadow-[3px_3px_0px_#D9F238]'
                    : globalQuery
                      ? 'pr-[72px] bg-white'
                      : 'pr-11 bg-white'
                } py-2 text-sm border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF] transition-shadow`}
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {globalQuery && !voice.isListening && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalQuery('');
                      setGlobalDeptFilter('all');
                      voice.clearSmartResult();
                    }}
                    aria-label="Clear search"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F7F5EE] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <VoiceMicButton
                  status={voice.status}
                  onClick={() => {
                    setSearchFocused(true);
                    voice.toggleMic();
                  }}
                  size="sm"
                />
              </div>
            </div>

            {/* Direct Store Navigation Links (Visible on Laptops 1024px+ and Desktops) */}
            <nav
              aria-label="True Colors stores"
              className="hidden lg:flex items-center gap-4 xl:gap-6 text-sm font-semibold text-[#111827]"
            >
              <Link
                href="/stationery"
                className="hover:text-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
              >
                Stationery
              </Link>
              <Link
                href="/print"
                className="hover:text-[#0F766E] transition-colors whitespace-nowrap shrink-0"
              >
                Print Studio
              </Link>
              <Link
                href="/gifts"
                className="hover:text-[#701A75] transition-colors whitespace-nowrap shrink-0"
              >
                Gifts
              </Link>
              <a
                href="#gwalior-contact"
                className="text-[#4B5563] hover:text-[#111827] transition-colors whitespace-nowrap shrink-0"
              >
                Gwalior Shop
              </a>
            </nav>

            {/* Right Utility Actions: Mobile Search Toggle + Notification Bell + Track + Sign In */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      setSearchFocused(true);
                      window.setTimeout(() => mobileSearchInputRef.current?.focus(), 20);
                    } else {
                      setSearchFocused(false);
                    }
                    return next;
                  });
                }}
                aria-expanded={mobileSearchOpen}
                aria-label="Search products across all stores"
                className={`md:hidden w-10 h-10 rounded-full border-2 border-[#111827] flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  mobileSearchOpen
                    ? 'bg-[#172554] text-[#D9F238]'
                    : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                }`}
              >
                {mobileSearchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              </button>

              <OrderNotificationBell
                notifications={orderNotifications}
                orders={allStoreOrders}
                onSelectNotification={(orderId, notificationId) => {
                  const updated = readStoredNotifications().map((n) =>
                    n.id === notificationId ? { ...n, read: true } : n
                  );
                  saveStoredNotifications(updated);
                  setOrderNotifications(updated);
                  setTrackerOrderId(orderId);
                  setTrackerModalOpen(true);
                }}
                onMarkAllRead={() => {
                  const updated = readStoredNotifications().map((n) => ({
                    ...n,
                    read: true,
                  }));
                  saveStoredNotifications(updated);
                  setOrderNotifications(updated);
                }}
                onOpenTracker={() => {
                  setTrackerOrderId(null);
                  setTrackerModalOpen(true);
                }}
              />

              <button
                type="button"
                onClick={() => setWishlistModalOpen(true)}
                data-testid="landing-wishlist-button"
                aria-label={`Open saved wishlist (${totalWishlistCount} saved)`}
                title="View saved wishlist across Stationery, Print Studio & Gifts"
                className={`inline-flex items-center justify-center gap-1.5 min-w-[40px] h-10 sm:h-auto px-2.5 sm:px-3.5 sm:py-2 rounded-full border-2 border-[#111827] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  totalWishlistCount > 0
                    ? 'bg-[#F5C6D6] text-[#111827] hover:bg-[#D9F238]'
                    : 'bg-white text-[#111827] hover:bg-[#F5C6D6]'
                }`}
              >
                <Heart
                  className={`w-4 h-4 shrink-0 ${
                    totalWishlistCount > 0
                      ? 'fill-[#B91C1C] text-[#B91C1C]'
                      : 'text-[#111827]'
                  }`}
                />
                <span className="hidden xl:inline">Wishlist</span>
                {totalWishlistCount > 0 && (
                  <span className="font-mono text-[11px] font-extrabold text-[#B91C1C] tabular-nums">
                    ({totalWishlistCount})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTrackerOrderId(null);
                  setTrackerModalOpen(true);
                }}
                aria-label="Track your True Colors order"
                className="inline-flex items-center justify-center gap-1.5 min-w-[40px] h-10 sm:h-auto px-2.5 sm:px-3.5 sm:py-2 rounded-full bg-white border-2 border-[#111827] text-xs font-extrabold text-[#111827] hover:bg-[#D9F238] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Truck className="w-4 h-4 shrink-0" />
                <span className="hidden md:inline">Track Order</span>
                {allStoreOrders.length > 0 && (
                  <span className="font-mono text-[11px] font-extrabold text-[#0F766E] tabular-nums">
                    ({allStoreOrders.length})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                aria-label={profile.isSignedIn ? `Account: ${profile.fullName}` : 'Sign in'}
                className={`tactile-btn inline-flex items-center justify-center gap-2 min-w-[40px] h-10 sm:h-auto px-3 sm:px-4 sm:py-2 rounded-full text-xs font-extrabold uppercase tracking-wider whitespace-nowrap cursor-pointer ${
                  profile.isSignedIn
                    ? 'bg-[#D9F238] text-[#111827] hover:bg-[#E5D4FF]'
                    : 'bg-[#172554] text-[#F7F5EE] hover:bg-[#0F766E]'
                }`}
              >
                {profile.isSignedIn ? (
                  <>
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span className="max-w-[90px] truncate hidden sm:inline">
                      Hi, {profile.fullName.split(' ')[0]}
                    </span>
                  </>
                ) : (
                  <>
                    <User className="w-4 h-4 shrink-0" />
                    <span className="hidden sm:inline">Sign In</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Mobile Expandable Search Input (Full Width, Zero Squish, Inline Vibrating Voice Mic) */}
          {mobileSearchOpen && (
            <div className="md:hidden pb-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={globalQuery}
                  onFocus={() => setSearchFocused(true)}
                  onChange={(e) => {
                    setGlobalQuery(e.target.value);
                    voice.clearSmartResult();
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && globalQuery.trim().length >= 2) {
                      e.preventDefault();
                      recordSearchTerm(globalQuery);
                      void voice.runSmartSearch(globalQuery, { speak: false });
                    }
                  }}
                  placeholder={
                    voice.isListening
                      ? 'Listening... speak now'
                      : 'Search or speak...'
                  }
                  aria-label="Search products across all stores"
                  className={`w-full h-11 pl-10 ${
                    voice.isListening
                      ? 'pr-[116px] bg-[#FFFDF5] ring-2 ring-[#D9F238]'
                      : globalQuery
                        ? 'pr-20 bg-white'
                        : 'pr-12 bg-white'
                  } text-sm border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]`}
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                  {globalQuery && !voice.isListening && (
                    <button
                      type="button"
                      onClick={() => {
                        setGlobalQuery('');
                        setGlobalDeptFilter('all');
                        voice.clearSmartResult();
                      }}
                      aria-label="Clear search"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F7F5EE] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <VoiceMicButton
                    status={voice.status}
                    onClick={() => {
                      setSearchFocused(true);
                      voice.toggleMic();
                    }}
                    size="md"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Full-Viewport-Safe Global Search Dropdown (Mobile full width, Desktop centered) */}
          {showSearchDropdown && (
            <div
              role="region"
              aria-label="Global product search and navigation"
              className="absolute left-3.5 right-3.5 md:left-1/2 md:right-auto md:-translate-x-1/2 md:w-[540px] lg:w-[580px] top-[calc(100%+6px)] z-50 bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden max-h-[75dvh] flex flex-col"
            >
              <SmartSearchInlineBanner
                compact
                isListening={voice.isListening}
                isAnalyzing={voice.isAnalyzing}
                smartResult={voice.smartResult}
                smartError={voice.smartError}
                voiceOverEnabled={voice.voiceOverEnabled}
                ttsSupported={voice.ttsSupported}
                onToggleVoiceOver={voice.toggleVoiceOver}
                onClear={voice.clearSmartResult}
              />
              {!hasActiveQuery ? (
                <div className="divide-y divide-[#E2E8F0] overflow-y-auto">
                  {/* Recent Searches */}
                  <div className="p-4">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                        <History className="w-3.5 h-3.5 text-[#172554]" />
                        <span>Recent Searches</span>
                      </p>
                      {recentSearches.length > 0 && (
                        <button
                          type="button"
                          onClick={handleClearRecentSearches}
                          className="text-[11px] font-bold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Clear all
                        </button>
                      )}
                    </div>

                    {recentSearches.length === 0 ? (
                      <p className="text-xs text-[#6B7280]">
                        Your recent searches across Stationery, Print Studio, and Gifts will appear here for one-tap access.
                      </p>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        {recentSearches.map((term) => (
                          <div
                            key={term}
                            className="inline-flex items-center rounded-lg border border-[#CBD5E1] bg-[#F7F5EE] hover:border-[#111827] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setGlobalQuery(term);
                                setGlobalDeptFilter('all');
                                recordSearchTerm(term);
                              }}
                              className="px-2.5 py-1.5 text-xs font-bold text-[#111827] hover:text-[#1E40AF] cursor-pointer"
                            >
                              {term}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveRecentSearch(term)}
                              aria-label={`Remove ${term} from recent searches`}
                              className="pr-2 pl-0.5 py-1.5 text-[#6B7280] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Popular Categories */}
                  <div className="p-4 bg-[#FAF9F5]">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[#4B5563] mb-3">
                      <TrendingUp className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>Popular Categories</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {popularCategoriesWithCounts.map((cat) => {
                        const storeMeta = STORE_THEMES[cat.department];
                        return (
                          <div
                            key={cat.id}
                            className="group flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white border border-[#111827]/15 hover:border-[#111827] hover:bg-[#F7F5EE] transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setGlobalQuery(cat.query);
                                setGlobalDeptFilter(cat.department);
                                recordSearchTerm(cat.label);
                              }}
                              className="text-left min-w-0 flex-1 cursor-pointer"
                            >
                              <p className="text-xs font-extrabold text-[#111827] group-hover:text-[#1E40AF] truncate">
                                {cat.label}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#4B5563] truncate">
                                <span
                                  className="font-bold"
                                  style={{ color: storeMeta.accentHex }}
                                >
                                  {storeMeta.shortName}
                                </span>
                                <span aria-hidden="true"> · </span>
                                <span>{cat.itemCount} picks</span>
                              </p>
                            </button>
                            <Link
                              href={cat.href}
                              onClick={() => {
                                recordSearchTerm(cat.label);
                                setSearchFocused(false);
                                setMobileSearchOpen(false);
                              }}
                              aria-label={`Browse ${cat.label} in ${storeMeta.shortName}`}
                              className="w-8 h-8 rounded-lg border border-[#111827]/15 bg-[#F7F5EE] group-hover:bg-[#172554] group-hover:text-[#D9F238] flex items-center justify-center shrink-0 transition-colors"
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Department Filter Tabs */}
                  <div className="px-3.5 py-2.5 bg-[#F7F5EE] border-b-2 border-[#111827] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                    {(
                      [
                        { id: 'all', label: `All (${searchDeptCounts.all})` },
                        { id: 'stationery', label: `Stationery (${searchDeptCounts.stationery})` },
                        { id: 'printing', label: `Print (${searchDeptCounts.printing})` },
                        { id: 'gifts', label: `Gifts (${searchDeptCounts.gifts})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGlobalDeptFilter(tab.id)}
                        className={`px-3 py-1.5 text-[11px] font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          globalDeptFilter === tab.id
                            ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                            : 'bg-white text-[#111827] border-[#CBD5E1] hover:border-[#111827]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {/* Results List */}
                  <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
                    {filteredGlobalResults.length === 0 ? (
                      <div className="p-5 text-center space-y-3">
                        <div>
                          <p className="text-sm font-bold text-[#111827]">
                            No exact keyword match for &ldquo;{globalQuery}&rdquo;
                          </p>
                          <p className="text-xs text-[#4B5563] mt-1">
                            Press Enter or tap Smart Search below to search by budget, use case, or description:
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void voice.runSmartSearch(globalQuery, { speak: false })}
                          disabled={voice.isAnalyzing}
                          className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#172554] text-[#D9F238] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          <span>{voice.isAnalyzing ? 'Understanding...' : 'Run Smart Search'}</span>
                        </button>
                        <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                          {popularCategoriesWithCounts.slice(0, 4).map((cat) => (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => {
                                setGlobalQuery(cat.query);
                                setGlobalDeptFilter(cat.department);
                                recordSearchTerm(cat.label);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#F7F5EE] border border-[#111827]/20 hover:border-[#111827] text-xs font-bold text-[#111827] cursor-pointer"
                            >
                              {cat.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      filteredGlobalResults.slice(0, 8).map((prod) => {
                        const storeTheme = STORE_THEMES[prod.department];
                        const avail = isProductAvailable(prod);
                        return (
                          <Link
                            key={prod.id}
                            href={`${storeTheme.route}?product=${encodeURIComponent(prod.id)}`}
                            onClick={() => {
                              recordSearchTerm(globalQuery);
                              setSearchFocused(false);
                              setMobileSearchOpen(false);
                            }}
                            className="flex items-center gap-3 px-4 py-3 hover:bg-[#F7F5EE] transition-colors group"
                          >
                            <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-[#111827]/20 bg-[#F7F5EE] shrink-0">
                              <SafeProductImage
                                src={prod.image}
                                alt={prod.name}
                                className="object-cover"
                                sizes="48px"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-[#111827] group-hover:text-[#1E40AF] truncate">
                                {prod.name}
                              </p>
                              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#4B5563] truncate">
                                <span
                                  className="font-bold shrink-0"
                                  style={{ color: storeTheme.accentHex }}
                                >
                                  {storeTheme.shortName}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{prod.subcategory}</span>
                                {!avail && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-[#B91C1C] font-bold shrink-0">Sold Out</span>
                                  </>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="font-mono text-sm font-extrabold text-[#111827] tabular-nums">
                                {formatINR(prod.price)}
                              </p>
                              <span className="text-[10px] font-bold text-[#1E40AF] inline-flex items-center gap-0.5">
                                Open <ArrowUpRight className="w-3 h-3" />
                              </span>
                            </div>
                          </Link>
                        );
                      })
                    )}
                  </div>

                  {/* Quick Store Search Footer */}
                  {globalSearchMatches.length > 0 && (
                    <div className="px-4 py-2.5 bg-[#F7F5EE] border-t border-[#111827]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold shrink-0">
                      <span className="text-[#4B5563]">Filter full store:</span>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/stationery?q=${encodeURIComponent(globalQuery.trim())}`}
                          onClick={() => {
                            recordSearchTerm(globalQuery);
                            setSearchFocused(false);
                            setMobileSearchOpen(false);
                          }}
                          className="text-[#1E40AF] hover:underline whitespace-nowrap"
                        >
                          Stationery
                        </Link>
                        <Link
                          href={`/print?q=${encodeURIComponent(globalQuery.trim())}`}
                          onClick={() => {
                            recordSearchTerm(globalQuery);
                            setSearchFocused(false);
                            setMobileSearchOpen(false);
                          }}
                          className="text-[#0F766E] hover:underline whitespace-nowrap"
                        >
                          Print Studio
                        </Link>
                        <Link
                          href={`/gifts?q=${encodeURIComponent(globalQuery.trim())}`}
                          onClick={() => {
                            recordSearchTerm(globalQuery);
                            setSearchFocused(false);
                            setMobileSearchOpen(false);
                          }}
                          className="text-[#701A75] hover:underline whitespace-nowrap"
                        >
                          Gifts
                        </Link>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Non-Sticky Mobile & Tablet Quick Store Shortcut Strip (keeps sticky header under 10% height!) */}
      <nav
        aria-label="Quick store links"
        className="lg:hidden bg-white border-b-2 border-[#111827] px-3.5 sm:px-6 py-2.5"
      >
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <Link
            href="/stationery"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#EFF6FF] border border-[#1E40AF]/30 text-xs font-extrabold text-[#1E40AF] whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>Stationery</span>
          </Link>
          <Link
            href="/print"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F0FDFA] border border-[#0F766E]/30 text-xs font-extrabold text-[#0F766E] whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" />
            <span>Print Studio</span>
          </Link>
          <Link
            href="/gifts"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#FDF2F8] border border-[#701A75]/30 text-xs font-extrabold text-[#701A75] whitespace-nowrap shrink-0"
          >
            <Gift className="w-3.5 h-3.5 shrink-0" />
            <span>Gifts</span>
          </Link>
          <a
            href="#gwalior-contact"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F7F5EE] border border-[#111827]/20 text-xs font-bold text-[#111827] whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>Gwalior Shop</span>
          </a>
        </div>
      </nav>

      {/* True Colors Gwalior Hero Section (Live-Editable from Shopkeeper Store Designer) */}
      <section className="relative bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] overflow-hidden">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-10 lg:gap-12 items-center">
            {/* Hero Editorial Copy */}
            <div className="lg:col-span-7 space-y-5 sm:space-y-6">
              <div className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-mono font-bold uppercase tracking-[0.12em] text-[#D9F238]">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{design.heroLocationLine}</span>
              </div>

              <h1 className="font-display text-[2rem] sm:text-5xl lg:text-[54px] xl:text-[60px] font-extrabold tracking-tight leading-[1.06] [text-wrap:balance]">
                {design.heroHeadline}
              </h1>

              <p className="text-sm sm:text-lg text-[#E2E8F0] leading-relaxed max-w-[54ch]">
                {design.heroSubtext}
              </p>

              {/* Direct Store Entry CTAs (Full-width stacked buttons on phones, clean inline row on tablet/laptop/PC) */}
              <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                <Link
                  href="/stationery"
                  className="tactile-btn-lime inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span>{design.primaryCtaLabel}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
                <Link
                  href="/print"
                  className="tactile-btn inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#0F766E] text-white hover:bg-[#115E59] rounded-full whitespace-nowrap"
                >
                  <Printer className="w-4 h-4 shrink-0" />
                  <span>{design.secondaryCtaLabel}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
                <Link
                  href="/gifts"
                  className="tactile-btn inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#F5C6D6] text-[#111827] hover:bg-white rounded-full whitespace-nowrap"
                >
                  <Gift className="w-4 h-4 shrink-0" />
                  <span>{design.giftsCtaLabel}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" />
                </Link>
              </div>

              {/* Trust & Live Offer Metrics Strip */}
              <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-4 border-t border-white/15">
                <div>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-[#D9F238] tabular-nums">
                    18,400+
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Orders Delivered</p>
                </div>
                <div>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-white tabular-nums">
                    4.9★
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Customer Rating</p>
                </div>
                <div>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-[#F5C6D6] tabular-nums">
                    Up to {design.bulkOfferPercent}%
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Bulk Paper &amp; Print Off</p>
                </div>
                <div>
                  <p className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight">
                    {design.deliveryDaysLabel}
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">{design.deliveryDaysSubtext}</p>
                </div>
              </div>
            </div>

            {/* Hero Visual Showcase Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl border-2 border-[#111827] shadow-[6px_6px_0px_#D9F238] sm:shadow-[8px_8px_0px_#D9F238] overflow-hidden bg-[#F7F5EE]">
                <div className="relative aspect-[4/3] w-full">
                  <SafeProductImage
                    src={IMAGE_PRESETS.hero.src}
                    alt="True Colors Gwalior Stationery, Print & Gifts Craft Flat-Lay"
                    priority
                    className="object-cover"
                    sizes="(max-width: 768px) 94vw, (max-width: 1024px) 90vw, 42vw"
                  />
                </div>
                <div className="p-4 sm:p-5 bg-white text-[#111827] border-t-2 border-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0F766E]">
                      One Account · Three Focused Stores
                    </p>
                    <p className="text-sm font-extrabold text-[#111827] mt-0.5 leading-snug">
                      {profile.isSignedIn
                        ? `Welcome back, ${profile.fullName} — your address is ready in all 3 stores.`
                        : 'Sign in once here to auto-fill checkout across Stationery, Print & Gifts.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoginModalOpen(true)}
                    className="self-start sm:self-center min-h-[40px] px-4 py-2 rounded-full border-2 border-[#111827] bg-[#D9F238] text-[#111827] text-xs font-extrabold whitespace-nowrap hover:bg-[#172554] hover:text-white transition-colors cursor-pointer shrink-0"
                  >
                    {profile.isSignedIn ? 'Edit Profile' : 'Sign In'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Auto-Rotating Flipkart/Amazon-Style Live Sale Banner Carousel */}
      <SaleBannerCarousel banners={promo.banners} />

      {/* Three Completely Separate, Personalized Store Portals */}
      <section id="stores" className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="max-w-2xl">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#0F766E]">
              Pick a Section
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
              Three Focused Stores, One Account
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Office paper orders shouldn&apos;t get mixed up with custom T-shirts or wedding gifts.
              Each store keeps its own cart, filters, and order tracker while sharing your saved address.
            </p>
          </div>
          <div className="px-4 py-2.5 bg-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] text-xs font-bold text-[#111827] shrink-0">
            <span className="text-[#0F766E]">Separate Carts</span> · One Saved Address
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
          {STORE_PORTAL_CARDS.map((card) => {
            const theme = STORE_THEMES[card.key];
            const startPrice = storeStartingPrices[card.key];
            return (
              <article
                key={card.key}
                className="group bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden flex flex-col justify-between transition-transform duration-200 hover:-translate-y-1"
              >
                <div>
                  <div
                    className="h-2 w-full"
                    style={{ backgroundColor: card.accentBg }}
                    aria-hidden="true"
                  />
                  <div className="relative aspect-[16/10] w-full bg-[#F7F5EE] border-b-2 border-[#111827] overflow-hidden">
                    <SafeProductImage
                      src={IMAGE_PRESETS[card.imageKey].src}
                      alt={card.title}
                      className="object-cover group-hover:scale-[1.04] transition-transform duration-300"
                      sizes="(max-width: 1024px) 100vw, 33vw"
                    />
                    <span
                      className="absolute bottom-3 left-3 px-3 py-1 rounded-md border-2 border-[#111827] text-[11px] font-mono font-extrabold text-white shadow-[2px_2px_0px_#111827]"
                      style={{ backgroundColor: card.accentBg }}
                    >
                      Starts at {formatINR(startPrice)}
                    </span>
                  </div>

                  <div className="p-6">
                    <p
                      className="text-[11px] font-mono font-bold uppercase tracking-wider"
                      style={{ color: card.accentText }}
                    >
                      {card.eyebrow}
                    </p>
                    <h3 className="mt-1.5 font-display text-2xl font-extrabold text-[#111827]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm text-[#4B5563] leading-relaxed">
                      {card.summary}
                    </p>

                    <ul className="mt-4 space-y-2">
                      {card.highlights.map((hl) => (
                        <li
                          key={hl}
                          className="flex items-start gap-2 text-xs font-bold text-[#111827]"
                        >
                          <CheckCircle2
                            className="w-4 h-4 shrink-0 mt-0.5"
                            style={{ color: card.accentText }}
                          />
                          <span>{hl}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="px-6 pb-6 pt-2">
                  <Link
                    href={theme.route}
                    className="tactile-btn w-full py-3 px-5 rounded-full text-xs font-extrabold uppercase tracking-wider text-white flex items-center justify-center gap-2"
                    style={{ backgroundColor: card.accentBg }}
                  >
                    <span>Enter {theme.shortName}</span>
                    <ArrowUpRight className="w-4 h-4 stroke-[2.5]" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Between-Section Live Offer Strip #1 */}
      <MidSectionPromoBar
        eyebrow={`Bulk Paper Offer · Up to ${design.bulkOfferPercent}% Off`}
        title={design.bulkOfferStripTitle}
        ctaLabel={design.bulkOfferStripCta}
        targetStore="stationery"
        tone="lime"
      />

      {/* Why True Colors — Lazy-Loaded Staggered Entrance + Hover Scale-Up Grid */}
      <section
        id="bulk-value"
        ref={whySentinelRef}
        className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-18 [content-visibility:auto] [contain-intrinsic-size:1px_560px]"
      >
        {whySectionVisible ? (
          <WhyTrueColorsSection bulkOfferPercent={design.bulkOfferPercent} />
        ) : (
          <WhySectionSkeleton />
        )}
      </section>

      {/* Between-Section Live Offer Strip #2 */}
      <MidSectionPromoBar
        eyebrow="Custom Print Desk"
        title="Add your college club name, business logo, or a personal line — preview it live before you order."
        ctaLabel="Open Print Studio"
        targetStore="printing"
        tone="lilac"
      />

      {/* Customer Reviews Showcase */}
      <section className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-18 [content-visibility:auto] [contain-intrinsic-size:1px_540px]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#701A75]">
              Customer Reviews
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827]">
              What Buyers Say About Us
            </h2>
          </div>
          <p className="text-xs font-semibold text-[#4B5563] inline-flex items-center gap-1.5">
            <Camera className="w-4 h-4 text-[#0F766E]" />
            <span>Buyers can attach real product photos on every item page</span>
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredReviews.map((rev) => (
            <article
              key={rev.id}
              className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < rev.rating
                            ? 'fill-[#CA8A04] text-[#CA8A04]'
                            : 'text-[#CBD5E1]'
                        }`}
                      />
                    ))}
                  </div>
                  <Link
                    href={rev.storeRoute}
                    className="text-[11px] font-mono font-bold uppercase text-[#1E40AF] hover:underline"
                  >
                    {rev.storeLabel}
                  </Link>
                </div>

                <p className="mt-3 text-sm text-[#111827] leading-relaxed font-medium">
                  &ldquo;{rev.comment}&rdquo;
                </p>

                {rev.photos && rev.photos.length > 0 && (
                  <div className="mt-3 flex items-center gap-2">
                    {rev.photos.map((photo, idx) => (
                      <div
                        key={idx}
                        className="relative w-14 h-14 rounded-lg overflow-hidden border-2 border-[#111827] bg-[#F7F5EE]"
                      >
                        <SafeProductImage
                          src={photo}
                          alt={`Customer photo by ${rev.author}`}
                          className="object-cover"
                          sizes="56px"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#111827]/12 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-extrabold text-[#111827]">{rev.author}</p>
                  <p className="text-[#4B5563]">{rev.role}</p>
                </div>
                <span className="text-[11px] font-mono text-[#6B7280] truncate max-w-[140px]">
                  {rev.productName}
                </span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Between-Section Live Offer Strip #3 */}
      <MidSectionPromoBar
        eyebrow="Festive & Corporate Gifts"
        title="Ready-to-Gift hampers & engraved keepsakes with complimentary 300gsm cotton gift-note printing."
        ctaLabel="Explore Gifts Store"
        targetStore="gifts"
        tone="rose"
      />

      {/* Gwalior Shop & Contact Hub */}
      <section
        id="gwalior-contact"
        className="bg-white border-b-2 border-[#111827] [content-visibility:auto] [contain-intrinsic-size:1px_460px]"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#0F766E]">
                Visit Our Shop in Gwalior
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
                True Colors, City Centre, Gwalior
              </h2>
              <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
                Drop by our shop in Lashkar to feel paper samples, place urgent school or
                coaching bulk orders, or pick up custom printed T-shirts and gift boxes directly.
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <a
                  href={`tel:${legal.supportPhone.replace(/\s+/g, '')}`}
                  className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider bg-[#172554] text-[#F7F5EE] hover:bg-[#0F766E] rounded-full"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call Gwalior Desk</span>
                </a>
                <a
                  href={`mailto:${legal.supportEmail}`}
                  className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Bulk Quote Email</span>
                </a>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-[#F7F5EE] border-2 border-[#111827] shadow-[4px_4px_0px_#111827]">
                <MapPin className="w-5 h-5 text-[#1E40AF] mb-2.5" />
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                  Studio &amp; Pickup Address
                </p>
                <p className="mt-1.5 text-sm font-extrabold text-[#111827] leading-relaxed">
                  {legal.registeredAddress}
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#F7F5EE] border-2 border-[#111827] shadow-[4px_4px_0px_#111827]">
                <Phone className="w-5 h-5 text-[#0F766E] mb-2.5" />
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                  Phone &amp; Support Email
                </p>
                <p className="mt-1.5 font-mono text-sm font-extrabold text-[#111827]">
                  {legal.supportPhone}
                </p>
                <p className="mt-0.5 text-sm font-bold text-[#1E40AF]">
                  {legal.supportEmail}
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#F7F5EE] border-2 border-[#111827] shadow-[4px_4px_0px_#111827]">
                <Clock className="w-5 h-5 text-[#701A75] mb-2.5" />
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                  Studio &amp; Dispatch Hours
                </p>
                <p className="mt-1.5 text-sm font-extrabold text-[#111827]">
                  {design.deliveryDaysLabel}
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  {design.deliveryDaysSubtext}
                </p>
              </div>

              <div className="p-5 rounded-2xl bg-[#F7F5EE] border-2 border-[#111827] shadow-[4px_4px_0px_#111827]">
                <ShieldCheck className="w-5 h-5 text-[#172554] mb-2.5" />
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-[#4B5563]">
                  GST &amp; Business Compliance
                </p>
                <p className="mt-1.5 font-mono text-sm font-extrabold text-[#111827]">
                  GSTIN: {legal.gstin}
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">{legal.legalBusinessName}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Lazy-Loaded Instant Collapsible FAQ */}
      <div ref={faqSentinelRef} className="min-h-[260px]">
        {faqSectionVisible && (
          <FaqSection
            bulkOfferPercent={design.bulkOfferPercent}
            deliveryDaysLabel={design.deliveryDaysLabel}
            deliveryDaysSubtext={design.deliveryDaysSubtext}
            freeShippingAbove={design.freeShippingAbove}
          />
        )}
      </div>

      {/* Public Landing Footer (Zero Shopkeeper Link) */}
      <footer className="bg-[#0F172A] text-[#E2E8F0] border-t-2 border-[#111827]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-xl font-extrabold text-[#D9F238]">
              True Colors
            </p>
            <p className="text-xs text-[#94A3B8] mt-1">
              Color, Craft and Print from Gwalior · {legal.legalBusinessName}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-xs font-bold">
            <Link href="/stationery" className="py-1 hover:text-[#D9F238] transition-colors">
              Stationery Store
            </Link>
            <Link href="/print" className="py-1 hover:text-[#D9F238] transition-colors">
              Print Studio
            </Link>
            <Link href="/gifts" className="py-1 hover:text-[#D9F238] transition-colors">
              Gifts Store
            </Link>
            <span className="hidden sm:inline text-white/25" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="py-1 hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="py-1 hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => openLegal('refunds')}
              className="py-1 hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Returns
            </button>
            <button
              type="button"
              onClick={() => openLegal('shipping')}
              className="py-1 hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Shipping &amp; GST
            </button>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-start">
            <p className="text-[11px] font-mono text-[#94A3B8]">
              Created by Dhruv Gupta
            </p>
          </div>
        </div>
      </footer>

      {/* Toast Feedback */}
      {quickToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-24px)] px-5 py-2.5 bg-[#172554] text-[#D9F238] border-2 border-[#111827] rounded-full shadow-[4px_4px_0px_#111827] text-xs font-extrabold text-center"
        >
          {quickToast}
        </div>
      )}

      {/* Lazy-Loaded Modals — Zero JS parsed until opened */}
      {loginModalOpen && (
        <UnifiedLoginModal
          isOpen={loginModalOpen}
          profile={profile}
          onSaveProfile={(next) => {
            setProfile(next);
            saveCustomerProfile(next);
            showToast(
              `Signed in as ${next.fullName} — synced across Stationery, Print Studio & Gifts`
            );
          }}
          onSignOut={() => {
            const cleared: UnifiedCustomerProfile = {
              ...DEFAULT_CUSTOMER_PROFILE,
              isSignedIn: false,
            };
            setProfile(cleared);
            saveCustomerProfile(cleared);
            showToast('Signed out of True Colors');
          }}
          onOpenOrderTracker={() => {
            setTrackerOrderId(null);
            setTrackerModalOpen(true);
          }}
          onClose={() => setLoginModalOpen(false)}
        />
      )}

      {trackerModalOpen && (
        <OrderTrackerModal
          isOpen={trackerModalOpen}
          orders={allStoreOrders}
          initialOrderId={trackerOrderId}
          profile={profile}
          defaultDepartment="all"
          onOpenProfile={() => setLoginModalOpen(true)}
          onClose={() => setTrackerModalOpen(false)}
        />
      )}

      {wishlistModalOpen && (
        <WishlistModal
          isOpen={wishlistModalOpen}
          catalog={catalog}
          wishlists={allWishlists}
          onClose={() => setWishlistModalOpen(false)}
          onRemoveItem={(store, productId) => {
            const next = removeProductFromStoreWishlist(store, productId);
            setAllWishlists(next);
            showToast(`Removed from ${STORE_THEMES[store].shortName} wishlist`);
          }}
          onClearWishlists={(target) => {
            const next = clearStoreOrAllWishlists(target);
            setAllWishlists(next);
            showToast(
              target === 'all'
                ? 'Cleared all saved wishlist items'
                : `Cleared ${STORE_THEMES[target].shortName} wishlist`
            );
          }}
        />
      )}

      {legalModalOpen && (
        <LegalPolicyModal
          isOpen={legalModalOpen}
          initialTab={legalTab}
          legal={legal}
          onClose={() => setLegalModalOpen(false)}
        />
      )}
    </div>
  );
}
