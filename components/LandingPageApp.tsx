'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  Printer,
  Gift,
  User,
  UserCheck,
  ShieldCheck,
  Truck,
  Calculator,
  Sparkles,
  MapPin,
  Phone,
  Mail,
  Clock,
  Star,
  CheckCircle2,
  Award,
  Camera,
  Search,
  X,
  History,
  TrendingUp,
} from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import UnifiedLoginModal from './UnifiedLoginModal';
import OrderTrackerModal from './OrderTrackerModal';
import OrderNotificationBell from './OrderNotificationBell';
import type { OrderNotification } from './OrderAlertToast';
import LegalPolicyModal, { type LegalTabId } from './LegalPolicyModal';
import FaqSection from './FaqSection';
import {
  LiveSaleTicker,
  SaleBannerCarousel,
  MidSectionPromoBar,
} from './PromoStripAndCarousel';
import {
  DEFAULT_LEGAL_CONFIG,
  DEFAULT_PROMO_CONFIG,
  IMAGE_PRESETS,
  PRODUCTS,
  STORE_THEMES,
  formatINR,
  getApprovedReviews,
  isProductAvailable,
  type Department,
  type OrderRecord,
  type Product,
  type PromoConfig,
  type StoreLegalConfig,
} from '@/lib/catalog';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  addRecentSearch,
  getStoreOrdersKey,
  readAllStoresOrders,
  readCustomerProfile,
  readRecentSearches,
  readStoredCatalog,
  readStoredLegal,
  readStoredNotifications,
  readStoredPromo,
  saveCustomerProfile,
  saveRecentSearches,
  saveStoredNotifications,
  syncOrderStatusChangeNotifications,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';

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

const WHY_TRUE_COLORS_ITEMS = [
  {
    id: 'gst',
    icon: ShieldCheck,
    iconColor: '#0F766E',
    title: '100% GST Tax Invoices',
    body: 'Compliant MP GSTIN invoices on every purchase for smooth Input Tax Credit.',
  },
  {
    id: 'delivery',
    icon: Truck,
    iconColor: '#1E40AF',
    title: 'Fast Gwalior & Pan-India Delivery',
    body: 'Same-day dispatch in Gwalior city & free express shipping over ₹999 nationwide.',
  },
  {
    id: 'tier',
    icon: Calculator,
    iconColor: '#701A75',
    title: 'Live Tier Recommender',
    body: 'Automatically nudges you when adding just a few more units saves big.',
  },
  {
    id: 'quality',
    icon: Award,
    iconColor: '#CA8A04',
    title: 'Zero Print-Defect Guarantee',
    body: 'Every print order passes manual quality check at our Gwalior studio before packing.',
  },
] as const;

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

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
    eyebrow: 'Dedicated Store 01 · Royal Indigo',
    title: 'Stationery & Bulk Paper',
    summary:
      '120gsm archival notebooks, fountain pens, desk organizers, and high-brightness A4 copier paper with live 500 vs 2,000+ sheet bulk slab calculators.',
    highlights: [
      'Smart Bulk Calculator (Save up to 24%)',
      'School, Coaching & Office Packs',
      'Separate Stationery Cart & GST Invoices',
    ],
    accentBg: '#1E40AF',
    accentText: '#1E40AF',
    chipBg: '#EFF6FF',
  },
  {
    key: 'printing',
    imageKey: 'apparel',
    eyebrow: 'Dedicated Store 02 · Botanical Teal',
    title: 'Custom Print Studio',
    summary:
      'Live interactive print preview for cotton tees, ceramic mugs, canvas totes, letterpress visiting cards, and corporate merchandise—printed in Gwalior.',
    highlights: [
      'Type Text or Upload Logo — Preview Live',
      'Zero Minimum Order Quantity',
      'Dedicated Print Queue & Order Tracking',
    ],
    accentBg: '#0F766E',
    accentText: '#0F766E',
    chipBg: '#F0FDFA',
  },
  {
    key: 'gifts',
    imageKey: 'gifts',
    eyebrow: 'Dedicated Store 03 · Deep Plum',
    title: 'Curated & Custom Gifts',
    summary:
      'Thoughtful Ready-to-Gift festive boxes and personalized keepsakes with free 300gsm cotton gift-note printing and price-hidden presentation sleeves.',
    highlights: [
      'Ready-to-Gift vs Custom Engraved Modes',
      'Complimentary Printed Cotton Gift Note',
      'Separate Gifts Cart for Hassle-Free Checkout',
    ],
    accentBg: '#701A75',
    accentText: '#701A75',
    chipBg: '#FDF2F8',
  },
];

export default function LandingPageApp() {
  const [catalog, setCatalog] = useState<Product[]>(PRODUCTS);
  const [promo, setPromo] = useState<PromoConfig>(DEFAULT_PROMO_CONFIG);
  const [legal, setLegal] = useState<StoreLegalConfig>(DEFAULT_LEGAL_CONFIG);
  const [profile, setProfile] = useState<UnifiedCustomerProfile>(DEFAULT_CUSTOMER_PROFILE);

  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [trackerModalOpen, setTrackerModalOpen] = useState(false);
  const [trackerOrderId, setTrackerOrderId] = useState<string | null>(null);
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTabId>('privacy');
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const [allStoreOrders, setAllStoreOrders] = useState<OrderRecord[]>([]);
  const [orderNotifications, setOrderNotifications] = useState<OrderNotification[]>([]);
  const prevOrderStatusMapRef = useRef<Record<string, 1 | 2 | 3 | 4>>({});

  // Global cross-department search state (Stationery, Print Studio, Gifts)
  const [globalQuery, setGlobalQuery] = useState('');
  const [globalDeptFilter, setGlobalDeptFilter] = useState<'all' | Department>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  // Hydrate shared catalog, live promos, Gwalior legal config, recent searches, orders, notifications, and unified single login
  useEffect(() => {
    void Promise.resolve().then(() => {
      const loadedOrders = readAllStoresOrders();
      const initialStatusMap: Record<string, 1 | 2 | 3 | 4> = {};
      for (const ord of loadedOrders) {
        initialStatusMap[ord.orderId] = ord.statusStep;
      }
      prevOrderStatusMapRef.current = initialStatusMap;

      setCatalog(readStoredCatalog());
      setPromo(readStoredPromo());
      setLegal(readStoredLegal());
      setProfile(readCustomerProfile());
      setRecentSearches(readRecentSearches());
      setAllStoreOrders(loadedOrders);
      setOrderNotifications(readStoredNotifications());
    });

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
      else if (e.key === SHARED_STORAGE_KEYS.profile) setProfile(readCustomerProfile());
      else if (e.key === SHARED_STORAGE_KEYS.recentSearches) {
        setRecentSearches(readRecentSearches());
      } else if (
        e.key === SHARED_STORAGE_KEYS.notifications ||
        (e.key && watchedOrderKeys.has(e.key))
      ) {
        const freshOrders = readAllStoresOrders();
        setAllStoreOrders(freshOrders);
        const { notifications: syncedNotes, nextStatusMap } =
          syncOrderStatusChangeNotifications(freshOrders, prevOrderStatusMapRef.current);
        prevOrderStatusMapRef.current = nextStatusMap;
        setOrderNotifications(syncedNotes);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Close global search dropdown on outside click or Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchFocused(false);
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

  // Real-time cross-department product search across Stationery, Print Studio & Gifts
  const globalSearchMatches = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return [];
    return catalog.filter((p) => {
      const specsText = p.specs.map((s) => `${s.label} ${s.value}`).join(' ');
      const haystack =
        `${p.name} ${p.sku} ${p.departmentLabel} ${p.subcategory} ${p.shortDescription} ${p.description} ${specsText}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [catalog, globalQuery]);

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
  const showSearchDropdown = searchFocused;

  const showToast = (msg: string) => {
    setQuickToast(msg);
    setTimeout(() => {
      setQuickToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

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

  const openLegal = (tab: LegalTabId) => {
    setLegalTab(tab);
    setLegalModalOpen(true);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col">
        {/* Live Flipkart/Amazon-Style Scrolling Offers & Sale Ticker */}
        <LiveSaleTicker items={promo.tickerItems} variant="dark" />

      {/* Clean Landing Header — Global Cross-Store Search + Direct Store Links + Single Login */}
      <header className="sticky top-0 z-40 bg-[#F7F5EE]/95 backdrop-blur-md border-b-2 border-[#111827]">
        <div
          ref={searchBoxRef}
          className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="h-16 sm:h-[74px] flex items-center justify-between gap-3 lg:gap-6">
            {/* True Colors Brand Wordmark */}
            <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
              <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#172554] border-2 border-[#111827] shadow-[3px_3px_0px_#D9F238] flex items-center justify-center font-display text-base sm:text-lg font-extrabold text-[#D9F238] group-hover:scale-105 transition-transform">
                TC
              </span>
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#111827] whitespace-nowrap leading-none">
                True Colors
              </span>
            </Link>

            {/* Global Search Input (Filters across Stationery, Print Studio & Gifts) */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalQuery.trim().length >= 2) {
                    recordSearchTerm(globalQuery);
                  }
                }}
                placeholder="Search notebooks, paper, tees, mugs, gifts..."
                aria-label="Search products across Stationery, Print Studio, and Gifts"
                className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm bg-white border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
              {globalQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalQuery('');
                    setGlobalDeptFilter('all');
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F7F5EE] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Live Cross-Department Dropdown: Recent Searches + Popular Categories + Instant Results */}
              <AnimatePresence>
                {showSearchDropdown && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.16, ease: REVEAL_EASE }}
                    role="region"
                    aria-label="Global product search and navigation"
                    className="absolute left-0 right-0 sm:w-[490px] lg:w-[550px] top-[calc(100%+8px)] z-50 bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden"
                  >
                    {!hasActiveQuery ? (
                      <div className="divide-y divide-[#E2E8F0]">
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
                                    }}
                                    aria-label={`Browse ${cat.label} in ${storeMeta.shortName}`}
                                    className="w-7 h-7 rounded-lg border border-[#111827]/15 bg-[#F7F5EE] group-hover:bg-[#172554] group-hover:text-[#D9F238] flex items-center justify-center shrink-0 transition-colors"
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
                        <div className="px-3.5 py-2.5 bg-[#F7F5EE] border-b-2 border-[#111827] flex items-center gap-1.5 overflow-x-auto">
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
                              className={`px-3 py-1 text-[11px] font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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
                        <div className="max-h-[360px] overflow-y-auto divide-y divide-[#E2E8F0]">
                          {filteredGlobalResults.length === 0 ? (
                            <div className="p-5 text-center space-y-3">
                              <div>
                                <p className="text-sm font-bold text-[#111827]">
                                  No products matching &ldquo;{globalQuery}&rdquo;
                                </p>
                                <p className="text-xs text-[#4B5563] mt-1">
                                  Try one of our popular categories below:
                                </p>
                              </div>
                              <div className="flex flex-wrap justify-center gap-1.5">
                                {popularCategoriesWithCounts.slice(0, 4).map((cat) => (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => {
                                      setGlobalQuery(cat.query);
                                      setGlobalDeptFilter(cat.department);
                                      recordSearchTerm(cat.label);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#F7F5EE] border border-[#111827]/20 hover:border-[#111827] text-xs font-bold text-[#111827] cursor-pointer"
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
                                  }}
                                  className="flex items-center gap-3.5 px-4 py-3 hover:bg-[#F7F5EE] transition-colors group"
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
                                        className="font-bold"
                                        style={{ color: storeTheme.accentHex }}
                                      >
                                        {storeTheme.shortName}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate">{prod.subcategory}</span>
                                      {!avail && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="text-[#B91C1C] font-bold">Sold Out</span>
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
                          <div className="px-4 py-2.5 bg-[#F7F5EE] border-t border-[#111827]/15 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                            <span className="text-[#4B5563]">Filter full store:</span>
                            <div className="flex items-center gap-3">
                              <Link
                                href={`/stationery?q=${encodeURIComponent(globalQuery.trim())}`}
                                onClick={() => {
                                  recordSearchTerm(globalQuery);
                                  setSearchFocused(false);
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
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Direct Store Navigation Links */}
            <nav
              aria-label="True Colors stores"
              className="hidden xl:flex items-center gap-5 text-sm font-semibold text-[#111827]"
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
                Gwalior Studio
              </a>
            </nav>

            {/* Order Notifications Bell + Track Order + Single Unified Customer Login Trigger */}
            <div className="flex items-center gap-2 shrink-0">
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
                onClick={() => {
                  setTrackerOrderId(null);
                  setTrackerModalOpen(true);
                }}
                aria-label="Track your True Colors order"
                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2.5 rounded-full bg-white border-2 border-[#111827] text-xs font-extrabold text-[#111827] hover:bg-[#D9F238] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                className={`tactile-btn inline-flex items-center gap-2 px-3.5 sm:px-5 py-2.5 rounded-full text-xs font-extrabold uppercase tracking-wider whitespace-nowrap cursor-pointer ${
                  profile.isSignedIn
                    ? 'bg-[#D9F238] text-[#111827] hover:bg-[#E5D4FF]'
                    : 'bg-[#172554] text-[#F7F5EE] hover:bg-[#0F766E]'
                }`}
              >
                {profile.isSignedIn ? (
                  <>
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span className="max-w-[96px] truncate hidden sm:inline">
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
        </div>
      </header>

      {/* Elaborate True Colors Gwalior Hero Section */}
      <section className="relative bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] overflow-hidden">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Editorial Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/25 text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#D9F238]">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Direct from City Centre, Gwalior · Shipping Pan-India</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[62px] font-extrabold tracking-tight leading-[1.03] [text-wrap:balance]">
                Color, Craft and Print from Gwalior
              </h1>

              <p className="text-base sm:text-lg text-[#E2E8F0] leading-relaxed max-w-[56ch]">
                Welcome to <strong className="text-white">True Colors</strong>—three
                dedicated, deeply personalized stores under one unified login. Shop
                everyday &amp; bulk stationery, preview custom prints live, or send
                ready-to-gift hampers at honest press-direct Indian prices.
              </p>

              {/* Direct Store Entry CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/stationery"
                  className="tactile-btn-lime inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] hover:bg-white rounded-full"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Stationery Store</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/print"
                  className="tactile-btn inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#0F766E] text-white hover:bg-[#115E59] rounded-full"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Studio</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/gifts"
                  className="tactile-btn inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-[#F5C6D6] text-[#111827] hover:bg-white rounded-full"
                >
                  <Gift className="w-4 h-4" />
                  <span>Gifts Store</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>

              {/* Psychological Trust & Value Metrics Strip */}
              <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-white/15">
                <div>
                  <p className="font-display text-2xl font-extrabold text-[#D9F238] tabular-nums">
                    18,400+
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Orders Delivered</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                    4.9★
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Verified Customer Rating</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold text-[#F5C6D6] tabular-nums">
                    Up to 24%
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Bulk Paper &amp; Print Off</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-extrabold text-white">
                    Same Day
                  </p>
                  <p className="text-xs text-[#CBD5E1] mt-0.5">Gwalior Local Dispatch</p>
                </div>
              </div>
            </div>

            {/* Hero Visual Showcase Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-2xl border-2 border-[#111827] shadow-[8px_8px_0px_#D9F238] overflow-hidden bg-[#F7F5EE]">
                <div className="relative aspect-[4/3] w-full">
                  <SafeProductImage
                    src={IMAGE_PRESETS.hero.src}
                    alt="True Colors Gwalior Stationery, Print & Gifts Craft Flat-Lay"
                    priority
                    className="object-cover"
                    sizes="(max-width: 1024px) 100vw, 42vw"
                  />
                </div>
                <div className="p-4 sm:p-5 bg-white text-[#111827] border-t-2 border-[#111827] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0F766E]">
                      One Account · Three Focused Stores
                    </p>
                    <p className="text-sm font-extrabold text-[#111827] mt-0.5">
                      {profile.isSignedIn
                        ? `Welcome back, ${profile.fullName} — your address is ready in all 3 stores.`
                        : 'Sign in once here to auto-fill checkout across Stationery, Print & Gifts.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoginModalOpen(true)}
                    className="px-3.5 py-2 rounded-full border-2 border-[#111827] bg-[#D9F238] text-[#111827] text-xs font-extrabold whitespace-nowrap hover:bg-[#172554] hover:text-white transition-colors cursor-pointer shrink-0"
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
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, ease: REVEAL_EASE }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#0F766E]">
              Choose Your Dedicated Store
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
              Three Tailored Stores. Zero Clutter.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Buying school paper shouldn&apos;t mix with custom team tees or wedding gifts.
              Each store opens its own personalized experience, filters, cart, and order
              tracker—while sharing your single True Colors login.
            </p>
          </div>
          <div className="px-4 py-2.5 bg-white border-2 border-[#111827] rounded-xl shadow-[3px_3px_0px_#111827] text-xs font-bold text-[#111827] shrink-0">
            <span className="text-[#0F766E]">100% Isolated Carts</span> · Shared Name &amp; Address
          </div>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
          {STORE_PORTAL_CARDS.map((card, idx) => {
            const theme = STORE_THEMES[card.key];
            const startPrice = storeStartingPrices[card.key];
            return (
              <motion.article
                key={card.key}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{
                  duration: 0.5,
                  delay: idx * 0.1,
                  ease: REVEAL_EASE,
                }}
                whileHover={{ y: -4 }}
                className="group bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden flex flex-col justify-between"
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
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* Between-Section Live Offer Strip #1 */}
      <MidSectionPromoBar
        eyebrow="Smart Bulk Paper Deal"
        title="Ordering 2,000+ sheets for coaching, school, or office? Unlock up to 24% instant bulk slab savings!"
        ctaLabel="Open Bulk Paper Calculator"
        targetStore="stationery"
        tone="lime"
      />

      {/* Why True Colors — Psychological Value & Smart Bulk Advantage */}
      <section
        id="bulk-value"
        className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-18"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: REVEAL_EASE }}
              className="space-y-4"
            >
              <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#1E40AF]">
                Why True Colors · Honest Press-Direct Pricing
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
                Buy Smarter: Why 2,000 Sheets Beats Buying 500 at a Time
              </h2>
              <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
                Whether you run a coaching institute in Lashkar, a school office in Gwalior,
                or a growing Indian startup, our built-in Bulk Calculator shows the exact
                per-ream drop before you add to cart—so you never overpay for small packs.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {WHY_TRUE_COLORS_ITEMS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 22 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.08,
                      ease: REVEAL_EASE,
                    }}
                    whileHover={{ y: -3 }}
                    className="bg-white border-2 border-[#111827] rounded-2xl p-4 shadow-[4px_4px_0px_#111827]"
                  >
                    <Icon className="w-5 h-5 mb-2" style={{ color: item.iconColor }} />
                    <h3 className="font-display text-base font-extrabold text-[#111827]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">
                      {item.body}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Interactive Comparison Card: 500 vs 2,000 vs 5,000 Sheets */}
          <motion.div
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.55, delay: 0.12, ease: REVEAL_EASE }}
            className="lg:col-span-6"
          >
            <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#111827] overflow-hidden">
              <div className="px-6 py-4 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D9F238]">
                    Live Example · 75 GSM Bright A4 Copier Paper
                  </p>
                  <h3 className="font-display text-xl font-extrabold mt-0.5">
                    Smart Bulk Slab Breakdown
                  </h3>
                </div>
                <Sparkles className="w-6 h-6 text-[#D9F238]" />
              </div>

              <div className="p-6 space-y-3.5">
                <div className="p-4 rounded-xl border-2 border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono font-bold uppercase text-[#64748B]">
                      Standard Pack
                    </p>
                    <p className="font-display text-lg font-extrabold text-[#111827]">
                      1 Ream (500 Sheets)
                    </p>
                    <p className="text-xs text-[#4B5563]">Good for light home printing</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-extrabold text-[#111827] tabular-nums">₹340</p>
                    <p className="text-[11px] font-mono text-[#64748B] tabular-nums">₹340 / ream</p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border-2 border-[#111827] bg-[#D9F238]/35 shadow-[3px_3px_0px_#111827] flex items-center justify-between gap-4">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-[#172554] text-[#D9F238] text-[10px] font-mono font-extrabold uppercase">
                      Recommended Value · Save 10%
                    </span>
                    <p className="font-display text-lg font-extrabold text-[#111827] mt-1">
                      5 Reams (2,500 Sheets)
                    </p>
                    <p className="text-xs text-[#111827] font-medium">
                      Free express shipping unlocked + GST invoice
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-extrabold text-[#0F766E] tabular-nums">₹1,530</p>
                    <p className="text-[11px] font-mono font-bold text-[#0F766E] tabular-nums">
                      ₹306 / ream · Save ₹170
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-xl border-2 border-[#1E40AF] bg-[#EFF6FF] flex items-center justify-between gap-4">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded bg-[#1E40AF] text-white text-[10px] font-mono font-extrabold uppercase">
                      Institutional Box · Save 18%–24%
                    </span>
                    <p className="font-display text-lg font-extrabold text-[#111827] mt-1">
                      10–25 Reams (5,000+ Sheets)
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      Best for schools, coaching centres &amp; offices
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-extrabold text-[#1E40AF] tabular-nums">
                      From ₹258/ream
                    </p>
                    <p className="text-[11px] font-mono font-bold text-[#1E40AF] tabular-nums">
                      Up to ₹2,050 saved
                    </p>
                  </div>
                </div>

                <Link
                  href="/stationery"
                  className="tactile-btn w-full py-3 px-5 rounded-full bg-[#172554] hover:bg-[#1E40AF] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 mt-2"
                >
                  <span>Try Live Calculator in Stationery Store</span>
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Between-Section Live Offer Strip #2 */}
      <MidSectionPromoBar
        eyebrow="Live Print Studio"
        title="Type your college club, startup logo, or custom gift name — preview live before you place your order."
        ctaLabel="Launch Custom Print Studio"
        targetStore="printing"
        tone="lilac"
      />

      {/* Verified Customer Stories & Photo Reviews Showcase */}
      <section className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#701A75]">
              Verified Buyers &amp; Photo Reviews
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827]">
              Loved Across Gwalior &amp; India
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

      {/* Gwalior Studio & Contact Hub — EXCLUSIVELY on the Landing Page */}
      <section
        id="gwalior-contact"
        className="bg-white border-b-2 border-[#111827]"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#0F766E]">
                Visit or Contact Our Flagship Studio
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
                Rooted in Gwalior, Madhya Pradesh
              </h2>
              <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
                Every paper ream, custom printed tee, and ribbon-wrapped gift box is
                inspected and dispatched from our City Centre, Lashkar studio. Walk in for
                paper samples, urgent coaching bulk orders, or custom wedding &amp;
                corporate print runs.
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
                  Mon – Sat · 10:00 AM – 8:30 PM IST
                </p>
                <p className="mt-0.5 text-xs text-[#4B5563]">
                  Same-day dispatch on orders before 4:00 PM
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

      {/* Collapsible Institutional & Shipping FAQ */}
      <FaqSection />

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

          <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
            <Link href="/stationery" className="hover:text-[#D9F238] transition-colors">
              Stationery Store
            </Link>
            <Link href="/print" className="hover:text-[#D9F238] transition-colors">
              Print Studio
            </Link>
            <Link href="/gifts" className="hover:text-[#D9F238] transition-colors">
              Gifts Store
            </Link>
            <span className="text-white/25" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => openLegal('refunds')}
              className="hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Returns
            </button>
            <button
              type="button"
              onClick={() => openLegal('shipping')}
              className="hover:text-[#D9F238] transition-colors cursor-pointer"
            >
              Shipping &amp; GST
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Feedback */}
      {quickToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-[#172554] text-[#D9F238] border-2 border-[#111827] rounded-full shadow-[4px_4px_0px_#111827] text-xs font-extrabold"
        >
          {quickToast}
        </div>
      )}

      {/* Unified Single Login Modal */}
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

      {/* Cross-Store Real-Time Order Tracker Modal */}
      <OrderTrackerModal
        isOpen={trackerModalOpen}
        orders={allStoreOrders}
        initialOrderId={trackerOrderId}
        profile={profile}
        defaultDepartment="all"
        onOpenProfile={() => setLoginModalOpen(true)}
        onClose={() => setTrackerModalOpen(false)}
      />

      {/* Legal Policy Modal */}
      <LegalPolicyModal
        isOpen={legalModalOpen}
        initialTab={legalTab}
        legal={legal}
        onClose={() => setLegalModalOpen(false)}
      />
      </div>
    </MotionConfig>
  );
}
