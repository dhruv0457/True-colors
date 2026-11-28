'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  Lock,
  LogOut,
  Package,
  Plus,
  Minus,
  Trash2,
  Scale,
  ClipboardList,
  Check,
  RotateCcw,
  Upload,
  Search,
  ArrowUpRight,
  ShieldCheck,
  Gift,
  Megaphone,
  MessageSquare,
  Download,
  SlidersHorizontal,
  Star,
  Eye,
  EyeOff,
  Sparkles,
  Camera,
  Palette,
  QrCode,
  Power,
  CheckCircle2,
  XCircle,
  Copy,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import SafeProductImage from './SafeProductImage';
import type { OrderNotification } from './OrderAlertToast';
import {
  DEFAULT_DESIGN_CONFIG,
  DEFAULT_LEGAL_CONFIG,
  DEFAULT_PROMO_CONFIG,
  IMAGE_PRESETS,
  ORDER_STAGES,
  PRODUCTS,
  STORE_THEMES,
  formatINR,
  getProductBadges,
  getProductBulkSlabs,
  isProductAvailable,
  type BulkSlab,
  type Department,
  type GiftSubType,
  type HoardingCampaignType,
  type HoardingFilterTarget,
  type HoardingPlacement,
  type ImagePresetKey,
  type OrderPaymentStatus,
  type OrderRecord,
  type PrintSurface,
  type Product,
  type PromoBanner,
  type PromoConfig,
  type StoreHoarding,
  type StoreLegalConfig,
  type StorefrontDesignConfig,
} from '@/lib/catalog';
import {
  SHARED_STORAGE_KEYS,
  compressImageFile,
  getStoreOrdersKey,
  readAllStoresOrders,
  readAllStoresOrdersAsync,
  readStoredCatalog,
  readStoredDesign,
  readStoredLegal,
  readStoredNotifications,
  readStoredPromo,
  saveStoredCatalog,
  saveStoredDesign,
  saveStoredNotifications,
  saveStoredPromo,
  updateOrderPaymentStatusAcrossStores,
  updateOrderStatusAcrossStores,
} from '@/lib/store-client';
import { isSafeRasterDataUrl, isValidUpiVpa } from '@/lib/upi-validation';
import { useDebouncedValue } from '@/lib/use-debounced-value';

function createProductId(): string {
  return `custom-${Date.now()}`;
}

function createAutoSku(dept: Department): string {
  return `TC-${dept.slice(0, 2).toUpperCase()}-${String(Date.now()).slice(-3)}`;
}

function createNotificationId(): string {
  return `notif-${Date.now()}`;
}

function createBannerId(): string {
  return `banner-${Date.now()}`;
}

function createHoardingId(): string {
  return `hoard-${Date.now()}`;
}

/**
 * Neutralizes CSV formula-injection characters (=, +, -, @, tab, CR) and quotes cells safely.
 */
function escapeCsvCellClient(value: string | number | null | undefined): string {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function ShopkeeperPortal() {
  // Server-verified session token & CSRF token held strictly in React memory
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [authMode, setAuthMode] = useState<'loading' | 'setup' | 'claimed' | 'env'>('loading');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Storefront data synced with localStorage
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [promoDraft, setPromoDraft] = useState<PromoConfig>(DEFAULT_PROMO_CONFIG);
  const [designDraft, setDesignDraft] =
    useState<StorefrontDesignConfig>(DEFAULT_DESIGN_CONFIG);
  const [legalDraft, setLegalDraft] = useState<StoreLegalConfig>(DEFAULT_LEGAL_CONFIG);

  const [activeTab, setActiveTab] = useState<
    'inventory' | 'designer' | 'add' | 'promos' | 'orders' | 'reviews' | 'legal'
  >('inventory');

  // Inventory filters & inline slab editor state
  const [inventorySearch, setInventorySearch] = useState('');
  const debouncedInventorySearch = useDebouncedValue(inventorySearch, 180);
  const [inventoryStoreFilter, setInventoryStoreFilter] = useState<'all' | Department>('all');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'in-stock' | 'out-of-stock'>(
    'all'
  );
  const [expandedSlabProductId, setExpandedSlabProductId] = useState<string | null>(null);
  const [upiValidationError, setUpiValidationError] = useState('');

  // Orders filter & UPI payment receipt lightbox
  const [orderStoreFilter, setOrderStoreFilter] = useState<'all' | Department>('all');
  const [copiedUtr, setCopiedUtr] = useState<string | null>(null);
  const [previewProofImage, setPreviewProofImage] = useState<string | null>(null);

  // Reviews filter
  const [reviewFilter, setReviewFilter] = useState<'all' | 'with-photos' | 'hidden'>('all');

  // New Ticker Line input & Store Hoardings filter
  const [newTickerLine, setNewTickerLine] = useState('');
  const [hoardingStoreFilter, setHoardingStoreFilter] = useState<'all' | Department>('all');

  // Add New Product Form
  const [newName, setNewName] = useState('');
  const [newSku, setNewSku] = useState('');
  const [newDepartment, setNewDepartment] = useState<Department>('stationery');
  const [newGiftType, setNewGiftType] = useState<GiftSubType>('ready');
  const [newSubcategory, setNewSubcategory] = useState('Notebooks & Journals');
  const [newPrice, setNewPrice] = useState('499');
  const [newMrp, setNewMrp] = useState('599');
  const [newStockCount, setNewStockCount] = useState('40');
  const [newUnitLabel, setNewUnitLabel] = useState('Unit');
  const [newVariantLabel, setNewVariantLabel] = useState('Edition');
  const [newVariantOptions, setNewVariantOptions] = useState('Standard, Premium');
  const [newShortDesc, setNewShortDesc] = useState('');
  const [newDispatch, setNewDispatch] = useState('Same-day Gwalior · 24 hrs India');
  const [newCustomizable, setNewCustomizable] = useState(false);
  const [newSurface, setNewSurface] = useState<PrintSurface>('notebook');
  const [newImagePreset, setNewImagePreset] = useState<ImagePresetKey>('notebooks');
  const [newUploadedImage, setNewUploadedImage] = useState<string | null>(null);
  const [newFlagBestSeller, setNewFlagBestSeller] = useState(false);
  const [newFlagRecommended, setNewFlagRecommended] = useState(true);
  const [newFlagNewArrival, setNewFlagNewArrival] = useState(true);
  const [newBulkTier1Qty, setNewBulkTier1Qty] = useState('5');
  const [newBulkTier1Disc, setNewBulkTier1Disc] = useState('10');
  const [newBulkTier2Qty, setNewBulkTier2Qty] = useState('10');
  const [newBulkTier2Disc, setNewBulkTier2Disc] = useState('18');
  const [addError, setAddError] = useState('');

  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  };

  const fetchAuthStatus = async () => {
    try {
      const res = await fetch('/api/shopkeeper/auth', { cache: 'no-store' });
      const data = (await res.json()) as {
        mode?: 'setup' | 'claimed' | 'env';
        csrfToken?: string;
      };
      setAuthMode(data.mode ?? 'setup');
      const token = data.csrfToken || res.headers.get('X-CSRF-Token') || '';
      if (token) setCsrfToken(token);
      return token;
    } catch {
      setAuthMode('setup');
      return '';
    }
  };

  // Query server auth mode & signed CSRF token on mount
  useEffect(() => {
    let active = true;
    fetch('/api/shopkeeper/auth', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as {
          mode?: 'setup' | 'claimed' | 'env';
          csrfToken?: string;
        };
        if (!active) return;
        setAuthMode(data.mode ?? 'setup');
        const token = data.csrfToken || res.headers.get('X-CSRF-Token') || '';
        if (token) setCsrfToken(token);
      })
      .catch(() => {
        if (!active) return;
        setAuthMode('setup');
      });
    return () => {
      active = false;
    };
  }, []);

  // Load inventory, AES-256-GCM decrypted orders, promos, store designer & legal config once authenticated
  useEffect(() => {
    if (!authToken) return;
    let active = true;
    const hydrate = async () => {
      const loadedOrders = await readAllStoresOrdersAsync();
      if (!active) return;
      setProducts(readStoredCatalog());
      setOrders(loadedOrders);
      setPromoDraft(readStoredPromo());
      setDesignDraft(readStoredDesign());
      setLegalDraft(readStoredLegal());
    };
    void hydrate();

    const watchedOrderKeys = new Set([
      getStoreOrdersKey('stationery'),
      getStoreOrdersKey('printing'),
      getStoreOrdersKey('gifts'),
      'vp_store_orders_v1',
    ]);

    const handleStorage = (e: StorageEvent) => {
      if (e.key && watchedOrderKeys.has(e.key)) {
        void readAllStoresOrdersAsync().then((fresh) => {
          if (active) setOrders(fresh);
        });
      } else if (e.key === SHARED_STORAGE_KEYS.catalog) {
        setProducts(readStoredCatalog());
      } else if (e.key === SHARED_STORAGE_KEYS.promo) {
        setPromoDraft(readStoredPromo());
      } else if (e.key === SHARED_STORAGE_KEYS.design) {
        setDesignDraft(readStoredDesign());
      } else if (e.key === SHARED_STORAGE_KEYS.legal) {
        setLegalDraft(readStoredLegal());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorage);
    };
  }, [authToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (authMode === 'setup' && passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match. Please re-enter.');
      return;
    }

    setAuthSubmitting(true);
    try {
      let tokenToUse = csrfToken;
      if (!tokenToUse) {
        tokenToUse = await fetchAuthStatus();
      }

      const sendRequest = async (tok: string) =>
        fetch('/api/shopkeeper/auth', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': tok,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            action: authMode === 'setup' ? 'setup' : 'login',
            passcode: passcodeInput,
          }),
        });

      let res = await sendRequest(tokenToUse);
      // Auto-retry once if CSRF token expired
      if (res.status === 403) {
        const refreshed = await fetchAuthStatus();
        if (refreshed) {
          res = await sendRequest(refreshed);
        }
      }

      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        mode?: 'claimed' | 'env';
        error?: string;
      };

      if (res.status === 429) {
        const retryAfter = res.headers.get('Retry-After');
        setAuthError(
          data.error ||
            `Too many sign-in attempts. Please wait ${retryAfter ?? '60'} seconds and try again.`
        );
        return;
      }

      if (!res.ok || !data.authenticated || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      setAuthToken(data.token);
      if (data.mode) setAuthMode(data.mode);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Could not connect to authentication service.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const persistProducts = (next: Product[]) => {
    setProducts(next);
    saveStoredCatalog(next);
  };

  const handleUpdateProduct = (productId: string, patch: Partial<Product>) => {
    const next = products.map((p) => (p.id === productId ? { ...p, ...patch } : p));
    persistProducts(next);
  };

  const handleToggleBadge = (
    product: Product,
    badgeKey: 'bestSeller' | 'recommended' | 'newArrival'
  ) => {
    const current = getProductBadges(product);
    const updated = { ...current, [badgeKey]: !current[badgeKey] };
    handleUpdateProduct(product.id, { badges: updated });
    notify(`Updated merchandising flag on ${product.name}`);
  };

  const handleUpdateProductSlabs = (productId: string, slabs: BulkSlab[]) => {
    const cleanSlabs = slabs
      .filter((s) => s.minQty >= 2 && s.discountPercent > 0 && s.discountPercent <= 75)
      .sort((a, b) => a.minQty - b.minQty);
    handleUpdateProduct(productId, { bulkSlabs: cleanSlabs });
  };

  const handleReplaceProductPhoto = async (
    productId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      handleUpdateProduct(productId, { image: compressed });
      notify('Product photo uploaded & compressed');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not upload photo');
    } finally {
      e.target.value = '';
    }
  };

  const handleDeleteProduct = (productId: string) => {
    const next = products.filter((p) => p.id !== productId);
    persistProducts(next);
    notify('Item removed from storefront catalog');
  };

  const handleResetCatalog = () => {
    setProducts(PRODUCTS);
    try {
      window.localStorage.removeItem(SHARED_STORAGE_KEYS.catalog);
    } catch {
      // Ignore
    }
    notify('Catalog reset to default True Colors products');
  };

  const handleNewProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAddError('');
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      setNewUploadedImage(compressed);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Invalid image file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(newPrice);
    const parsedMrp = newMrp.trim() ? Number(newMrp) : undefined;
    const parsedStock = Math.max(0, Math.floor(Number(newStockCount) || 0));

    if (!newName.trim() || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setAddError('Enter a valid product name and selling price in INR.');
      return;
    }

    const options = newVariantOptions
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const slabs: BulkSlab[] = [];
    const q1 = Math.floor(Number(newBulkTier1Qty));
    const d1 = Math.floor(Number(newBulkTier1Disc));
    const q2 = Math.floor(Number(newBulkTier2Qty));
    const d2 = Math.floor(Number(newBulkTier2Disc));
    if (q1 >= 2 && d1 > 0 && d1 <= 75) {
      slabs.push({ minQty: q1, discountPercent: d1, label: `${q1}+ Pack Deal` });
    }
    if (q2 > q1 && d2 > d1 && d2 <= 75) {
      slabs.push({ minQty: q2, discountPercent: d2, label: `${q2}+ Bulk Tier` });
    }

    const deptLabel =
      newDepartment === 'stationery'
        ? 'Stationery'
        : newDepartment === 'printing'
          ? 'Print Studio'
          : 'Gifts';

    const created: Product = {
      id: createProductId(),
      sku: newSku.trim() || createAutoSku(newDepartment),
      name: newName.trim(),
      department: newDepartment,
      departmentLabel: deptLabel,
      subcategory: newSubcategory.trim() || deptLabel,
      giftType: newDepartment === 'gifts' ? newGiftType : undefined,
      price: Math.round(parsedPrice),
      originalPrice:
        parsedMrp && parsedMrp > parsedPrice ? Math.round(parsedMrp) : undefined,
      rating: 4.9,
      reviewCount: 0,
      image: newUploadedImage ?? IMAGE_PRESETS[newImagePreset].src,
      imagePresetKey: newImagePreset,
      shortDescription:
        newShortDesc.trim() || 'Crafted & quality-checked at True Colors Gwalior.',
      description:
        newShortDesc.trim() ||
        'Crafted and dispatched directly from True Colors, City Centre, Gwalior with GST invoice.',
      variants: {
        label: newVariantLabel.trim() || 'Variant',
        options: options.length > 0 ? options : ['Standard'],
      },
      customizable: newCustomizable || newDepartment === 'printing',
      printSurface: newCustomizable || newDepartment === 'printing' ? newSurface : undefined,
      placements:
        newCustomizable || newDepartment === 'printing'
          ? ['Front Center', 'Cover Center']
          : undefined,
      defaultCustomText:
        newCustomizable || newDepartment === 'printing' ? 'TRUE COLORS' : undefined,
      customizationFee: newCustomizable || newDepartment === 'printing' ? 149 : undefined,
      dispatchTime: newDispatch.trim() || 'Ships in 24 hrs',
      inStock: parsedStock > 0,
      stockCount: parsedStock,
      unitLabel: newUnitLabel.trim() || 'Unit',
      badges: {
        bestSeller: newFlagBestSeller,
        recommended: newFlagRecommended,
        newArrival: newFlagNewArrival,
      },
      bulkSlabs: slabs,
      specs: [
        { label: 'Origin', value: 'True Colors Studio, Gwalior MP' },
        { label: 'Tax Invoice', value: 'GST Compliant (ITC Eligible)' },
      ],
      reviews: [],
    };

    persistProducts([created, ...products]);
    setNewName('');
    setNewSku('');
    setNewShortDesc('');
    setNewUploadedImage(null);
    setAddError('');
    setActiveTab('inventory');
    notify(`Added "${created.name}" to ${deptLabel} Store`);
  };

  const handleUpdateOrderStage = (
    order: OrderRecord,
    step: 1 | 2 | 3 | 4
  ) => {
    const stageMeta = ORDER_STAGES.find((s) => s.step === step) ?? ORDER_STAGES[0];
    updateOrderStatusAcrossStores(
      order.orderId,
      order.storeKey,
      step,
      stageMeta.statusLabel
    );
    setOrders(readAllStoresOrders());

    const notif: OrderNotification = {
      id: createNotificationId(),
      orderId: order.orderId,
      customerName: order.customer.fullName,
      previousStatusStep: order.statusStep,
      statusStep: step,
      statusLabel: stageMeta.statusLabel,
      storeKey: order.storeKey,
      updatedAt: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      read: false,
    };
    const existingNotes = readStoredNotifications();
    saveStoredNotifications([notif, ...existingNotes].slice(0, 40));
    notify(`Order #${order.orderId} → ${stageMeta.shortLabel}`);
  };

  const handleVerifyUpiPayment = (
    order: OrderRecord,
    decision: Extract<OrderPaymentStatus, 'verified' | 'rejected'>
  ) => {
    const approved = decision === 'verified';
    const nextStep: 1 | 2 | 3 | 4 = approved
      ? (Math.max(order.statusStep, 2) as 1 | 2 | 3 | 4)
      : order.statusStep;
    const nextLabel = approved
      ? 'UPI Payment Approved — Preparing Your Order'
      : 'UPI Payment Not Matched — Please Contact True Colors';

    updateOrderPaymentStatusAcrossStores(order.orderId, order.storeKey, decision, {
      nextStep,
      nextStatusLabel: nextLabel,
    });
    setOrders(readAllStoresOrders());

    const notif: OrderNotification = {
      id: createNotificationId(),
      orderId: order.orderId,
      customerName: order.customer.fullName,
      previousStatusStep: order.statusStep,
      statusStep: nextStep,
      statusLabel: nextLabel,
      storeKey: order.storeKey,
      updatedAt: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      read: false,
    };
    const existingNotes = readStoredNotifications();
    saveStoredNotifications([notif, ...existingNotes].slice(0, 40));
    notify(
      approved
        ? `Payment approved for #${order.orderId} (customer notified)`
        : `Payment flagged for #${order.orderId} (customer notified)`
    );
  };

  const handleCopyUtr = (utr: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(utr);
      setCopiedUtr(utr);
      setTimeout(() => setCopiedUtr((prev) => (prev === utr ? null : prev)), 1800);
    }
  };

  const handleSaveDesign = (nextDesign: StorefrontDesignConfig, message?: string): boolean => {
    const trimmedUpiId = nextDesign.upi.upiId.trim();
    const trimmedPayee = nextDesign.upi.payeeName.trim();

    if (!isValidUpiVpa(trimmedUpiId)) {
      const err = 'Enter a valid Merchant UPI ID (for example: truecolorsgwalior@okaxis).';
      setUpiValidationError(err);
      notify(err);
      return false;
    }

    if (trimmedPayee.length < 2) {
      const err = 'Enter a valid Payee / Account Name for UPI checkout.';
      setUpiValidationError(err);
      notify(err);
      return false;
    }

    if (nextDesign.upi.mode === 'static' && !isSafeRasterDataUrl(nextDesign.upi.staticQrDataUrl)) {
      const err = 'Upload a JPG, PNG, or WebP static QR image before switching to Static QR mode.';
      setUpiValidationError(err);
      notify(err);
      return false;
    }

    const sanitizedDesign: StorefrontDesignConfig = {
      ...nextDesign,
      upi: {
        ...nextDesign.upi,
        upiId: trimmedUpiId,
        payeeName: trimmedPayee,
        staticQrDataUrl: isSafeRasterDataUrl(nextDesign.upi.staticQrDataUrl)
          ? nextDesign.upi.staticQrDataUrl
          : undefined,
      },
    };

    setUpiValidationError('');
    setDesignDraft(sanitizedDesign);
    saveStoredDesign(sanitizedDesign);
    if (message) notify(message);
    return true;
  };

  const handleUploadStaticQr = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUpiValidationError('');
    try {
      const compressed = await compressImageFile(file, 700, 0.85);
      if (!isSafeRasterDataUrl(compressed)) {
        throw new Error('Only JPG, PNG, or WebP QR images are supported.');
      }
      handleSaveDesign(
        {
          ...designDraft,
          upi: {
            ...designDraft.upi,
            staticQrDataUrl: compressed,
            mode: 'static',
          },
        },
        'Static shop UPI QR uploaded & activated for checkout'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload QR image';
      setUpiValidationError(msg);
      notify(msg);
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadBannerImage = async (
    bannerId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 900, 0.8);
      const nextBanners = promoDraft.banners.map((b) =>
        b.id === bannerId ? { ...b, imageDataUrl: compressed } : b
      );
      handleSavePromo({ ...promoDraft, banners: nextBanners }, 'Banner image uploaded');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not upload banner image');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportGstOrdersCsv = () => {
    const filtered =
      orderStoreFilter === 'all'
        ? orders
        : orders.filter((o) => o.storeKey === orderStoreFilter);

    const headers = [
      'Order ID',
      'Date',
      'Store',
      'Customer Name',
      'Phone',
      'City',
      'PIN Code',
      'Payment Method',
      'Payment Status',
      'UPI UTR',
      'Taxable Value (INR)',
      'GST 12% (INR)',
      'Total (INR)',
      'Status',
      'Items Summary',
    ];

    const rows = filtered.map((ord) => {
      const taxable = ord.gstBreakdown?.taxableValue ?? Math.round(ord.total / 1.12);
      const gst = ord.gstBreakdown?.gstAmount ?? Math.max(0, ord.total - taxable);
      const storeLabel = ord.storeKey
        ? STORE_THEMES[ord.storeKey].shortName
        : 'Stationery Store';
      const itemsText = ord.items
        .map((it) => `${it.quantity}x ${it.name} (${it.variant})`)
        .join(' | ');
      const payStatus =
        ord.paymentMethod === 'cod'
          ? 'COD Due'
          : ord.paymentStatus === 'verified'
            ? 'Verified Paid'
            : ord.paymentStatus === 'rejected'
              ? 'Flagged / Unpaid'
              : 'Pending Verification';
      return [
        ord.orderId,
        ord.placedAt,
        storeLabel,
        ord.customer.fullName,
        ord.customer.phone,
        ord.customer.city,
        ord.customer.pinCode,
        ord.paymentMethod === 'cod' ? 'COD' : 'Direct UPI',
        payStatus,
        ord.upiUtr ?? '',
        taxable,
        gst,
        ord.total,
        ord.statusLabel,
        itemsText,
      ]
        .map(escapeCsvCellClient)
        .join(',');
    });

    const csv = [headers.map(escapeCsvCellClient).join(','), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `true-colors-gwalior-gst-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notify(`Exported ${filtered.length} GST orders to CSV`);
  };

  // Review moderation helpers
  const allReviews = useMemo(() => {
    const rows: {
      productId: string;
      productName: string;
      department: Department;
      reviewId: string;
      author: string;
      role: string;
      rating: number;
      date: string;
      comment: string;
      photos?: string[];
      status: 'approved' | 'pending' | 'hidden';
    }[] = [];

    for (const prod of products) {
      for (const rev of prod.reviews) {
        rows.push({
          productId: prod.id,
          productName: prod.name,
          department: prod.department,
          reviewId: rev.id,
          author: rev.author,
          role: rev.role,
          rating: rev.rating,
          date: rev.date,
          comment: rev.comment,
          photos: rev.photos,
          status: rev.status ?? 'approved',
        });
      }
    }
    return rows;
  }, [products]);

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'with-photos') {
      return allReviews.filter((r) => r.photos && r.photos.length > 0);
    }
    if (reviewFilter === 'hidden') {
      return allReviews.filter((r) => r.status === 'hidden');
    }
    return allReviews;
  }, [allReviews, reviewFilter]);

  const handleModerateReview = (
    productId: string,
    reviewId: string,
    action: 'approve' | 'hide' | 'delete'
  ) => {
    const next = products.map((prod) => {
      if (prod.id !== productId) return prod;
      const nextReviews =
        action === 'delete'
          ? prod.reviews.filter((r) => r.id !== reviewId)
          : prod.reviews.map((r) =>
              r.id === reviewId
                ? { ...r, status: action === 'approve' ? ('approved' as const) : ('hidden' as const) }
                : r
            );
      const visible = nextReviews.filter((r) => r.status !== 'hidden');
      const avg =
        visible.length > 0
          ? Math.round((visible.reduce((s, r) => s + r.rating, 0) / visible.length) * 10) / 10
          : prod.rating;
      return {
        ...prod,
        reviews: nextReviews,
        reviewCount: visible.length,
        rating: avg,
      };
    });
    persistProducts(next);
    notify(
      action === 'delete'
        ? 'Review deleted permanently'
        : action === 'hide'
          ? 'Review hidden from public storefront'
          : 'Review approved and visible publicly'
    );
  };

  // Promo Ticker & Banner Save
  const handleSavePromo = (nextPromo: PromoConfig, message?: string) => {
    setPromoDraft(nextPromo);
    saveStoredPromo(nextPromo);
    if (message) notify(message);
  };

  const handleSaveLegal = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: StoreLegalConfig = {
      ...legalDraft,
      lastUpdated: new Date().toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric',
      }),
    };
    setLegalDraft(updated);
    try {
      window.localStorage.setItem(SHARED_STORAGE_KEYS.legal, JSON.stringify(updated));
    } catch {
      // Ignore
    }
    notify('Gwalior studio & GST legal details saved');
  };

  const indexedInventory = useMemo(
    () =>
      products.map((p) => ({
        product: p,
        searchText: `${p.name} ${p.sku} ${p.subcategory} ${p.departmentLabel}`.toLowerCase(),
      })),
    [products]
  );

  const filteredInventory = useMemo(() => {
    const q = debouncedInventorySearch.trim().toLowerCase();
    return indexedInventory
      .filter(({ product: p, searchText }) => {
        if (inventoryStoreFilter !== 'all' && p.department !== inventoryStoreFilter) return false;
        if (inventoryFilter === 'in-stock' && !isProductAvailable(p)) return false;
        if (inventoryFilter === 'out-of-stock' && isProductAvailable(p)) return false;
        if (q && !searchText.includes(q)) return false;
        return true;
      })
      .map(({ product }) => product);
  }, [indexedInventory, debouncedInventorySearch, inventoryStoreFilter, inventoryFilter]);

  const filteredOrders = useMemo(() => {
    if (orderStoreFilter === 'all') return orders;
    return orders.filter((o) => o.storeKey === orderStoreFilter);
  }, [orders, orderStoreFilter]);

  // ------------------------------------------------------------------
  // AUTH GATE (Concealed Private Backoffice)
  // ------------------------------------------------------------------
  if (!authToken) {
    return (
      <div className="min-h-screen bg-[#172554] text-[#F7F5EE] flex items-center justify-center p-4">
        <div className="w-full max-w-[440px] bg-[#F7F5EE] text-[#111827] border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#D9F238] overflow-hidden">
          <div className="px-6 py-5 bg-[#0F172A] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D9F238]">
                True Colors · Private Backoffice
              </p>
              <h1 className="font-display text-xl font-extrabold mt-0.5">
                {authMode === 'setup' ? 'Claim Shopkeeper Passcode' : 'Shopkeeper Sign In'}
              </h1>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </span>
          </div>

          <form onSubmit={handleAuthSubmit} className="p-6 space-y-4">
            <div className="p-3 bg-white border border-[#CBD5E1] rounded-xl text-xs text-[#475569] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {authMode === 'setup'
                  ? 'Set your private 8+ character owner passcode to unlock inventory, live banners, photo-review moderation, and GST exports.'
                  : 'Protected with signed CSRF verification and sliding-window login rate limiting.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="sk-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-[#111827] mb-1.5"
              >
                {authMode === 'setup' ? 'Create Owner Passcode (8+ chars)' : 'Owner Passcode'}
              </label>
              <input
                id="sk-passcode"
                type="password"
                required
                minLength={authMode === 'setup' ? 8 : 4}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter private passcode"
                className="w-full px-4 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>

            {authMode === 'setup' && (
              <div>
                <label
                  htmlFor="sk-confirm"
                  className="block text-xs font-bold uppercase tracking-wider text-[#111827] mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="sk-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter passcode"
                  className="w-full px-4 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting || authMode === 'loading'}
              className="tactile-btn w-full py-3 px-5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : authMode === 'setup'
                  ? 'Claim Passcode & Enter Portal'
                  : 'Unlock Shopkeeper Portal'}
            </button>

            <div className="pt-2 text-center">
              <Link
                href="/"
                className="text-xs font-bold text-[#4B5563] hover:text-[#111827] underline"
              >
                Return to True Colors Storefront
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // AUTHENTICATED SHOPKEEPER BACKOFFICE
  // ------------------------------------------------------------------
  const totalRevenue = orders.reduce((s, o) => s + o.total, 0);
  const outOfStockCount = products.filter((p) => !isProductAvailable(p)).length;
  const photoReviewCount = allReviews.filter((r) => r.photos && r.photos.length > 0).length;
  const pendingUpiCount = orders.filter(
    (o) => o.paymentMethod !== 'cod' && o.paymentStatus === 'pending_verification'
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#111827]">
      {/* Backoffice Header */}
      <header className="sticky top-0 z-40 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827]">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center font-display text-sm sm:text-base font-extrabold shrink-0">
              TC
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm sm:text-lg font-extrabold truncate">
                True Colors · Shopkeeper
              </p>
              <p className="text-[11px] font-mono text-[#CBD5E1] hidden sm:block truncate">
                Gwalior MP · Store Designer, Direct UPI Approval, Inventory &amp; GST Exports
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                designDraft.shopOpen
                  ? 'bg-[#DCFCE7] text-[#166534] border-[#166534]'
                  : 'bg-[#FEF3C7] text-[#92400E] border-[#B45309]'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>{designDraft.shopOpen ? 'Shop Open' : 'Shop Closed'}</span>
            </span>
            <Link
              href="/"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full bg-white/10 hover:bg-[#D9F238] hover:text-[#111827] border border-white/25 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <span>Site</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setAuthToken(null)}
              aria-label="Lock Shopkeeper Portal"
              className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>
      </header>

      {/* Summary KPI Strip */}
      <div className="bg-white border-b-2 border-[#111827]">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 sm:py-4 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] min-w-0">
            <p className="text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#4B5563] truncate">
              Catalog Products
            </p>
            <p className="font-display text-xl sm:text-2xl font-extrabold text-[#111827] mt-0.5 tabular-nums">
              {products.length}{' '}
              <span className="text-[11px] sm:text-xs font-sans font-bold text-[#B91C1C]">
                ({outOfStockCount} OOS)
              </span>
            </p>
          </div>
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] min-w-0">
            <p className="text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#4B5563] truncate">
              Orders &amp; UPI Queue
            </p>
            <p className="font-display text-xl sm:text-2xl font-extrabold text-[#172554] mt-0.5 tabular-nums">
              {orders.length}{' '}
              {pendingUpiCount > 0 && (
                <span className="text-[11px] sm:text-xs font-sans font-bold text-[#B45309]">
                  ({pendingUpiCount} UPI)
                </span>
              )}
            </p>
          </div>
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] min-w-0">
            <p className="text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#4B5563] truncate">
              Total Order Value
            </p>
            <p className="font-display text-xl sm:text-2xl font-extrabold text-[#0F766E] mt-0.5 font-mono tabular-nums truncate">
              {formatINR(totalRevenue)}
            </p>
          </div>
          <div className="p-3 sm:p-3.5 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] min-w-0">
            <p className="text-[10px] sm:text-[11px] font-mono font-bold uppercase text-[#4B5563] truncate">
              Customer Reviews
            </p>
            <p className="font-display text-xl sm:text-2xl font-extrabold text-[#701A75] mt-0.5 tabular-nums">
              {allReviews.length}{' '}
              <span className="text-[11px] sm:text-xs font-sans font-bold text-[#0F766E]">
                ({photoReviewCount} photos)
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-6">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2">
          {(
            [
              { id: 'designer', label: 'Store Designer & UPI', icon: Palette },
              { id: 'inventory', label: 'Inventory & Bulk Slabs', icon: Package },
              { id: 'add', label: 'Add New Product', icon: Plus },
              { id: 'promos', label: 'Banners & Hoardings', icon: Megaphone },
              {
                id: 'orders',
                label:
                  pendingUpiCount > 0
                    ? `Orders & UPI (${orders.length} · ${pendingUpiCount} new)`
                    : `Orders & UPI (${orders.length})`,
                icon: ClipboardList,
              },
              { id: 'reviews', label: `Photo Reviews (${allReviews.length})`, icon: MessageSquare },
              { id: 'legal', label: 'Gwalior GST & Legal', icon: Scale },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#172554] text-[#D9F238] shadow-[3px_3px_0px_#111827]'
                    : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-16">
        {/* ============================================================
            TAB 0: STORE DESIGNER & ZERO-FEE DIRECT UPI CONTROLS
           ============================================================ */}
        {activeTab === 'designer' && (
          <div className="space-y-6 max-w-5xl">
            {/* Top Bar */}
            <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[5px_5px_0px_#111827] p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#111827]">
                  Store Designer &amp; Direct UPI Controls
                </h2>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Safely customize headings, buttons, offer percentages, delivery days, shop
                  open/closed status, and zero-fee UPI QR — updates live immediately.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    handleSaveDesign(
                      DEFAULT_DESIGN_CONFIG,
                      'Reset Store Designer & UPI settings to defaults'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#4B5563] hover:text-[#111827] border border-[#CBD5E1] rounded-full cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Defaults</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveDesign(designDraft, 'Store Designer & UPI settings saved live!')
                  }
                  className="tactile-btn inline-flex items-center gap-1.5 px-5 py-2 text-xs font-extrabold uppercase tracking-wider bg-[#172554] hover:bg-[#0F766E] text-[#D9F238] rounded-full cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-4 h-4" />
                  <span>Save Changes Live</span>
                </button>
              </div>
            </div>

            {/* 1. Shop Open / Closed Control */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#111827] flex items-center gap-2">
                    <Power className="w-4 h-4 text-[#0F766E]" />
                    <span>Shop Open / Closed Status</span>
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5">
                    Close the store temporarily for holidays, stock-taking, or Sunday off.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveDesign(
                        { ...designDraft, shopOpen: true },
                        'Shop is now OPEN for customers'
                      )
                    }
                    className={`px-4 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer whitespace-nowrap ${
                      designDraft.shopOpen
                        ? 'bg-[#DCFCE7] text-[#166534] shadow-[2px_2px_0px_#111827]'
                        : 'bg-white text-[#4B5563]'
                    }`}
                  >
                    Shop Open
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveDesign(
                        { ...designDraft, shopOpen: false },
                        'Shop marked CLOSED — notice banner active'
                      )
                    }
                    className={`px-4 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer whitespace-nowrap ${
                      !designDraft.shopOpen
                        ? 'bg-[#FEE2E2] text-[#991B1B] shadow-[2px_2px_0px_#111827]'
                        : 'bg-white text-[#4B5563]'
                    }`}
                  >
                    Shop Closed
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Notice Shown When Shop Is Closed
                  </label>
                  <input
                    type="text"
                    value={designDraft.closedNotice}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, closedNotice: e.target.value }))
                    }
                    placeholder="e.g. Shop is closed today for Holi. Orders resume tomorrow at 10 AM."
                    className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#111827] cursor-pointer w-fit">
                  <input
                    type="checkbox"
                    checked={designDraft.pauseCheckoutWhenClosed}
                    onChange={(e) =>
                      handleSaveDesign({
                        ...designDraft,
                        pauseCheckoutWhenClosed: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#172554]"
                  />
                  <span>Pause new orders at checkout while shop is closed</span>
                </label>
              </div>
            </section>

            {/* 2. Hero Headings & Button Text */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#111827]">
                  Homepage Headings &amp; Store Buttons
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Change the main hero heading, intro message, location tag, and button wording.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Top Location Line</label>
                  <input
                    type="text"
                    value={designDraft.heroLocationLine}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, heroLocationLine: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs font-mono font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Main Hero Heading</label>
                  <input
                    type="text"
                    value={designDraft.heroHeadline}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, heroHeadline: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Hero Description</label>
                  <textarea
                    rows={2}
                    value={designDraft.heroSubtext}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, heroSubtext: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl resize-none"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Stationery Button Text
                    </label>
                    <input
                      type="text"
                      value={designDraft.primaryCtaLabel}
                      onChange={(e) =>
                        setDesignDraft((p) => ({ ...p, primaryCtaLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Print Studio Button Text
                    </label>
                    <input
                      type="text"
                      value={designDraft.secondaryCtaLabel}
                      onChange={(e) =>
                        setDesignDraft((p) => ({ ...p, secondaryCtaLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Gifts Button Text
                    </label>
                    <input
                      type="text"
                      value={designDraft.giftsCtaLabel}
                      onChange={(e) =>
                        setDesignDraft((p) => ({ ...p, giftsCtaLabel: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* 3. Offer Percentages & Delivery Schedule */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-6 space-y-5">
              <div>
                <h3 className="font-display text-lg font-extrabold text-[#111827]">
                  Offer Percentages &amp; Delivery Days
                </h3>
                <p className="text-xs text-[#4B5563] mt-0.5">
                  Adjust bulk paper discount % (e.g. 15%, 20%, 24%), free-shipping limit, and
                  which days you dispatch orders.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] space-y-3">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#172554]">
                    Bulk Paper Discount % (Displayed Site-Wide)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {[15, 20, 24, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() =>
                          setDesignDraft((p) => ({
                            ...p,
                            bulkOfferPercent: pct,
                            bulkOfferStripTitle: `Buying 2,000+ sheets for coaching, school, or office? Save up to ${pct}% with live bulk slabs.`,
                          }))
                        }
                        className={`px-3 py-1.5 text-xs font-mono font-extrabold rounded-full border-2 border-[#111827] cursor-pointer ${
                          designDraft.bulkOfferPercent === pct
                            ? 'bg-[#172554] text-[#D9F238]'
                            : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <input
                      type="number"
                      min={1}
                      max={75}
                      value={designDraft.bulkOfferPercent}
                      onChange={(e) =>
                        setDesignDraft((p) => ({
                          ...p,
                          bulkOfferPercent: Math.max(
                            1,
                            Math.min(75, Number(e.target.value) || 15)
                          ),
                        }))
                      }
                      aria-label="Custom bulk discount percentage"
                      className="w-20 px-2.5 py-1.5 text-xs font-mono font-bold bg-white border-2 border-[#111827] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Free Shipping Above (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={designDraft.freeShippingAbove}
                      onChange={(e) =>
                        setDesignDraft((p) => ({
                          ...p,
                          freeShippingAbove: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-32 px-3 py-1.5 text-sm font-mono font-bold bg-white border-2 border-[#111827] rounded-lg"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] space-y-3">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#172554]">
                    Delivery / Dispatch Days Wording
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Same Day',
                      'Mon–Sat',
                      'All Days Except Sun',
                      'Next Day',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setDesignDraft((p) => ({ ...p, deliveryDaysLabel: preset }))
                        }
                        className={`px-2.5 py-1 text-[11px] font-bold rounded-full border border-[#111827] cursor-pointer ${
                          designDraft.deliveryDaysLabel === preset
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={designDraft.deliveryDaysLabel}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, deliveryDaysLabel: e.target.value }))
                    }
                    placeholder="e.g. All Days Except Sunday"
                    className="w-full px-3 py-2 text-sm font-bold bg-white border-2 border-[#111827] rounded-lg"
                  />
                  <input
                    type="text"
                    value={designDraft.deliveryDaysSubtext}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, deliveryDaysSubtext: e.target.value }))
                    }
                    placeholder="e.g. Gwalior Local Dispatch (10 AM – 8 PM)"
                    className="w-full px-3 py-2 text-xs bg-white border-2 border-[#111827] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">
                    Mid-Page Bulk Offer Strip Text
                  </label>
                  <input
                    type="text"
                    value={designDraft.bulkOfferStripTitle}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, bulkOfferStripTitle: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Strip Button Text</label>
                  <input
                    type="text"
                    value={designDraft.bulkOfferStripCta}
                    onChange={(e) =>
                      setDesignDraft((p) => ({ ...p, bulkOfferStripCta: e.target.value }))
                    }
                    className="w-full px-3.5 py-2 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>
            </section>

            {/* 4. Zero-Fee Direct UPI QR Setup (Dynamic vs Static Toggle) */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#111827] flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-[#0F766E]" />
                    <span>Zero-Fee Direct UPI QR Setup (No Razorpay Fee)</span>
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-0.5">
                    Money goes directly to your bank account with 0% gateway charges. Choose
                    auto-filled Dynamic QR or upload your shop counter Static QR.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveDesign(
                        {
                          ...designDraft,
                          upi: { ...designDraft.upi, mode: 'dynamic' },
                        },
                        'Switched checkout to Dynamic UPI QR (amount pre-filled)'
                      )
                    }
                    className={`px-3.5 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer whitespace-nowrap ${
                      designDraft.upi.mode === 'dynamic'
                        ? 'bg-[#0F766E] text-white shadow-[2px_2px_0px_#111827]'
                        : 'bg-white text-[#111827]'
                    }`}
                  >
                    Dynamic QR (Auto Amount)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveDesign(
                        {
                          ...designDraft,
                          upi: { ...designDraft.upi, mode: 'static' },
                        },
                        'Switched checkout to Uploaded Static Shop QR'
                      )
                    }
                    className={`px-3.5 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer whitespace-nowrap ${
                      designDraft.upi.mode === 'static'
                        ? 'bg-[#172554] text-[#D9F238] shadow-[2px_2px_0px_#111827]'
                        : 'bg-white text-[#111827]'
                    }`}
                  >
                    Uploaded Static QR
                  </button>
                </div>
              </div>

              {/* Active Checkout Mode Status Indicator */}
              <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-[#0F766E]/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-[#111827]">
                  <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                  <span>
                    <strong>Live at Checkout:</strong>{' '}
                    {designDraft.upi.mode === 'static' &&
                    isSafeRasterDataUrl(designDraft.upi.staticQrDataUrl)
                      ? 'Uploaded Static Shop Counter QR + 12-Digit UTR Tracking'
                      : 'Dynamic UPI QR (Order Amount Pre-Filled) + 12-Digit UTR Tracking'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveDesign(designDraft, 'Zero-fee UPI settings validated & saved')
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#D9F238] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save UPI Settings</span>
                </button>
              </div>

              {upiValidationError && (
                <p
                  role="alert"
                  className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-xl px-3.5 py-2.5"
                >
                  {upiValidationError}
                </p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Shop Merchant UPI ID *
                  </label>
                  <input
                    type="text"
                    value={designDraft.upi.upiId}
                    onChange={(e) => {
                      if (upiValidationError) setUpiValidationError('');
                      setDesignDraft((p) => ({
                        ...p,
                        upi: { ...p.upi, upiId: e.target.value },
                      }));
                    }}
                    placeholder="e.g. truecolorsgwalior@okaxis"
                    className="w-full px-3.5 py-2 text-sm font-mono font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                  <p className="mt-1 text-[11px] text-[#4B5563]">
                    Format: <span className="font-mono">name@bankhandle</span> (verified before saving)
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">
                    Payee / Account Name *
                  </label>
                  <input
                    type="text"
                    value={designDraft.upi.payeeName}
                    onChange={(e) => {
                      if (upiValidationError) setUpiValidationError('');
                      setDesignDraft((p) => ({
                        ...p,
                        upi: { ...p.upi, payeeName: e.target.value },
                      }));
                    }}
                    placeholder="e.g. True Colors Gwalior"
                    className="w-full px-3.5 py-2 text-sm font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Checkout Payment Instructions
                </label>
                <input
                  type="text"
                  value={designDraft.upi.instructions}
                  onChange={(e) =>
                    setDesignDraft((p) => ({
                      ...p,
                      upi: { ...p.upi, instructions: e.target.value },
                    }))
                  }
                  className="w-full px-3.5 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>

              {/* Static Shop Counter QR Image Upload */}
              <div className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-xl bg-white border-2 border-[#111827] flex items-center justify-center overflow-hidden shrink-0">
                    {designDraft.upi.staticQrDataUrl &&
                    isSafeRasterDataUrl(designDraft.upi.staticQrDataUrl) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={designDraft.upi.staticQrDataUrl}
                        alt="Uploaded static shop UPI QR"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain p-1"
                      />
                    ) : (
                      <QrCode className="w-8 h-8 text-[#94A3B8]" />
                    )}
                  </div>
                  <div className="text-xs">
                    <p className="font-extrabold text-[#111827]">
                      Static Shop Counter QR Image (JPG / PNG / WebP)
                    </p>
                    <p className="text-[#4B5563] mt-0.5 max-w-[44ch]">
                      Upload your GPay / PhonePe / Paytm standee QR. Uploading automatically
                      switches checkout to Static QR mode (you can toggle back to Dynamic QR
                      anytime).
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#D9F238] border-2 border-[#111827] text-[#111827] hover:bg-white cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {designDraft.upi.staticQrDataUrl ? 'Replace QR' : 'Upload Static QR'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleUploadStaticQr}
                      className="hidden"
                    />
                  </label>
                  {designDraft.upi.staticQrDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSaveDesign(
                          {
                            ...designDraft,
                            upi: {
                              ...designDraft.upi,
                              staticQrDataUrl: undefined,
                              mode: 'dynamic',
                            },
                          },
                          'Removed static QR — switched back to Dynamic QR'
                        )
                      }
                      className="px-3 py-2 text-xs font-bold text-[#B91C1C] hover:bg-[#FEE2E2] rounded-full cursor-pointer whitespace-nowrap"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            TAB 1: INVENTORY, MERCHANDISING FLAGS & BULK SLABS
           ============================================================ */}
        {activeTab === 'inventory' && (
          <div className="space-y-5">
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder="Search by name, SKU, or category..."
                  className="w-full pl-10 pr-4 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-full focus:outline-none focus:bg-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'stationery', 'printing', 'gifts'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setInventoryStoreFilter(st)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] cursor-pointer ${
                      inventoryStoreFilter === st
                        ? 'bg-[#172554] text-white'
                        : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                    }`}
                  >
                    {st === 'all' ? 'All Stores' : STORE_THEMES[st].shortName}
                  </button>
                ))}

                <select
                  value={inventoryFilter}
                  onChange={(e) =>
                    setInventoryFilter(
                      e.target.value as 'all' | 'in-stock' | 'out-of-stock'
                    )
                  }
                  className="px-3 py-1.5 text-xs font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-full cursor-pointer"
                >
                  <option value="all">All Stock</option>
                  <option value="in-stock">In Stock</option>
                  <option value="out-of-stock">Out of Stock</option>
                </select>

                <button
                  type="button"
                  onClick={handleResetCatalog}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#4B5563] hover:text-[#111827] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {filteredInventory.map((product) => {
                const avail = isProductAvailable(product);
                const badges = getProductBadges(product);
                const slabs = getProductBulkSlabs(product);
                const slabsOpen = expandedSlabProductId === product.id;

                return (
                  <div
                    key={product.id}
                    className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Photo + Info */}
                      <div className="flex items-start gap-4 min-w-0 flex-1">
                        <div className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-[#111827] bg-[#F7F5EE] shrink-0">
                          <SafeProductImage
                            src={product.image}
                            alt={product.name}
                            className="object-cover"
                            sizes="80px"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                            <span
                              className="px-2 py-0.5 rounded font-bold text-white"
                              style={{
                                backgroundColor: STORE_THEMES[product.department].accentHex,
                              }}
                            >
                              {STORE_THEMES[product.department].shortName}
                            </span>
                            <span className="font-bold text-[#4B5563]">{product.sku}</span>
                            <span className="text-[#4B5563]">{product.subcategory}</span>
                          </div>
                          <h3 className="font-display text-base sm:text-lg font-extrabold text-[#111827] mt-1">
                            {product.name}
                          </h3>

                          {/* Fast Merchandising Flag Toggles */}
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleBadge(product, 'bestSeller')}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                                badges.bestSeller
                                  ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                                  : 'bg-[#F7F5EE] text-[#4B5563] border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              {badges.bestSeller ? '✓ ' : '+ '}Best Seller
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBadge(product, 'recommended')}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                                badges.recommended
                                  ? 'bg-[#D9F238] text-[#111827] border-[#111827]'
                                  : 'bg-[#F7F5EE] text-[#4B5563] border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              {badges.recommended ? '✓ ' : '+ '}Recommended
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBadge(product, 'newArrival')}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition-colors ${
                                badges.newArrival
                                  ? 'bg-[#0F766E] text-white border-[#111827]'
                                  : 'bg-[#F7F5EE] text-[#4B5563] border-[#CBD5E1] hover:border-[#111827]'
                              }`}
                            >
                              {badges.newArrival ? '✓ ' : '+ '}New Arrival
                            </button>

                            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-white border border-[#111827] hover:bg-[#E5D4FF] cursor-pointer">
                              <Camera className="w-3 h-3" />
                              <span>Change Photo</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                onChange={(e) => handleReplaceProductPhoto(product.id, e)}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Price, Stock & Actions */}
                      <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <div>
                          <label className="block text-[10px] font-mono uppercase font-bold text-[#4B5563]">
                            Price (₹)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={product.price}
                            onChange={(e) =>
                              handleUpdateProduct(product.id, {
                                price: Math.max(1, Math.round(Number(e.target.value) || 0)),
                              })
                            }
                            className="w-24 px-2.5 py-1.5 text-sm font-mono font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-lg"
                          />
                        </div>

                        <div>
                          <span className="block text-[10px] font-mono uppercase font-bold text-[#4B5563]">
                            Stock Qty
                          </span>
                          <div className="inline-flex items-center border-2 border-[#111827] rounded-lg bg-[#F7F5EE]">
                            <button
                              type="button"
                              onClick={() => {
                                const nextQty = Math.max(0, product.stockCount - 5);
                                handleUpdateProduct(product.id, {
                                  stockCount: nextQty,
                                  inStock: nextQty > 0 ? product.inStock : false,
                                });
                              }}
                              className="w-7 h-8 flex items-center justify-center hover:bg-[#D9F238] cursor-pointer"
                              aria-label="Decrease stock by 5"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-11 text-center font-mono text-xs font-bold tabular-nums">
                              {product.stockCount}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateProduct(product.id, {
                                  stockCount: product.stockCount + 5,
                                  inStock: true,
                                })
                              }
                              className="w-7 h-8 flex items-center justify-center hover:bg-[#D9F238] cursor-pointer"
                              aria-label="Increase stock by 5"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateProduct(product.id, {
                              inStock: !avail,
                              stockCount:
                                !avail && product.stockCount === 0 ? 20 : product.stockCount,
                            })
                          }
                          className={`px-3 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer ${
                            avail
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {avail ? 'In Stock' : 'Out of Stock'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSlabProductId(slabsOpen ? null : product.id)
                          }
                          className={`inline-flex items-center gap-1 px-3 py-2 text-xs font-extrabold rounded-full border-2 border-[#111827] cursor-pointer ${
                            slabsOpen
                              ? 'bg-[#172554] text-[#D9F238]'
                              : 'bg-white text-[#111827] hover:bg-[#E5D4FF]'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Bulk Slabs ({slabs.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(product.id)}
                          aria-label={`Delete ${product.name}`}
                          className="p-2 rounded-full text-[#6B7280] hover:text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Inline Bulk Slabs Editor */}
                    {slabsOpen && (
                      <div className="pt-4 border-t-2 border-[#111827]/12 bg-[#F7F5EE] -mx-4 sm:-mx-5 px-4 sm:px-5 pb-4 -mb-4 sm:-mb-5 rounded-b-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold uppercase tracking-wider text-[#172554]">
                            Configure Bulk Quantity Slabs &amp; Discounts for {product.name}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              const lastQty = slabs[slabs.length - 1]?.minQty ?? 2;
                              const lastDisc = slabs[slabs.length - 1]?.discountPercent ?? 5;
                              const nextSlabs: BulkSlab[] = [
                                ...slabs,
                                {
                                  minQty: lastQty * 2,
                                  discountPercent: Math.min(40, lastDisc + 5),
                                  label: `${lastQty * 2}+ Bulk Tier`,
                                },
                              ];
                              handleUpdateProductSlabs(product.id, nextSlabs);
                              notify('Added new bulk discount tier');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#D9F238] border-2 border-[#111827] text-xs font-extrabold text-[#111827] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" /> Add Tier
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {slabs.map((slab, idx) => (
                            <div
                              key={`${product.id}-slab-${idx}`}
                              className="bg-white border-2 border-[#111827] rounded-xl p-3 space-y-2"
                            >
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span>Tier #{idx + 1}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextSlabs = slabs.filter((_, i) => i !== idx);
                                    handleUpdateProductSlabs(product.id, nextSlabs);
                                  }}
                                  className="text-[#B91C1C] hover:underline cursor-pointer"
                                >
                                  Remove
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] font-mono uppercase text-[#4B5563]">
                                    Min Qty
                                  </label>
                                  <input
                                    type="number"
                                    min={2}
                                    value={slab.minQty}
                                    onChange={(e) => {
                                      const val = Math.max(2, Math.floor(Number(e.target.value) || 2));
                                      const nextSlabs = slabs.map((s, i) =>
                                        i === idx ? { ...s, minQty: val } : s
                                      );
                                      handleUpdateProductSlabs(product.id, nextSlabs);
                                    }}
                                    className="w-full px-2 py-1 text-xs font-mono font-bold border border-[#111827] rounded"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-mono uppercase text-[#4B5563]">
                                    Off (%)
                                  </label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={70}
                                    value={slab.discountPercent}
                                    onChange={(e) => {
                                      const val = Math.min(
                                        70,
                                        Math.max(1, Math.floor(Number(e.target.value) || 1))
                                      );
                                      const nextSlabs = slabs.map((s, i) =>
                                        i === idx ? { ...s, discountPercent: val } : s
                                      );
                                      handleUpdateProductSlabs(product.id, nextSlabs);
                                    }}
                                    className="w-full px-2 py-1 text-xs font-mono font-bold border border-[#111827] rounded"
                                  />
                                </div>
                              </div>
                              <p className="text-[11px] font-mono text-[#0F766E] font-bold">
                                Effective:{' '}
                                {formatINR(
                                  Math.round(product.price * (1 - slab.discountPercent / 100))
                                )}{' '}
                                / unit
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: ADD NEW PRODUCT (FAST PHOTO UPLOAD + FLAGS + SLABS)
           ============================================================ */}
        {activeTab === 'add' && (
          <form
            onSubmit={handleCreateProduct}
            className="bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] p-6 sm:p-8 max-w-4xl space-y-6"
          >
            <div>
              <h2 className="font-display text-2xl font-extrabold text-[#111827]">
                Add New Product to True Colors
              </h2>
              <p className="text-xs text-[#4B5563] mt-1">
                Publishes immediately to the chosen store with compressed photography,
                merchandising tags, and bulk slab calculator support.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. JK Copier 75GSM A4 Paper (500 Sheets)"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Target Store *</label>
                <select
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value as Department)}
                  className="w-full px-3.5 py-2.5 text-sm font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                >
                  <option value="stationery">Stationery Store (/stationery)</option>
                  <option value="printing">Print Studio (/print)</option>
                  <option value="gifts">Gifts Store (/gifts)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Subcategory</label>
                <input
                  type="text"
                  value={newSubcategory}
                  onChange={(e) => setNewSubcategory(e.target.value)}
                  placeholder="e.g. Bulk Copier Paper / Custom Tees / Hampers"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Unit Label</label>
                <input
                  type="text"
                  value={newUnitLabel}
                  onChange={(e) => setNewUnitLabel(e.target.value)}
                  placeholder="e.g. Ream (500 Sheets), Piece, Box"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
            </div>

            {newDepartment === 'gifts' && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold">Gift Mode:</span>
                {(['ready', 'custom'] as const).map((gt) => (
                  <button
                    key={gt}
                    type="button"
                    onClick={() => setNewGiftType(gt)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] cursor-pointer ${
                      newGiftType === gt ? 'bg-[#701A75] text-white' : 'bg-white'
                    }`}
                  >
                    {gt === 'ready' ? 'Ready-to-Gift Box' : 'Custom Engraved Gift'}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Selling Price (₹) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">MRP (₹ optional)</label>
                <input
                  type="number"
                  value={newMrp}
                  onChange={(e) => setNewMrp(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Opening Stock</label>
                <input
                  type="number"
                  min={0}
                  value={newStockCount}
                  onChange={(e) => setNewStockCount(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">SKU (auto if blank)</label>
                <input
                  type="text"
                  value={newSku}
                  onChange={(e) => setNewSku(e.target.value)}
                  placeholder="TC-ST-901"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Variant Label &amp; Options</label>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newVariantLabel}
                    onChange={(e) => setNewVariantLabel(e.target.value)}
                    placeholder="Pack"
                    className="px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                  <input
                    type="text"
                    value={newVariantOptions}
                    onChange={(e) => setNewVariantOptions(e.target.value)}
                    placeholder="Standard, Deluxe"
                    className="col-span-2 px-3 py-2 text-xs bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Dispatch Promise</label>
                <input
                  type="text"
                  value={newDispatch}
                  onChange={(e) => setNewDispatch(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Short Description</label>
              <textarea
                rows={2}
                value={newShortDesc}
                onChange={(e) => setNewShortDesc(e.target.value)}
                placeholder="Highlight paper GSM, finish, or gifting appeal..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl resize-none"
              />
            </div>

            {/* Merchandising Badges & Bulk Tier Presets */}
            <div className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] space-y-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#172554] mb-2">
                  Merchandising Ribbons
                </p>
                <div className="flex flex-wrap gap-4 text-xs font-bold">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newFlagBestSeller}
                      onChange={(e) => setNewFlagBestSeller(e.target.checked)}
                      className="w-4 h-4 accent-[#172554]"
                    />
                    <span>Best Seller</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newFlagRecommended}
                      onChange={(e) => setNewFlagRecommended(e.target.checked)}
                      className="w-4 h-4 accent-[#172554]"
                    />
                    <span>Recommended</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newFlagNewArrival}
                      onChange={(e) => setNewFlagNewArrival(e.target.checked)}
                      className="w-4 h-4 accent-[#172554]"
                    />
                    <span>New Arrival</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newCustomizable}
                      onChange={(e) => setNewCustomizable(e.target.checked)}
                      className="w-4 h-4 accent-[#0F766E]"
                    />
                    <span>Enable Live Customizer</span>
                  </label>
                </div>
              </div>

              {newCustomizable && (
                <div>
                  <label className="block text-xs font-bold mb-1">Print Surface Mockup</label>
                  <select
                    value={newSurface}
                    onChange={(e) => setNewSurface(e.target.value as PrintSurface)}
                    className="px-3 py-1.5 text-xs font-bold bg-white border-2 border-[#111827] rounded-lg"
                  >
                    <option value="notebook">Notebook Cover</option>
                    <option value="shirt">Apparel / T-Shirt</option>
                    <option value="mug">Ceramic Mug</option>
                    <option value="tote">Canvas Tote</option>
                    <option value="pen">Engraved Pen</option>
                    <option value="cards">Visiting Cards</option>
                    <option value="giftbox">Gift Box</option>
                  </select>
                </div>
              )}

              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#172554] mb-2">
                  Initial Bulk Quantity Discount Tiers
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[10px] font-mono uppercase">Tier 1 Min Qty</label>
                    <input
                      type="number"
                      min={2}
                      value={newBulkTier1Qty}
                      onChange={(e) => setNewBulkTier1Qty(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#111827] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase">Tier 1 % Off</label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={newBulkTier1Disc}
                      onChange={(e) => setNewBulkTier1Disc(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#111827] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase">Tier 2 Min Qty</label>
                    <input
                      type="number"
                      min={3}
                      value={newBulkTier2Qty}
                      onChange={(e) => setNewBulkTier2Qty(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#111827] rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-mono uppercase">Tier 2 % Off</label>
                    <input
                      type="number"
                      min={1}
                      max={70}
                      value={newBulkTier2Disc}
                      onChange={(e) => setNewBulkTier2Disc(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-[#111827] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Photo Upload or Studio Preset */}
            <div className="space-y-2.5">
              <label className="block text-xs font-bold">
                Product Photo (Auto-compressed for fast loading)
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleNewProductImageUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold bg-[#D9F238] border-2 border-[#111827] rounded-full cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{newUploadedImage ? 'Replace Uploaded Photo' : 'Upload Photo (JPG/PNG/WebP)'}</span>
                </button>

                <select
                  value={newImagePreset}
                  onChange={(e) => {
                    setNewImagePreset(e.target.value as ImagePresetKey);
                    setNewUploadedImage(null);
                  }}
                  className="px-3.5 py-2 text-xs font-bold bg-white border-2 border-[#111827] rounded-full"
                >
                  {(Object.keys(IMAGE_PRESETS) as ImagePresetKey[]).map((key) => (
                    <option key={key} value={key}>
                      Studio Preset: {IMAGE_PRESETS[key].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {addError && (
              <p className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-lg px-3 py-2">
                {addError}
              </p>
            )}

            <button
              type="submit"
              className="tactile-btn inline-flex items-center gap-2 px-7 py-3 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Publish Product Live</span>
            </button>
          </form>
        )}

        {/* ============================================================
            TAB 3: LIVE SALE TICKER & OFFER BANNER CAROUSEL EDITOR
           ============================================================ */}
        {activeTab === 'promos' && (
          <div className="space-y-8 max-w-5xl">
            {/* Scrolling Sale Ticker Editor */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[5px_5px_0px_#111827] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#111827]">
                    Live Scrolling Sale Ticker Lines
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    Streams continuously across the top of the Landing Page and all 3 stores.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleSavePromo(DEFAULT_PROMO_CONFIG, 'Reset promos & banners to defaults')
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4B5563] hover:text-[#111827] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
                </button>
              </div>

              <div className="space-y-2">
                {promoDraft.tickerItems.map((line, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={line}
                      onChange={(e) => {
                        const nextLines = promoDraft.tickerItems.map((l, i) =>
                          i === idx ? e.target.value : l
                        );
                        handleSavePromo({ ...promoDraft, tickerItems: nextLines });
                      }}
                      className="flex-1 px-3.5 py-2 text-xs font-mono font-bold bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const nextLines = promoDraft.tickerItems.filter((_, i) => i !== idx);
                        handleSavePromo(
                          { ...promoDraft, tickerItems: nextLines },
                          'Removed ticker announcement'
                        );
                      }}
                      aria-label="Delete ticker line"
                      className="p-2 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newTickerLine}
                  onChange={(e) => setNewTickerLine(e.target.value)}
                  placeholder="Add new flash sale line (e.g. DIWALI HAMPER SALE · FLAT 20% OFF)"
                  className="flex-1 px-3.5 py-2 text-xs bg-white border-2 border-[#111827] rounded-full"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newTickerLine.trim()) return;
                    handleSavePromo(
                      {
                        ...promoDraft,
                        tickerItems: [...promoDraft.tickerItems, newTickerLine.trim().toUpperCase()],
                      },
                      'Added live ticker line'
                    );
                    setNewTickerLine('');
                  }}
                  className="tactile-btn-lime px-4 py-2 text-xs font-extrabold rounded-full bg-[#D9F238] border-2 border-[#111827] cursor-pointer"
                >
                  + Add Line
                </button>
              </div>
            </section>

            {/* Rotating Banner Carousel Editor */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[5px_5px_0px_#111827] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#111827]">
                    Rotating Landing Page Offer Banners
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    Edit headlines, offer badges, target store links, or toggle banners on/off live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const fresh: PromoBanner = {
                      id: createBannerId(),
                      badgeText: 'LIMITED OFFER · GWALIOR',
                      headline: 'New Seasonal Deal at True Colors',
                      subtext: 'Fast Gwalior dispatch with GST tax invoice on every order.',
                      ctaLabel: 'Explore Offer',
                      targetStore: 'stationery',
                      accentBg: '#172554',
                      active: true,
                    };
                    handleSavePromo(
                      { ...promoDraft, banners: [...promoDraft.banners, fresh] },
                      'Added new offer banner'
                    );
                  }}
                  className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#172554] text-[#D9F238] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Banner
                </button>
              </div>

              <div className="space-y-4">
                {promoDraft.banners.map((banner, idx) => (
                  <div
                    key={banner.id}
                    className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-mono font-bold uppercase text-[#172554]">
                        Slide #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const nextBanners = promoDraft.banners.map((b) =>
                              b.id === banner.id ? { ...b, active: !b.active } : b
                            );
                            handleSavePromo(
                              { ...promoDraft, banners: nextBanners },
                              banner.active ? 'Banner paused' : 'Banner activated live'
                            );
                          }}
                          className={`px-3 py-1 rounded-full text-xs font-bold border border-[#111827] cursor-pointer ${
                            banner.active
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-white text-[#6B7280]'
                          }`}
                        >
                          {banner.active ? 'Live' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextBanners = promoDraft.banners.filter(
                              (b) => b.id !== banner.id
                            );
                            handleSavePromo(
                              { ...promoDraft, banners: nextBanners },
                              'Banner removed'
                            );
                          }}
                          className="p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-lg cursor-pointer"
                          aria-label="Delete banner"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={banner.badgeText}
                        onChange={(e) => {
                          const nextBanners = promoDraft.banners.map((b) =>
                            b.id === banner.id ? { ...b, badgeText: e.target.value } : b
                          );
                          handleSavePromo({ ...promoDraft, banners: nextBanners });
                        }}
                        placeholder="Badge text"
                        className="px-3 py-2 text-xs font-mono font-bold bg-white border border-[#111827] rounded-lg"
                      />
                      <select
                        value={banner.targetStore}
                        onChange={(e) => {
                          const dept = e.target.value as Department;
                          const color =
                            dept === 'printing'
                              ? '#0F766E'
                              : dept === 'gifts'
                                ? '#701A75'
                                : '#172554';
                          const nextBanners = promoDraft.banners.map((b) =>
                            b.id === banner.id
                              ? { ...b, targetStore: dept, accentBg: color }
                              : b
                          );
                          handleSavePromo({ ...promoDraft, banners: nextBanners });
                        }}
                        className="px-3 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                      >
                        <option value="stationery">Links to Stationery Store</option>
                        <option value="printing">Links to Print Studio</option>
                        <option value="gifts">Links to Gifts Store</option>
                      </select>
                    </div>

                    <input
                      type="text"
                      value={banner.headline}
                      onChange={(e) => {
                        const nextBanners = promoDraft.banners.map((b) =>
                          b.id === banner.id ? { ...b, headline: e.target.value } : b
                        );
                        handleSavePromo({ ...promoDraft, banners: nextBanners });
                      }}
                      placeholder="Main headline"
                      className="w-full px-3 py-2 text-sm font-bold bg-white border border-[#111827] rounded-lg"
                    />
                    <input
                      type="text"
                      value={banner.subtext}
                      onChange={(e) => {
                        const nextBanners = promoDraft.banners.map((b) =>
                          b.id === banner.id ? { ...b, subtext: e.target.value } : b
                        );
                        handleSavePromo({ ...promoDraft, banners: nextBanners });
                      }}
                      placeholder="Supporting subtext"
                      className="w-full px-3 py-2 text-xs bg-white border border-[#111827] rounded-lg"
                    />

                    {/* Banner Button Text + Custom Banner Image Upload */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                      <input
                        type="text"
                        value={banner.ctaLabel}
                        onChange={(e) => {
                          const nextBanners = promoDraft.banners.map((b) =>
                            b.id === banner.id ? { ...b, ctaLabel: e.target.value } : b
                          );
                          handleSavePromo({ ...promoDraft, banners: nextBanners });
                        }}
                        placeholder="Banner button text (e.g. Shop Paper Deals)"
                        className="px-3 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                      />

                      <div className="flex items-center justify-between gap-2 bg-white border border-[#111827] rounded-lg px-3 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {banner.imageDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={banner.imageDataUrl}
                              alt={`Banner ${idx + 1} visual`}
                              referrerPolicy="no-referrer"
                              className="w-9 h-7 rounded object-cover border border-[#CBD5E1] shrink-0"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-[#64748B] shrink-0" />
                          )}
                          <span className="text-[11px] font-semibold text-[#334155] truncate">
                            {banner.imageDataUrl ? 'Custom banner image live' : 'No custom image'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#D9F238] border border-[#111827] text-[11px] font-extrabold text-[#111827] cursor-pointer whitespace-nowrap">
                            <Upload className="w-3 h-3" />
                            <span>{banner.imageDataUrl ? 'Replace' : 'Upload Image'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              onChange={(e) => handleUploadBannerImage(banner.id, e)}
                              className="hidden"
                            />
                          </label>
                          {banner.imageDataUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextBanners = promoDraft.banners.map((b) =>
                                  b.id === banner.id ? { ...b, imageDataUrl: undefined } : b
                                );
                                handleSavePromo(
                                  { ...promoDraft, banners: nextBanners },
                                  'Removed banner image'
                                );
                              }}
                              aria-label="Remove banner image"
                              className="p-1 text-[#B91C1C] hover:bg-[#FEE2E2] rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Department Store Hoardings (Big Top Banners & Small In-Grid After Every 3 Products) */}
            <section className="bg-white border-2 border-[#111827] rounded-2xl shadow-[5px_5px_0px_#111827] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-[#111827]">
                    Store Marketing Hoardings (Stationery, Print Studio &amp; Gifts)
                  </h2>
                  <p className="text-xs text-[#4B5563]">
                    Control big rotating sale banners and small in-grid hoardings (shown after
                    every 3 products) with live countdown timers across all 3 stores.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const fresh: StoreHoarding = {
                        id: createHoardingId(),
                        store: 'gifts',
                        placement: 'big-banner',
                        campaignType: 'flash-sale',
                        eyebrow: 'Gift Store Flash Sale · Limited Hours',
                        headline: 'Flat 15% Off Celebration Gift Boxes + Free Cotton Gift Note',
                        subtext:
                          'Ribbon-wrapped presentation boxes packed without price tags — same-day dispatch across Gwalior.',
                        ctaLabel: 'Shop Flash Sale Gifts',
                        filterTarget: 'gifts-ready',
                        countdownHours: 2,
                        promoCode: 'GIFT15',
                        accentBg: '#701A75',
                        active: true,
                      };
                      setHoardingStoreFilter('gifts');
                      handleSavePromo(
                        {
                          ...promoDraft,
                          storeHoardings: [fresh, ...(promoDraft.storeHoardings ?? [])],
                        },
                        'Published Gift Store Flash Sale hoarding'
                      );
                    }}
                    className="px-3.5 py-2 text-xs font-extrabold rounded-full bg-[#701A75] text-white border-2 border-[#111827] hover:bg-[#581C87] transition-colors cursor-pointer"
                  >
                    + Gift Flash Sale
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const fresh: StoreHoarding = {
                        id: createHoardingId(),
                        store: 'gifts',
                        placement: 'big-banner',
                        campaignType: 'new-arrival',
                        eyebrow: 'New Arrival Alert · Gifts Store',
                        headline: 'Freshly Curated Keepsake Hampers & Custom Engraved Sets',
                        subtext:
                          'Explore the latest luxury gifting editions crafted at our City Centre, Gwalior studio.',
                        ctaLabel: 'Explore New Gift Arrivals',
                        filterTarget: 'new-arrival',
                        countdownHours: 0,
                        promoCode: 'NEWGIFT',
                        accentBg: '#4A044E',
                        active: true,
                      };
                      setHoardingStoreFilter('gifts');
                      handleSavePromo(
                        {
                          ...promoDraft,
                          storeHoardings: [fresh, ...(promoDraft.storeHoardings ?? [])],
                        },
                        'Published Gift Store New Arrival Alert hoarding'
                      );
                    }}
                    className="px-3.5 py-2 text-xs font-extrabold rounded-full bg-[#F5C6D6] text-[#111827] border-2 border-[#111827] hover:bg-[#D9F238] transition-colors cursor-pointer"
                  >
                    + Gift New Arrival Alert
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const targetStore: Department =
                        hoardingStoreFilter === 'all' ? 'stationery' : hoardingStoreFilter;
                      const color =
                        targetStore === 'printing'
                          ? '#0F766E'
                          : targetStore === 'gifts'
                            ? '#701A75'
                            : '#1E40AF';
                      const fresh: StoreHoarding = {
                        id: createHoardingId(),
                        store: targetStore,
                        placement: 'in-grid',
                        campaignType: 'flash-sale',
                        eyebrow: "Today's Flash Offer · Next 2 Hours",
                        headline: `Special Deal Inside ${STORE_THEMES[targetStore].shortName}`,
                        subtext:
                          'Direct Gwalior studio pricing with instant GST tax invoice and fast dispatch.',
                        ctaLabel: 'View Flash Offer',
                        filterTarget: targetStore === 'gifts' ? 'gifts-ready' : 'best-seller',
                        countdownHours: 2,
                        accentBg: color,
                        active: true,
                      };
                      handleSavePromo(
                        {
                          ...promoDraft,
                          storeHoardings: [fresh, ...(promoDraft.storeHoardings ?? [])],
                        },
                        `Added new hoarding to ${STORE_THEMES[targetStore].shortName}`
                      );
                    }}
                    className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold rounded-full bg-[#172554] text-[#D9F238] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Store Hoarding
                  </button>
                </div>
              </div>

              {/* Filter Hoardings by Store */}
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'stationery', 'printing', 'gifts'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setHoardingStoreFilter(st)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] cursor-pointer ${
                      hoardingStoreFilter === st
                        ? 'bg-[#172554] text-[#D9F238]'
                        : 'bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238]'
                    }`}
                  >
                    {st === 'all'
                      ? `All Stores (${(promoDraft.storeHoardings ?? []).length})`
                      : `${STORE_THEMES[st].shortName} (${(promoDraft.storeHoardings ?? []).filter((h) => h.store === st).length})`}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                {(promoDraft.storeHoardings ?? [])
                  .filter(
                    (h) => hoardingStoreFilter === 'all' || h.store === hoardingStoreFilter
                  )
                  .map((hoarding) => {
                    const updateHoarding = (
                      patch: Partial<StoreHoarding>,
                      msg?: string
                    ) => {
                      const nextList = (promoDraft.storeHoardings ?? []).map((item) =>
                        item.id === hoarding.id ? { ...item, ...patch } : item
                      );
                      handleSavePromo({ ...promoDraft, storeHoardings: nextList }, msg);
                    };

                    return (
                      <div
                        key={hoarding.id}
                        className="p-4 rounded-xl bg-[#F7F5EE] border-2 border-[#111827] space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="px-2.5 py-0.5 rounded font-mono text-[11px] font-bold text-white"
                              style={{
                                backgroundColor: STORE_THEMES[hoarding.store].accentHex,
                              }}
                            >
                              {STORE_THEMES[hoarding.store].shortName}
                            </span>
                            <span className="text-xs font-bold text-[#111827]">
                              {hoarding.placement === 'big-banner'
                                ? 'Big Top Rotating Banner'
                                : 'Small In-Grid Hoarding (After 3 Items)'}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateHoarding(
                                  { active: !hoarding.active },
                                  hoarding.active
                                    ? 'Store hoarding paused'
                                    : 'Store hoarding live'
                                )
                              }
                              className={`px-3 py-1 rounded-full text-xs font-bold border border-[#111827] cursor-pointer ${
                                hoarding.active
                                  ? 'bg-[#DCFCE7] text-[#166534]'
                                  : 'bg-white text-[#6B7280]'
                              }`}
                            >
                              {hoarding.active ? 'Live' : 'Paused'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const nextList = (promoDraft.storeHoardings ?? []).filter(
                                  (item) => item.id !== hoarding.id
                                );
                                handleSavePromo(
                                  { ...promoDraft, storeHoardings: nextList },
                                  'Store hoarding deleted'
                                );
                              }}
                              aria-label="Delete store hoarding"
                              className="p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#4B5563] mb-1">
                              Store
                            </label>
                            <select
                              value={hoarding.store}
                              onChange={(e) => {
                                const nextStore = e.target.value as Department;
                                const nextColor =
                                  nextStore === 'printing'
                                    ? '#0F766E'
                                    : nextStore === 'gifts'
                                      ? '#701A75'
                                      : '#1E40AF';
                                updateHoarding({ store: nextStore, accentBg: nextColor });
                              }}
                              className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                            >
                              <option value="stationery">Stationery Store</option>
                              <option value="printing">Print Studio</option>
                              <option value="gifts">Gifts Store</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#4B5563] mb-1">
                              Placement Style
                            </label>
                            <select
                              value={hoarding.placement}
                              onChange={(e) =>
                                updateHoarding({
                                  placement: e.target.value as HoardingPlacement,
                                })
                              }
                              className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                            >
                              <option value="big-banner">Big Rotating Top Banner</option>
                              <option value="in-grid">Small In-Grid (After 3 Items)</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#4B5563] mb-1">
                              Campaign Mode
                            </label>
                            <select
                              value={hoarding.campaignType ?? 'flash-sale'}
                              onChange={(e) =>
                                updateHoarding({
                                  campaignType: e.target.value as HoardingCampaignType,
                                })
                              }
                              className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                            >
                              <option value="flash-sale">Flash Sale</option>
                              <option value="new-arrival">New Arrival Alert</option>
                              <option value="festive-drop">Festive Spotlight</option>
                              <option value="bulk-offer">Bulk Offer</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#4B5563] mb-1">
                              Flash Timer (Hours)
                            </label>
                            <select
                              value={hoarding.countdownHours}
                              onChange={(e) =>
                                updateHoarding({
                                  countdownHours: Number(e.target.value) || 0,
                                })
                              }
                              className="w-full px-2.5 py-2 text-xs font-mono font-bold bg-white border border-[#111827] rounded-lg"
                            >
                              <option value={0}>No Countdown Timer</option>
                              <option value={1}>1 Hour Flash Deal</option>
                              <option value={2}>2 Hours Flash Deal</option>
                              <option value={3}>3 Hours Flash Deal</option>
                              <option value={4}>4 Hours Flash Deal</option>
                              <option value={6}>6 Hours Sale</option>
                              <option value={12}>12 Hours Sale</option>
                              <option value={24}>24 Hours Today Only</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-mono uppercase text-[#4B5563] mb-1">
                              CTA Filter Target
                            </label>
                            <select
                              value={hoarding.filterTarget}
                              onChange={(e) =>
                                updateHoarding({
                                  filterTarget: e.target.value as HoardingFilterTarget,
                                })
                              }
                              className="w-full px-2.5 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                            >
                              <option value="all">All Store Products</option>
                              <option value="best-seller">Best Sellers</option>
                              <option value="recommended">Recommended</option>
                              <option value="new-arrival">New Arrivals</option>
                              <option value="bulk">Bulk Paper &amp; Packs</option>
                              <option value="gifts-ready">Ready-to-Gift Boxes</option>
                              <option value="gifts-custom">Custom Engraved Gifts</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            value={hoarding.eyebrow}
                            onChange={(e) => updateHoarding({ eyebrow: e.target.value })}
                            placeholder="Sale eyebrow (e.g. Today's Flash Sale)"
                            className="px-3 py-2 text-xs font-mono font-bold bg-white border border-[#111827] rounded-lg"
                          />
                          <input
                            type="text"
                            value={hoarding.ctaLabel}
                            onChange={(e) => updateHoarding({ ctaLabel: e.target.value })}
                            placeholder="Button text (e.g. Shop Flash Deals)"
                            className="px-3 py-2 text-xs font-bold bg-white border border-[#111827] rounded-lg"
                          />
                          <input
                            type="text"
                            value={hoarding.promoCode ?? ''}
                            onChange={(e) =>
                              updateHoarding({
                                promoCode: e.target.value.toUpperCase().slice(0, 16),
                              })
                            }
                            placeholder="Optional Promo Code (e.g. GIFT15)"
                            className="px-3 py-2 text-xs font-mono font-bold bg-white border border-[#111827] rounded-lg uppercase"
                          />
                        </div>

                        <input
                          type="text"
                          value={hoarding.headline}
                          onChange={(e) => updateHoarding({ headline: e.target.value })}
                          placeholder="Hoarding main headline"
                          className="w-full px-3 py-2 text-sm font-bold bg-white border border-[#111827] rounded-lg"
                        />

                        <input
                          type="text"
                          value={hoarding.subtext}
                          onChange={(e) => updateHoarding({ subtext: e.target.value })}
                          placeholder="Hoarding short subtext"
                          className="w-full px-3 py-2 text-xs bg-white border border-[#111827] rounded-lg"
                        />
                      </div>
                    );
                  })}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            TAB 4: ALL-STORE ORDERS FULFILLMENT & GST CSV EXPORT
           ============================================================ */}
        {activeTab === 'orders' && (
          <div className="space-y-5">
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(['all', 'stationery', 'printing', 'gifts'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStoreFilter(st)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] cursor-pointer ${
                      orderStoreFilter === st
                        ? 'bg-[#172554] text-white'
                        : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                    }`}
                  >
                    {st === 'all' ? 'All 3 Stores' : STORE_THEMES[st].shortName}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportGstOrdersCsv}
                disabled={filteredOrders.length === 0}
                className="tactile-btn-lime inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#D9F238] border-2 border-[#111827] text-xs font-extrabold uppercase tracking-wider text-[#111827] disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Export GST Orders CSV ({filteredOrders.length})</span>
              </button>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl p-12 text-center">
                <ClipboardList className="w-10 h-10 text-[#6B7280] mx-auto mb-3" />
                <p className="font-display text-xl font-extrabold">No customer orders yet</p>
                <p className="text-sm text-[#4B5563] mt-1">
                  Orders placed across Stationery, Print Studio, and Gifts appear here
                  automatically with live fulfillment controls and GST export.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredOrders.map((ord) => {
                  const storeMeta = ord.storeKey
                    ? STORE_THEMES[ord.storeKey]
                    : STORE_THEMES.stationery;
                  return (
                    <article
                      key={ord.orderId}
                      className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span
                              className="px-2.5 py-0.5 rounded font-mono font-bold text-white"
                              style={{ backgroundColor: storeMeta.accentHex }}
                            >
                              {storeMeta.shortName}
                            </span>
                            <span className="font-mono font-extrabold text-[#111827]">
                              #{ord.orderId}
                            </span>
                            <span className="text-[#4B5563]">{ord.placedAt}</span>
                          </div>
                          <p className="text-sm font-bold text-[#111827] mt-1">
                            {ord.customer.fullName} · {ord.customer.phone} ·{' '}
                            {ord.customer.city} ({ord.customer.pinCode})
                          </p>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="font-mono text-lg font-extrabold text-[#111827] tabular-nums">
                            {formatINR(ord.total)}
                          </p>
                          <p className="text-xs font-semibold text-[#4B5563]">
                            {ord.paymentMethod === 'cod'
                              ? 'Cash on Delivery (COD)'
                              : ord.paymentStatus === 'verified'
                                ? 'Direct UPI · Payment Approved'
                                : ord.paymentStatus === 'rejected'
                                  ? 'Direct UPI · Flagged / Unpaid'
                                  : 'Direct UPI · Pending Bank Check'}
                          </p>
                        </div>
                      </div>

                      {/* Zero-Fee Direct UPI Verification Bar (UTR + Receipt + Approve / Reject) */}
                      {ord.paymentMethod !== 'cod' && (
                        <div
                          className={`p-3.5 rounded-xl border-2 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs ${
                            ord.paymentStatus === 'verified'
                              ? 'bg-[#F0FDF4] border-[#166534]'
                              : ord.paymentStatus === 'rejected'
                                ? 'bg-[#FEF2F2] border-[#991B1B]'
                                : 'bg-[#FFFBEB] border-[#B45309]'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="font-extrabold text-[#111827] flex flex-wrap items-center gap-2">
                              <QrCode className="w-4 h-4 text-[#0F766E] shrink-0" />
                              <span>
                                {ord.paymentStatus === 'verified'
                                  ? `UPI Approved${
                                      ord.paymentVerifiedAt
                                        ? ` · ${ord.paymentVerifiedAt}`
                                        : ''
                                    }`
                                  : ord.paymentStatus === 'rejected'
                                    ? 'Payment Marked Unpaid / Not Matched'
                                    : 'Action Needed: Verify Money in Your Bank/UPI App'}
                              </span>
                            </p>
                            <div className="flex flex-wrap items-center gap-2 text-[#334155]">
                              <span>
                                UTR / Ref:{' '}
                                <strong className="font-mono text-[#111827]">
                                  {ord.upiUtr || 'Not provided'}
                                </strong>
                              </span>
                              {ord.upiUtr && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyUtr(ord.upiUtr!)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#111827]/25 bg-white hover:bg-[#D9F238] text-[11px] font-bold cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>{copiedUtr === ord.upiUtr ? 'Copied' : 'Copy UTR'}</span>
                                </button>
                              )}
                              {ord.upiProofImage && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewProofImage(ord.upiProofImage!)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#111827] bg-white hover:bg-[#D9F238] text-[11px] font-bold text-[#172554] cursor-pointer"
                                >
                                  <Camera className="w-3 h-3" />
                                  <span>View Screenshot</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {ord.paymentStatus !== 'verified' && (
                              <button
                                type="button"
                                onClick={() => handleVerifyUpiPayment(ord, 'verified')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white border-2 border-[#111827] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Approve Payment</span>
                              </button>
                            )}
                            {ord.paymentStatus !== 'rejected' && (
                              <button
                                type="button"
                                onClick={() => handleVerifyUpiPayment(ord, 'rejected')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-[#FEE2E2] text-[#991B1B] border-2 border-[#991B1B] text-xs font-extrabold cursor-pointer whitespace-nowrap"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Reject / Unpaid</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5 text-xs">
                        {ord.items.map((it, i) => (
                          <div key={i} className="flex justify-between gap-3">
                            <span>
                              <strong>{it.quantity}×</strong> {it.name} ({it.variant})
                              {it.customSummary ? ` — ${it.customSummary}` : ''}
                            </span>
                            <span className="font-mono font-bold shrink-0">
                              {formatINR(it.unitPrice * it.quantity)}
                            </span>
                          </div>
                        ))}
                        {ord.giftNote && (
                          <p className="mt-2 p-2 bg-[#FDF2F8] border border-[#F5C6D6] rounded-lg inline-flex items-center gap-1.5">
                            <Gift className="w-3.5 h-3.5 text-[#701A75]" />
                            <strong>Gift Note:</strong> &ldquo;{ord.giftNote}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#4B5563] mr-1">
                          Update Stage:
                        </span>
                        {ORDER_STAGES.map((st) => (
                          <button
                            key={st.step}
                            type="button"
                            onClick={() => handleUpdateOrderStage(ord, st.step)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold border-2 border-[#111827] cursor-pointer transition-colors ${
                              ord.statusStep === st.step
                                ? 'bg-[#0F766E] text-white'
                                : 'bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238]'
                            }`}
                          >
                            {st.step}. {st.shortLabel}
                          </button>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 5: CUSTOMER PHOTO REVIEWS MODERATION
           ============================================================ */}
        {activeTab === 'reviews' && (
          <div className="space-y-5">
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'all', label: `All Reviews (${allReviews.length})` },
                    { id: 'with-photos', label: `With Buyer Photos (${photoReviewCount})` },
                    {
                      id: 'hidden',
                      label: `Hidden (${allReviews.filter((r) => r.status === 'hidden').length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReviewFilter(f.id)}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] cursor-pointer ${
                      reviewFilter === f.id
                        ? 'bg-[#172554] text-white'
                        : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#4B5563]">
                Approve, hide, or remove customer reviews &amp; uploaded photos across all 3
                stores.
              </p>
            </div>

            {filteredReviews.length === 0 ? (
              <div className="bg-white border-2 border-[#111827] rounded-2xl p-10 text-center">
                <Sparkles className="w-8 h-8 text-[#6B7280] mx-auto mb-2" />
                <p className="font-display text-lg font-extrabold">
                  No reviews in this filter
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredReviews.map((rev) => (
                  <article
                    key={`${rev.productId}-${rev.reviewId}`}
                    className={`bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-5 flex flex-col justify-between gap-4 ${
                      rev.status === 'hidden' ? 'opacity-70 bg-[#F8FAFC]' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#1E40AF] truncate">
                          {rev.productName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                            rev.status === 'hidden'
                              ? 'bg-[#FEE2E2] text-[#991B1B]'
                              : 'bg-[#DCFCE7] text-[#166534]'
                          }`}
                        >
                          {rev.status === 'hidden' ? 'Hidden' : 'Live'}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-0.5 font-bold">
                          <Star className="w-3.5 h-3.5 fill-[#CA8A04] text-[#CA8A04]" />
                          {rev.rating}.0
                        </span>
                        <span className="font-extrabold text-[#111827]">{rev.author}</span>
                        <span className="text-[#4B5563]">({rev.role})</span>
                      </div>

                      <p className="mt-2 text-sm text-[#111827] leading-relaxed">
                        &ldquo;{rev.comment}&rdquo;
                      </p>

                      {rev.photos && rev.photos.length > 0 && (
                        <div className="mt-3 flex items-center gap-2">
                          {rev.photos.map((photo, i) => (
                            <div
                              key={i}
                              className="relative w-16 h-16 rounded-lg overflow-hidden border-2 border-[#111827]"
                            >
                              <SafeProductImage
                                src={photo}
                                alt={`Review photo by ${rev.author}`}
                                className="object-cover"
                                sizes="64px"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[#6B7280]">{rev.date}</span>
                      <div className="flex items-center gap-2">
                        {rev.status === 'hidden' ? (
                          <button
                            type="button"
                            onClick={() =>
                              handleModerateReview(rev.productId, rev.reviewId, 'approve')
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#DCFCE7] text-[#166534] border border-[#111827] text-xs font-bold cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" /> Approve
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              handleModerateReview(rev.productId, rev.reviewId, 'hide')
                            }
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#F7F5EE] text-[#111827] border border-[#111827] text-xs font-bold cursor-pointer"
                          >
                            <EyeOff className="w-3.5 h-3.5" /> Hide
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleModerateReview(rev.productId, rev.reviewId, 'delete')
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FEE2E2] text-[#991B1B] border border-[#991B1B] text-xs font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 6: GWALIOR STUDIO GST & LEGAL POLICIES
           ============================================================ */}
        {activeTab === 'legal' && (
          <form
            onSubmit={handleSaveLegal}
            className="bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] p-6 sm:p-8 max-w-4xl space-y-4"
          >
            <h2 className="font-display text-2xl font-extrabold text-[#111827]">
              Gwalior Studio Details &amp; GST Compliance
            </h2>
            <p className="text-xs text-[#4B5563]">
              Updates the Landing Page Gwalior Studio contact hub and Legal Policy modals live.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1">Legal Entity Name</label>
                <input
                  type="text"
                  value={legalDraft.legalBusinessName}
                  onChange={(e) =>
                    setLegalDraft((p) => ({ ...p, legalBusinessName: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">GSTIN (Madhya Pradesh)</label>
                <input
                  type="text"
                  value={legalDraft.gstin}
                  onChange={(e) => setLegalDraft((p) => ({ ...p, gstin: e.target.value }))}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Support Phone</label>
                <input
                  type="text"
                  value={legalDraft.supportPhone}
                  onChange={(e) =>
                    setLegalDraft((p) => ({ ...p, supportPhone: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Support Email</label>
                <input
                  type="email"
                  value={legalDraft.supportEmail}
                  onChange={(e) =>
                    setLegalDraft((p) => ({ ...p, supportEmail: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Gwalior Registered Address</label>
              <input
                type="text"
                value={legalDraft.registeredAddress}
                onChange={(e) =>
                  setLegalDraft((p) => ({ ...p, registeredAddress: e.target.value }))
                }
                className="w-full px-3.5 py-2 text-sm bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Return Window (Days)</label>
              <input
                type="number"
                min={1}
                max={30}
                value={legalDraft.returnWindowDays}
                onChange={(e) =>
                  setLegalDraft((p) => ({
                    ...p,
                    returnWindowDays: Math.max(1, Math.min(30, Number(e.target.value) || 7)),
                  }))
                }
                className="w-28 px-3.5 py-2 text-sm font-mono bg-[#F7F5EE] border-2 border-[#111827] rounded-xl"
              />
            </div>

            <button
              type="submit"
              className="tactile-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Save Legal &amp; Contact Config</span>
            </button>
          </form>
        )}
      </main>

      {/* UPI Payment Receipt Screenshot Lightbox */}
      {previewProofImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Customer UPI payment screenshot"
          onClick={() => setPreviewProofImage(null)}
          className="fixed inset-0 z-50 bg-[#111827]/80 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-2 border-[#111827] rounded-2xl max-w-md w-full overflow-hidden shadow-[6px_6px_0px_#D9F238]"
          >
            <div className="px-4 py-3 bg-[#172554] text-[#F7F5EE] flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider">
                Customer UPI Payment Screenshot
              </p>
              <button
                type="button"
                onClick={() => setPreviewProofImage(null)}
                aria-label="Close receipt preview"
                className="w-7 h-7 rounded-full bg-white text-[#111827] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#F7F5EE] flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewProofImage}
                alt="Customer attached UPI receipt"
                referrerPolicy="no-referrer"
                className="max-h-[70vh] w-auto rounded-lg border border-[#CBD5E1]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Portal Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-5 py-3 bg-[#172554] text-[#D9F238] border-2 border-[#111827] rounded-full shadow-[4px_4px_0px_#111827] text-xs font-extrabold"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
