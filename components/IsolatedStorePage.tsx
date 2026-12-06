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
  Heart,
} from 'lucide-react';
import ProductCard from './ProductCard';
import BrandLogo from './BrandLogo';
import OrderAlertToast, { type OrderNotification } from './OrderAlertToast';
import OrderNotificationBell from './OrderNotificationBell';
import ProductDetailModal from './ProductDetailModal';
import CartCheckoutDrawer from './CartCheckoutDrawer';
import UserProfileModal from './UserProfileModal';
import OrderTrackerModal from './OrderTrackerModal';
import UnifiedLoginModal from './UnifiedLoginModal';
import WishlistModal from './WishlistModal';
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
  deserializeProducts,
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
  fetchSharedStoreState,
  openCustomerOrderTrackStream,
  submitOrderToServer,
} from '@/lib/realtime-client';
import { fetchPqcHandshake } from '@/lib/pqc-client';
import { syncOrderCreateToFirestore } from '@/lib/firestore-sync';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  getStoreCartKey,
  getStoreOrdersKey,
  readCustomerProfileAsync,
  readStoreCart,
  readStoreOrdersAsync,
  readStoredCatalog,
  readStoredDesign,
  readStoredLegal,
  readStoredNotifications,
  readStoredPromo,
  saveCustomerProfile,
  saveStoreCart,
  saveStoreOrders,
  saveStoredCatalog,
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
  toggleProductInStoreWishlist,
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

  // STRICTLY ISOLATED per-store cart & orders; cross-store wishlists persisted in localStorage
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [allWishlists, setAllWishlists] = useState<StoreWishlistMap>(createEmptyWishlistMap);
  const wishlist = allWishlists[storeKey];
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
  const [wishlistModalOpen, setWishlistModalOpen] = useState(false);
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
      const loadedWishlists = readAllWishlists();

      setCatalog(loadedCatalog);
      setLegalConfig(loadedLegal);
      setPromoConfig(loadedPromo);
      setDesignConfig(loadedDesign);
      setCart(loadedCart);
      setAllWishlists(loadedWishlists);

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

        // Pre-warm ML-KEM-768 public key bundle during browser idle so checkout encryption is instantaneous
        scheduleIdleTask(() => {
          void fetchPqcHandshake(false);
        });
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

        // Pull latest shared catalog & store settings from edge-cached /api/store-state
        const shared = await fetchSharedStoreState();
        if (!active || !shared) return;
        if (Array.isArray(shared.catalog) && shared.catalog.length > 0) {
          const hydrated = deserializeProducts(shared.catalog);
          setCatalog(hydrated);
          saveStoredCatalog(hydrated);
        }
        if (shared.design) {
          setDesignConfig((prev) => ({
            ...prev,
            ...shared.design,
            upi: { ...prev.upi, ...(shared.design?.upi ?? {}) },
          }));
        }
      })();
    }, 220);

    return () => {
      active = false;
      cancelIdle();
    };
  }, [storeKey]);

  // Persist isolated cart
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveStoreCart(storeKey, cart);
  }, [cart, storeKey]);

  // Cross-tab & same-tab sync: catalog, promos, store design, unified login, wishlists, and THIS store's orders/notifications
  useEffect(() => {
    let active = true;
    const ordersKey = getStoreOrdersKey(storeKey);
    const cartKey = getStoreCartKey(storeKey);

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
      } else if (isWishlistStorageKey(e.key)) {
        setAllWishlists(readAllWishlists());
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

    const onWishlistUpdated = () => {
      if (active) setAllWishlists(readAllWishlists());
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener(WISHLIST_UPDATED_EVENT, onWishlistUpdated);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(WISHLIST_UPDATED_EVENT, onWishlistUpdated);
    };
  }, [storeKey]);

  // Live SSE sync for this customer's active orders (max 3 concurrent streams; 0 for browsing visitors)
  // so Shopkeeper Confirm / Cancel / Delivery Time updates appear immediately in My Orders with ZERO reload
  const activeLiveOrderIdsKey = useMemo(
    () =>
      orders
        .filter((o) => !o.cancelled && o.statusStep < 4)
        .slice(0, 3)
        .map((o) => o.orderId)
        .join(','),
    [orders]
  );

  useEffect(() => {
    if (!activeLiveOrderIdsKey) return;
    let active = true;
    const ids = activeLiveOrderIdsKey.split(',').filter(Boolean);
    const cleanups = ids.map((orderId) =>
      openCustomerOrderTrackStream(orderId, (live) => {
        if (!active) return;
        setOrders((prev) => {
          let changed = false;
          const next = prev.map((existing) => {
            if (existing.orderId !== live.orderId) return existing;
            if (
              existing.statusStep === live.statusStep &&
              existing.statusLabel === live.statusLabel &&
              existing.estimatedDelivery === live.estimatedDelivery &&
              existing.paymentStatus === live.paymentStatus &&
              Boolean(existing.cancelled) === Boolean(live.cancelled) &&
              (existing.cancellationReason ?? '') === (live.cancellationReason ?? '') &&
              (existing.deliveryPromiseNote ?? '') === (live.deliveryPromiseNote ?? '') &&
              (existing.confirmedAt ?? '') === (live.confirmedAt ?? '') &&
              existing.total === live.total &&
              (existing.shopkeeperDiscountPercent ?? 0) === (live.shopkeeperDiscountPercent ?? 0) &&
              (existing.shopkeeperDiscountNote ?? '') === (live.shopkeeperDiscountNote ?? '')
            ) {
              return existing;
            }
            changed = true;
            return {
              ...existing,
              statusStep: live.statusStep,
              statusLabel: live.statusLabel,
              estimatedDelivery: live.estimatedDelivery,
              paymentStatus: live.paymentStatus,
              cancelled: live.cancelled,
              cancelledAt: live.cancelledAt,
              cancellationReason: live.cancellationReason,
              confirmedAt: live.confirmedAt,
              deliveryPromiseNote: live.deliveryPromiseNote,
              total: live.total,
              originalTotal: live.originalTotal,
              shopkeeperDiscountAmount: live.shopkeeperDiscountAmount,
              shopkeeperDiscountPercent: live.shopkeeperDiscountPercent,
              shopkeeperDiscountNote: live.shopkeeperDiscountNote,
              priceAdjustedAt: live.priceAdjustedAt,
              gstBreakdown: live.gstBreakdown ?? existing.gstBreakdown,
            };
          });
          if (!changed) return prev;
          saveStoreOrders(storeKey, next);
          const { notifications: syncedAllNotes, nextStatusMap } =
            syncOrderStatusChangeNotifications(next, prevOrderStatusMapRef.current);
          prevOrderStatusMapRef.current = nextStatusMap;
          const storeIds = new Set(next.map((o) => o.orderId));
          const freshNotes = syncedAllNotes.filter((n) => storeIds.has(n.orderId));
          setNotifications(freshNotes);
          const latest = freshNotes[0];
          if (latest && latest.id !== lastSeenNotifIdRef.current) {
            lastSeenNotifIdRef.current = latest.id;
            setActiveAlert(latest);
          }
          return next;
        });
      })
    );

    return () => {
      active = false;
      cleanups.forEach((close) => close());
    };
  }, [activeLiveOrderIdsKey, storeKey]);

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
      const { map, added } = toggleProductInStoreWishlist(storeKey, productId);
      setAllWishlists(map);
      showToast(
        added
          ? `Saved to ${theme.shortName} wishlist`
          : `Removed from ${theme.shortName} wishlist`
      );
    },
    [showToast, storeKey, theme.shortName]
  );

  const handleRemoveFromAnyWishlist = useCallback(
    (targetStore: Department, productId: string) => {
      const next = removeProductFromStoreWishlist(targetStore, productId);
      setAllWishlists(next);
      showToast(`Removed from ${STORE_THEMES[targetStore].shortName} wishlist`);
    },
    [showToast]
  );

  const handleClearWishlists = useCallback(
    (target: 'all' | Department) => {
      const next = clearStoreOrAllWishlists(target);
      setAllWishlists(next);
      showToast(
        target === 'all'
          ? 'Cleared all saved wishlist items'
          : `Cleared ${STORE_THEMES[target].shortName} wishlist`
      );
    },
    [showToast]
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

      // Immediately push order to server so /shopkeeper receives it live across browsers with zero reload
      void submitOrderToServer(stampedOrder);
      // Also persist to Cloud Firestore when customer is signed into Google
      void syncOrderCreateToFirestore(stampedOrder).catch(() => {});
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

  const handleDirectVoiceAction = useCallback(
    (action: VoiceCommandAction) => {
      if (action.type === 'navigate') {
        const params = new URLSearchParams();
        if (action.query) params.set('q', action.query);
        if (action.filter && action.filter !== 'all') params.set('filter', action.filter);
        const qs = params.toString();
        const url = qs ? `${action.route}?${qs}` : action.route;
        showToast(action.spokenReply);
        router.push(url);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-cart') {
        setCartInitialStep(action.checkout ? 'checkout' : 'cart');
        setCartDrawerOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-tracker') {
        setTrackerOrderId(null);
        setTrackerOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-orders') {
        setProfileInitialTab('orders');
        setProfileModalOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'open-login') {
        setLoginModalOpen(true);
        return { spokenFeedback: action.spokenReply };
      }

      if (action.type === 'clear-filters') {
        clearAllFilters();
        showToast('Cleared all search & filters');
        return { spokenFeedback: action.spokenReply };
      }
      return undefined;
    },
    [clearAllFilters, router, showToast]
  );

  const handleSmartSearchResult = useCallback(
    (result: SmartSearchResponse, rawQuery: string) => {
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
        showToast(result.understandingNote);
        router.push(qs ? `${targetRoute}?${qs}` : targetRoute);
        return;
      }

      if (result.action === 'open-cart') {
        setCartInitialStep('cart');
        setCartDrawerOpen(true);
        return;
      }

      if (result.action === 'open-tracker') {
        setTrackerOrderId(null);
        setTrackerOpen(true);
        return;
      }

      if (result.action === 'open-orders') {
        setProfileInitialTab('orders');
        setProfileModalOpen(true);
        return;
      }

      if (result.action === 'open-login') {
        setLoginModalOpen(true);
        return;
      }

      if (result.action === 'clear-filters') {
        clearAllFilters();
        showToast('Cleared all search & filters');
        return;
      }

      if (result.action === 'add-to-cart') {
        const matched =
          resolveSmartMatchedProducts(result.matchedProductIds, storeProducts)[0] ??
          matchBestProductForVoice(result.suggestedKeyword || rawQuery, storeProducts);
        if (matched && isProductAvailable(matched)) {
          const defaultVariant = matched.variants.options[0] ?? 'Standard';
          handleAddToCart(matched, defaultVariant, result.quantity || 1);
          return;
        }
      }

      if (result.action === 'open-product') {
        const matched =
          resolveSmartMatchedProducts(result.matchedProductIds, storeProducts)[0] ??
          matchBestProductForVoice(result.suggestedKeyword || rawQuery, storeProducts);
        if (matched) {
          setDetailProduct(matched);
          return;
        }
      }

      // If all matched products belong strictly to another True Colors store, route there seamlessly!
      const allMatched = resolveSmartMatchedProducts(result.matchedProductIds, catalog);
      const inThisStore = allMatched.filter((p) => p.department === storeKey);
      if (allMatched.length > 0 && inThisStore.length === 0) {
        const otherDept = allMatched[0].department;
        const otherTheme = STORE_THEMES[otherDept];
        showToast(`Found in ${otherTheme.shortName} — switching store...`);
        router.push(
          `${otherTheme.route}?q=${encodeURIComponent(result.suggestedKeyword || rawQuery)}`
        );
        return;
      }

      // Apply extracted filters cleanly in this store
      if (result.priceBracket && result.priceBracket !== 'all') {
        setPriceBracket(result.priceBracket);
      }
      if (result.merchFilter && result.merchFilter !== 'all') {
        setMerchFilter(result.merchFilter);
      } else if (inThisStore.length > 0) {
        setMerchFilter('all');
      }
      if (result.sortBy && result.sortBy !== 'featured') {
        setSortBy(result.sortBy);
      }
      if (result.inStockOnly) setInStockOnly(true);
      if (result.customizableOnly) setCustomizableOnly(true);

      const catalogEl = document.getElementById('store-catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [catalog, clearAllFilters, handleAddToCart, router, showToast, storeKey, storeProducts]
  );

  const voice = useVoiceSearch({
    currentStore: storeKey,
    catalog,
    onTranscriptLive: (liveText) => {
      setSearchQuery(liveText);
    },
    onDirectAction: handleDirectVoiceAction,
    onSmartResult: handleSmartSearchResult,
    onNotice: showToast,
  });

  // Active smart-matched products for this store when Smart Search ran on current query
  const displayedProducts = useMemo(() => {
    if (
      voice.smartResult &&
      voice.smartQuery.trim().toLowerCase() === searchQuery.trim().toLowerCase() &&
      voice.smartResult.matchedProductIds.length > 0
    ) {
      const smartStoreItems = resolveSmartMatchedProducts(
        voice.smartResult.matchedProductIds,
        storeProducts
      );
      if (smartStoreItems.length > 0) {
        const seen = new Set(smartStoreItems.map((p) => p.id));
        const combined = [
          ...smartStoreItems,
          ...filteredProducts.filter((p) => !seen.has(p.id)),
        ];
        if (sortBy === 'price-asc') return [...combined].sort((a, b) => a.price - b.price);
        if (sortBy === 'price-desc') return [...combined].sort((a, b) => b.price - a.price);
        if (sortBy === 'rating') return [...combined].sort((a, b) => b.rating - a.rating);
        return combined;
      }
    }
    return filteredProducts;
  }, [voice.smartResult, voice.smartQuery, searchQuery, storeProducts, filteredProducts, sortBy]);

  const activeFilterCount =
    (merchFilter !== 'all' ? 1 : 0) +
    selectedSubcategories.length +
    (priceBracket !== 'all' ? 1 : 0) +
    (minRating > 0 ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (customizableOnly ? 1 : 0);

  const totalCartUnits = cart.reduce((sum, i) => sum + i.quantity, 0);
  const totalWishlistCount = useMemo(
    () => resolveWishlistEntries(allWishlists, catalog, 'all').length,
    [allWishlists, catalog]
  );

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

      {/* Chromatic Prism Signature Bar */}
      <div className="tc-prism-strip h-1 w-full" aria-hidden="true" />

      {/* Dedicated Storefront Sticky Header (Compact 56px on mobile, <= 10% viewport height) */}
      <header className="sticky top-0 z-40 bg-[#F7F5EE] md:bg-[#F7F5EE]/95 md:backdrop-blur-md border-b-2 border-[#111827]">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Back to True Colors Landing + Official BrandLogo + Store Identity */}
          <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              prefetch
              className="inline-flex items-center justify-center gap-1.5 px-1.5 py-1 sm:pr-3 rounded-full bg-white border-2 border-[#111827] text-xs font-bold text-[#111827] hover:bg-[#D9F238] transition-colors shrink-0"
              title="Back to True Colors Landing Page"
              aria-label="Back to True Colors Home"
            >
              <BrandLogo size="xs" ring={false} priority />
              <ArrowLeft className="w-3.5 h-3.5 hidden sm:inline" />
              <span className="hidden sm:inline font-extrabold">True Colors</span>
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

          {/* Center: Real-time Store Search Bar + Inline Vibrating Voice Mic (Tablet/Desktop) */}
          <div className="flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  voice.clearSmartResult();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                    e.preventDefault();
                    void voice.runSmartSearch(searchQuery, { speak: false });
                  }
                }}
                placeholder={
                  voice.isListening
                    ? 'Listening... speak now'
                    : theme.searchPlaceholder
                }
                aria-label={`Search ${theme.shortName}`}
                className={`w-full pl-10 ${
                  voice.isListening
                    ? 'pr-[108px] bg-[#FFFDF5] ring-2 ring-[#D9F238] shadow-[3px_3px_0px_#D9F238]'
                    : searchQuery
                      ? 'pr-[72px] bg-white'
                      : 'pr-11 bg-white'
                } py-2 text-sm border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF] transition-shadow`}
              />
              <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchQuery && !voice.isListening && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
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
                  onClick={voice.toggleMic}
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
              onClick={() => setWishlistModalOpen(true)}
              data-testid="header-wishlist-button"
              className={`relative inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-10 sm:px-3 rounded-full border-2 border-[#111827] text-xs font-bold transition-colors cursor-pointer ${
                totalWishlistCount > 0
                  ? 'bg-[#F5C6D6] text-[#111827] hover:bg-[#D9F238]'
                  : 'bg-white text-[#111827] hover:bg-[#F5C6D6]'
              }`}
              aria-label={`Open saved wishlist (${totalWishlistCount} saved)`}
              title="View saved wishlist across Stationery, Print Studio & Gifts"
            >
              <Heart
                className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${
                  totalWishlistCount > 0
                    ? 'fill-[#B91C1C] text-[#B91C1C]'
                    : 'text-[#111827]'
                }`}
              />
              <span className="hidden lg:inline">Wishlist</span>
              {totalWishlistCount > 0 && (
                <span className="font-mono text-[11px] font-extrabold text-[#B91C1C] tabular-nums">
                  ({totalWishlistCount})
                </span>
              )}
            </button>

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

      {/* Mobile Real-Time Search Bar + Inline Vibrating Voice Mic */}
      <div className="md:hidden bg-[#F7F5EE] border-b-2 border-[#111827] px-3.5 py-2.5">
        <div className="relative">
          <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              voice.clearSmartResult();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                e.preventDefault();
                void voice.runSmartSearch(searchQuery, { speak: false });
              }
            }}
            placeholder={
              voice.isListening
                ? 'Listening... speak now'
                : theme.searchPlaceholder
            }
            aria-label={`Search ${theme.shortName}`}
            className={`w-full pl-10 ${
              voice.isListening
                ? 'pr-[116px] bg-[#FFFDF5] ring-2 ring-[#D9F238]'
                : searchQuery
                  ? 'pr-20 bg-white'
                  : 'pr-12 bg-white'
            } py-2.5 text-sm border-2 border-[#111827] rounded-full text-[#111827] placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]`}
          />
          <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searchQuery && !voice.isListening && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  voice.clearSmartResult();
                }}
                aria-label="Clear search"
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#4B5563] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <VoiceMicButton
              status={voice.status}
              onClick={voice.toggleMic}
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
                      Everyday Stationery &amp; Desk Essentials
                    </p>
                    <p className="mt-1 text-[#F1F5F9]">
                      Archival notebooks, fine fountain pens, desk organizers, and A4 sheets —
                      quality-checked at our Gwalior counter with GST billing.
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
                      {item.reviewCount > 0 ? (
                        <span className="inline-flex items-center gap-0.5 text-[#111827]">
                          <Star className="w-3 h-3 fill-[#CA8A04] text-[#CA8A04]" />
                          {item.rating.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-[#64748B]">{item.dispatchTime}</span>
                      )}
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
                  ? [{ id: 'bulk' as const, label: 'Paper & Packs' }]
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
              Show {displayedProducts.length}{' '}
              {displayedProducts.length === 1 ? 'Product' : 'Products'}
            </button>
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9">
            <SmartSearchInlineBanner
              isListening={voice.isListening}
              isAnalyzing={voice.isAnalyzing}
              smartResult={voice.smartResult}
              smartError={voice.smartError}
              voiceOverEnabled={voice.voiceOverEnabled}
              ttsSupported={voice.ttsSupported}
              onToggleVoiceOver={voice.toggleVoiceOver}
              onClear={voice.clearSmartResult}
            />

            <div className="flex items-center justify-between gap-2 mb-4 text-xs text-[#4B5563]">
              <p className="font-semibold">
                Showing{' '}
                <strong className="font-mono text-[#111827]">{displayedProducts.length}</strong>{' '}
                {displayedProducts.length === 1 ? 'item' : 'items'} in {theme.shortName}
                {searchQuery ? ` for "${searchQuery}"` : ''}
              </p>
              {customerProfile.isSignedIn && (
                <span className="hidden sm:inline-flex items-center gap-1 font-bold text-[#0F766E]">
                  <Check className="w-3.5 h-3.5" />
                  Delivering to {customerProfile.city} ({customerProfile.pinCode})
                </span>
              )}
            </div>

            {displayedProducts.length === 0 ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-10 sm:p-12 text-center">
                <p className="font-display text-xl font-extrabold text-[#111827]">
                  No {theme.shortName.toLowerCase()} products match your filters
                </p>
                <p className="mt-2 text-sm text-[#4B5563]">
                  {searchQuery
                    ? 'Try Smart Search to search by budget, use case, or description — or reset your filters.'
                    : 'Try clearing your search term or resetting price and category filters.'}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => void voice.runSmartSearch(searchQuery, { speak: false })}
                      disabled={voice.isAnalyzing}
                      className="tactile-btn px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider bg-[#D9F238] text-[#111827] rounded-full cursor-pointer disabled:opacity-60"
                    >
                      {voice.isAnalyzing ? 'Understanding...' : 'Run Smart Search'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      clearAllFilters();
                      voice.clearSmartResult();
                    }}
                    className="tactile-btn px-6 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#172554] text-[#F7F5EE] rounded-full cursor-pointer"
                  >
                    Reset All Filters
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {displayedProducts.map((product, idx) => {
                  const shouldShowInlineHoarding =
                    inlineGridHoardings.length > 0 &&
                    (idx + 1) % 3 === 0 &&
                    idx < displayedProducts.length - 1;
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
          isWishlisted={wishlist.includes(detailProduct.id)}
          onToggleWishlist={handleToggleWishlist}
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
          onRemoveWishlistItem={(productId) =>
            handleRemoveFromAnyWishlist(storeKey, productId)
          }
          onOpenFullWishlist={() => setWishlistModalOpen(true)}
        />
      )}

      {wishlistModalOpen && (
        <WishlistModal
          isOpen={wishlistModalOpen}
          currentStore={storeKey}
          catalog={catalog}
          wishlists={allWishlists}
          onClose={() => setWishlistModalOpen(false)}
          onRemoveItem={handleRemoveFromAnyWishlist}
          onClearWishlists={handleClearWishlists}
          onAddToCurrentCart={handleQuickAdd}
          onOpenProduct={(prod) => setDetailProduct(prod)}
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
    </div>
  );
}
