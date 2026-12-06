'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BadgePercent,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Maximize2,
  MessageSquarePlus,
  Package,
  Paintbrush,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  IMAGE_PRESETS,
  PRODUCTS,
  STORE_THEMES,
  deserializeProducts,
  formatINR,
  serializeProducts,
  type Department,
  type GiftSubType,
  type ImagePresetKey,
  type OrderRecord,
  type Product,
  type ProductReview,
  type StorefrontDesignConfig,
} from '@/lib/catalog';
import {
  compressImageFile,
  readAllStoresOrdersAsync,
  readStoredCatalog,
  readStoredDesign,
  saveStoreOrdersAsync,
  saveStoredCatalog,
  saveStoredDesign,
  updateOrderRecordAcrossStoresAsync,
} from '@/lib/store-client';
import {
  applyOrderShopkeeperAction,
  buildSanitizedProduct,
  computeShopkeeperAnalytics,
  filterOrdersByDashboardState,
  getAllowedOrderActions,
  getOrderDashboardState,
  recalculateProductRating,
  validatePasscodeInput,
  validatePriceAdjustment,
  type OrderFilterState,
  type ShopkeeperOrderAction,
} from '@/lib/shopkeeper-commerce';
import {
  mergeOrdersIdempotently,
  upsertOrderInList,
} from '@/lib/order-validation';
import {
  fetchSharedStoreState,
  fetchShopkeeperOrders,
  openShopkeeperOrderStream,
  patchShopkeeperOrder,
  playSubtleOrderChime,
  publishSharedStoreState,
} from '@/lib/realtime-client';
import { auth } from '@/lib/firebase';
import {
  isVerifiedShopkeeperFirebaseUser,
  signInWithGooglePopup,
  signOutFirebaseUser,
  subscribeShopkeeperOrdersFirestore,
  syncOrderUpdateToFirestore,
  syncStoreConfigToFirestore,
} from '@/lib/firestore-sync';
import SafeProductImage from './SafeProductImage';
import ShopkeeperAnalyticsSection from './ShopkeeperAnalyticsSection';
import BrandLogo from './BrandLogo';
import { retryDynamicImport } from '@/lib/chunk-retry';

// Lazy-load the full-screen Visual Website Designer so initial /shopkeeper load stays ultra-fast
const ShopkeeperDesignStudio = dynamic(
  () => retryDynamicImport(() => import('./ShopkeeperDesignStudio')),
  {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 bg-[#0F172A] text-[#F7F5EE] flex items-center justify-center">
      <div className="text-center space-y-2">
        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#D9F238] border-t-transparent animate-spin" />
        <p className="text-xs font-mono uppercase tracking-wider text-[#D9F238]">
          Loading Full-Screen Website Designer...
        </p>
      </div>
    </div>
  ),
});

type HubSection = 'orders' | 'analytics' | 'products' | 'reviews' | 'settings';

const ORDER_FILTER_TABS: { id: OrderFilterState; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'processing', label: 'Confirm Processing' },
  { id: 'confirmed', label: 'Confirmed' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
];

const DELIVERY_ETA_PRESETS = [
  'Today (Same Day)',
  'Tomorrow by 6 PM',
  '2–3 Business Days',
  '4–5 Business Days',
];

const STATE_BADGE_STYLES: Record<
  Exclude<OrderFilterState, 'all'>,
  { bg: string; text: string; border: string; label: string }
> = {
  pending: {
    bg: 'bg-[#FEF3C7]',
    text: 'text-[#92400E]',
    border: 'border-[#D97706]',
    label: 'Pending Review',
  },
  processing: {
    bg: 'bg-[#DBEAFE]',
    text: 'text-[#1E40AF]',
    border: 'border-[#2563EB]',
    label: 'Confirm Processing',
  },
  confirmed: {
    bg: 'bg-[#D1FAE5]',
    text: 'text-[#065F46]',
    border: 'border-[#059669]',
    label: 'Confirmed for Delivery',
  },
  delivered: {
    bg: 'bg-[#E0E7FF]',
    text: 'text-[#312E81]',
    border: 'border-[#4F46E5]',
    label: 'Delivered',
  },
  cancelled: {
    bg: 'bg-[#FEE2E2]',
    text: 'text-[#991B1B]',
    border: 'border-[#DC2626]',
    label: 'Cancelled',
  },
};

interface ShopkeeperHubProps {
  authMode: 'claimed' | 'env' | 'setup';
  csrfToken: string;
  onRefreshCsrf: () => Promise<string>;
  onLock: () => void;
}

interface ProductFormState {
  editingId: string | null;
  name: string;
  department: Department;
  subcategory: string;
  giftType: GiftSubType;
  price: string;
  originalPrice: string;
  costPrice: string;
  stockCount: string;
  dispatchTime: string;
  unitLabel: string;
  shortDescription: string;
  description: string;
  imagePresetKey: ImagePresetKey;
  customImageDataUrl: string;
  variantLabel: string;
  variantOptionsText: string;
  customizable: boolean;
  bestSeller: boolean;
  recommended: boolean;
  newArrival: boolean;
}

const EMPTY_PRODUCT_FORM: ProductFormState = {
  editingId: null,
  name: '',
  department: 'stationery',
  subcategory: 'Everyday Stationery',
  giftType: 'ready',
  price: '',
  originalPrice: '',
  costPrice: '',
  stockCount: '25',
  dispatchTime: 'Same-day in Gwalior',
  unitLabel: 'per unit',
  shortDescription: '',
  description: '',
  imagePresetKey: 'notebooks',
  customImageDataUrl: '',
  variantLabel: 'Variant',
  variantOptionsText: 'Standard',
  customizable: false,
  bestSeller: false,
  recommended: false,
  newArrival: true,
};

export default function ShopkeeperHub({
  authMode,
  csrfToken,
  onRefreshCsrf,
  onLock,
}: ShopkeeperHubProps) {
  const [activeSection, setActiveSection] = useState<HubSection>('orders');
  const [designModeOpen, setDesignModeOpen] = useState(false);

  // Core store datasets
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>(() => readStoredCatalog());
  const [designConfig, setDesignConfig] = useState<StorefrontDesignConfig>(() =>
    readStoredDesign()
  );

  // Real-time stream, live alerts, cloud sync, and order pagination
  const [streamState, setStreamState] = useState<'connecting' | 'live' | 'reconnecting'>('connecting');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  const [recentlyArrivedIds, setRecentlyArrivedIds] = useState<string[]>([]);
  const [liveArrivalBanner, setLiveArrivalBanner] = useState<OrderRecord | null>(null);
  const [visibleOrderLimit, setVisibleOrderLimit] = useState(25);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [cloudConnecting, setCloudConnecting] = useState(false);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Track Firebase Google Auth state for optional multi-region Cloud Firestore sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
    });
    return () => unsub();
  }, []);

  const isCloudSynced = isVerifiedShopkeeperFirebaseUser(firebaseUser);

  const handleToggleCloudSync = async () => {
    if (isCloudSynced) {
      await signOutFirebaseUser();
      showToast('Disconnected Google Cloud Sync. Live server stream remains active.');
      return;
    }
    setCloudConnecting(true);
    try {
      const user = await signInWithGooglePopup();
      if (isVerifiedShopkeeperFirebaseUser(user)) {
        showToast('Cloud Firestore real-time sync connected!');
      } else {
        showToast('Signed in, using live server sync. Use the store owner Google account for Firestore sync.');
      }
    } catch {
      showToast('Google sign-in cancelled. Live server sync remains active.');
    } finally {
      setCloudConnecting(false);
    }
  };

  // Load persisted catalog, orders, and design config from both server & local cache
  const refreshAllData = useCallback(async () => {
    const [serverOrders, localOrders, sharedStore] = await Promise.all([
      fetchShopkeeperOrders(),
      readAllStoresOrdersAsync(),
      fetchSharedStoreState(true),
    ]);
    const mergedOrders = mergeOrdersIdempotently(
      localOrders,
      serverOrders ?? [],
      true
    );
    setOrders(mergedOrders);
    if (sharedStore?.catalog && sharedStore.catalog.length > 0) {
      const hydrated = deserializeProducts(sharedStore.catalog);
      setProducts(hydrated);
      saveStoredCatalog(hydrated);
    } else {
      setProducts(readStoredCatalog());
    }
    if (sharedStore?.design) {
      setDesignConfig((prev) => ({
        ...prev,
        ...sharedStore.design,
        upi: { ...prev.upi, ...(sharedStore.design?.upi ?? {}) },
      }));
    } else {
      setDesignConfig(readStoredDesign());
    }
    setOrdersLoading(false);
  }, []);

  // Primary real-time SSE stream: orders placed in ANY browser pop up immediately with ZERO reload
  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        void refreshAllData();
      }
    });

    const closeStream = openShopkeeperOrderStream({
      onConnectionChange: (st) => {
        if (active) setStreamState(st);
      },
      onInit: (serverOrders) => {
        if (!active) return;
        setOrders((prev) => mergeOrdersIdempotently(prev, serverOrders, true));
        setOrdersLoading(false);
      },
      onOrderCreated: (incomingOrder) => {
        if (!active) return;
        setOrders((prev) => {
          const { orders: next, isNew } = upsertOrderInList(prev, incomingOrder);
          if (isNew) {
            setLiveArrivalBanner(incomingOrder);
            setRecentlyArrivedIds((ids) =>
              ids.includes(incomingOrder.orderId) ? ids : [incomingOrder.orderId, ...ids].slice(0, 20)
            );
            if (soundEnabledRef.current) {
              playSubtleOrderChime();
            }
            window.setTimeout(() => {
              setRecentlyArrivedIds((ids) => ids.filter((id) => id !== incomingOrder.orderId));
            }, 25_000);
          }
          return next;
        });
        // Mirror guest browser order into Cloud Firestore if owner Google Cloud Sync is connected
        if (isVerifiedShopkeeperFirebaseUser(auth.currentUser)) {
          void syncOrderUpdateToFirestore(incomingOrder).catch(() => {});
        }
      },
      onOrderUpdated: (updatedOrder) => {
        if (!active) return;
        setOrders((prev) => upsertOrderInList(prev, updatedOrder).orders);
      },
    });

    const onStorage = () => {
      void refreshAllData();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      closeStream();
      window.removeEventListener('storage', onStorage);
    };
  }, [refreshAllData]);

  // Secondary multi-region Cloud Firestore real-time listener when owner Google Cloud Sync is active
  useEffect(() => {
    if (!isCloudSynced) return;
    const unsub = subscribeShopkeeperOrdersFirestore((cloudOrders) => {
      setOrders((prev) => mergeOrdersIdempotently(prev, cloudOrders, true));
      setOrdersLoading(false);
    });
    return () => unsub();
  }, [isCloudSynced]);

  // ---------------- ORDERS STATE ----------------
  const [orderFilter, setOrderFilter] = useState<OrderFilterState>('all');
  const [orderStoreFilter, setOrderStoreFilter] = useState<'all' | Department>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [etaDrafts, setEtaDrafts] = useState<Record<string, string>>({});
  const [etaNoteDrafts, setEtaNoteDrafts] = useState<Record<string, string>>({});
  const [cancelOpenFor, setCancelOpenFor] = useState<string | null>(null);
  const [cancelReasonDraft, setCancelReasonDraft] = useState('');
  const [priceEditOpenFor, setPriceEditOpenFor] = useState<string | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [priceNoteDrafts, setPriceNoteDrafts] = useState<Record<string, string>>({});

  // ---------------- PRODUCTS STATE ----------------
  const [productStoreFilter, setProductStoreFilter] = useState<'all' | Department>('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'out-of-stock'>('all');
  const [productSearch, setProductSearch] = useState('');
  const [inlinePriceDrafts, setInlinePriceDrafts] = useState<
    Record<string, { price: string; originalPrice: string; costPrice: string; stockCount: string }>
  >({});
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [imageUploading, setImageUploading] = useState(false);

  // ---------------- REVIEWS STATE ----------------
  const [reviewFilter, setReviewFilter] = useState<'all' | 'approved' | 'hidden'>('all');
  const [reviewSearch, setReviewSearch] = useState('');
  const [newReviewProductId, setNewReviewProductId] = useState<string>(PRODUCTS[0]?.id ?? '');
  const [newReviewAuthor, setNewReviewAuthor] = useState('');
  const [newReviewRole, setNewReviewRole] = useState('');
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewComment, setNewReviewComment] = useState('');

  // ---------------- SETTINGS / PASSCODE STATE ----------------
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmNewPasscode, setConfirmNewPasscode] = useState('');
  const [showNewPasscode, setShowNewPasscode] = useState(false);
  const [passcodeMessage, setPasscodeMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [passcodeSaving, setPasscodeSaving] = useState(false);

  // Analytics across all orders & products
  const analytics = useMemo(
    () => computeShopkeeperAnalytics(orders, products),
    [orders, products]
  );

  // Counts per order filter tab
  const orderTabCounts = useMemo(() => {
    const counts: Record<OrderFilterState, number> = {
      all: orders.length,
      pending: 0,
      processing: 0,
      confirmed: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const ord of orders) {
      const st = getOrderDashboardState(ord);
      counts[st] += 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const byState = filterOrdersByDashboardState(orders, orderFilter);
    const q = orderSearch.trim().toLowerCase();
    return byState.filter((ord) => {
      if (orderStoreFilter !== 'all' && (ord.storeKey ?? 'stationery') !== orderStoreFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ord.orderId.toLowerCase().includes(q) ||
        ord.customer.fullName.toLowerCase().includes(q) ||
        ord.customer.phone.toLowerCase().includes(q) ||
        ord.customer.city.toLowerCase().includes(q) ||
        ord.items.some((it) => it.name.toLowerCase().includes(q))
      );
    });
  }, [orders, orderFilter, orderStoreFilter, orderSearch]);

  // Apply an action to an order optimistically, persist on server (broadcasting live via SSE), local cache & Firestore
  const handleOrderAction = async (
    order: OrderRecord,
    action: ShopkeeperOrderAction,
    successMsg: string
  ) => {
    const optimisticNext = applyOrderShopkeeperAction(order, action);
    setOrders((prev) =>
      prev.map((o) =>
        o.orderId === order.orderId ? { ...optimisticNext, storeKey: o.storeKey ?? order.storeKey } : o
      )
    );

    const serverRes = await patchShopkeeperOrder(
      order.orderId,
      action,
      csrfToken,
      onRefreshCsrf
    );
    const authoritative = serverRes.ok && serverRes.order ? serverRes.order : optimisticNext;

    if (serverRes.ok && serverRes.order) {
      setOrders((prev) =>
        prev.map((o) =>
          o.orderId === order.orderId ? { ...authoritative, storeKey: o.storeKey ?? authoritative.storeKey } : o
        )
      );
    }

    // Keep local browser store mirror updated cleanly too
    const updatedLocal = await updateOrderRecordAcrossStoresAsync(
      order.orderId,
      order.storeKey,
      () => authoritative
    );
    if (!updatedLocal) {
      const targetStore: Department = order.storeKey ?? 'stationery';
      const nextStoreOrders = orders
        .map((o) => (o.orderId === order.orderId ? { ...authoritative, storeKey: targetStore } : o))
        .filter((o) => (o.storeKey ?? 'stationery') === targetStore);
      await saveStoreOrdersAsync(targetStore, nextStoreOrders);
    }

    // Sync to Cloud Firestore when connected
    if (isVerifiedShopkeeperFirebaseUser(auth.currentUser)) {
      void syncOrderUpdateToFirestore(authoritative).catch(() => {});
    }

    showToast(successMsg);
  };

  // ---------------- PRODUCT ACTIONS ----------------
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productStoreFilter !== 'all' && p.department !== productStoreFilter) return false;
      if (productStockFilter === 'out-of-stock' && p.inStock && p.stockCount > 0) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.subcategory.toLowerCase().includes(q)
      );
    });
  }, [products, productStoreFilter, productStockFilter, productSearch]);

  const persistProducts = useCallback(
    (next: Product[], message: string) => {
      setProducts(next);
      saveStoredCatalog(next);
      void publishSharedStoreState(
        { catalog: serializeProducts(next) },
        csrfToken,
        onRefreshCsrf
      );
      showToast(message);
    },
    [csrfToken, onRefreshCsrf, showToast]
  );

  const handleSaveInlinePrice = (prod: Product) => {
    const draft = inlinePriceDrafts[prod.id];
    if (!draft) return;
    const nextPrice = Math.max(1, Math.min(500_000, Math.round(Number(draft.price) || prod.price)));
    const parsedMrp = Number(draft.originalPrice);
    const nextMrp =
      draft.originalPrice.trim() && Number.isFinite(parsedMrp) && parsedMrp > nextPrice
        ? Math.min(900_000, Math.round(parsedMrp))
        : undefined;
    const parsedCost = Number(draft.costPrice);
    const nextCost =
      draft.costPrice.trim() && Number.isFinite(parsedCost) && parsedCost > 0
        ? Math.min(500_000, Math.round(parsedCost))
        : undefined;
    const stockRaw = draft.stockCount.trim();
    const parsedStock = stockRaw === '' ? 0 : Number(stockRaw);
    const nextStock = Math.max(
      0,
      Math.min(100_000, Math.round(Number.isFinite(parsedStock) ? parsedStock : 0))
    );

    const nextList = products.map((p) =>
      p.id === prod.id
        ? {
            ...p,
            price: nextPrice,
            originalPrice: nextMrp,
            costPrice: nextCost,
            stockCount: nextStock,
            inStock: nextStock > 0 ? p.inStock || prod.stockCount === 0 : false,
          }
        : p
    );
    const toastMsg =
      nextStock === 0
        ? `"${prod.name}" saved at ${formatINR(nextPrice)} — Stock is 0, so it is now marked Out of Stock on the storefront.`
        : `Updated "${prod.name}" to ${formatINR(nextPrice)} (Stock: ${nextStock}).`;
    persistProducts(nextList, toastMsg);
    setInlinePriceDrafts((prev) => {
      const cloned = { ...prev };
      delete cloned[prod.id];
      return cloned;
    });
  };

  const handleToggleStock = (prod: Product) => {
    const nextInStock = !(prod.inStock && prod.stockCount > 0);
    const nextStock = nextInStock ? Math.max(1, prod.stockCount) : 0;
    const nextList = products.map((p) =>
      p.id === prod.id ? { ...p, inStock: nextInStock, stockCount: nextStock } : p
    );
    persistProducts(
      nextList,
      nextInStock
        ? `"${prod.name}" marked In Stock (${nextStock} available).`
        : `"${prod.name}" marked Out of Stock — hidden from checkout until restocked.`
    );
  };

  const handleDeleteProduct = (prod: Product) => {
    if (products.length <= 1) {
      showToast('Keep at least one product in the catalog.');
      return;
    }
    const nextList = products.filter((p) => p.id !== prod.id);
    persistProducts(nextList, `Removed "${prod.name}" from store catalog.`);
  };

  const openAddProductModal = () => {
    setProductForm(EMPTY_PRODUCT_FORM);
    setProductFormOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setProductForm({
      editingId: prod.id,
      name: prod.name,
      department: prod.department,
      subcategory: prod.subcategory,
      giftType: prod.giftType ?? 'ready',
      price: String(prod.price),
      originalPrice: prod.originalPrice ? String(prod.originalPrice) : '',
      costPrice: prod.costPrice ? String(prod.costPrice) : '',
      stockCount: String(prod.stockCount),
      dispatchTime: prod.dispatchTime,
      unitLabel: prod.unitLabel ?? '',
      shortDescription: prod.shortDescription,
      description: prod.description,
      imagePresetKey: prod.imagePresetKey ?? 'notebooks',
      customImageDataUrl: typeof prod.image === 'string' ? prod.image : '',
      variantLabel: prod.variants.label,
      variantOptionsText: prod.variants.options.join(', '),
      customizable: prod.customizable,
      bestSeller: Boolean(prod.badges?.bestSeller),
      recommended: Boolean(prod.badges?.recommended),
      newArrival: Boolean(prod.badges?.newArrival),
    });
    setProductFormOpen(true);
  };

  const handleProductImageUpload = async (file: File | null) => {
    if (!file) return;
    setImageUploading(true);
    try {
      const compressed = await compressImageFile(file, 720, 0.78);
      setProductForm((prev) => ({ ...prev, customImageDataUrl: compressed }));
      showToast('Product photo uploaded & compressed.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setImageUploading(false);
    }
  };

  const handleProductFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!productForm.name.trim()) {
      showToast('Please enter a product name.');
      return;
    }
    const existing = productForm.editingId
      ? products.find((p) => p.id === productForm.editingId)
      : undefined;

    const parsedStock = productForm.stockCount.trim() === '' ? 0 : Number(productForm.stockCount) || 0;
    const sanitized = buildSanitizedProduct(
      {
        id: existing?.id,
        name: productForm.name,
        department: productForm.department,
        subcategory: productForm.subcategory,
        giftType: productForm.giftType,
        price: Number(productForm.price) || 199,
        originalPrice: productForm.originalPrice.trim()
          ? Number(productForm.originalPrice)
          : undefined,
        costPrice: productForm.costPrice.trim() ? Number(productForm.costPrice) : undefined,
        stockCount: parsedStock,
        dispatchTime: productForm.dispatchTime,
        unitLabel: productForm.unitLabel,
        shortDescription: productForm.shortDescription,
        description: productForm.description,
        imagePresetKey: productForm.imagePresetKey,
        customImageDataUrl: productForm.customImageDataUrl || undefined,
        variantLabel: productForm.variantLabel,
        variantOptions: productForm.variantOptionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        customizable: productForm.customizable,
        bestSeller: productForm.bestSeller,
        recommended: productForm.recommended,
        newArrival: productForm.newArrival,
      },
      existing,
      (key) => IMAGE_PRESETS[key].src
    );

    const nextList = existing
      ? products.map((p) => (p.id === existing.id ? sanitized : p))
      : [sanitized, ...products];

    const outOfStockSuffix =
      sanitized.stockCount === 0 ? ' (Marked Out of Stock because stock is 0.)' : '';
    persistProducts(
      nextList,
      existing
        ? `Saved changes to "${sanitized.name}".${outOfStockSuffix}`
        : `Added "${sanitized.name}" to ${STORE_THEMES[sanitized.department].shortName}.${outOfStockSuffix}`
    );
    setProductFormOpen(false);
  };

  // ---------------- REVIEWS ACTIONS ----------------
  const allReviewsFlat = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    const list: { product: Product; review: ProductReview }[] = [];
    for (const prod of products) {
      for (const rev of prod.reviews ?? []) {
        const st = rev.status ?? 'approved';
        if (reviewFilter === 'approved' && st === 'hidden') continue;
        if (reviewFilter === 'hidden' && st !== 'hidden') continue;
        if (
          q &&
          !rev.author.toLowerCase().includes(q) &&
          !rev.comment.toLowerCase().includes(q) &&
          !prod.name.toLowerCase().includes(q)
        ) {
          continue;
        }
        list.push({ product: prod, review: rev });
      }
    }
    return list;
  }, [products, reviewFilter, reviewSearch]);

  const handleAddCustomerReview = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = newReviewProductId || products[0]?.id;
    if (!targetId || !newReviewAuthor.trim() || !newReviewComment.trim()) {
      showToast('Please enter customer name and review comment.');
      return;
    }

    const review: ProductReview = {
      id: `rev-${Date.now().toString(36)}`,
      author: newReviewAuthor.trim().slice(0, 60),
      role: newReviewRole.trim().slice(0, 60) || 'Verified Gwalior Buyer',
      rating: Math.min(5, Math.max(1, Math.round(newReviewRating))),
      date: new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      comment: newReviewComment.trim().slice(0, 500),
      status: 'approved',
    };

    const nextList = products.map((prod) => {
      if (prod.id !== targetId) return prod;
      const nextReviews = [review, ...(prod.reviews ?? [])];
      const { rating, reviewCount } = recalculateProductRating(nextReviews, prod.rating);
      return { ...prod, reviews: nextReviews, rating, reviewCount };
    });

    persistProducts(nextList, `Added customer review from ${review.author}.`);
    setNewReviewAuthor('');
    setNewReviewRole('');
    setNewReviewRating(5);
    setNewReviewComment('');
  };

  const handleReviewModeration = (
    productId: string,
    reviewId: string,
    action: 'approve' | 'hide' | 'delete'
  ) => {
    const nextList = products.map((prod) => {
      if (prod.id !== productId) return prod;
      const nextReviews =
        action === 'delete'
          ? (prod.reviews ?? []).filter((r) => r.id !== reviewId)
          : (prod.reviews ?? []).map((r) =>
              r.id === reviewId
                ? { ...r, status: action === 'hide' ? ('hidden' as const) : ('approved' as const) }
                : r
            );
      const { rating, reviewCount } = recalculateProductRating(nextReviews, prod.rating);
      return { ...prod, reviews: nextReviews, rating, reviewCount };
    });

    const msg =
      action === 'delete'
        ? 'Review deleted.'
        : action === 'hide'
          ? 'Review hidden from public storefront.'
          : 'Review approved & visible on storefront.';
    persistProducts(nextList, msg);
  };

  // ---------------- SETTINGS & PASSCODE ACTIONS ----------------
  const handleSaveStoreSettings = (e: React.FormEvent) => {
    e.preventDefault();
    saveStoredDesign(designConfig);
    void publishSharedStoreState({ design: designConfig }, csrfToken, onRefreshCsrf);
    if (isVerifiedShopkeeperFirebaseUser(auth.currentUser)) {
      void syncStoreConfigToFirestore(designConfig).catch(() => {});
    }
    showToast('Store delivery defaults & UPI settings saved live across all devices.');
  };

  const handleChangePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeMessage(null);
    const check = validatePasscodeInput(newPasscode, 'setup');
    if (!check.valid) {
      setPasscodeMessage({ type: 'err', text: check.error || 'Invalid passcode.' });
      return;
    }
    if (newPasscode !== confirmNewPasscode) {
      setPasscodeMessage({ type: 'err', text: 'Passcodes do not match.' });
      return;
    }
    setPasscodeSaving(true);
    try {
      let tok = csrfToken;
      if (!tok) tok = await onRefreshCsrf();
      const send = (t: string) =>
        fetch('/api/shopkeeper/auth', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': t,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ action: 'change-passcode', newPasscode }),
        });
      let res = await send(tok);
      if (res.status === 403) {
        const refreshed = await onRefreshCsrf();
        if (refreshed) res = await send(refreshed);
      }
      const data = (await res.json()) as { updated?: boolean; error?: string };
      if (!res.ok || !data.updated) {
        setPasscodeMessage({ type: 'err', text: data.error || 'Could not update passcode.' });
        return;
      }
      setNewPasscode('');
      setConfirmNewPasscode('');
      setPasscodeMessage({
        type: 'ok',
        text: 'Shopkeeper passcode updated! Your current session stays signed in.',
      });
    } catch {
      setPasscodeMessage({ type: 'err', text: 'Could not reach authentication service.' });
    } finally {
      setPasscodeSaving(false);
    }
  };

  // Full-screen Visual Website Design Mode overlay
  if (designModeOpen) {
    return (
      <ShopkeeperDesignStudio
        initialFullscreen
        csrfToken={csrfToken}
        onRefreshCsrf={onRefreshCsrf}
        onExitDesign={() => setDesignModeOpen(false)}
        onLock={onLock}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col">
      {/* Top Shopkeeper Navigation Header */}
      <header className="sticky top-0 z-30 bg-[#0F172A] text-[#F7F5EE] border-b-2 border-[#111827]">
        <div className="tc-prism-strip h-1 w-full" aria-hidden="true" />
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <BrandLogo size="sm" priority />
            <div className="min-w-0">
              <p className="font-display text-sm font-extrabold leading-tight truncate">
                True Colors Shop
              </p>
              <p className="text-[11px] font-mono text-[#94A3B8] leading-tight">
                Shopkeeper Hub
              </p>
            </div>
          </div>

          {/* Center Section Tabs */}
          <nav
            aria-label="Shopkeeper sections"
            className="hidden lg:flex items-center gap-1 bg-[#1E293B] p-1 rounded-xl"
          >
            {(
              [
                { id: 'orders', label: 'Orders', icon: ShoppingBag, badge: analytics.totalOrders },
                { id: 'analytics', label: 'Analytics', icon: BarChart3 },
                { id: 'products', label: 'Products & Pricing', icon: Package, badge: products.length },
                { id: 'reviews', label: 'Reviews', icon: Star, badge: analytics.totalReviewsCount },
                { id: 'settings', label: 'Store & Delivery', icon: Settings },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSection(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-[#0F172A]'
                      : 'text-[#CBD5E1] hover:text-white hover:bg-[#334155]/60'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {'badge' in tab && typeof tab.badge === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold tabular-nums ${
                        active ? 'bg-[#0F172A] text-[#D9F238]' : 'bg-[#0F172A]/70 text-[#94A3B8]'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Primary Actions: Sound + Cloud Sync + Design Full-Screen Mode + Live Site + Lock */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute new order sound' : 'Unmute new order sound'}
              title={soundEnabled ? 'New order sound chime: ON' : 'New order sound chime: OFF'}
              className="w-9 h-9 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4 text-[#D9F238]" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => void handleToggleCloudSync()}
              disabled={cloudConnecting}
              title={
                isCloudSynced
                  ? 'Google Cloud Firestore Sync active across all regions'
                  : 'Connect Google account for multi-region Cloud Firestore sync'
              }
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isCloudSynced
                  ? 'bg-[#065F46] text-[#D1FAE5] border border-[#10B981]'
                  : 'bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{isCloudSynced ? 'Cloud Synced' : cloudConnecting ? 'Connecting...' : 'Cloud Sync'}</span>
            </button>

            <button
              type="button"
              onClick={() => setDesignModeOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg bg-[#D9F238] hover:bg-[#E5FA60] text-[#111827] border-2 border-[#111827] text-xs font-extrabold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
            >
              <Paintbrush className="w-3.5 h-3.5" />
              <span>Design</span>
              <Maximize2 className="w-3 h-3 opacity-80 hidden sm:inline" />
            </button>

            <Link
              href="/"
              className="hidden sm:inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-[#CBD5E1] hover:text-white hover:bg-[#1E293B] transition-colors whitespace-nowrap"
            >
              <span>Live Site</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={onLock}
              aria-label="Sign out and lock shopkeeper hub"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-semibold text-[#FCA5A5] hover:text-white hover:bg-[#7F1D1D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>

        {/* Mobile/Tablet Section Tabs */}
        <div className="lg:hidden border-t border-[#1E293B] px-3 py-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'orders', label: `Orders (${analytics.totalOrders})` },
              { id: 'analytics', label: 'Analytics' },
              { id: 'products', label: `Products (${products.length})` },
              { id: 'reviews', label: `Reviews (${analytics.totalReviewsCount})` },
              { id: 'settings', label: 'Store & Delivery' },
            ] as const
          ).map((tab) => {
            const active = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  active ? 'bg-white text-[#0F172A]' : 'bg-[#1E293B] text-[#CBD5E1]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Instant Real-Time Incoming Order Pop-up Banner (No Reload Needed) */}
        {liveArrivalBanner && (
          <div
            role="alert"
            data-testid="live-order-alert"
            className="bg-[#0F766E] text-white border-2 border-[#111827] rounded-2xl px-4 sm:px-5 py-3.5 shadow-[5px_5px_0px_#D9F238] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-full bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-mono font-extrabold uppercase tracking-wider text-[#D9F238]">
                  New Order Popped In Live
                </p>
                <p className="text-sm font-extrabold truncate">
                  #{liveArrivalBanner.orderId} · {liveArrivalBanner.customer.fullName} ·{' '}
                  {formatINR(liveArrivalBanner.total)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeSection !== 'orders' && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('orders');
                    setOrderFilter('all');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#D9F238] text-[#111827] border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                >
                  View Order
                </button>
              )}
              <button
                type="button"
                onClick={() => setLiveArrivalBanner(null)}
                aria-label="Dismiss new order alert"
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Live Toast Banner */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-40 max-w-sm bg-[#0F172A] text-[#F7F5EE] border-2 border-[#D9F238] shadow-[4px_4px_0px_#111827] rounded-xl px-4 py-3 text-xs font-bold flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-[#D9F238] shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Top Live Metrics Strip */}
        <section aria-label="Store metrics overview" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#111827]">
            <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
              <span>Persons Ordered</span>
              <Users className="w-4 h-4 text-[#1E40AF]" />
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111827] tabular-nums">
              {analytics.uniqueCustomersCount}
            </p>
            <p className="text-[11px] text-[#4B5563] mt-0.5 tabular-nums">
              Across {analytics.totalOrders} total {analytics.totalOrders === 1 ? 'order' : 'orders'}
            </p>
          </div>

          <div className="bg-white border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#111827]">
            <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
              <span>Pending Action</span>
              <Clock className="w-4 h-4 text-[#D97706]" />
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-[#92400E] tabular-nums">
              {orderTabCounts.pending}
            </p>
            <p className="text-[11px] text-[#4B5563] mt-0.5 tabular-nums">
              {orderTabCounts.processing} processing · {orderTabCounts.confirmed} confirmed
            </p>
          </div>

          <div className="bg-white border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#111827]">
            <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
              <span>Real Net Profit</span>
              <ShieldCheck className="w-4 h-4 text-[#0F766E]" />
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-[#0F766E] tabular-nums">
              {formatINR(analytics.netProfit)}
            </p>
            <p className="text-[11px] text-[#4B5563] mt-0.5 tabular-nums">
              Sales {formatINR(analytics.grossRevenue)} · {orderTabCounts.cancelled} cancelled
            </p>
          </div>

          <div className="bg-white border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#111827]">
            <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
              <span>Active Catalog</span>
              <Package className="w-4 h-4 text-[#701A75]" />
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-[#111827] tabular-nums">
              {analytics.activeProductsCount}
              <span className="text-sm font-semibold text-[#6B7280]"> / {products.length}</span>
            </p>
            <p
              className={`text-[11px] mt-0.5 font-semibold ${
                analytics.outOfStockCount > 0 ? 'text-[#B91C1C]' : 'text-[#4B5563]'
              }`}
            >
              {analytics.outOfStockCount > 0
                ? `${analytics.outOfStockCount} out of stock — restock needed`
                : 'All products in stock'}
            </p>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-[#172554] text-[#F7F5EE] border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#D9F238] flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs font-bold text-[#CBD5E1]">
              <span>Customer Rating</span>
              <Star className="w-4 h-4 text-[#D9F238] fill-[#D9F238]" />
            </div>
            <p className="mt-1.5 font-display text-2xl font-extrabold text-[#D9F238] tabular-nums">
              {analytics.totalReviewsCount > 0 ? `${analytics.averageStoreRating}★` : '—'}
            </p>
            <p className="text-[11px] text-[#CBD5E1] mt-0.5 tabular-nums">
              {analytics.totalReviewsCount > 0
                ? `${analytics.totalReviewsCount} published reviews`
                : 'No ratings yet'}
            </p>
          </div>
        </section>

        {/* ===================== SECTION 0: REAL-TIME ANALYTICS ===================== */}
        {activeSection === 'analytics' && (
          <ShopkeeperAnalyticsSection
            analytics={analytics}
            orders={orders}
            onGoToProducts={() => setActiveSection('products')}
          />
        )}

        {/* ===================== SECTION 1: ORDERS DASHBOARD ===================== */}
        {activeSection === 'orders' && (
          <section aria-label="Customer orders dashboard" className="space-y-4">
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#111827] space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
                      Customer Orders &amp; Delivery Control
                    </h1>
                    <span
                      data-stream-state={streamState}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                        streamState === 'live'
                          ? 'bg-[#D1FAE5] text-[#065F46] border-[#10B981]'
                          : 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          streamState === 'live' ? 'bg-[#10B981] animate-pulse' : 'bg-[#D97706]'
                        }`}
                      />
                      {streamState === 'live' ? 'Live Auto-Sync' : 'Connecting...'}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
                    New orders from any browser appear here automatically without reloading. Verify payments, confirm or cancel orders, and set delivery times.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshAllData()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F7F5EE] hover:bg-[#E5E7EB] border-2 border-[#111827] text-xs font-bold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSection('analytics')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172554] hover:bg-[#1E3A8A] text-[#D9F238] border-2 border-[#111827] text-xs font-bold cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>View Analytics</span>
                  </button>
                </div>
              </div>

              {/* Filter Tabs: All, Pending, Processing, Confirmed, Delivered, Cancelled */}
              <div className="flex flex-wrap items-center gap-2 pt-1" role="tablist" aria-label="Filter orders by status">
                {ORDER_FILTER_TABS.map((tab) => {
                  const active = orderFilter === tab.id;
                  const count = orderTabCounts[tab.id];
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setOrderFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border-2 border-[#111827] text-xs font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#172554] text-[#D9F238] shadow-[2px_2px_0px_#111827]'
                          : 'bg-[#F7F5EE] text-[#111827] hover:bg-white'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                          active ? 'bg-[#D9F238] text-[#111827]' : 'bg-white text-[#4B5563]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Search & Store Filter */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search by Order ID, customer name, phone, city, or item..."
                    aria-label="Search customer orders"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                  />
                </div>
                <select
                  value={orderStoreFilter}
                  onChange={(e) => setOrderStoreFilter(e.target.value as 'all' | Department)}
                  aria-label="Filter orders by store"
                  className="px-3.5 py-2 text-sm font-semibold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                >
                  <option value="all">All 3 Stores</option>
                  <option value="stationery">Stationery Store</option>
                  <option value="printing">Print Studio</option>
                  <option value="gifts">Gifts Store</option>
                </select>
              </div>
            </div>

            {/* Orders List */}
            {ordersLoading ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl p-10 text-center text-sm font-semibold text-[#4B5563]">
                Loading orders...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl p-10 text-center shadow-[4px_4px_0px_#111827] space-y-3">
                <ShoppingBag className="w-10 h-10 mx-auto text-[#6B7280]" />
                <p className="font-display text-lg font-extrabold text-[#111827]">
                  {orders.length === 0
                    ? 'No customer orders placed yet'
                    : `No orders match the "${ORDER_FILTER_TABS.find((t) => t.id === orderFilter)?.label}" filter`}
                </p>
                <p className="text-xs sm:text-sm text-[#4B5563] max-w-md mx-auto">
                  {orders.length === 0
                    ? 'Live customer orders placed across Stationery, Print Studio, or Gifts appear here automatically in real time — no reload required.'
                    : 'Try switching status tabs or clearing your search box.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.slice(0, visibleOrderLimit).map((order) => {
                  const allowed = getAllowedOrderActions(order);
                  const state = allowed.state;
                  const badge = STATE_BADGE_STYLES[state];
                  const storeKey: Department = order.storeKey ?? 'stationery';
                  const storeTheme = STORE_THEMES[storeKey];
                  const etaValue = etaDrafts[order.orderId] ?? order.estimatedDelivery;
                  const noteValue = etaNoteDrafts[order.orderId] ?? order.deliveryPromiseNote ?? '';
                  const isCancelOpen = cancelOpenFor === order.orderId;
                  const isJustArrived = recentlyArrivedIds.includes(order.orderId);

                  return (
                    <article
                      key={order.orderId}
                      data-order-id={order.orderId}
                      className={`tc-card-perf bg-white border-2 rounded-2xl overflow-hidden transition-shadow ${
                        isJustArrived
                          ? 'border-[#0F766E] shadow-[5px_5px_0px_#D9F238] ring-2 ring-[#10B981]/40'
                          : 'border-[#111827] shadow-[4px_4px_0px_#111827]'
                      } ${order.cancelled ? 'opacity-90' : ''}`}
                    >
                      {/* Order Header */}
                      <div className="px-4 sm:px-5 py-3.5 bg-[#F7F5EE] border-b-2 border-[#111827] flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-extrabold text-[#111827]">
                            #{order.orderId}
                          </span>
                          {isJustArrived && (
                            <span className="px-2 py-0.5 rounded-full bg-[#D9F238] text-[#111827] border border-[#111827] text-[10px] font-mono font-extrabold uppercase tracking-wider">
                              NEW LIVE
                            </span>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold uppercase tracking-wide ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            {badge.label}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded text-[11px] font-bold text-white"
                            style={{ backgroundColor: storeTheme.accentHex }}
                          >
                            {storeTheme.shortName}
                          </span>
                          <span className="text-xs text-[#4B5563]">Placed {order.placedAt}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <div className="flex items-center gap-2">
                            {order.shopkeeperDiscountPercent &&
                            order.shopkeeperDiscountPercent > 0 &&
                            order.originalTotal ? (
                              <>
                                <span className="font-mono text-xs text-[#6B7280] line-through tabular-nums">
                                  {formatINR(order.originalTotal)}
                                </span>
                                <span className="font-mono text-base font-extrabold text-[#0F766E] tabular-nums">
                                  {formatINR(order.total)}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#059669] text-[10px] font-mono font-extrabold tabular-nums">
                                  −{order.shopkeeperDiscountPercent}% OFF
                                </span>
                              </>
                            ) : (
                              <span className="font-mono text-base font-extrabold text-[#111827] tabular-nums">
                                {formatINR(order.total)}
                              </span>
                            )}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              order.paymentStatus === 'verified'
                                ? 'bg-[#D1FAE5] text-[#065F46]'
                                : order.paymentStatus === 'rejected'
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : order.paymentMethod === 'cod'
                                    ? 'bg-[#E5E7EB] text-[#111827]'
                                    : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {order.paymentMethod === 'cod'
                              ? 'Cash on Delivery'
                              : order.paymentStatus === 'verified'
                                ? 'UPI Verified'
                                : order.paymentStatus === 'rejected'
                                  ? 'UPI Rejected'
                                  : 'UPI Pending Verification'}
                          </span>
                        </div>
                      </div>

                      {/* Order Body */}
                      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                        {/* Left: Customer + Items */}
                        <div className="lg:col-span-6 space-y-3">
                          <div className="text-xs space-y-1">
                            <p className="font-extrabold text-sm text-[#111827]">
                              {order.customer.fullName}{' '}
                              <span className="font-mono font-semibold text-[#4B5563]">
                                · {order.customer.phone}
                              </span>
                            </p>
                            <p className="text-[#4B5563]">
                              {order.customer.address}, {order.customer.city} — {order.customer.pinCode}
                            </p>
                            {order.upiUtr && (
                              <p className="font-mono text-[11px] font-bold text-[#1E40AF]">
                                UPI UTR: {order.upiUtr}
                              </p>
                            )}
                          </div>

                          <div className="bg-[#FAF9F5] border border-[#CBD5E1] rounded-xl p-3 space-y-2">
                            {order.items.map((it, idx) => (
                              <div
                                key={`${order.orderId}-it-${idx}`}
                                className="flex items-start justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-[#111827]">
                                    <span className="font-mono text-[#0F766E] mr-1">
                                      {it.quantity}×
                                    </span>
                                    {it.name}
                                  </p>
                                  <p className="text-[#6B7280]">{it.variant}</p>
                                  {it.customSummary && (
                                    <p className="text-[#701A75] font-semibold mt-0.5">
                                      Custom: {it.customSummary}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono font-bold text-[#111827] shrink-0 tabular-nums">
                                  {formatINR(it.unitPrice * it.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>

                          {order.cancelled && (
                            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/40 text-xs text-[#991B1B]">
                              <p className="font-extrabold">
                                Order Cancelled{order.cancelledAt ? ` · ${order.cancelledAt}` : ''}
                              </p>
                              {order.cancellationReason && (
                                <p className="mt-0.5">Reason: {order.cancellationReason}</p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Right: Clear 4-Step Lifecycle + Delivery Controls + Valid Next Actions Only */}
                        <div className="lg:col-span-6 space-y-3.5 lg:border-l lg:border-[#E2E8F0] lg:pl-5">
                          {/* Linear 4-Stage Progress Bar */}
                          {!order.cancelled && (
                            <div className="grid grid-cols-4 gap-1.5" aria-label="Order lifecycle stage">
                              {(
                                [
                                  { step: 1, label: '1. Placed' },
                                  { step: 2, label: '2. Confirming' },
                                  { step: 3, label: '3. Confirmed' },
                                  { step: 4, label: '4. Delivered' },
                                ] as const
                              ).map((st) => {
                                const done = order.statusStep > st.step;
                                const active = order.statusStep === st.step;
                                return (
                                  <div
                                    key={st.step}
                                    className={`px-2 py-1.5 rounded-lg border text-center text-[10px] font-mono font-extrabold leading-tight ${
                                      active
                                        ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                                        : done
                                          ? 'bg-[#D1FAE5] text-[#065F46] border-[#059669]'
                                          : 'bg-[#FAF9F5] text-[#94A3B8] border-[#E2E8F0]'
                                    }`}
                                  >
                                    {done ? '✓ ' : ''}
                                    {st.label}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Estimated Delivery Time Editor — hidden once Delivered or Cancelled */}
                          {allowed.canUpdateDeliveryTime && (
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <label
                                  htmlFor={`eta-${order.orderId}`}
                                  className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#111827] flex items-center gap-1.5"
                                >
                                  <Truck className="w-3.5 h-3.5 text-[#0F766E]" />
                                  <span>Delivery Time for Customer</span>
                                </label>
                                {order.confirmedAt && (
                                  <span className="text-[11px] font-semibold text-[#0F766E]">
                                    Confirmed {order.confirmedAt}
                                  </span>
                                )}
                              </div>

                              {/* Quick Delivery Time Presets */}
                              <div className="flex flex-wrap gap-1.5">
                                {DELIVERY_ETA_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setEtaDrafts((prev) => ({ ...prev, [order.orderId]: preset }))
                                    }
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors cursor-pointer ${
                                      etaValue === preset
                                        ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                                        : 'bg-[#F7F5EE] text-[#111827] border-[#CBD5E1] hover:border-[#111827]'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  id={`eta-${order.orderId}`}
                                  type="text"
                                  value={etaValue}
                                  onChange={(e) =>
                                    setEtaDrafts((prev) => ({
                                      ...prev,
                                      [order.orderId]: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Tomorrow by 5:00 PM"
                                  className="px-3 py-2 text-xs font-semibold bg-white border-2 border-[#111827] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                                />
                                <input
                                  type="text"
                                  value={noteValue}
                                  onChange={(e) =>
                                    setEtaNoteDrafts((prev) => ({
                                      ...prev,
                                      [order.orderId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional delivery note for customer..."
                                  aria-label="Delivery note for customer"
                                  className="px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  void handleOrderAction(
                                    order,
                                    {
                                      type: 'set-delivery-time',
                                      estimatedDelivery: etaValue,
                                      deliveryPromiseNote: noteValue,
                                      confirmOrder: false,
                                    },
                                    `Updated delivery time for #${order.orderId} to "${etaValue}".`
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F5EE] hover:bg-[#E5E7EB] border border-[#111827] text-xs font-bold text-[#111827] cursor-pointer"
                              >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Update Delivery Time</span>
                              </button>
                            </div>
                          )}

                          {/* Primary Order Actions: strictly linear, single-click progression */}
                          <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                            {allowed.isLocked ? (
                              <div className="p-3.5 rounded-xl bg-[#EEF2FF] border-2 border-[#4F46E5] flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5">
                                  <CheckCircle2 className="w-5 h-5 text-[#312E81] shrink-0" />
                                  <div>
                                    <p className="text-xs font-extrabold text-[#312E81]">
                                      Delivered &amp; Completed
                                    </p>
                                    <p className="text-[11px] text-[#4338CA]">
                                      Customer received this order. Status is finalized and locked.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-wrap items-center gap-2">
                                {allowed.canVerifyPayment && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOrderAction(
                                        order,
                                        { type: 'verify-payment' },
                                        `Payment verified for #${order.orderId} — moved to Confirm Processing.`
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1E40AF] hover:bg-[#1D4ED8] text-white border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>Verify UPI Payment</span>
                                  </button>
                                )}

                                {allowed.canStartProcessing && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOrderAction(
                                        order,
                                        { type: 'set-stage', step: 2 },
                                        `Moved #${order.orderId} to Confirm Processing.`
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#DBEAFE] hover:bg-[#BFDBFE] text-[#1E40AF] border-2 border-[#1E40AF] text-xs font-extrabold cursor-pointer"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    <span>Start Confirm Process</span>
                                  </button>
                                )}

                                {allowed.canConfirmOrder && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOrderAction(
                                        order,
                                        {
                                          type: 'confirm-order',
                                          estimatedDelivery: etaValue,
                                          deliveryPromiseNote: noteValue,
                                        },
                                        `Confirmed #${order.orderId} for delivery (${etaValue}).`
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                    <span>Confirm Order</span>
                                  </button>
                                )}

                                {state === 'confirmed' && (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#ECFDF5] text-[#065F46] border border-[#059669] text-xs font-extrabold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Confirmed for Delivery</span>
                                  </span>
                                )}

                                {allowed.canMarkDelivered && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOrderAction(
                                        order,
                                        {
                                          type: 'set-stage',
                                          step: 4,
                                          statusLabel: 'Delivered — Order Received by Customer',
                                        },
                                        `Marked #${order.orderId} as Delivered.`
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#312E81] hover:bg-[#3730A3] text-white border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                                  >
                                    <Truck className="w-3.5 h-3.5" />
                                    <span>Mark Delivered</span>
                                  </button>
                                )}

                                {allowed.canAdjustPrice && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const opening = priceEditOpenFor !== order.orderId;
                                      setPriceEditOpenFor(opening ? order.orderId : null);
                                      if (opening) {
                                        setPriceDrafts((prev) => ({
                                          ...prev,
                                          [order.orderId]: String(order.total),
                                        }));
                                        setPriceNoteDrafts((prev) => ({
                                          ...prev,
                                          [order.orderId]: order.shopkeeperDiscountNote ?? '',
                                        }));
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                                  >
                                    <BadgePercent className="w-3.5 h-3.5" />
                                    <span>Edit Price / Give Discount</span>
                                  </button>
                                )}

                                {allowed.canRestoreOrder ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleOrderAction(
                                        order,
                                        { type: 'restore-order' },
                                        `Restored #${order.orderId}.`
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#D9F238] text-[#111827] border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>Restore Order</span>
                                  </button>
                                ) : (
                                  allowed.canCancelOrder && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCancelOpenFor(isCancelOpen ? null : order.orderId);
                                        setCancelReasonDraft('');
                                      }}
                                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#FEE2E2] hover:bg-[#FECACA] text-[#991B1B] border border-[#DC2626] text-xs font-extrabold cursor-pointer"
                                    >
                                      <XCircle className="w-3.5 h-3.5" />
                                      <span>Cancel Order</span>
                                    </button>
                                  )
                                )}
                              </div>
                            )}

                            {/* Lower-Only Price Discount Editor (Shopkeeper can ONLY lower price, never raise above originalTotal) */}
                            {priceEditOpenFor === order.orderId && allowed.canAdjustPrice && (() => {
                              const originalX = order.originalTotal ?? order.total;
                              const rawDraft = priceDrafts[order.orderId] ?? String(order.total);
                              const parsedDraft =
                                rawDraft.trim() === '' ? Number.NaN : Number(rawDraft);
                              const priceCheck = validatePriceAdjustment(order, parsedDraft);
                              const discountNote = priceNoteDrafts[order.orderId] ?? '';

                              return (
                                <div
                                  data-testid={`price-editor-${order.orderId}`}
                                  className="p-3.5 rounded-xl bg-[#FFFBEB] border-2 border-[#111827] space-y-2.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-xs font-extrabold text-[#111827] flex items-center gap-1.5">
                                      <BadgePercent className="w-4 h-4 text-[#0F766E]" />
                                      <span>Give Customer Discount on #{order.orderId}</span>
                                    </p>
                                    <span className="text-[11px] font-mono font-bold text-[#4B5563]">
                                      Original Price: {formatINR(originalX)} (Max allowed)
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] font-bold text-[#4B5563] mr-1">
                                      Quick discount:
                                    </span>
                                    {[5, 10, 15, 20].map((pct) => {
                                      const target = Math.max(
                                        0,
                                        Math.round(originalX * (1 - pct / 100))
                                      );
                                      return (
                                        <button
                                          key={pct}
                                          type="button"
                                          onClick={() =>
                                            setPriceDrafts((prev) => ({
                                              ...prev,
                                              [order.orderId]: String(target),
                                            }))
                                          }
                                          className="px-2.5 py-1 rounded-full bg-white hover:bg-[#D9F238] border border-[#111827] text-[11px] font-mono font-extrabold text-[#111827] cursor-pointer"
                                        >
                                          −{pct}% ({formatINR(target)})
                                        </button>
                                      );
                                    })}
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <div>
                                      <label
                                        htmlFor={`new-price-${order.orderId}`}
                                        className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1"
                                      >
                                        New Payable Total (₹) — Lower Only
                                      </label>
                                      <input
                                        id={`new-price-${order.orderId}`}
                                        type="number"
                                        min={0}
                                        max={originalX}
                                        value={rawDraft}
                                        onChange={(e) =>
                                          setPriceDrafts((prev) => ({
                                            ...prev,
                                            [order.orderId]: e.target.value,
                                          }))
                                        }
                                        className={`w-full px-3 py-1.5 text-xs font-mono font-extrabold bg-white border-2 rounded-lg text-[#111827] ${
                                          !priceCheck.valid
                                            ? 'border-[#DC2626] bg-[#FEF2F2]'
                                            : 'border-[#111827]'
                                        }`}
                                      />
                                    </div>
                                    <div>
                                      <label
                                        htmlFor={`price-note-${order.orderId}`}
                                        className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1"
                                      >
                                        Note for Customer (Optional)
                                      </label>
                                      <input
                                        id={`price-note-${order.orderId}`}
                                        type="text"
                                        value={discountNote}
                                        onChange={(e) =>
                                          setPriceNoteDrafts((prev) => ({
                                            ...prev,
                                            [order.orderId]: e.target.value,
                                          }))
                                        }
                                        placeholder="e.g. Special discount after phone call"
                                        className="w-full px-3 py-1.5 text-xs bg-white border border-[#CBD5E1] rounded-lg text-[#111827]"
                                      />
                                    </div>
                                  </div>

                                  {!priceCheck.valid ? (
                                    <div
                                      role="alert"
                                      className="p-2.5 rounded-lg bg-[#FEE2E2] border border-[#DC2626] text-xs font-bold text-[#991B1B] flex items-start gap-2"
                                    >
                                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                      <span>{priceCheck.error}</span>
                                    </div>
                                  ) : priceCheck.discountAmount > 0 ? (
                                    <div className="p-2.5 rounded-lg bg-[#D1FAE5] border border-[#059669] text-xs font-bold text-[#065F46]">
                                      Customer will see{' '}
                                      <span className="font-mono font-extrabold">
                                        {priceCheck.discountPercent}% OFF
                                      </span>{' '}
                                      — saving {formatINR(priceCheck.discountAmount)} (from{' '}
                                      {formatINR(priceCheck.originalTotal)} to{' '}
                                      {formatINR(priceCheck.adjustedTotal)}) live on their order screen.
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-[#4B5563]">
                                      Enter a lower rupee amount than {formatINR(originalX)} to apply a customer discount.
                                    </p>
                                  )}

                                  <div className="flex items-center gap-2 pt-0.5">
                                    <button
                                      type="button"
                                      disabled={!priceCheck.valid}
                                      onClick={() => {
                                        if (!priceCheck.valid) return;
                                        void handleOrderAction(
                                          order,
                                          {
                                            type: 'adjust-price',
                                            newTotal: priceCheck.adjustedTotal,
                                            note: discountNote,
                                          },
                                          priceCheck.discountAmount > 0
                                            ? `Discounted #${order.orderId} by ${priceCheck.discountPercent}% to ${formatINR(priceCheck.adjustedTotal)} — live on customer's order screen.`
                                            : `Updated payable price for #${order.orderId} to ${formatINR(priceCheck.adjustedTotal)}.`
                                        );
                                        setPriceEditOpenFor(null);
                                      }}
                                      className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D9488] text-white border-2 border-[#111827] text-xs font-extrabold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                    >
                                      Confirm Discounted Price
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPriceEditOpenFor(null)}
                                      className="px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#4B5563] cursor-pointer"
                                    >
                                      Close
                                    </button>
                                  </div>
                                </div>
                              );
                            })()}

                            {isCancelOpen && allowed.canCancelOrder && (
                              <div className="p-3 rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] space-y-2">
                                <p className="text-xs font-extrabold text-[#991B1B]">
                                  Confirm cancellation for #{order.orderId}
                                </p>
                                <input
                                  type="text"
                                  value={cancelReasonDraft}
                                  onChange={(e) => setCancelReasonDraft(e.target.value)}
                                  placeholder="Reason (e.g. Out of stock, UPI not received, Customer requested)..."
                                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#DC2626] rounded-lg text-[#111827]"
                                />
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void handleOrderAction(
                                        order,
                                        {
                                          type: 'cancel-order',
                                          reason: cancelReasonDraft || 'Cancelled by shopkeeper.',
                                        },
                                        `Cancelled #${order.orderId}.`
                                      );
                                      setCancelOpenFor(null);
                                      setCancelReasonDraft('');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer"
                                  >
                                    Confirm Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancelOpenFor(null)}
                                    className="px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-bold text-[#4B5563] cursor-pointer"
                                  >
                                    Keep Order
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
                {filteredOrders.length > visibleOrderLimit && (
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleOrderLimit((n) => n + 25)}
                      className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-[#D9F238] text-[#111827] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                    >
                      <span>
                        Show More Orders ({filteredOrders.length - visibleOrderLimit} remaining)
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ===================== SECTION 2: PRODUCTS & PRICING ===================== */}
        {activeSection === 'products' && (
          <section aria-label="Products and pricing management" className="space-y-4">
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 sm:p-5 shadow-[4px_4px_0px_#111827] space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
                    Products, Price Tags &amp; Inventory
                  </h1>
                  <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
                    Add new items, change any price tag or MRP inline, and toggle stock live across all stores.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openAddProductModal}
                    className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D9F238] text-[#111827] text-xs font-extrabold uppercase tracking-wide cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Product</span>
                  </button>
                </div>
              </div>

              {/* Out of Stock Alert Banner */}
              {analytics.outOfStockCount > 0 && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 text-xs text-[#991B1B]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <p className="font-extrabold">
                      {analytics.outOfStockCount}{' '}
                      {analytics.outOfStockCount === 1 ? 'product is' : 'products are'} currently Out of Stock and blocked from customer checkout.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setProductStockFilter((prev) =>
                        prev === 'out-of-stock' ? 'all' : 'out-of-stock'
                      )
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {productStockFilter === 'out-of-stock'
                      ? 'Show All Products'
                      : 'View Out of Stock Items'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products by name, SKU, or category..."
                    aria-label="Search catalog products"
                    className="w-full pl-10 pr-4 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                  />
                </div>
                <select
                  value={productStoreFilter}
                  onChange={(e) => setProductStoreFilter(e.target.value as 'all' | Department)}
                  aria-label="Filter products by store"
                  className="px-3.5 py-2 text-sm font-semibold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827]"
                >
                  <option value="all">All Stores ({products.length})</option>
                  <option value="stationery">Stationery</option>
                  <option value="printing">Print Studio</option>
                  <option value="gifts">Gifts</option>
                </select>
                <select
                  value={productStockFilter}
                  onChange={(e) =>
                    setProductStockFilter(e.target.value as 'all' | 'out-of-stock')
                  }
                  aria-label="Filter products by stock status"
                  className="px-3.5 py-2 text-sm font-semibold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827]"
                >
                  <option value="all">All Stock Status</option>
                  <option value="out-of-stock">
                    Out of Stock Only ({analytics.outOfStockCount})
                  </option>
                </select>
              </div>
            </div>

            {/* Products Grid with Inline Price Tag, Cost & Stock Editor */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredProducts.map((prod) => {
                const draft = inlinePriceDrafts[prod.id] ?? {
                  price: String(prod.price),
                  originalPrice: prod.originalPrice ? String(prod.originalPrice) : '',
                  costPrice: prod.costPrice ? String(prod.costPrice) : '',
                  stockCount: String(prod.stockCount),
                };
                const hasPriceChange =
                  draft.price !== String(prod.price) ||
                  draft.originalPrice !== (prod.originalPrice ? String(prod.originalPrice) : '') ||
                  draft.costPrice !== (prod.costPrice ? String(prod.costPrice) : '') ||
                  draft.stockCount !== String(prod.stockCount);
                const draftStockNum =
                  draft.stockCount.trim() === '' ? 0 : Number(draft.stockCount);
                const isDraftOutOfStock =
                  !Number.isFinite(draftStockNum) || draftStockNum <= 0;
                const isCurrentlyOutOfStock = !prod.inStock || prod.stockCount <= 0;
                const theme = STORE_THEMES[prod.department];

                return (
                  <article
                    key={prod.id}
                    className={`bg-white border-2 rounded-2xl shadow-[4px_4px_0px_#111827] overflow-hidden flex flex-col ${
                      isCurrentlyOutOfStock ? 'border-[#DC2626]' : 'border-[#111827]'
                    }`}
                  >
                    <div className="p-4 flex gap-3.5 border-b border-[#E2E8F0]">
                      <div className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-[#111827] shrink-0 bg-[#F7F5EE]">
                        <SafeProductImage
                          src={prod.image}
                          alt={prod.name}
                          sizes="80px"
                          className="object-cover"
                        />
                        {isCurrentlyOutOfStock && (
                          <span className="absolute inset-x-0 bottom-0 bg-[#DC2626] text-white text-[9px] font-mono font-extrabold text-center py-0.5 uppercase">
                            Out of Stock
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                            style={{ backgroundColor: theme.accentHex }}
                          >
                            {theme.shortName}
                          </span>
                          <span className="font-mono text-[10px] text-[#6B7280]">{prod.sku}</span>
                        </div>
                        <h3 className="font-display text-sm font-extrabold text-[#111827] leading-snug line-clamp-2">
                          {prod.name}
                        </h3>
                        <p className="text-[11px] text-[#4B5563]">
                          {prod.reviewCount > 0
                            ? `${prod.rating}★ (${prod.reviewCount} reviews)`
                            : 'No reviews yet'}{' '}
                          · {prod.dispatchTime}
                        </p>
                      </div>
                    </div>

                    {/* Inline Price Tag, Cost & Stock Editor */}
                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between bg-[#FAF9F5]">
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1">
                              Price (₹)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={500000}
                              value={draft.price}
                              onChange={(e) =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: { ...draft, price: e.target.value },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlinePrice(prod);
                              }}
                              aria-label={`Price for ${prod.name}`}
                              className="w-full px-2 py-1.5 text-xs font-mono font-extrabold bg-white border-2 border-[#111827] rounded-lg text-[#111827]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1">
                              MRP (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={900000}
                              value={draft.originalPrice}
                              placeholder="None"
                              onChange={(e) =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: { ...draft, originalPrice: e.target.value },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlinePrice(prod);
                              }}
                              aria-label={`MRP for ${prod.name}`}
                              className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#111827]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1">
                              Cost (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={500000}
                              value={draft.costPrice}
                              placeholder="Opt."
                              onChange={(e) =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: { ...draft, costPrice: e.target.value },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlinePrice(prod);
                              }}
                              aria-label={`Purchase cost for ${prod.name}`}
                              className="w-full px-2 py-1.5 text-xs font-mono bg-white border border-[#CBD5E1] rounded-lg text-[#111827]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-mono font-bold uppercase text-[#4B5563] mb-1">
                              Stock
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100000}
                              value={draft.stockCount}
                              onChange={(e) =>
                                setInlinePriceDrafts((prev) => ({
                                  ...prev,
                                  [prod.id]: { ...draft, stockCount: e.target.value },
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveInlinePrice(prod);
                              }}
                              aria-label={`Stock count for ${prod.name}`}
                              className={`w-full px-2 py-1.5 text-xs font-mono bg-white rounded-lg text-[#111827] ${
                                isDraftOutOfStock
                                  ? 'border-2 border-[#DC2626] bg-[#FEF2F2] font-bold text-[#991B1B]'
                                  : 'border border-[#CBD5E1]'
                              }`}
                            />
                          </div>
                        </div>

                        {isDraftOutOfStock && (
                          <div className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#DC2626] text-[11px] font-bold text-[#991B1B] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Stock is 0 — customers see Out of Stock and cannot order this item.
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-1.5">
                          {hasPriceChange && (
                            <button
                              type="button"
                              onClick={() => handleSaveInlinePrice(prod)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D9F238] text-[#111827] border-2 border-[#111827] text-xs font-extrabold cursor-pointer"
                            >
                              <Save className="w-3 h-3" />
                              <span>Save</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleStock(prod)}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              prod.inStock && prod.stockCount > 0
                                ? 'bg-[#D1FAE5] text-[#065F46] border-[#059669]'
                                : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]'
                            }`}
                          >
                            {prod.inStock && prod.stockCount > 0 ? 'In Stock' : 'Out of Stock'}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(prod)}
                            aria-label={`Edit ${prod.name}`}
                            className="p-1.5 rounded-lg bg-white hover:bg-[#E5E7EB] border border-[#CBD5E1] text-[#111827] cursor-pointer"
                            title="Edit product details"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(prod)}
                            aria-label={`Delete ${prod.name}`}
                            className="p-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] border border-[#CBD5E1] text-[#991B1B] cursor-pointer"
                            title="Remove product"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* ===================== SECTION 3: CUSTOMER REVIEWS ===================== */}
        {activeSection === 'reviews' && (
          <section aria-label="Customer reviews management" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Add Customer Review Form */}
            <form
              onSubmit={handleAddCustomerReview}
              className="lg:col-span-4 bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-4 h-fit"
            >
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="w-5 h-5 text-[#0F766E]" />
                <h2 className="font-display text-lg font-extrabold text-[#111827]">
                  Add Customer Review
                </h2>
              </div>
              <p className="text-xs text-[#4B5563]">
                Publish verified walk-in or WhatsApp customer reviews directly onto any product page.
              </p>

              <div>
                <label className="block text-xs font-bold text-[#111827] mb-1">Product</label>
                <select
                  value={newReviewProductId}
                  onChange={(e) => setNewReviewProductId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl text-[#111827]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({STORE_THEMES[p.department].shortName})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newReviewAuthor}
                    onChange={(e) => setNewReviewAuthor(e.target.value)}
                    placeholder="e.g. Aarav Gupta"
                    className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    City / Role
                  </label>
                  <input
                    type="text"
                    value={newReviewRole}
                    onChange={(e) => setNewReviewRole(e.target.value)}
                    placeholder="e.g. Gwalior Buyer"
                    className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#111827] mb-1">
                  Star Rating
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewReviewRating(star)}
                      aria-label={`Rate ${star} stars`}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= newReviewRating
                            ? 'text-[#D97706] fill-[#F59E0B]'
                            : 'text-[#CBD5E1]'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-1 text-xs font-mono font-bold text-[#111827]">
                    {newReviewRating}.0 / 5
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#111827] mb-1">
                  Review Comment
                </label>
                <textarea
                  required
                  rows={3}
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  placeholder="Write what the customer loved about paper quality, printing, or delivery..."
                  className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                />
              </div>

              <button
                type="submit"
                className="tactile-btn w-full py-2.5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                Publish Review Live
              </button>
            </form>

            {/* Reviews Directory & Moderation */}
            <div className="lg:col-span-8 space-y-4">
              <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 shadow-[4px_4px_0px_#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All Reviews' },
                      { id: 'approved', label: 'Published' },
                      { id: 'hidden', label: 'Hidden' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className={`px-3 py-1.5 rounded-full border-2 border-[#111827] text-xs font-extrabold cursor-pointer ${
                        reviewFilter === f.id
                          ? 'bg-[#172554] text-[#D9F238]'
                          : 'bg-[#F7F5EE] text-[#111827]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative flex-1 sm:max-w-xs">
                  <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={reviewSearch}
                    onChange={(e) => setReviewSearch(e.target.value)}
                    placeholder="Search reviews or products..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>

              <div className="space-y-3">
                {allReviewsFlat.length === 0 ? (
                  <div className="bg-white border-2 border-[#111827] rounded-2xl p-8 text-center text-sm text-[#4B5563]">
                    No reviews match this filter.
                  </div>
                ) : (
                  allReviewsFlat.map(({ product, review }) => {
                    const isHidden = review.status === 'hidden';
                    return (
                      <article
                        key={`${product.id}-${review.id}`}
                        className={`bg-white border-2 border-[#111827] rounded-xl p-4 shadow-[3px_3px_0px_#111827] flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                          isHidden ? 'opacity-70 bg-[#F8FAFC]' : ''
                        }`}
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-extrabold text-[#111827]">{review.author}</span>
                            <span className="text-[#6B7280]">· {review.role}</span>
                            <span className="font-mono font-bold text-[#D97706]">
                              {'★'.repeat(review.rating)}
                            </span>
                            <span className="text-[11px] text-[#6B7280]">{review.date}</span>
                            {isHidden && (
                              <span className="px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#991B1B] text-[10px] font-bold">
                                Hidden
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-[#1E40AF]">{product.name}</p>
                          <p className="text-xs text-[#374151] leading-relaxed">{review.comment}</p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isHidden ? (
                            <button
                              type="button"
                              onClick={() => handleReviewModeration(product.id, review.id, 'approve')}
                              className="px-2.5 py-1 rounded-lg bg-[#D1FAE5] text-[#065F46] border border-[#059669] text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleReviewModeration(product.id, review.id, 'hide')}
                              className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] border border-[#D97706] text-[11px] font-bold cursor-pointer"
                            >
                              Hide
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleReviewModeration(product.id, review.id, 'delete')}
                            aria-label="Delete review"
                            className="p-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] border border-[#CBD5E1] text-[#991B1B] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </div>
          </section>
        )}

        {/* ===================== SECTION 4: STORE, DELIVERY & SECURITY ===================== */}
        {activeSection === 'settings' && (
          <section aria-label="Store delivery and security settings" className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form
              onSubmit={handleSaveStoreSettings}
              className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-4"
            >
              <h2 className="font-display text-lg font-extrabold text-[#111827]">
                Store Status, Default Delivery &amp; UPI
              </h2>

              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F5EE] border border-[#CBD5E1]">
                <div>
                  <p className="text-xs font-extrabold text-[#111827]">Shop Accepting Orders</p>
                  <p className="text-[11px] text-[#4B5563]">
                    Toggle off during holidays to display a closed notice on storefronts.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={designConfig.shopOpen}
                  onClick={() =>
                    setDesignConfig((prev) => ({ ...prev, shopOpen: !prev.shopOpen }))
                  }
                  className={`px-3.5 py-1.5 rounded-full border-2 border-[#111827] text-xs font-extrabold cursor-pointer ${
                    designConfig.shopOpen
                      ? 'bg-[#D9F238] text-[#111827]'
                      : 'bg-[#FEE2E2] text-[#991B1B]'
                  }`}
                >
                  {designConfig.shopOpen ? 'Open' : 'Closed'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Default Delivery Promise
                  </label>
                  <input
                    type="text"
                    value={designConfig.deliveryDaysLabel}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({ ...prev, deliveryDaysLabel: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Free Shipping Above (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50000}
                    value={designConfig.freeShippingAbove}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({
                        ...prev,
                        freeShippingAbove: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Store UPI ID
                  </label>
                  <input
                    type="text"
                    value={designConfig.upi.upiId}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({
                        ...prev,
                        upi: { ...prev.upi, upiId: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    UPI Payee Name
                  </label>
                  <input
                    type="text"
                    value={designConfig.upi.payeeName}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({
                        ...prev,
                        upi: { ...prev.upi, payeeName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#0F766E]" />
                    <span>Shopkeeper Call Number</span>
                  </label>
                  <input
                    type="tel"
                    value={designConfig.shopkeeperPhone ?? ''}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({ ...prev, shopkeeperPhone: e.target.value }))
                    }
                    placeholder="+91 98264 51190"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#111827] mb-1">
                    Shopkeeper WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={designConfig.shopkeeperWhatsApp ?? ''}
                    onChange={(e) =>
                      setDesignConfig((prev) => ({
                        ...prev,
                        shopkeeperWhatsApp: e.target.value,
                      }))
                    }
                    placeholder="+91 98264 51190"
                    className="w-full px-3 py-2 text-xs font-mono bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#4B5563] -mt-2">
                Shown directly when a customer clicks &ldquo;Not satisfied with the price?&rdquo; at checkout so they can call or message you for a negotiated discount.
              </p>

              <button
                type="submit"
                className="tactile-btn px-5 py-2.5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                Save Store Settings
              </button>
            </form>

            {/* Security & Passcode Card */}
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#172554]" />
                <h2 className="font-display text-lg font-extrabold text-[#111827]">
                  Shopkeeper Passcode &amp; Session
                </h2>
              </div>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                Your session stays unlocked securely for 8 hours across page switches and refreshes until you click <strong>Lock</strong>. Passcodes accept any word, uppercase and lowercase letters, numbers, hyphens, and symbols.
              </p>

              {authMode === 'env' ? (
                <div className="p-3.5 rounded-xl bg-[#EEF2FF] border border-[#1E40AF]/30 text-xs text-[#1E3A8A]">
                  Your passcode is configured via <code className="font-mono font-bold">SHOPKEEPER_PASSCODE</code> in Settings &rarr; Secrets. Update it there to change the passcode.
                </div>
              ) : (
                <form onSubmit={handleChangePasscode} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#111827] mb-1">
                      New Passcode (letters, numbers, hyphens, or symbols)
                    </label>
                    <div className="relative">
                      <input
                        type={showNewPasscode ? 'text' : 'password'}
                        inputMode="text"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        placeholder="e.g. True-Colors#2026!"
                        className="w-full pl-3 pr-10 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPasscode((s) => !s)}
                        aria-label={showNewPasscode ? 'Hide passcode' : 'Show passcode'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#4B5563] cursor-pointer"
                      >
                        {showNewPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#111827] mb-1">
                      Confirm New Passcode
                    </label>
                    <input
                      type={showNewPasscode ? 'text' : 'password'}
                      inputMode="text"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={confirmNewPasscode}
                      onChange={(e) => setConfirmNewPasscode(e.target.value)}
                      placeholder="Re-enter new passcode"
                      className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-xl"
                    />
                  </div>
                  {passcodeMessage && (
                    <p
                      className={`text-xs font-bold px-3 py-2 rounded-lg border ${
                        passcodeMessage.type === 'ok'
                          ? 'bg-[#D1FAE5] text-[#065F46] border-[#059669]'
                          : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]'
                      }`}
                    >
                      {passcodeMessage.text}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={passcodeSaving}
                    className="tactile-btn px-5 py-2.5 rounded-full bg-[#D9F238] text-[#111827] text-xs font-extrabold uppercase tracking-wider cursor-pointer disabled:opacity-50"
                  >
                    {passcodeSaving ? 'Updating...' : 'Update Passcode'}
                  </button>
                </form>
              )}
            </div>
          </section>
        )}
      </main>

      {/* ===================== ADD / EDIT PRODUCT MODAL ===================== */}
      {productFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={productForm.editingId ? 'Edit product' : 'Add new product'}
        >
          <form
            onSubmit={handleProductFormSubmit}
            className="w-full max-w-2xl bg-[#F7F5EE] text-[#111827] border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#D9F238] overflow-hidden my-auto"
          >
            <div className="px-5 py-4 bg-[#0F172A] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold">
                {productForm.editingId ? 'Edit Product Details' : 'Add New Product to Store'}
              </h2>
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                aria-label="Close product form"
                className="w-8 h-8 rounded-full bg-[#1E293B] hover:bg-[#334155] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">Product Name *</label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Heavy-Duty Metal Stapler + 1,000 Pins"
                    className="w-full px-3 py-2 text-sm bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Store Section *</label>
                  <select
                    value={productForm.department}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, department: e.target.value as Department }))
                    }
                    className="w-full px-3 py-2 text-sm font-semibold bg-white border-2 border-[#111827] rounded-xl"
                  >
                    <option value="stationery">Stationery Store</option>
                    <option value="printing">Custom Print Studio</option>
                    <option value="gifts">Ready &amp; Custom Gifts</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Subcategory</label>
                  <input
                    type="text"
                    value={productForm.subcategory}
                    onChange={(e) => setProductForm((p) => ({ ...p, subcategory: e.target.value }))}
                    placeholder="e.g. Notebooks, Desk Supplies, Paper"
                    className="w-full px-3 py-2 text-sm bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={500000}
                    value={productForm.price}
                    onChange={(e) => setProductForm((p) => ({ ...p, price: e.target.value }))}
                    placeholder="299"
                    className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border-2 border-[#111827] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Original MRP (₹, optional)</label>
                  <input
                    type="number"
                    min={0}
                    max={900000}
                    value={productForm.originalPrice}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, originalPrice: e.target.value }))
                    }
                    placeholder="399"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">
                    Purchase Cost (₹, optional for Net Profit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500000}
                    value={productForm.costPrice}
                    onChange={(e) => setProductForm((p) => ({ ...p, costPrice: e.target.value }))}
                    placeholder="e.g. 180"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Stock Count *</label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={100000}
                    value={productForm.stockCount}
                    onChange={(e) => setProductForm((p) => ({ ...p, stockCount: e.target.value }))}
                    className={`w-full px-3 py-2 text-sm font-mono bg-white border-2 rounded-xl ${
                      productForm.stockCount.trim() === '' || Number(productForm.stockCount) <= 0
                        ? 'border-[#DC2626] bg-[#FEF2F2]'
                        : 'border-[#111827]'
                    }`}
                  />
                  {(productForm.stockCount.trim() === '' ||
                    Number(productForm.stockCount) <= 0) && (
                    <p className="mt-1 text-[11px] font-bold text-[#991B1B] flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>Leaving stock at 0 will publish this item as Out of Stock.</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Dispatch / Delivery Time</label>
                  <input
                    type="text"
                    value={productForm.dispatchTime}
                    onChange={(e) => setProductForm((p) => ({ ...p, dispatchTime: e.target.value }))}
                    placeholder="Same-day in Gwalior"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Variant Options (comma separated)</label>
                  <input
                    type="text"
                    value={productForm.variantOptionsText}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, variantOptionsText: e.target.value }))
                    }
                    placeholder="Standard, Pack of 2, Gift Edition"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Image Preset or Upload</label>
                  <div className="flex items-center gap-2">
                    <select
                      value={productForm.imagePresetKey}
                      onChange={(e) =>
                        setProductForm((p) => ({
                          ...p,
                          imagePresetKey: e.target.value as ImagePresetKey,
                          customImageDataUrl: '',
                        }))
                      }
                      className="flex-1 px-2.5 py-2 text-xs font-semibold bg-white border border-[#CBD5E1] rounded-xl"
                    >
                      {(Object.keys(IMAGE_PRESETS) as ImagePresetKey[]).map((key) => (
                        <option key={key} value={key}>
                          {IMAGE_PRESETS[key].label}
                        </option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border-2 border-[#111827] text-xs font-bold cursor-pointer hover:bg-[#D9F238]">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{imageUploading ? '...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(e) => void handleProductImageUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">Short Description</label>
                  <textarea
                    rows={2}
                    value={productForm.shortDescription}
                    onChange={(e) =>
                      setProductForm((p) => ({ ...p, shortDescription: e.target.value }))
                    }
                    placeholder="Brief description shown on product cards..."
                    className="w-full px-3 py-2 text-xs bg-white border border-[#CBD5E1] rounded-xl"
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-1 text-xs font-bold">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={productForm.bestSeller}
                      onChange={(e) =>
                        setProductForm((p) => ({ ...p, bestSeller: e.target.checked }))
                      }
                    />
                    <span>Best Seller</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={productForm.recommended}
                      onChange={(e) =>
                        setProductForm((p) => ({ ...p, recommended: e.target.checked }))
                      }
                    />
                    <span>Recommended</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={productForm.newArrival}
                      onChange={(e) =>
                        setProductForm((p) => ({ ...p, newArrival: e.target.checked }))
                      }
                    />
                    <span>New Arrival</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={productForm.customizable}
                      onChange={(e) =>
                        setProductForm((p) => ({ ...p, customizable: e.target.checked }))
                      }
                    />
                    <span>Allow Custom Print/Text</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-white border-t-2 border-[#111827] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductFormOpen(false)}
                className="px-4 py-2 rounded-full border border-[#CBD5E1] text-xs font-bold text-[#4B5563] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="tactile-btn px-5 py-2 rounded-full bg-[#172554] text-[#D9F238] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
              >
                {productForm.editingId ? 'Save Changes' : 'Add Product to Store'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
