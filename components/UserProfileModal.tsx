'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Package,
  User,
  Check,
  Heart,
  MapPin,
  Trash2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import SafeProductImage from './SafeProductImage';
import AccountOrdersView from './AccountOrdersView';
import {
  formatINR,
  type Department,
  type OrderRecord,
  type Product,
} from '@/lib/catalog';
import {
  DEFAULT_CUSTOMER_PROFILE,
  SHARED_STORAGE_KEYS,
  getStoreOrdersKey,
  readCustomerProfile,
  readCustomerProfileAsync,
  readStoreOrdersAsync,
  saveCustomerProfile,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';
import type { OrderNotification } from './OrderAlertToast';

export type UserProfileData = UnifiedCustomerProfile;

interface UserProfileModalProps {
  isOpen: boolean;
  initialTab?: 'orders' | 'profile';
  storeKey: Department;
  storeName: string;
  orders: OrderRecord[];
  products: Product[];
  wishlistIds: string[];
  notifications: OrderNotification[];
  browserAlertsEnabled: boolean;
  browserAlertsSupported: boolean;
  onToggleBrowserAlerts: () => void;
  onMarkNotificationsRead: () => void;
  onClose: () => void;
  onTrackOrder: (orderId?: string) => void;
  onReorderItems: (order: OrderRecord) => void;
  onOpenProduct: (product: Product) => void;
  onStartShopping: () => void;
  onProfileSaved: (profile: UnifiedCustomerProfile) => void;
  onRemoveWishlistItem?: (productId: string) => void;
  onOpenFullWishlist?: () => void;
}

function UserProfileModalContent({
  initialTab = 'orders',
  storeKey,
  storeName,
  orders: propOrders,
  products,
  wishlistIds,
  notifications,
  browserAlertsEnabled,
  browserAlertsSupported,
  onToggleBrowserAlerts,
  onMarkNotificationsRead,
  onClose,
  onTrackOrder,
  onReorderItems,
  onOpenProduct,
  onStartShopping,
  onProfileSaved,
  onRemoveWishlistItem,
  onOpenFullWishlist,
}: Omit<UserProfileModalProps, 'isOpen'>) {
  const [activeTab, setActiveTab] = useState<'orders' | 'profile'>(initialTab);
  const [storedOrders, setStoredOrders] = useState<OrderRecord[]>(propOrders);

  const [profile, setProfile] = useState<UnifiedCustomerProfile>(() =>
    readCustomerProfile()
  );
  const [profileSavedFeedback, setProfileSavedFeedback] = useState(false);

  // Sync when store orders update or cross-tab storage fires
  useEffect(() => {
    void Promise.resolve().then(() => {
      setStoredOrders(propOrders);
    });
  }, [propOrders]);

  useEffect(() => {
    let active = true;
    void readCustomerProfileAsync().then((loaded) => {
      if (active) setProfile(loaded ?? DEFAULT_CUSTOMER_PROFILE);
    });

    const storeOrdersKey = getStoreOrdersKey(storeKey);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === storeOrdersKey) {
        void readStoreOrdersAsync(storeKey).then((fresh) => {
          if (active) setStoredOrders(fresh);
        });
      }
      if (e.key === SHARED_STORAGE_KEYS.profile) {
        void readCustomerProfileAsync().then((loaded) => {
          if (active) setProfile(loaded ?? DEFAULT_CUSTOMER_PROFILE);
        });
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener('keydown', handleKey);
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onClose, storeKey]);


  const totalSpent = useMemo(
    () => storedOrders.reduce((acc, ord) => acc + ord.total, 0),
    [storedOrders]
  );

  const savedProducts = useMemo(
    () => products.filter((p) => wishlistIds.includes(p.id)),
    [products, wishlistIds]
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: UnifiedCustomerProfile = {
      ...profile,
      isSignedIn: Boolean(profile.fullName.trim()),
    };
    saveCustomerProfile(updated);
    onProfileSaved(updated);
    setProfileSavedFeedback(true);
    setTimeout(() => setProfileSavedFeedback(false), 1800);
  };

  const displayName =
    profile.fullName.trim() || storedOrders[0]?.customer.fullName || 'Guest Customer';

  const headerBg =
    storeKey === 'printing'
      ? 'bg-[#0F766E]'
      : storeKey === 'gifts'
        ? 'bg-[#701A75]'
        : 'bg-[#172554]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[960px] h-[100dvh] sm:h-auto sm:max-h-[90vh] bg-[#F7F5EE] sm:rounded-2xl border-0 sm:border-2 border-[#111827] sm:shadow-[8px_8px_0px_#111827] overflow-hidden flex flex-col"
      >
        {/* Modal Header */}
        <div
          className={`px-4 sm:px-7 py-4 sm:py-5 ${headerBg} text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-3 shrink-0`}
        >
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#D9F238] truncate">
              True Colors {storeName} · <span className="text-[#F7F5EE]">{displayName}</span>
            </p>
            <h2
              id="user-profile-title"
              className="font-display text-lg sm:text-2xl font-extrabold text-[#F7F5EE] mt-0.5 truncate"
            >
              My {storeName} Orders &amp; Shared Profile
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close user profile"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] flex items-center justify-center text-[#111827] hover:bg-[#D9F238] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs & Account Summary Strip */}
        <div className="px-4 sm:px-7 py-3 bg-white border-b-2 border-[#111827] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="User profile sections"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'orders'}
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'orders'
                  ? 'bg-[#111827] text-[#F7F5EE]'
                  : 'bg-white text-[#111827] hover:bg-[#D9F238]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>{storeName} Orders</span>
              <span className="font-mono text-xs tabular-nums opacity-85">
                ({storedOrders.length})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
              className={`inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold uppercase tracking-wider rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'profile'
                  ? 'bg-[#111827] text-[#F7F5EE]'
                  : 'bg-white text-[#111827] hover:bg-[#D9F238]'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>Unified Profile &amp; Wishlist</span>
            </button>
          </div>

          <div className="flex items-center gap-3 text-xs text-[#475467]">
            <span>
              Orders:{' '}
              <strong className="font-mono text-[#101828] tabular-nums">
                {storedOrders.length}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Spent Here:{' '}
              <strong className="font-mono text-[#101828] tabular-nums">
                {formatINR(totalSpent)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Saved:{' '}
              <strong className="font-mono text-[#101828] tabular-nums">
                {wishlistIds.length}
              </strong>
            </span>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-7">
          {activeTab === 'orders' && (
            <AccountOrdersView
              storeKey={storeKey}
              storeName={storeName}
              orders={storedOrders}
              notifications={notifications}
              browserAlertsEnabled={browserAlertsEnabled}
              browserAlertsSupported={browserAlertsSupported}
              onToggleBrowserAlerts={onToggleBrowserAlerts}
              onMarkNotificationsRead={onMarkNotificationsRead}
              onTrackOrder={onTrackOrder}
              onReorderItems={onReorderItems}
              onStartShopping={onStartShopping}
              onCloseModal={onClose}
            />
          )}

          {/* TAB 2: UNIFIED CUSTOMER PROFILE & THIS STORE'S WISHLIST */}
          {activeTab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <form onSubmit={handleSaveProfile} className="lg:col-span-7 space-y-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#1E40AF]" />
                  <h3 className="text-base font-bold text-[#111827]">
                    Shared True Colors Customer Profile
                  </h3>
                </div>
                <p className="text-xs text-[#475569]">
                  One login shared across Stationery, Print Studio, and Gifts. Updating your
                  name, mobile, or address here updates all three True Colors stores instantly.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={profile.fullName}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, fullName: e.target.value }))
                      }
                      placeholder="e.g. Aarav Sharma"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-email"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="prof-email"
                      type="email"
                      value={profile.email}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="name@example.com"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="prof-phone"
                    className="block text-xs font-medium text-[#344054] mb-1"
                  >
                    Mobile Number
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={profile.phone}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="prof-address"
                    className="block text-xs font-medium text-[#344054] mb-1"
                  >
                    Street Address
                  </label>
                  <input
                    id="prof-address"
                    type="text"
                    value={profile.address}
                    onChange={(e) =>
                      setProfile((prev) => ({ ...prev, address: e.target.value }))
                    }
                    placeholder="Flat 14, City Centre, Lashkar"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="prof-city"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      City
                    </label>
                    <input
                      id="prof-city"
                      type="text"
                      value={profile.city}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, city: e.target.value }))
                      }
                      placeholder="Gwalior"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-pin"
                      className="block text-xs font-medium text-[#344054] mb-1"
                    >
                      PIN Code
                    </label>
                    <input
                      id="prof-pin"
                      type="text"
                      maxLength={6}
                      value={profile.pinCode}
                      onChange={(e) =>
                        setProfile((prev) => ({ ...prev, pinCode: e.target.value }))
                      }
                      placeholder="474011"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#E2E6EC] rounded-lg text-[#101828] focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    className="tactile-btn inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] border-2 border-[#111827] rounded-full cursor-pointer"
                  >
                    {profileSavedFeedback ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Synced Across All Stores</span>
                      </>
                    ) : (
                      <span>Save Shared Profile</span>
                    )}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 space-y-4 lg:border-l lg:border-[#E2E6EC] lg:pl-8">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Heart className="w-4 h-4 text-[#B91C1C]" />
                    <h3 className="text-base font-bold text-[#111827]">
                      {storeName} Wishlist ({savedProducts.length})
                    </h3>
                  </div>
                  {onOpenFullWishlist && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenFullWishlist();
                      }}
                      className="text-xs font-bold text-[#172554] hover:underline cursor-pointer"
                    >
                      View All Stores →
                    </button>
                  )}
                </div>

                {savedProducts.length === 0 ? (
                  <p className="text-sm text-[#475467] leading-relaxed">
                    You have not saved any {storeName.toLowerCase()} items yet. Tap the heart
                    icon on any product to bookmark it here.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E2E6EC]">
                    {savedProducts.map((prod) => (
                      <div
                        key={prod.id}
                        className="py-3 first:pt-0 flex items-center gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(prod);
                          }}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left group cursor-pointer"
                        >
                          <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#EEF0F3] border border-[#E2E6EC] shrink-0">
                            <SafeProductImage
                              src={prod.image}
                              alt={prod.name}
                              className="object-cover"
                              sizes="56px"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#101828] group-hover:text-[#1D4ED8] transition-colors truncate">
                              {prod.name}
                            </p>
                            <p className="text-xs text-[#475467] mt-0.5">
                              {prod.subcategory} ·{' '}
                              <span className="font-mono text-[#101828] tabular-nums">
                                {formatINR(prod.price)}
                              </span>
                            </p>
                          </div>
                        </button>
                        {onRemoveWishlistItem && (
                          <button
                            type="button"
                            onClick={() => onRemoveWishlistItem(prod.id)}
                            aria-label={`Remove ${prod.name} from wishlist`}
                            className="w-8 h-8 rounded-full border border-[#E2E6EC] hover:border-[#B91C1C] hover:bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function UserProfileModal(props: UserProfileModalProps) {
  return (
    <AnimatePresence>
      {props.isOpen && (
        <UserProfileModalContent
          key={`profile-${props.storeKey}-${props.initialTab ?? 'orders'}`}
          {...props}
        />
      )}
    </AnimatePresence>
  );
}
