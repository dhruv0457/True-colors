'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  X,
  Search,
  Check,
  Package,
  Truck,
  BookOpen,
  Printer,
  Gift,
  UserCheck,
  User,
  MapPin,
  Copy,
  RefreshCw,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ORDER_STAGES,
  STORE_THEMES,
  formatINR,
  type Department,
  type OrderRecord,
} from '@/lib/catalog';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  getStoreOrdersKey,
  readAllStoresOrders,
  readAllStoresOrdersAsync,
  readCustomerProfile,
  readCustomerProfileAsync,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';
import {
  fetchTrackedOrder,
  openCustomerOrderTrackStream,
} from '@/lib/realtime-client';

interface OrderTrackerModalProps {
  isOpen: boolean;
  orders?: OrderRecord[];
  initialOrderId?: string | null;
  profile?: UnifiedCustomerProfile;
  /** Optional store filter default when opened from inside a specific store */
  defaultDepartment?: 'all' | Department;
  onOpenProfile?: () => void;
  onClose: () => void;
}

const STORE_STAGE_DETAILS: Record<
  Department,
  { step: 1 | 2 | 3 | 4; title: string; subtitle: string }[]
> = {
  stationery: [
    { step: 1, title: 'Order Placed', subtitle: 'Received — waiting for shopkeeper review' },
    { step: 2, title: 'Confirm Processing', subtitle: 'Checking stock, payment & order details' },
    { step: 3, title: 'Confirmed for Delivery', subtitle: 'Approved by shopkeeper & scheduled to deliver' },
    { step: 4, title: 'Delivered', subtitle: 'Order delivered and received by customer' },
  ],
  printing: [
    { step: 1, title: 'Order Placed', subtitle: 'Received — print artwork queued for review' },
    { step: 2, title: 'Confirm Processing', subtitle: 'Verifying print specs, proof & payment' },
    { step: 3, title: 'Confirmed for Delivery', subtitle: 'Approved by shopkeeper & scheduled to deliver' },
    { step: 4, title: 'Delivered', subtitle: 'Custom print order delivered to customer' },
  ],
  gifts: [
    { step: 1, title: 'Order Placed', subtitle: 'Received — hamper queued for shopkeeper review' },
    { step: 2, title: 'Confirm Processing', subtitle: 'Checking hamper items, gift note & payment' },
    { step: 3, title: 'Confirmed for Delivery', subtitle: 'Approved by shopkeeper & scheduled to deliver' },
    { step: 4, title: 'Delivered', subtitle: 'Gift order delivered to customer' },
  ],
};

function DepartmentIcon({ dept, className }: { dept: Department; className?: string }) {
  if (dept === 'printing') return <Printer className={className} />;
  if (dept === 'gifts') return <Gift className={className} />;
  return <BookOpen className={className} />;
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

function OrderTrackerContent({
  orders: propOrders = [],
  initialOrderId,
  profile: propProfile,
  defaultDepartment = 'all',
  onOpenProfile,
  onClose,
}: Omit<OrderTrackerModalProps, 'isOpen'>) {
  const [liveAllStoreOrders, setLiveAllStoreOrders] = useState<OrderRecord[]>(() =>
    readAllStoresOrders()
  );
  const [serverTrackedOrders, setServerTrackedOrders] = useState<Record<string, OrderRecord>>({});
  const [liveProfile, setLiveProfile] = useState<UnifiedCustomerProfile>(
    () => propProfile ?? readCustomerProfile() ?? DEFAULT_CUSTOMER_PROFILE
  );
  const [deptFilter, setDeptFilter] = useState<'all' | Department>(defaultDepartment);
  const [query, setQuery] = useState(initialOrderId ?? '');
  const [lookupError, setLookupError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lastSyncedTime, setLastSyncedTime] = useState<string>(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
  );

  // Combine real orders across all 3 stores + server-synced live tracking updates (zero sample/demo orders)
  const realOrders = useMemo(() => {
    const mergedReal: OrderRecord[] = [];
    const seen = new Set<string>();

    for (const ord of [...propOrders, ...liveAllStoreOrders]) {
      if (!seen.has(ord.orderId)) {
        seen.add(ord.orderId);
        const serverFresh = serverTrackedOrders[ord.orderId];
        mergedReal.push({
          ...ord,
          ...(serverFresh
            ? {
                statusStep: serverFresh.statusStep,
                statusLabel: serverFresh.statusLabel,
                estimatedDelivery: serverFresh.estimatedDelivery,
                deliveryPromiseNote: serverFresh.deliveryPromiseNote,
                paymentStatus: serverFresh.paymentStatus,
                paymentVerifiedAt: serverFresh.paymentVerifiedAt,
                paymentNote: serverFresh.paymentNote,
                confirmedAt: serverFresh.confirmedAt,
                cancelled: serverFresh.cancelled,
                cancelledAt: serverFresh.cancelledAt,
                cancellationReason: serverFresh.cancellationReason,
                total: serverFresh.total,
                originalTotal: serverFresh.originalTotal,
                shopkeeperDiscountAmount: serverFresh.shopkeeperDiscountAmount,
                shopkeeperDiscountPercent: serverFresh.shopkeeperDiscountPercent,
                shopkeeperDiscountNote: serverFresh.shopkeeperDiscountNote,
                priceAdjustedAt: serverFresh.priceAdjustedAt,
                gstBreakdown: serverFresh.gstBreakdown ?? ord.gstBreakdown,
              }
            : {}),
          storeKey: ord.storeKey ?? 'stationery',
        });
      }
    }

    for (const serverOrd of Object.values(serverTrackedOrders)) {
      if (!seen.has(serverOrd.orderId)) {
        seen.add(serverOrd.orderId);
        mergedReal.unshift({ ...serverOrd, storeKey: serverOrd.storeKey ?? 'stationery' });
      }
    }

    return mergedReal;
  }, [propOrders, liveAllStoreOrders, serverTrackedOrders]);

  // Filter orders matched to the signed-in profile (or all real orders in this browser)
  const profileOrders = useMemo(() => {
    if (!liveProfile.isSignedIn) return realOrders;
    const profPhone = normalizePhone(liveProfile.phone);
    const profName = liveProfile.fullName.trim().toLowerCase();
    const matched = realOrders.filter((ord) => {
      const ordPhone = normalizePhone(ord.customer.phone);
      const ordName = ord.customer.fullName.trim().toLowerCase();
      return (
        (profPhone.length >= 10 && ordPhone === profPhone) ||
        (profName.length > 0 && ordName === profName)
      );
    });
    return matched.length > 0 ? matched : realOrders;
  }, [realOrders, liveProfile]);

  const initialSelected = useMemo(() => {
    if (initialOrderId) {
      const exact = realOrders.find(
        (o) => o.orderId.toUpperCase() === initialOrderId.trim().toUpperCase()
      );
      if (exact) return exact.orderId;
    }
    if (defaultDepartment !== 'all') {
      const deptReal = profileOrders.find((o) => o.storeKey === defaultDepartment);
      if (deptReal) return deptReal.orderId;
    }
    return profileOrders[0]?.orderId ?? '';
  }, [initialOrderId, defaultDepartment, profileOrders, realOrders]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>(initialSelected);

  // Sync profile if prop updates
  useEffect(() => {
    if (propProfile) {
      void Promise.resolve().then(() => setLiveProfile(propProfile));
    }
  }, [propProfile]);

  // Hydrate AES-256-GCM encrypted orders & profile on mount + real-time cross-tab listener
  useEffect(() => {
    let active = true;
    const syncEncrypted = async () => {
      const [freshOrders, freshProfile] = await Promise.all([
        readAllStoresOrdersAsync(),
        readCustomerProfileAsync(),
      ]);
      if (!active) return;
      setLiveAllStoreOrders(freshOrders);
      if (!propProfile) {
        setLiveProfile(freshProfile);
      }
      setLastSyncedTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
    };
    void syncEncrypted();

    const watchedKeys = new Set([
      getStoreOrdersKey('stationery'),
      getStoreOrdersKey('printing'),
      getStoreOrdersKey('gifts'),
      'vp_store_orders_v1',
      SHARED_STORAGE_KEYS.profile,
    ]);

    const onStorage = (e: StorageEvent) => {
      if (e.key && watchedKeys.has(e.key)) {
        void syncEncrypted();
      }
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('keydown', handleKey);
    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose, propProfile]);

  const handleRefreshLive = () => {
    void Promise.all([readAllStoresOrdersAsync(), readCustomerProfileAsync()]).then(
      ([freshOrders, freshProfile]) => {
        setLiveAllStoreOrders(freshOrders);
        setLiveProfile(freshProfile);
        setLastSyncedTime(
          new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
        );
      }
    );
  };

  const quickPickOrders = useMemo(() => {
    if (deptFilter === 'all') return profileOrders;
    return profileOrders.filter((o) => (o.storeKey ?? 'stationery') === deptFilter);
  }, [profileOrders, deptFilter]);

  const activeOrder =
    realOrders.find((o) => o.orderId === selectedOrderId) ??
    quickPickOrders[0] ??
    realOrders[0] ??
    null;

  const activeDept: Department = activeOrder?.storeKey ?? 'stationery';
  const activeStoreTheme = STORE_THEMES[activeDept];
  const stageList = STORE_STAGE_DETAILS[activeDept] ?? ORDER_STAGES.map((s) => ({
    step: s.step,
    title: s.shortLabel,
    subtitle: s.statusLabel,
  }));

  // Subscribe to real-time SSE status/ETA/price updates from /shopkeeper for the active real order
  useEffect(() => {
    if (!activeOrder?.orderId) return;

    const closeStream = openCustomerOrderTrackStream(activeOrder.orderId, (fresh) => {
      setServerTrackedOrders((prev) => ({ ...prev, [fresh.orderId]: fresh }));
      setLastSyncedTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
    });
    return () => closeStream();
  }, [activeOrder?.orderId]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim().replace(/^#/, '').toUpperCase();
    if (!cleaned) {
      setLookupError('Please enter an Order ID to look up.');
      return;
    }

    // Re-read latest from storage + check cross-browser server tracking API
    const freshReal = readAllStoresOrders();
    setLiveAllStoreOrders(freshReal);
    const searchPool = [...freshReal, ...realOrders];

    const exact = searchPool.find((o) => o.orderId.toUpperCase() === cleaned);
    const partial =
      exact ?? searchPool.find((o) => o.orderId.toUpperCase().includes(cleaned));

    if (partial) {
      setSelectedOrderId(partial.orderId);
      setDeptFilter('all');
      setLookupError('');
      setLastSyncedTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
      // Also fetch authoritative server state in case shopkeeper updated it from another browser
      const remote = await fetchTrackedOrder(partial.orderId);
      if (remote) {
        setServerTrackedOrders((prev) => ({ ...prev, [remote.orderId]: remote }));
      }
      return;
    }

    const remoteMatch = await fetchTrackedOrder(cleaned);
    if (remoteMatch) {
      setServerTrackedOrders((prev) => ({ ...prev, [remoteMatch.orderId]: remoteMatch }));
      setSelectedOrderId(remoteMatch.orderId);
      setDeptFilter('all');
      setLookupError('');
      setLastSyncedTime(
        new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      );
    } else {
      setLookupError(
        `No order found for "${cleaned}". Please check your Order ID from your checkout confirmation receipt.`
      );
    }
  };

  const handleCopyOrderId = async (orderId: string) => {
    try {
      await navigator.clipboard.writeText(orderId);
    } catch {
      // Ignore clipboard failure
    }
    setCopiedId(orderId);
    setTimeout(() => {
      setCopiedId((prev) => (prev === orderId ? null : prev));
    }, 1800);
  };

  const deptCounts = useMemo(() => {
    return {
      all: profileOrders.length,
      stationery: profileOrders.filter((o) => (o.storeKey ?? 'stationery') === 'stationery').length,
      printing: profileOrders.filter((o) => o.storeKey === 'printing').length,
      gifts: profileOrders.filter((o) => o.storeKey === 'gifts').length,
    };
  }, [profileOrders]);

  const progressPercent = activeOrder
    ? Math.min(100, Math.max(12, Math.round((activeOrder.statusStep / 4) * 100)))
    : 25;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracker-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[820px] h-[100dvh] sm:h-auto sm:max-h-[92vh] bg-[#F7F5EE] rounded-none sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] overflow-hidden flex flex-col"
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#D9F238]">
              <Truck className="w-3.5 h-3.5 shrink-0" />
              <span>True Colors · Real-Time Order Tracker</span>
            </div>
            <h2
              id="tracker-modal-title"
              className="font-display text-xl sm:text-2xl font-extrabold mt-0.5 truncate"
            >
              Track Stationery, Print &amp; Gift Shipments
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefreshLive}
              title={`Refresh status (last synced ${lastSyncedTime})`}
              aria-label="Refresh live order status"
              className="w-9 h-9 rounded-full border-2 border-white/30 bg-white/10 hover:bg-[#D9F238] hover:text-[#111827] hover:border-[#111827] flex items-center justify-center transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close order tracker"
              className="tactile-btn w-9 h-9 rounded-full bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Integrated Unified Customer Profile Strip */}
        <div className="px-4 sm:px-6 py-3 bg-white border-b-2 border-[#111827] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-8 h-8 rounded-full border-2 border-[#111827] flex items-center justify-center shrink-0 ${
                liveProfile.isSignedIn ? 'bg-[#D9F238] text-[#111827]' : 'bg-[#F7F5EE] text-[#4B5563]'
              }`}
            >
              {liveProfile.isSignedIn ? (
                <UserCheck className="w-4 h-4" />
              ) : (
                <User className="w-4 h-4" />
              )}
            </span>
            <div className="min-w-0 text-xs">
              {liveProfile.isSignedIn ? (
                <>
                  <p className="font-extrabold text-[#111827] truncate">
                    {liveProfile.fullName}
                    <span className="font-normal text-[#4B5563]"> · {liveProfile.phone}</span>
                  </p>
                  <p className="text-[11px] text-[#4B5563] truncate">
                    {liveProfile.city} ({liveProfile.pinCode}) ·{' '}
                    <span className="font-semibold text-[#0F766E]">
                      {profileOrders.length > 0
                        ? `${profileOrders.length} linked ${profileOrders.length === 1 ? 'order' : 'orders'} synced`
                        : 'Ready to sync your orders across all 3 stores'}
                    </span>
                  </p>
                </>
              ) : (
                <>
                  <p className="font-extrabold text-[#111827]">Tracking as Guest</p>
                  <p className="text-[11px] text-[#4B5563]">
                    Enter any Order ID below, or sign in to view all your saved store orders.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-[#4B5563]">
              <Clock className="w-3 h-3" />
              Synced {lastSyncedTime}
            </span>
            {onOpenProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="px-3 py-1.5 rounded-full border-2 border-[#111827] bg-[#F7F5EE] hover:bg-[#D9F238] text-[11px] font-extrabold text-[#111827] transition-colors whitespace-nowrap cursor-pointer"
              >
                {liveProfile.isSignedIn ? 'Manage Profile' : 'Sign In'}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Order ID Lookup Form */}
          <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#4B5563] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (lookupError) setLookupError('');
                }}
                placeholder="Enter your Order ID (e.g. TC-STN-1234)"
                aria-label="Enter your True Colors Order ID"
                className="w-full pl-10 pr-4 py-2.5 text-sm font-mono bg-white border-2 border-[#111827] rounded-full text-[#111827] placeholder:font-sans placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>
            <button
              type="submit"
              className="tactile-btn min-h-[44px] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Order
            </button>
          </form>

          {lookupError && (
            <p
              role="alert"
              className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-xl px-3.5 py-2.5"
            >
              {lookupError}
            </p>
          )}

          {/* Department Filter Tabs + Quick-Select Order IDs */}
          {profileOrders.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
                  {(
                    [
                      { id: 'all', label: `All Stores (${deptCounts.all})` },
                      { id: 'stationery', label: `Stationery (${deptCounts.stationery})` },
                      { id: 'printing', label: `Print Studio (${deptCounts.printing})` },
                      { id: 'gifts', label: `Gifts (${deptCounts.gifts})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setDeptFilter(tab.id);
                        setLookupError('');
                      }}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        deptFilter === tab.id
                          ? 'bg-[#172554] text-[#D9F238] border-[#111827]'
                          : 'bg-white text-[#111827] border-[#CBD5E1] hover:border-[#111827]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <span className="text-[11px] font-semibold text-[#4B5563]">
                  Your placed orders
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {quickPickOrders.map((ord) => {
                  const ordDept: Department = ord.storeKey ?? 'stationery';
                  const ordTheme = STORE_THEMES[ordDept];
                  const isActive = activeOrder?.orderId === ord.orderId;
                  return (
                    <button
                      key={ord.orderId}
                      type="button"
                      onClick={() => {
                        setSelectedOrderId(ord.orderId);
                        setQuery(ord.orderId);
                        setLookupError('');
                      }}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono font-bold rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isActive
                          ? 'text-white shadow-[2px_2px_0px_#111827]'
                          : 'bg-white text-[#111827] hover:bg-[#D9F238]'
                      }`}
                      style={isActive ? { backgroundColor: ordTheme.accentHex } : undefined}
                    >
                      <span>#{ord.orderId}</span>
                      <span
                        className={`text-[10px] font-sans font-bold ${
                          isActive ? 'text-white/90' : 'text-[#4B5563]'
                        }`}
                      >
                        {ordTheme.shortName.replace(' Store', '')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Active Order Fulfillment & Shipping Card */}
          {!activeOrder ? (
            <div className="bg-white border-2 border-[#111827] rounded-2xl p-8 text-center shadow-[4px_4px_0px_#111827] space-y-2.5">
              <Package className="w-10 h-10 mx-auto text-[#64748B]" />
              <h3 className="font-display text-lg font-extrabold text-[#111827]">
                No orders tracked yet
              </h3>
              <p className="text-xs sm:text-sm text-[#4B5563] max-w-md mx-auto">
                Enter your Order ID above to track your shipment live, or place an order in Stationery, Print Studio, or Gifts to see real-time fulfillment updates here.
              </p>
            </div>
          ) : (
            <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[5px_5px_0px_#111827] overflow-hidden">
              {/* Store Accent Header Strip */}
              <div
                className="px-5 py-3 text-white flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#111827]"
                style={{ backgroundColor: activeStoreTheme.accentHex }}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <DepartmentIcon dept={activeDept} className="w-4 h-4 shrink-0" />
                  <span>{activeStoreTheme.name}</span>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => handleCopyOrderId(activeOrder.orderId)}
                    className="inline-flex items-center gap-1 font-mono font-bold text-white/95 hover:text-[#D9F238] cursor-pointer"
                    title="Copy Order ID"
                  >
                    <span>#{activeOrder.orderId}</span>
                    {copiedId === activeOrder.orderId ? (
                      <Check className="w-3.5 h-3.5 text-[#D9F238]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-80" />
                    )}
                  </button>
                  <Link
                    href={activeStoreTheme.route}
                    onClick={onClose}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#D9F238] hover:underline whitespace-nowrap"
                  >
                    Visit Store <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              <div className="p-5 space-y-6">
                {/* Headline Status & ETA */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                  <div>
                    <p className="font-mono text-xs text-[#4B5563]">
                      Placed {activeOrder.placedAt}
                      {activeOrder.cancelled
                        ? ' · Order Cancelled'
                        : ` · Stage ${activeOrder.statusStep} of 4`}
                    </p>
                    <h3
                      className={`font-display text-lg sm:text-xl font-extrabold mt-1 ${
                        activeOrder.cancelled ? 'text-[#B91C1C]' : 'text-[#111827]'
                      }`}
                    >
                      {activeOrder.statusLabel}
                    </h3>
                    {activeOrder.cancelled && activeOrder.cancellationReason && (
                      <p className="mt-1.5 inline-block px-2.5 py-1 rounded-lg bg-[#FEE2E2] border border-[#DC2626]/40 text-xs font-semibold text-[#991B1B]">
                        Reason: {activeOrder.cancellationReason}
                      </p>
                    )}
                    {!activeOrder.cancelled && activeOrder.deliveryPromiseNote && (
                      <p className="mt-1.5 text-xs font-semibold text-[#0F766E]">
                        Shopkeeper note: {activeOrder.deliveryPromiseNote}
                      </p>
                    )}
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563]">
                      {activeOrder.cancelled
                        ? 'Status'
                        : activeOrder.statusStep === 4
                          ? 'Delivery Status'
                          : 'Estimated Delivery'}
                    </p>
                    <p
                      className="text-sm font-extrabold mt-0.5"
                      style={{
                        color: activeOrder.cancelled ? '#B91C1C' : activeStoreTheme.accentHex,
                      }}
                    >
                      {activeOrder.cancelled
                        ? 'Cancelled'
                        : activeOrder.statusStep === 4
                          ? 'Delivered'
                          : activeOrder.estimatedDelivery}
                    </p>
                  </div>
                </div>

                {/* Live Progress Bar + 4 Store-Specific Stages */}
                <div className="space-y-4">
                  <div className="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden border border-[#111827]/15">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: activeStoreTheme.accentHex }}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    {stageList.map((st) => {
                      const completed = activeOrder.statusStep >= st.step;
                      const isCurrent = activeOrder.statusStep === st.step;
                      return (
                        <div
                          key={st.step}
                          className={`p-3 rounded-xl border transition-colors ${
                            isCurrent
                              ? 'bg-[#F7F5EE] border-2 border-[#111827]'
                              : completed
                                ? 'bg-[#FAF9F5] border-[#CBD5E1]'
                                : 'bg-white border-[#E2E8F0] opacity-70'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-6 h-6 rounded-full border-2 border-[#111827] flex items-center justify-center text-[11px] font-mono font-extrabold shrink-0 ${
                                completed
                                  ? 'bg-[#D9F238] text-[#111827]'
                                  : 'bg-[#F7F5EE] text-[#6B7280]'
                              }`}
                            >
                              {completed ? <Check className="w-3.5 h-3.5 stroke-[2.5]" /> : st.step}
                            </span>
                            <p
                              className={`text-xs font-extrabold leading-tight ${
                                completed ? 'text-[#111827]' : 'text-[#6B7280]'
                              }`}
                            >
                              {st.title}
                            </p>
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#4B5563] leading-snug">
                            {st.subtitle}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Gift Note (if included) */}
                {activeOrder.giftNote && (
                  <div className="p-3.5 bg-[#FDF2F8] border border-[#F5C6D6] rounded-xl text-xs">
                    <p className="font-bold uppercase tracking-wider text-[#701A75]">
                      Included 300gsm Printed Gift Note
                    </p>
                    <p className="mt-1 italic text-[#111827] font-medium">
                      &ldquo;{activeOrder.giftNote}&rdquo;
                    </p>
                  </div>
                )}

                {/* Shipment Line Items */}
                <div className="pt-4 border-t border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-[#111827]">
                    <span className="inline-flex items-center gap-2">
                      <Package className="w-4 h-4" style={{ color: activeStoreTheme.accentHex }} />
                      <span>Items in this Shipment</span>
                    </span>
                    <span className="font-mono text-[#4B5563] tabular-nums">
                      {activeOrder.items.reduce((s, i) => s + i.quantity, 0)} units
                    </span>
                  </div>

                  <div className="divide-y divide-[#E2E8F0] text-sm">
                    {activeOrder.items.map((item, idx) => (
                      <div key={idx} className="py-2.5 flex justify-between gap-4">
                        <div className="min-w-0">
                          <p className="font-bold text-[#111827]">
                            <span className="font-mono text-xs text-[#4B5563] mr-1.5 tabular-nums">
                              {item.quantity}×
                            </span>
                            {item.name}
                          </p>
                          <p className="text-xs text-[#4B5563]">{item.variant}</p>
                          {item.customSummary && (
                            <p className="text-xs font-semibold text-[#1E40AF] mt-0.5">
                              {item.customSummary}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-sm font-bold text-[#111827] tabular-nums shrink-0">
                          {formatINR(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Destination & GST Payment Summary */}
                <div className="pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#4B5563]">
                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[#111827]">
                      <MapPin className="w-3.5 h-3.5 text-[#0F766E]" />
                      <span>Shipping Destination</span>
                    </p>
                    <p className="font-bold text-[#111827]">{activeOrder.customer.fullName}</p>
                    <p>
                      {activeOrder.customer.address}, {activeOrder.customer.city} —{' '}
                      {activeOrder.customer.pinCode}
                    </p>
                    <p className="font-mono">{activeOrder.customer.phone}</p>
                  </div>

                  <div className="sm:text-right space-y-1">
                    <p className="font-bold uppercase tracking-wider text-[#111827]">
                      Payment &amp; GST Summary
                    </p>
                    {activeOrder.shopkeeperDiscountPercent && activeOrder.shopkeeperDiscountPercent > 0 && activeOrder.originalTotal ? (
                      <div className="space-y-1">
                        <div className="flex items-baseline sm:justify-end gap-2">
                          <span className="font-mono text-xs text-[#64748B] line-through tabular-nums">
                            {formatINR(activeOrder.originalTotal)}
                          </span>
                          <span className="font-mono text-lg font-extrabold text-[#0F766E] tabular-nums">
                            {formatINR(activeOrder.total)}
                          </span>
                        </div>
                        <p
                          data-testid="tracker-shopkeeper-discount"
                          className="inline-block px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#059669] text-[11px] font-extrabold text-[#065F46]"
                        >
                          Shopkeeper Discount: {activeOrder.shopkeeperDiscountPercent}% OFF (You saved{' '}
                          {formatINR(
                            activeOrder.shopkeeperDiscountAmount ??
                              Math.max(0, activeOrder.originalTotal - activeOrder.total)
                          )}
                          )
                        </p>
                        {activeOrder.shopkeeperDiscountNote && (
                          <p className="text-[11px] italic text-[#065F46]">
                            &ldquo;{activeOrder.shopkeeperDiscountNote}&rdquo;
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="font-mono text-lg font-extrabold text-[#111827] tabular-nums">
                        {formatINR(activeOrder.total)}
                      </p>
                    )}
                    <p>
                      {activeOrder.paymentMethod === 'cod'
                        ? 'Cash on Delivery (COD)'
                        : activeOrder.paymentStatus === 'verified'
                          ? 'Direct UPI · Payment Approved'
                          : activeOrder.paymentStatus === 'rejected'
                            ? 'Direct UPI · Payment Verification Issue'
                            : 'Direct UPI · Pending Shop Approval'}
                      {activeOrder.shipping === 0 ? ' · Free Shipping' : ''}
                    </p>
                    {activeOrder.upiUtr && (
                      <p className="font-mono text-[11px] font-bold text-[#172554]">
                        UTR: {activeOrder.upiUtr}
                      </p>
                    )}
                    {activeOrder.gstBreakdown && (
                      <p className="font-mono text-[11px] text-[#4B5563] tabular-nums">
                        Incl. {activeOrder.gstBreakdown.gstRate}% GST (
                        {formatINR(activeOrder.gstBreakdown.gstAmount)})
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function OrderTrackerModal({
  isOpen,
  orders,
  initialOrderId,
  profile,
  defaultDepartment,
  onOpenProfile,
  onClose,
}: OrderTrackerModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <OrderTrackerContent
          key={`tracker-${initialOrderId ?? 'latest'}-${defaultDepartment ?? 'all'}`}
          orders={orders}
          initialOrderId={initialOrderId}
          profile={profile}
          defaultDepartment={defaultDepartment}
          onOpenProfile={onOpenProfile}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}
