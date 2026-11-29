'use client';

import {
  Fragment,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  Search,
  X,
  ShoppingBag,
  Package,
  User,
  UserCheck,
  SlidersHorizontal,
  Sparkles,
  Check,
  Star,
  Calculator,
  Printer,
  Gift,
  BookOpen,
  ArrowUpRight,
  AlertTriangle,
} from 'lucide-react';
import ProductCard from './ProductCard';
import type { OrderNotification } from './OrderAlertToast';
import OrderNotificationBell from './OrderNotificationBell';

const ProductDetailModal = dynamic(() => import('./ProductDetailModal'), { ssr: false });
const CartCheckoutDrawer = dynamic(() => import('./CartCheckoutDrawer'), { ssr: false });
const UserProfileModal = dynamic(() => import('./UserProfileModal'), { ssr: false });
const OrderTrackerModal = dynamic(() => import('./OrderTrackerModal'), { ssr: false });
const UnifiedLoginModal = dynamic(() => import('./UnifiedLoginModal'), { ssr: false });
const OrderAlertToast = dynamic(() => import('./OrderAlertToast'), { ssr: false });
import {
  LiveSaleTicker,
  StoreBigHoardingCarousel,
  StoreInlineHoardingBanner,
} from './PromoStripAndCarousel';
import GiftStoreHoarding from './GiftStoreHoarding';
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LEGAL_CONFIG,
  DEFAULT_PROMO_CONFIG,
  PRODUCTS,
  STORE_THEMES,
  formatINR,
  getProductBadges,
  getProductBulkSlabs,
  isProductAvailable,
  type CartItem,
  type CustomizationConfig,
  type Department,
  type OrderRecord,
  type Product,
  type PromoConfig,
  type StoreHoarding,
  type StoreLegalConfig,
  type StorefrontDesignConfig,
} from '@/lib/catalog';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  getStoreCartKey,
  getStoreOrdersKey,
  getStoreWishlistKey,
  readCustomerProfileAsync,
  readStoreCart,
  readStoreOrdersAsync,
  readStoreWishlist,
  readStoredCatalog,
  readStoredDesign,
  readStoredLegal,
  readStoredNotifications,
  readStoredPromo,
  saveCustomerProfile,
  saveStoreCart,
  saveStoreOrders,
  saveStoreWishlist,
  saveStoredCatalog,
  saveStoredNotifications,
  syncOrderStatusChangeNotifications,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';
import { scheduleIdleTask, useDebouncedValue } from '@/lib/use-debounced-value';
import { useVoiceSearch } from '@/hooks/use-voice-search';
import {
  VoiceCommandDock,
  VoiceFloatingTrigger,
  VoiceMicButton,
} from './VoiceSearchPanel';
import {
  buildSearchResultAnnouncement,
  matchBestProductForVoice,
  type VoiceCommandAction,
} from '@/lib/voice-commands';

type MerchFilter =
  | 'all'
  | 'best-seller'
  | 'recommended'
  | 'new-arrival'
  | 'bulk'
  | 'gifts-ready'
  | 'gifts-custom';

type PriceBracket = 'all' | 'under-500' | '500-1500' | '1500-3000' | 'above-3000';
type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'rating';

function makeCartItemId(productId: string, variant: string, hasCustom: boolean): string {
  const randomSuffix = Math.random().toString(36).slice(2, 7);
  return hasCustom ? `${productId}-${variant}-${Date.now()}-${randomSuffix}` : `${productId}::${variant}`;
}

export default function IsolatedStorePage({ storeKey }: { storeKey: Department }) {
  const router = useRouter();
  const theme = STORE_THEMES[storeKey];

  // Shared catalog, promo, design & legal config
  const [catalog, setCatalog] = useState<Product[]>(PRODUCTS);
  const [legalConfig, setLegalConfig] = useState<StoreLegalConfig>(DEFAULT_LEGAL_CONFIG);
  const [promoConfig, setPromoConfig] = useState<PromoConfig>(DEFAULT_PROMO_CONFIG);
  const [designConfig, setDesignConfig] =
    useState<StorefrontDesignConfig>(DEFAULT_DESIGN_CONFIG);

  // Unified single customer profile (shared across Landing + all 3 stores)
  const [customerProfile, setCustomerProfile] = useState<UnifiedCustomerProfile>(
    DEFAULT_CUSTOMER_PROFILE
  );

  // STRICTLY ISOLATED per-store state (never leaks across /stationery, /print, /gifts)
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);
  const [activeAlert, setActiveAlert] = useState<OrderNotification | null>(null);
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState(false);
  const [browserAlertsSupported, setBrowserAlertsSupported] = useState(false);

  // Real-time search & personalized filters for THIS store
  const [searchQuery, setSearchQuery] = useState('');
  const [merchFilter, setMerchFilter] = useState<MerchFilter>('all');
  const [selectedSubcategories, setSelectedSubcategories] = useState<string[]>([]);
  const [priceBracket, setPriceBracket] = useState<PriceBracket>('all');
  const [minRating, setMinRating] = useState<number>(0);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [customizableOnly, setCustomizableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortMode>('featured');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Modals & Drawers
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cartInitialStep, setCartInitialStep] = useState<'cart' | 'checkout'>('cart');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileInitialTab, setProfileInitialTab] = useState<'orders' | 'profile'>('orders');
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [trackerOrderId, setTrackerOrderId] = useState<string | null>(null);
  const [quickToast, setQuickToast] = useState<string | null>(null);

  const hydratedRef = useRef(false);
  const lastSeenNotifIdRef = useRef<string | null>(null);
  const prevOrderStatusMapRef = useRef<Record<string, 1 | 2 | 3 | 4>>({});

  const debouncedSearchQuery = useDebouncedValue(searchQuery, 180);

  // Initial client hydration: sync fast catalog/cart/wishlist immediately via microtask, defer AES-256-GCM decryption past first paint
  useEffect(() => {
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      const loadedCatalog = readStoredCatalog();
      const loadedLegal = readStoredLegal();
      const loadedPromo = readStoredPromo();
      const loadedDesign = readStoredDesign();
      const loadedCart = readStoreCart(storeKey, loadedCatalog);
      const loadedWishlist = readStoreWishlist(storeKey);

      setCatalog(loadedCatalog);
      setLegalConfig(loadedLegal);
      setPromoConfig(loadedPromo);
      setDesignConfig(loadedDesign);
      setCart(loadedCart);
      setWishlist(loadedWishlist);

      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const qParam = params.get('q')?.trim();
        const filterParam = params.get('filter')?.trim() as MerchFilter | undefined;
        const productIdParam = params.get('product')?.trim();
        if (qParam) {
          setSearchQuery(qParam);
        }
        if (
          filterParam &&
          (
            [
              'all',
              'best-seller',
              'recommended',
              'new-arrival',
              'bulk',
              'gifts-ready',
              'gifts-custom',
            ] as const
          ).includes(filterParam)
        ) {
          setMerchFilter(filterParam);
        }
        if (productIdParam) {
          const matched = loadedCatalog.find(
            (p) => p.id === productIdParam && p.department === storeKey
          );
          if (matched) setDetailProduct(matched);
        }

        if ('Notification' in window) {
          setBrowserAlertsSupported(true);
          const pref = window.localStorage.getItem(SHARED_STORAGE_KEYS.browserAlerts);
          if (pref === 'true' && window.Notification.permission === 'granted') {
            setBrowserAlertsEnabled(true);
          }
        }
      }
      hydratedRef.current = true;
    });

    const cancelIdle = scheduleIdleTask(() => {
      void (async () => {
        const [loadedProfile, loadedOrders] = await Promise.all([
          readCustomerProfileAsync(),
          readStoreOrdersAsync(storeKey),
        ]);
        if (!active) return;

        const allNotes = readStoredNotifications();
        const storeOrderIds = new Set(loadedOrders.map((o) => o.orderId));
        const storeNotes = allNotes.filter((n) => storeOrderIds.has(n.orderId));

        const initialStatusMap: Record<string, 1 | 2 | 3 | 4> = {};
        for (const ord of loadedOrders) {
          initialStatusMap[ord.orderId] = ord.statusStep;
        }
        prevOrderStatusMapRef.current = initialStatusMap;

        setCustomerProfile(loadedProfile);
        setOrders(loadedOrders);
        setNotifications(storeNotes);
        if (storeNotes[0]) lastSeenNotifIdRef.current = storeNotes[0].id;
      })();
    }, 600);

    return () => {
      active = false;
      cancelIdle();
    };
  }, [storeKey]);

  // Persist isolated cart & wishlist
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveStoreCart(storeKey, cart);
  }, [cart, storeKey]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveStoreWishlist(storeKey, wishlist);
  }, [wishlist, storeKey]);

  // Cross-tab sync: catalog, promos, store design, unified login, and ONLY this store's orders/notifications
  useEffect(() => {
    let active = true;
    const ordersKey = getStoreOrdersKey(storeKey);
    const cartKey = getStoreCartKey(storeKey);
    const wishlistKey = getStoreWishlistKey(storeKey);

    const onStorage = (e: StorageEvent) => {
      if (e.key === SHARED_STORAGE_KEYS.catalog) {
        setCatalog(readStoredCatalog());
      } else if (e.key === SHARED_STORAGE_KEYS.legal) {
        setLegalConfig(readStoredLegal());
      } else if (e.key === SHARED_STORAGE_KEYS.promo) {
        setPromoConfig(readStoredPromo());
      } else if (e.key === SHARED_STORAGE_KEYS.design) {
        setDesignConfig(readStoredDesign());
      } else if (e.key === SHARED_STORAGE_KEYS.profile) {
        void readCustomerProfileAsync().then((loaded) => {
          if (active) setCustomerProfile(loaded);
        });
      } else if (e.key === cartKey) {
        setCart(readStoreCart(storeKey, readStoredCatalog()));
      } else if (e.key === wishlistKey) {
        setWishlist(readStoreWishlist(storeKey));
      } else if (e.key === ordersKey || e.key === SHARED_STORAGE_KEYS.notifications) {
        void readStoreOrdersAsync(storeKey).then((freshOrders) => {
          if (!active) return;
          setOrders(freshOrders);
          const { notifications: syncedAllNotes, nextStatusMap } =
            syncOrderStatusChangeNotifications(freshOrders, prevOrderStatusMapRef.current);
          prevOrderStatusMapRef.current = nextStatusMap;
          const ids = new Set(freshOrders.map((o) => o.orderId));
          const freshNotes = syncedAllNotes.filter((n) => ids.has(n.orderId));
          setNotifications(freshNotes);
          const latest = freshNotes[0];
          if (latest && latest.id !== lastSeenNotifIdRef.current) {
            lastSeenNotifIdRef.current = latest.id;
            setActiveAlert(latest);
          }
        });
      }
    };

    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
    };
  }, [storeKey]);

  // Products belonging strictly to this department store
  const storeProducts = useMemo(
    () => catalog.filter((p) => p.department === storeKey),
    [catalog, storeKey]
  );

  // Dynamic subcategories for this store
  const subcategories = useMemo(() => {
    const set = new Set<string>();
    for (const p of storeProducts) {
      if (p.subcategory) set.add(p.subcategory);
    }
    return Array.from(set).sort();
  }, [storeProducts]);

  // "Recommended For You" horizontal curated picks for this store
  const recommendedProducts = useMemo(() => {
    return storeProducts
      .filter((p) => {
        const b = getProductBadges(p);
        return isProductAvailable(p) && (b.recommended || b.bestSeller);
      })
      .slice(0, 4);
  }, [storeProducts]);

  // Pre-index store products once per catalog change so search/filter never rebuilds strings per keystroke
  const indexedStoreProducts = useMemo(
    () =>
      storeProducts.map((p) => {
        const badges = getProductBadges(p);
        const slabs = getProductBulkSlabs(p);
        const specsText = p.specs.map((s) => `${s.label} ${s.value}`).join(' ');
        const available = isProductAvailable(p);
        return {
          product: p,
          badges,
          hasSlabs: slabs.length > 0,
          available,
          featuredScore: (badges.bestSeller ? 2 : 0) + (badges.recommended ? 1 : 0),
          searchText:
            `${p.name} ${p.sku} ${p.subcategory} ${p.shortDescription} ${p.description} ${specsText}`.toLowerCase(),
        };
      }),
    [storeProducts]
  );

  // Debounced multi-faceted search & personalized filtering
  const filteredProducts = useMemo(() => {
    const q = debouncedSearchQuery.trim().toLowerCase();

    const matched = indexedStoreProducts.filter(
      ({ product: p, badges, hasSlabs, available, searchText }) => {
        if (merchFilter === 'best-seller' && !badges.bestSeller) return false;
        if (merchFilter === 'recommended' && !badges.recommended) return false;
        if (merchFilter === 'new-arrival' && !badges.newArrival) return false;
        if (merchFilter === 'bulk' && !hasSlabs) return false;
        if (merchFilter === 'gifts-ready' && p.giftType !== 'ready') return false;
        if (merchFilter === 'gifts-custom' && p.giftType !== 'custom') return false;

        if (selectedSubcategories.length > 0 && !selectedSubcategories.includes(p.subcategory)) {
          return false;
        }

        if (priceBracket === 'under-500' && p.price >= 500) return false;
        if (priceBracket === '500-1500' && (p.price < 500 || p.price > 1500)) return false;
        if (priceBracket === '1500-3000' && (p.price < 1500 || p.price > 3000)) return false;
        if (priceBracket === 'above-3000' && p.price <= 3000) return false;

        if (minRating > 0 && p.rating < minRating) return false;
        if (inStockOnly && !available) return false;
        if (customizableOnly && !p.customizable) return false;

        if (q && !searchText.includes(q)) return false;

        return true;
      }
    );

    const sorted = [...matched];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.product.price - b.product.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.product.price - a.product.price);
    else if (sortBy === 'rating') sorted.sort((a, b) => b.product.rating - a.product.rating);
    else {
      sorted.sort((a, b) => {
        const availDiff = Number(b.available) - Number(a.available);
        if (availDiff !== 0) return availDiff;
        return b.featuredScore - a.featuredScore;
      });
    }
    return sorted.map((entry) => entry.product);
  }, [
    indexedStoreProducts,
    merchFilter,
    selectedSubcategories,
    priceBracket,
    minRating,
    inStockOnly,
    customizableOnly,
    debouncedSearchQuery,
    sortBy,
  ]);

  // Collect previously used UPI UTR numbers in this store to prevent accidental duplicate submission
  const existingUtrs = useMemo(
    () => orders.map((o) => o.upiUtr).filter((u): u is string => Boolean(u)),
    [orders]
  );

  const showToast = useCallback((msg: string) => {
    setQuickToast(msg);
    setTimeout(() => {
      setQuickToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const handleToggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) => {
        const exists = prev.includes(productId);
        showToast(
          exists
            ? `Removed from ${theme.shortName} wishlist`
            : `Saved to ${theme.shortName} wishlist`
        );
        return exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      });
    },
    [showToast, theme.shortName]
  );

  const handleAddToCart = useCallback(
    (
      product: Product,
      variant: string,
      quantity: number,
      customization?: CustomizationConfig
    ) => {
      if (!isProductAvailable(product)) return;
      setCart((prev) => {
        if (!customization) {
          const existingIdx = prev.findIndex(
            (i) =>
              i.product.id === product.id &&
              i.variant === variant &&
              !i.customization
          );
          if (existingIdx >= 0) {
            const next = [...prev];
            const updatedQty = Math.min(
              next[existingIdx].quantity + quantity,
              product.stockCount
            );
            next[existingIdx] = { ...next[existingIdx], quantity: updatedQty };
            return next;
          }
        }
        return [
          {
            cartItemId: makeCartItemId(product.id, variant, Boolean(customization)),
            product,
            variant,
            quantity: Math.min(quantity, product.stockCount),
            customization,
          },
          ...prev,
        ];
      });
      showToast(`Added to ${theme.shortName} Cart`);
    },
    [showToast, theme.shortName]
  );

  const handleQuickAdd = useCallback(
    (product: Product) => {
      const defaultVariant = product.variants.options[0] ?? 'Standard';
      handleAddToCart(product, defaultVariant, 1);
    },
    [handleAddToCart]
  );

  const handleBuyNow = useCallback(
    (
      product: Product,
      variant: string,
      quantity: number,
      customization?: CustomizationConfig
    ) => {
      handleAddToCart(product, variant, quantity, customization);
      setDetailProduct(null);
      setCartInitialStep('checkout');
      setCartDrawerOpen(true);
    },
    [handleAddToCart]
  );

  const handleUpdateQty = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.cartItemId !== cartItemId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: Math.min(nextQty, Math.max(item.product.stockCount, 1)),
          };
        })
        .filter((x): x is CartItem => x !== null)
    );
  }, []);

  const handleRemoveCartItem = useCallback((cartItemId: string) => {
    setCart((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  }, []);

  const handlePlaceOrder = useCallback(
    (newOrder: OrderRecord) => {
      const stampedOrder: OrderRecord = { ...newOrder, storeKey };
      const nextOrders = [stampedOrder, ...orders];
      prevOrderStatusMapRef.current = {
        ...prevOrderStatusMapRef.current,
        [stampedOrder.orderId]: stampedOrder.statusStep,
      };
      setOrders(nextOrders);
      saveStoreOrders(storeKey, nextOrders);
      setCart([]);
      saveStoreCart(storeKey, []);

      // Deduct stock from shared catalog in real time
      const nextCatalog = catalog.map((prod) => {
        const orderedQty = stampedOrder.items
          .filter((i) => i.productId === prod.id)
          .reduce((sum, i) => sum + i.quantity, 0);
        if (orderedQty === 0) return prod;
        const remaining = Math.max(0, prod.stockCount - orderedQty);
        return {
          ...prod,
          stockCount: remaining,
          inStock: remaining > 0 ? prod.inStock : false,
        };
      });
      setCatalog(nextCatalog);
      saveStoredCatalog(nextCatalog);

      // Auto-sync unified customer profile if they weren't signed in yet
      if (!customerProfile.isSignedIn) {
        const autoProfile: UnifiedCustomerProfile = {
          isSignedIn: true,
          fullName: stampedOrder.customer.fullName,
          phone: stampedOrder.customer.phone,
          email: customerProfile.email,
          address: stampedOrder.customer.address,
          city: stampedOrder.customer.city,
          state: customerProfile.state || 'Madhya Pradesh',
          pinCode: stampedOrder.customer.pinCode,
        };
        setCustomerProfile(autoProfile);
        saveCustomerProfile(autoProfile);
      }
    },
    [catalog, customerProfile, orders, storeKey]
  );

  const handleAddReview = useCallback(
    (
      productId: string,
      payload: {
        author: string;
        city: string;
        rating: number;
        comment: string;
        photos?: string[];
      }
    ) => {
      const today = new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      const newReview = {
        id: `rev-${Date.now()}`,
        author: payload.author,
        role: `Verified Buyer, ${payload.city}`,
        rating: payload.rating,
        date: today,
        comment: payload.comment,
        photos: payload.photos,
        status: 'approved' as const,
      };

      const nextCatalog = catalog.map((p) => {
        if (p.id !== productId) return p;
        const updatedReviews = [newReview, ...p.reviews];
        const avg =
          updatedReviews.reduce((s, r) => s + r.rating, 0) / updatedReviews.length;
        return {
          ...p,
          reviews: updatedReviews,
          reviewCount: updatedReviews.length,
          rating: Math.round(avg * 10) / 10,
        };
      });

      setCatalog(nextCatalog);
      saveStoredCatalog(nextCatalog);
      const updatedDetail = nextCatalog.find((p) => p.id === productId) ?? null;
      if (updatedDetail) setDetailProduct(updatedDetail);
      showToast('Thank you! Your review is live.');
    },
    [catalog, showToast]
  );

  const handleReorderItems = useCallback(
    (order: OrderRecord) => {
      let addedCount = 0;
      for (const line of order.items) {
        const prod = storeProducts.find((p) => p.id === line.productId);
        if (prod && isProductAvailable(prod)) {
          handleAddToCart(prod, line.variant, line.quantity);
          addedCount += 1;
        }
      }
      setProfileModalOpen(false);
      if (addedCount > 0) {
        setCartInitialStep('cart');
        setCartDrawerOpen(true);
      } else {
        showToast('Items from that order are currently out of stock.');
      }
    },
    [handleAddToCart, showToast, storeProducts]
  );

  const handleMarkNotificationsRead = useCallback(() => {
    const storeOrderIds = new Set(orders.map((o) => o.orderId));
    const allNotes = readStoredNotifications().map((n) =>
      storeOrderIds.has(n.orderId) ? { ...n, read: true } : n
    );
    saveStoredNotifications(allNotes);
    setNotifications(allNotes.filter((n) => storeOrderIds.has(n.orderId)));
  }, [orders]);

  const handleSelectBellNotification = useCallback(
    (orderId: string, notificationId: string) => {
      const storeOrderIds = new Set(orders.map((o) => o.orderId));
      const allNotes = readStoredNotifications().map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      );
      saveStoredNotifications(allNotes);
      setNotifications(allNotes.filter((n) => storeOrderIds.has(n.orderId)));
      setTrackerOrderId(orderId);
      setTrackerOpen(true);
    },
    [orders]
  );

  const handleToggleBrowserAlerts = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      window.localStorage.setItem(SHARED_STORAGE_KEYS.browserAlerts, 'false');
      return;
    }
    const perm = await window.Notification.requestPermission();
    if (perm === 'granted') {
      setBrowserAlertsEnabled(true);
      window.localStorage.setItem(SHARED_STORAGE_KEYS.browserAlerts, 'true');
    }
  }, [browserAlertsEnabled]);

  const clearAllFilters = useCallback(() => {
    setSearchQuery('');
    setMerchFilter('all');
    setSelectedSubcategories([]);
    setPriceBracket('all');
    setMinRating(0);
    setInStockOnly(false);
    setCustomizableOnly(false);
    setSortBy('featured');
  }, []);

  const handleVoiceAction = useCallback(
    (action: VoiceCommandAction) => {
      if (action.type === 'navigate') {
        const params = new URLSearchParams();
        if (action.query) params.set('q', action.query);
        if (action.filter && action.filter !== 'all') params.set('filter', action.filter);
        const qs = params.toString();
        const url = qs ? `${action.route}?${qs}` : action.route;
        showToast(action.spokenReply);
        router.push(url);
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'open-cart') {
        setCartInitialStep(action.checkout ? 'checkout' : 'cart');
        setCartDrawerOpen(true);
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'open-tracker') {
        setTrackerOrderId(null);
        setTrackerOpen(true);
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'open-orders') {
        setProfileInitialTab('orders');
        setProfileModalOpen(true);
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'open-login') {
        setLoginModalOpen(true);
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'clear-filters') {
        clearAllFilters();
        showToast('Cleared all search & filters');
        return { actionSummary: action.spokenReply };
      }

      if (action.type === 'add-to-cart') {
        const matched = matchBestProductForVoice(action.query, storeProducts);
        if (matched && isProductAvailable(matched)) {
          const defaultVariant = matched.variants.options[0] ?? 'Standard';
          handleAddToCart(matched, defaultVariant, action.quantity);
          const reply = `Added ${action.quantity > 1 ? `${action.quantity} ` : ''}${matched.name} to your ${theme.shortName} cart.`;
          return { actionSummary: reply, spokenFeedback: reply };
        }
        const notFound = matched
          ? `${matched.name} is currently out of stock.`
          : `Could not find ${action.query} in ${theme.shortName}. Showing search results instead.`;
        if (!matched) setSearchQuery(action.query);
        showToast(notFound);
        return { actionSummary: notFound, spokenFeedback: notFound };
      }

      if (action.type === 'open-product') {
        const matched = matchBestProductForVoice(action.query, storeProducts);
        if (matched) {
          setDetailProduct(matched);
          const reply = `Opening ${matched.name}.`;
          return { actionSummary: reply, spokenFeedback: reply };
        }
        setSearchQuery(action.query);
        const reply = `Searching ${theme.shortName} for ${action.query}.`;
        return { actionSummary: reply, spokenFeedback: reply };
      }

      // search-and-filter: apply all spoken search terms, price brackets, merch filters, and sort modes at once
      const nextQuery = action.query;
      const nextMerch = action.merchFilter ?? merchFilter;
      const nextPrice = action.priceBracket ?? priceBracket;
      const nextInStock = action.inStockOnly ?? inStockOnly;
      const nextCustom = action.customizableOnly ?? customizableOnly;

      setSearchQuery(nextQuery);
      if (action.merchFilter !== undefined) setMerchFilter(action.merchFilter);
      if (action.priceBracket !== undefined) setPriceBracket(action.priceBracket);
      if (action.sortBy !== undefined) setSortBy(action.sortBy);
      if (action.inStockOnly !== undefined) setInStockOnly(action.inStockOnly);
      if (action.customizableOnly !== undefined) setCustomizableOnly(action.customizableOnly);

      const catalogEl = document.getElementById('store-catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      const qLower = nextQuery.trim().toLowerCase();
      const matchCount = indexedStoreProducts.filter(
        ({ product: p, badges, hasSlabs, available, searchText }) => {
          if (nextMerch === 'best-seller' && !badges.bestSeller) return false;
          if (nextMerch === 'recommended' && !badges.recommended) return false;
          if (nextMerch === 'new-arrival' && !badges.newArrival) return false;
          if (nextMerch === 'bulk' && !hasSlabs) return false;
          if (nextMerch === 'gifts-ready' && p.giftType !== 'ready') return false;
          if (nextMerch === 'gifts-custom' && p.giftType !== 'custom') return false;
          if (selectedSubcategories.length > 0 && !selectedSubcategories.includes(p.subcategory)) {
            return false;
          }
          if (nextPrice === 'under-500' && p.price >= 500) return false;
          if (nextPrice === '500-1500' && (p.price < 500 || p.price > 1500)) return false;
          if (nextPrice === '1500-3000' && (p.price < 1500 || p.price > 3000)) return false;
          if (nextPrice === 'above-3000' && p.price <= 3000) return false;
          if (minRating > 0 && p.rating < minRating) return false;
          if (nextInStock && !available) return false;
          if (nextCustom && !p.customizable) return false;
          if (qLower && !searchText.includes(qLower)) return false;
          return true;
        }
      ).length;

      const reply = nextQuery
        ? buildSearchResultAnnouncement(nextQuery, matchCount)
        : `${action.spokenReply} ${matchCount} ${matchCount === 1 ? 'item' : 'items'} shown.`;
      return { actionSummary: reply, spokenFeedback: reply };
    },
    [
      clearAllFilters,
      customizableOnly,
      handleAddToCart,
      inStockOnly,
      indexedStoreProducts,
      merchFilter,
      minRating,
      priceBracket,
      router,
      selectedSubcategories,
      showToast,
      storeProducts,
      theme.shortName,
    ]
  );

  const voice = useVoiceSearch({
    currentStore: storeKey,
    onExecuteAction: handleVoiceAction,
  });

  const activeFilterCount =
    (merchFilter !== 'all' ? 1 : 0) +
    selectedSubcategories.length +
    (priceBracket !== 'all' ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (customizableOnly ? 1 : 0);

  const totalCartUnits = cart.reduce((sum, i) => sum + i.quantity, 0);

  const otherStores = (['stationery', 'printing', 'gifts'] as Department[]).filter(
    (k) => k !== storeKey
  );

  const StoreIcon =
    storeKey === 'stationery'
      ? BookOpen
      : storeKey === 'printing'
        ? Printer
        : Gift;

  // Store-specific marketing hoardings controlled live from /shopkeeper
  const storeHoardings = useMemo(
    () => (promoConfig.storeHoardings ?? []).filter((h) => h.store === storeKey && h.active),
    [promoConfig.storeHoardings, storeKey]
  );

  const inlineGridHoardings = useMemo(
    () => storeHoardings.filter((h) => h.placement === 'in-grid'),
    [storeHoardings]
  );

  const handleHoardingAction = useCallback((hoarding: StoreHoarding) => {
    setMerchFilter(hoarding.filterTarget);
    setSearchQuery('');
    const el = document.getElementById('store-catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col">
      {/* Live Shop Closed Notice Bar */}
      {!designConfig.shopOpen && (
        <div
          role="status"
          className="bg-[#FEF3C7] text-[#78350F] border-b-2 border-[#111827] px-4 py-2.5 text-xs font-bold"
        >
          <div className="max-w-[1360px] mx-auto flex items-center justify-center gap-2 text-center">
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B45309]" aria-hidden="true" />
            <span>{designConfig.closedNotice}</span>
          </div>
        </div>
      )}

      {/* Live Scrolling Store Offer Bar */}
      <LiveSaleTicker
        items={promoConfig.tickerItems}
        variant={storeKey === 'printing' ? 'teal' : storeKey === 'gifts' ? 'lime' : 'dark'}
      />

      {/* Dedicated Storefront Sticky Header (Compact 56px on mobile, <= 10% viewport height) */}
      <header className="sticky top-0 z-40 bg-[#F7F5EE] md:bg-[#F7F5EE]/95 md:backdrop-blur-sm border-b-2 border-[#111827]">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[70px] flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Back to True Colors Landing + Store Identity */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-full bg-white border-2 border-[#111827] text-xs font-bold text-[#111827] hover:bg-[#D9F238] transition-colors shrink-0"
              title="Back to True Colors Landing Page"
              aria-label="Back to True Colors Home"
            >
              <ArrowLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden sm:inline">True Colors</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-8 h-8 rounded-lg border-2 border-[#111827] flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: theme.accentHex }}
              >
                <StoreIcon className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm sm:text-base font-extrabold text-[#111827] truncate leading-tight">
                  {theme.shortName}
                </p>
                <p className="hidden md:block text-[10px] font-bold uppercase tracking-wider text-[#4B5563] truncate">
                  Independent Store · Own Cart &amp; Orders
                </p>
              </div>
            </div>
          </div>

          {/* Center: Real-time Store Search Bar + Voice Search (Tablet/Desktop) */}
          <div className="flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={theme.searchPlaceholder}
                aria-label={`Search ${theme.shortName}`}
                className={`w-full pl-10 ${searchQuery ? 'pr-[72px]' : 'pr-11'} py-2 text-sm bg-white border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]`}
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[#4B5563] hover:bg-[#F7F5EE] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
                <VoiceMicButton
                  isListening={voice.isListening}
                  isSpeaking={voice.isSpeaking}
                  onClick={voice.toggleListening}
                  size="sm"
                  accentHex={theme.accentHex}
                />
              </div>
            </div>
          </div>

          {/* Right: Shared Login + Bell + Orders + Cart */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-full bg-white border-2 border-[#111827] text-xs font-bold text-[#111827] hover:bg-[#E5D4FF] transition-colors cursor-pointer"
              title={
                customerProfile.isSignedIn
                  ? `Signed in as ${customerProfile.fullName} (shared across all True Colors stores)`
                  : 'Sign in once for all True Colors stores'
              }
              aria-label={customerProfile.isSignedIn ? 'Account profile' : 'Sign in'}
            >
              {customerProfile.isSignedIn ? (
                <>
                  <UserCheck className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#0F766E]" />
                  <span className="max-w-[90px] truncate hidden sm:inline">
                    {customerProfile.fullName.split(' ')[0]}
                  </span>
                </>
              ) : (
                <>
                  <User className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  <span className="hidden sm:inline">Sign In</span>
                </>
              )}
            </button>

            <OrderNotificationBell
              notifications={notifications}
              orders={orders}
              storeName={theme.shortName}
              onSelectNotification={handleSelectBellNotification}
              onMarkAllRead={handleMarkNotificationsRead}
              onOpenTracker={() => {
                setTrackerOrderId(null);
                setTrackerOpen(true);
              }}
              onOpenOrders={() => {
                setProfileInitialTab('orders');
                setProfileModalOpen(true);
              }}
            />

            <button
              type="button"
              onClick={() => {
                setProfileInitialTab('orders');
                setProfileModalOpen(true);
              }}
              className="relative inline-flex items-center justify-center gap-1 w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-full bg-white border-2 border-[#111827] text-xs font-bold text-[#111827] hover:bg-[#D9F238] transition-colors cursor-pointer"
              aria-label={`View my ${theme.shortName} orders`}
            >
              <Package className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              <span className="hidden lg:inline">Orders</span>
              {orders.length > 0 && (
                <span className="hidden sm:inline font-mono text-[11px] font-extrabold text-[#172554]">
                  ({orders.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setCartInitialStep('cart');
                setCartDrawerOpen(true);
              }}
              className="tactile-btn inline-flex items-center justify-center gap-1.5 sm:gap-2 h-9 sm:h-10 px-2.5 sm:px-4 rounded-full text-xs font-extrabold uppercase tracking-wider text-white cursor-pointer"
              style={{ backgroundColor: theme.accentHex }}
              aria-label={`Open ${theme.shortName} cart`}
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Cart</span>
              <span className="px-1.5 py-0.5 rounded-full bg-[#D9F238] text-[#111827] font-mono text-[11px] font-extrabold tabular-nums">
                {totalCartUnits}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Real-Time Search Bar + Voice Search (Non-sticky so header stays slim while scrolling) */}
      <div className="md:hidden bg-[#F7F5EE] border-b-2 border-[#111827] px-3.5 py-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={theme.searchPlaceholder}
            aria-label={`Search ${theme.shortName}`}
            className={`w-full pl-10 ${searchQuery ? 'pr-20' : 'pr-12'} py-2.5 text-sm bg-white border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]`}
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#4B5563] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <VoiceMicButton
              isListening={voice.isListening}
              isSpeaking={voice.isSpeaking}
              onClick={voice.toggleListening}
              size="md"
              accentHex={theme.accentHex}
            />
          </div>
        </div>
      </div>

      {/* Store-Specific Personalized Hero Banner */}
      <section className={`${theme.heroBg} text-[#F7F5EE] border-b-2 border-[#111827]`}>
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#D9F238]">
                {theme.name}
              </p>
              <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.06] [text-wrap:balance]">
                {theme.tagline}
              </h1>
              <p className="mt-3 text-sm sm:text-base text-[#E2E8F0] leading-relaxed">
                {theme.subtitle}
              </p>
            </div>

            {/* Store-Specific Feature Callout Card */}
            <div className="bg-white/10 backdrop-blur-xs border-2 border-white/25 rounded-2xl p-4 sm:p-5 max-w-md shrink-0">
              {storeKey === 'stationery' && (
                <div className="flex items-start gap-3">
                  <Calculator className="w-5 h-5 text-[#D9F238] shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-extrabold text-[#D9F238] uppercase tracking-wider">
                      Smart Bulk Paper Calculator Live
                    </p>
                    <p className="mt-1 text-[#F1F5F9]">
                      Buying 500 vs 2,000+ sheets or notebooks? Open any item to see live
                      tier drops up to {designConfig.bulkOfferPercent}% off + proper GST billing.
                    </p>
                  </div>
                </div>
              )}
              {storeKey === 'printing' && (
                <div className="flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-[#D9F238] shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-extrabold text-[#D9F238] uppercase tracking-wider">
                      Live Interactive Print Proof
                    </p>
                    <p className="mt-1 text-[#F1F5F9]">
                      Preview your exact typography, ink shade, and uploaded logo on tees,
                      mugs, notebooks, and letterpress cards before ordering.
                    </p>
                  </div>
                </div>
              )}
              {storeKey === 'gifts' && (
                <div className="flex items-start gap-3">
                  <Gift className="w-5 h-5 text-[#F5C6D6] shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed">
                    <p className="font-extrabold text-[#F5C6D6] uppercase tracking-wider">
                      Ready-to-Gift &amp; Custom Keepsakes
                    </p>
                    <p className="mt-1 text-[#F1F5F9]">
                      Every hamper includes complimentary 300gsm cotton gift-note printing and
                      price-hidden presentation packing.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic High-Impact Store Hoarding (Dedicated GiftStoreHoarding for Gifts, Carousel for Stationery/Print) */}
      {!searchQuery &&
        (storeKey === 'gifts' ? (
          <GiftStoreHoarding
            hoardings={storeHoardings}
            products={storeProducts}
            onAction={handleHoardingAction}
            onOpenProduct={setDetailProduct}
          />
        ) : (
          <StoreBigHoardingCarousel
            hoardings={storeHoardings}
            onAction={handleHoardingAction}
          />
        ))}

      {/* Recommended For You Rail (Strictly scoped to THIS store) */}
      {recommendedProducts.length > 0 && !searchQuery && merchFilter === 'all' && (
        <section className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 pt-8">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <p className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#4B5563]">
                Curated For This Store
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
                Recommended &amp; Best Sellers in {theme.shortName}
              </h2>
            </div>
          </div>

          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-4 sm:overflow-visible no-scrollbar">
            {recommendedProducts.map((item) => {
              const badges = getProductBadges(item);
              return (
                <button
                  key={`rec-${item.id}`}
                  type="button"
                  onClick={() => setDetailProduct(item)}
                  className="w-[78vw] max-w-[280px] sm:w-auto sm:max-w-none shrink-0 snap-start text-left bg-white border-2 border-[#111827] rounded-2xl p-4 shadow-[3px_3px_0px_#111827] hover:-translate-y-0.5 transition-transform flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold uppercase">
                      <span
                        className="px-2 py-0.5 rounded text-white"
                        style={{ backgroundColor: theme.accentHex }}
                      >
                        {badges.bestSeller ? 'Best Seller' : 'Recommended'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[#111827]">
                        <Star className="w-3 h-3 fill-[#CA8A04] text-[#CA8A04]" />
                        {item.rating.toFixed(1)}
                      </span>
                    </div>
                    <p className="mt-2 font-display text-sm font-extrabold text-[#111827] line-clamp-1">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4B5563] line-clamp-1">
                      {item.shortDescription}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#111827]/10">
                    <span className="font-mono text-sm font-extrabold text-[#111827]">
                      {formatINR(item.price)}
                    </span>
                    <span
                      className="text-[11px] font-bold inline-flex items-center gap-0.5"
                      style={{ color: theme.accentHex }}
                    >
                      Quick View <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Personalized Catalog Area */}
      <main
        id="store-catalog"
        className="max-w-[1360px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1"
      >
        {/* Merchandising Tabs + Sort Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 pb-5 sm:pb-6 border-b-2 border-[#111827]/15">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                { id: 'all', label: `All (${storeProducts.length})` },
                { id: 'best-seller', label: 'Best Sellers' },
                { id: 'recommended', label: 'Recommended' },
                { id: 'new-arrival', label: 'New Arrivals' },
                ...(storeKey === 'stationery'
                  ? [{ id: 'bulk' as const, label: 'Bulk Paper & Packs' }]
                  : []),
                ...(storeKey === 'gifts'
                  ? [
                      { id: 'gifts-ready' as const, label: 'Ready-to-Gift' },
                      { id: 'gifts-custom' as const, label: 'Custom Engraved' },
                    ]
                  : []),
              ] as { id: MerchFilter; label: string }[]
            ).map((tab) => {
              const active = merchFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMerchFilter(tab.id)}
                  className={`px-4 py-2 text-xs font-extrabold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'text-white shadow-[2px_2px_0px_#111827]'
                      : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                  }`}
                  style={active ? { backgroundColor: theme.accentHex } : undefined}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold bg-white border-2 border-[#111827] rounded-full cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="store-sort" className="text-xs font-bold text-[#4B5563]">
                Sort:
              </label>
              <select
                id="store-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="px-3 py-2 text-xs font-bold bg-white border-2 border-[#111827] rounded-full text-[#111827] focus:outline-none cursor-pointer"
              >
                <option value="featured">Featured &amp; Best Sellers</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>
        </div>

        {/* Two-Column Personalized Filter Sidebar + Product Grid */}
        <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Personalized Store Sidebar */}
          <aside
            className={`lg:col-span-3 bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-5 space-y-6 lg:sticky lg:top-24 ${
              mobileFiltersOpen ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between pb-3 border-b-2 border-[#111827]/12">
              <h2 className="font-display text-base font-extrabold text-[#111827] flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4" />
                <span>Refine {theme.shortName}</span>
              </h2>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Subcategories */}
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563] mb-2.5">
                Categories
              </h3>
              <div className="space-y-2">
                {subcategories.map((sub) => {
                  const checked = selectedSubcategories.includes(sub);
                  return (
                    <label
                      key={sub}
                      className="flex items-center gap-2.5 text-sm text-[#111827] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedSubcategories((prev) =>
                            checked ? prev.filter((x) => x !== sub) : [...prev, sub]
                          )
                        }
                        className="w-4 h-4 rounded accent-[#172554]"
                      />
                      <span className={checked ? 'font-bold' : 'font-medium'}>{sub}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Price Brackets */}
            <div className="pt-4 border-t border-[#111827]/12">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563] mb-2.5">
                Price (INR)
              </h3>
              <div className="space-y-1.5">
                {(
                  [
                    { id: 'all', label: 'Any Price' },
                    { id: 'under-500', label: 'Under ₹500' },
                    { id: '500-1500', label: '₹500 – ₹1,500' },
                    { id: '1500-3000', label: '₹1,500 – ₹3,000' },
                    { id: 'above-3000', label: 'Above ₹3,000' },
                  ] as { id: PriceBracket; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriceBracket(opt.id)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      priceBracket === opt.id
                        ? 'bg-[#172554] text-[#F7F5EE]'
                        : 'text-[#111827] hover:bg-[#F7F5EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Rating & Availability */}
            <div className="pt-4 border-t border-[#111827]/12 space-y-2.5">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4B5563]">
                Quality &amp; Availability
              </h3>

              <label className="flex items-center gap-2.5 text-xs font-bold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => setInStockOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#172554]"
                />
                <span>In Stock Only</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-bold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={customizableOnly}
                  onChange={(e) => setCustomizableOnly(e.target.checked)}
                  className="w-4 h-4 accent-[#172554]"
                />
                <span>Custom Print / Personalizable</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs font-bold text-[#111827] cursor-pointer">
                <input
                  type="checkbox"
                  checked={minRating === 4.7}
                  onChange={(e) => setMinRating(e.target.checked ? 4.7 : 0)}
                  className="w-4 h-4 accent-[#172554]"
                />
                <span>Top Rated (4.7★ &amp; above)</span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="lg:hidden tactile-btn w-full min-h-[42px] px-4 py-2 text-xs font-extrabold uppercase tracking-wider bg-[#172554] text-[#D9F238] rounded-full cursor-pointer"
            >
              Show {filteredProducts.length}{' '}
              {filteredProducts.length === 1 ? 'Product' : 'Products'}
            </button>
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9">
            <div className="flex items-center justify-between gap-2 mb-4 text-xs text-[#4B5563]">
              <p className="font-semibold">
                Showing{' '}
                <strong className="font-mono text-[#111827]">{filteredProducts.length}</strong>{' '}
                {filteredProducts.length === 1 ? 'item' : 'items'} in {theme.shortName}
                {searchQuery ? ` for "${searchQuery}"` : ''}
              </p>
              {customerProfile.isSignedIn && (
                <span className="hidden sm:inline-flex items-center gap-1 font-bold text-[#0F766E]">
                  <Check className="w-3.5 h-3.5" />
                  Delivering to {customerProfile.city} ({customerProfile.pinCode})
                </span>
              )}
            </div>

            {filteredProducts.length === 0 ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-12 text-center">
                <p className="font-display text-xl font-extrabold text-[#111827]">
                  No {theme.shortName.toLowerCase()} products match your filters
                </p>
                <p className="mt-2 text-sm text-[#4B5563]">
                  Try clearing your search term or resetting price and category filters.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="tactile-btn mt-5 px-6 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#172554] text-[#F7F5EE] rounded-full cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredProducts.map((product, idx) => {
                  const shouldShowInlineHoarding =
                    inlineGridHoardings.length > 0 &&
                    (idx + 1) % 3 === 0 &&
                    idx < filteredProducts.length - 1;
                  const hoardingForSlot = shouldShowInlineHoarding
                    ? inlineGridHoardings[
                        Math.floor(idx / 3) % inlineGridHoardings.length
                      ]
                    : null;

                  return (
                    <Fragment key={product.id}>
                      <ProductCard
                        product={product}
                        storeTheme={storeKey}
                        isWishlisted={wishlist.includes(product.id)}
                        onToggleWishlist={handleToggleWishlist}
                        onOpenDetail={setDetailProduct}
                        onQuickAdd={handleQuickAdd}
                      />
                      {hoardingForSlot && (
                        <StoreInlineHoardingBanner
                          key={`${hoardingForSlot.id}-slot-${idx}`}
                          hoarding={hoardingForSlot}
                          onAction={handleHoardingAction}
                        />
                      )}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Clean Compact Store Footer (NO Landing Page contact details, NO Shopkeeper link) */}
      <footer className="mt-12 bg-white border-t-2 border-[#111827]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-base font-extrabold text-[#111827]">
              {theme.name}
            </p>
            <p className="text-xs text-[#4B5563] mt-0.5">
              Separate cart &amp; order history · Unified True Colors login synced automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/"
              className="px-4 py-2 text-xs font-bold rounded-full border-2 border-[#111827] bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238] transition-colors"
            >
              True Colors Home
            </Link>
            {otherStores.map((key) => (
              <Link
                key={key}
                href={STORE_THEMES[key].route}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-bold rounded-full border-2 border-[#111827] bg-white text-[#111827] hover:bg-[#172554] hover:text-white transition-colors"
              >
                <span>Switch to {STORE_THEMES[key].shortName}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            ))}
          </div>
        </div>
      </footer>

      {/* Quick Action Toast */}
      {quickToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-24px)] text-center px-5 py-2.5 bg-[#172554] text-[#D9F238] border-2 border-[#111827] rounded-full shadow-[4px_4px_0px_#111827] text-xs font-extrabold tracking-wide"
        >
          {quickToast}
        </div>
      )}

      {/* Lazy-Loaded Modals & Drawers (zero bundle cost until opened) */}
      {detailProduct && (
        <ProductDetailModal
          product={detailProduct}
          returnWindowDays={legalConfig.returnWindowDays}
          customerProfile={customerProfile}
          onClose={() => setDetailProduct(null)}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          onAddReview={handleAddReview}
        />
      )}

      {cartDrawerOpen && (
        <CartCheckoutDrawer
          isOpen={cartDrawerOpen}
          initialStep={cartInitialStep}
          storeKey={storeKey}
          storeName={theme.shortName}
          items={cart}
          savedProfile={customerProfile}
          designConfig={designConfig}
          existingUtrs={existingUtrs}
          onClose={() => setCartDrawerOpen(false)}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveCartItem}
          onPlaceOrder={handlePlaceOrder}
          onOpenTracker={(orderId) => {
            setCartDrawerOpen(false);
            setTrackerOrderId(orderId);
            setTrackerOpen(true);
          }}
          onOpenMyOrders={() => {
            setCartDrawerOpen(false);
            setProfileInitialTab('orders');
            setProfileModalOpen(true);
          }}
        />
      )}

      {profileModalOpen && (
        <UserProfileModal
          isOpen={profileModalOpen}
          initialTab={profileInitialTab}
          storeKey={storeKey}
          storeName={theme.shortName}
          orders={orders}
          products={storeProducts}
          wishlistIds={wishlist}
          notifications={notifications}
          browserAlertsEnabled={browserAlertsEnabled}
          browserAlertsSupported={browserAlertsSupported}
          onToggleBrowserAlerts={handleToggleBrowserAlerts}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onClose={() => setProfileModalOpen(false)}
          onTrackOrder={(orderId) => {
            setProfileModalOpen(false);
            setTrackerOrderId(orderId ?? null);
            setTrackerOpen(true);
          }}
          onReorderItems={handleReorderItems}
          onOpenProduct={(prod) => setDetailProduct(prod)}
          onStartShopping={() => setProfileModalOpen(false)}
          onProfileSaved={(updated) => setCustomerProfile(updated)}
        />
      )}

      {trackerOpen && (
        <OrderTrackerModal
          isOpen={trackerOpen}
          orders={orders}
          initialOrderId={trackerOrderId}
          profile={customerProfile}
          defaultDepartment={storeKey}
          onOpenProfile={() => setLoginModalOpen(true)}
          onClose={() => setTrackerOpen(false)}
        />
      )}

      {loginModalOpen && (
        <UnifiedLoginModal
          isOpen={loginModalOpen}
          profile={customerProfile}
          onSaveProfile={(next) => {
            setCustomerProfile(next);
            saveCustomerProfile(next);
            showToast(`Signed in as ${next.fullName} across all 3 stores`);
          }}
          onSignOut={() => {
            const cleared: UnifiedCustomerProfile = {
              ...DEFAULT_CUSTOMER_PROFILE,
              isSignedIn: false,
            };
            setCustomerProfile(cleared);
            saveCustomerProfile(cleared);
            showToast('Signed out of True Colors');
          }}
          onOpenOrderTracker={() => {
            setTrackerOrderId(null);
            setTrackerOpen(true);
          }}
          onClose={() => setLoginModalOpen(false)}
        />
      )}

      {activeAlert && (
        <OrderAlertToast
          alert={activeAlert}
          onDismiss={() => setActiveAlert(null)}
          onTrackOrder={(orderId, notificationId) => {
            setActiveAlert(null);
            handleSelectBellNotification(orderId, notificationId);
          }}
        />
      )}

      {/* Voice Search & Voice-Over Controls */}
      <VoiceFloatingTrigger
        isListening={voice.isListening}
        isSpeaking={voice.isSpeaking}
        panelOpen={voice.panelOpen}
        onClick={voice.toggleListening}
        accentHex={theme.accentHex}
      />

      <VoiceCommandDock
        open={voice.panelOpen}
        storeContext={storeKey}
        accentHex={theme.accentHex}
        status={voice.status}
        speechSupported={voice.speechSupported}
        ttsSupported={voice.ttsSupported}
        voiceOverEnabled={voice.voiceOverEnabled}
        lang={voice.lang}
        interimTranscript={voice.interimTranscript}
        lastTranscript={voice.lastTranscript}
        lastActionSummary={voice.lastActionSummary}
        lastSpokenText={voice.lastSpokenText}
        errorMessage={voice.errorMessage}
        onToggleListening={voice.toggleListening}
        onToggleVoiceOver={voice.toggleVoiceOver}
        onChangeLang={voice.setLang}
        onRunTranscript={voice.runTranscript}
        onReplaySpoken={voice.replayLastSpoken}
        onClose={voice.closePanel}
      />
    </div>
  );
}
