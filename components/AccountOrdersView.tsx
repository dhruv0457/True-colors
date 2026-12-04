'use client';

import { useState, useMemo } from 'react';
import {
  Search,
  RotateCcw,
  Truck,
  ShoppingBag,
  Bell,
  BellOff,
  Gift,
} from 'lucide-react';
import {
  formatINR,
  type Department,
  type OrderRecord,
} from '@/lib/catalog';
import type { OrderNotification } from './OrderAlertToast';
import OrderStatusTimeline, {
  ORDER_TIMELINE_STEPS,
  statusStepToTimelineStatus,
  type OrderTimelineStatus,
} from './OrderStatusTimeline';

export interface AccountOrdersViewProps {
  storeKey: Department;
  storeName: string;
  orders: OrderRecord[];
  notifications: OrderNotification[];
  browserAlertsEnabled: boolean;
  browserAlertsSupported: boolean;
  onToggleBrowserAlerts: () => void;
  onMarkNotificationsRead: () => void;
  onTrackOrder: (orderId?: string) => void;
  onReorderItems: (order: OrderRecord) => void;
  onStartShopping: () => void;
  onCloseModal: () => void;
}

export default function AccountOrdersView({
  storeKey,
  storeName,
  orders,
  notifications,
  browserAlertsEnabled,
  browserAlertsSupported,
  onToggleBrowserAlerts,
  onMarkNotificationsRead,
  onTrackOrder,
  onReorderItems,
  onStartShopping,
  onCloseModal,
}: AccountOrdersViewProps) {
  const [orderSearch, setOrderSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'upi' | 'cod'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderTimelineStatus>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(
    () => orders[0]?.orderId ?? null
  );
  // Interactive stage preview for the empty-orders state so visitors can inspect the timeline
  const [previewStep, setPreviewStep] = useState<1 | 2 | 3 | 4>(2);

  const stageCounts = useMemo(() => {
    const counts: Record<OrderTimelineStatus, number> = {
      Placed: 0,
      Processing: 0,
      Confirmed: 0,
      Shipped: 0,
    };
    for (const ord of orders) {
      const status = statusStepToTimelineStatus(ord.statusStep);
      counts[status] += 1;
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((ord) => {
      if (paymentFilter === 'cod' && ord.paymentMethod !== 'cod') return false;
      if (paymentFilter === 'upi' && ord.paymentMethod === 'cod') return false;
      if (statusFilter !== 'all') {
        const currentTimelineStatus = statusStepToTimelineStatus(ord.statusStep);
        if (currentTimelineStatus !== statusFilter) return false;
      }
      if (q) {
        const itemsText = ord.items.map((i) => `${i.name} ${i.variant}`).join(' ');
        const timelineStatus = statusStepToTimelineStatus(ord.statusStep);
        const haystack =
          `${ord.orderId} ${ord.upiUtr ?? ''} ${timelineStatus} ${ord.customer.fullName} ${ord.customer.city} ${itemsText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [orders, orderSearch, paymentFilter, statusFilter]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      {/* Isolated Store Notice & Order Status Alerts */}
      <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <Bell className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
            <span className="font-bold text-[#111827]">
              {storeName} Order Alerts
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{unreadCount} unread</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkNotificationsRead}
                className="px-2.5 py-1.5 text-xs font-bold text-[#475569] hover:text-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Mark all read
              </button>
            )}

            {browserAlertsSupported && (
              <button
                type="button"
                onClick={onToggleBrowserAlerts}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  browserAlertsEnabled
                    ? 'bg-[#D9F238] text-[#111827]'
                    : 'bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238]'
                }`}
              >
                {browserAlertsEnabled ? (
                  <>
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Browser Alerts On</span>
                  </>
                ) : (
                  <>
                    <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Enable Browser Alerts</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => onTrackOrder()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-full border-2 border-[#111827] bg-[#172554] text-[#F7F5EE] hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Track by Order ID</span>
            </button>
          </div>
        </div>

        {notifications.length > 0 ? (
          <div className="divide-y divide-[#111827]/12 border-t border-[#111827]/15 pt-2">
            {notifications.slice(0, 4).map((note) => (
              <div
                key={note.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-[#111827]">
                    #{note.orderId}
                  </span>
                  <span className="mx-1.5 text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={
                      note.read ? 'text-[#475569]' : 'font-bold text-[#111827]'
                    }
                  >
                    {note.statusLabel}
                  </span>
                  <span className="mx-1.5 text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#475569]">{note.updatedAt}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onTrackOrder(note.orderId)}
                  className="text-[#1E40AF] font-bold hover:underline self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[#475569]">
            Only orders placed in <strong>True Colors {storeName}</strong> appear here.
            Orders from other True Colors stores stay separated in their own store.
          </p>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] overflow-hidden">
          <div className="p-8 sm:p-10 text-center">
            <ShoppingBag
              className="w-10 h-10 text-[#475569] stroke-[1.5] mx-auto mb-3"
              aria-hidden="true"
            />
            <h3 className="font-display text-xl font-extrabold text-[#111827]">
              No {storeName} orders yet
            </h3>
            <p className="mt-2 text-sm text-[#475569] max-w-[46ch] mx-auto leading-relaxed">
              Once you complete a checkout in True Colors {storeName}, your receipts, GST
              invoice details, and live 4-stage timeline will appear here automatically.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onCloseModal();
                  onStartShopping();
                }}
                className="tactile-btn px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] border-2 border-[#111827] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                Browse {storeName}
              </button>
              <button
                type="button"
                onClick={() => onTrackOrder()}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#111827] bg-[#D9F238] hover:bg-[#E5D4FF] border-2 border-[#111827] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Track Order ID</span>
              </button>
            </div>
          </div>

          {/* Interactive Timeline Preview so customers see the 4-stage flow before ordering */}
          <div className="px-5 sm:px-7 py-5 bg-[#F7F5EE] border-t-2 border-[#111827] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#111827]">
                  How Your {storeName} Order Progresses
                </p>
                <p className="text-xs text-[#475569] mt-0.5">
                  Select any stage below to preview live fulfillment tracking.
                </p>
              </div>
              <div
                className="flex items-center gap-1 p-1 bg-white border border-[#CBD5E1] rounded-lg max-w-full overflow-x-auto no-scrollbar"
                role="group"
                aria-label="Preview order timeline stage"
              >
                {ORDER_TIMELINE_STEPS.map((st) => (
                  <button
                    key={st.status}
                    type="button"
                    onClick={() => setPreviewStep(st.step)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      previewStep === st.step
                        ? 'bg-[#111827] text-[#F7F5EE]'
                        : 'text-[#475569] hover:text-[#111827]'
                    }`}
                  >
                    {st.status}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 sm:p-5">
              <OrderStatusTimeline
                statusStep={previewStep}
                storeKey={storeKey}
                placedAt="Today, 10:30 AM"
                estimatedDelivery="In 2–3 business days"
                onSelectStep={setPreviewStep}
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Search & Filter Controls */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 text-[#667085] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder={`Search ${storeName} orders by ID, item, or status...`}
                  aria-label="Search past orders"
                  className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-[#E2E6EC] rounded-lg text-[#101828] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#EEF0F3] rounded-lg w-fit">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'upi', label: 'Direct UPI' },
                    { id: 'cod', label: 'COD' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPaymentFilter(opt.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      paymentFilter === opt.id
                        ? 'bg-white text-[#101828] shadow-xs'
                        : 'text-[#475467] hover:text-[#101828]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Status Stage Filter */}
            <div
              className="flex items-center gap-1 p-1 bg-[#EEF0F3] rounded-lg max-w-full overflow-x-auto no-scrollbar sm:flex-wrap sm:w-fit"
              role="group"
              aria-label="Filter orders by status"
            >
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#475467] hover:text-[#101828]'
                }`}
              >
                All Statuses{' '}
                <span className="font-mono tabular-nums opacity-75">
                  ({orders.length})
                </span>
              </button>
              {ORDER_TIMELINE_STEPS.map((st) => (
                <button
                  key={st.status}
                  type="button"
                  onClick={() => setStatusFilter(st.status)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === st.status
                      ? 'bg-white text-[#101828] shadow-xs'
                      : 'text-[#475467] hover:text-[#101828]'
                  }`}
                >
                  {st.status}{' '}
                  <span className="font-mono tabular-nums opacity-75">
                    ({stageCounts[st.status]})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="border border-[#E2E6EC] rounded-xl p-8 text-center bg-white">
              <p className="text-sm font-medium text-[#101828]">
                No orders match your current search or status filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOrderSearch('');
                  setPaymentFilter('all');
                  setStatusFilter('all');
                }}
                className="mt-3 text-xs font-semibold text-[#1D4ED8] hover:underline cursor-pointer"
              >
                Reset search &amp; filters
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const isExpanded = expandedOrderId === order.orderId;
                const itemCount = order.items.reduce(
                  (sum, it) => sum + it.quantity,
                  0
                );
                const canonicalStatus = statusStepToTimelineStatus(order.statusStep);

                return (
                  <article
                    key={order.orderId}
                    className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] overflow-hidden"
                  >
                    {/* Order Card Header */}
                    <div className="px-5 py-4 bg-[#F7F5EE] border-b-2 border-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                          <span className="font-mono font-bold text-[#111827]">
                            #{order.orderId}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Placed {order.placedAt}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {order.paymentMethod === 'cod' ? (
                              'Cash on Delivery'
                            ) : order.paymentStatus === 'verified' ? (
                              <strong className="text-[#0F766E]">
                                UPI Verified{order.upiUtr ? ` · UTR ${order.upiUtr}` : ''}
                              </strong>
                            ) : order.paymentStatus === 'rejected' ? (
                              <strong className="text-[#B91C1C]">
                                UPI Verification Failed — Please Contact Shop
                              </strong>
                            ) : (
                              <strong className="text-[#B45309]">
                                UPI Pending Verification
                                {order.upiUtr ? ` · UTR ${order.upiUtr}` : ''}
                              </strong>
                            )}
                          </span>
                        </div>
                        <p
                          className={`text-sm font-bold ${
                            order.cancelled ? 'text-[#B91C1C]' : 'text-[#172554]'
                          }`}
                        >
                          {order.cancelled ? 'Cancelled' : canonicalStatus}{' '}
                          <span className="font-normal text-[#475569]">
                            — {order.statusLabel}
                          </span>
                        </p>
                        {!order.cancelled && order.deliveryPromiseNote && (
                          <p className="text-xs font-semibold text-[#0F766E]">
                            Delivery update: {order.deliveryPromiseNote}
                          </p>
                        )}
                      </div>

                      <div className="flex sm:flex-col items-baseline sm:items-end justify-between gap-1 shrink-0">
                        {order.shopkeeperDiscountPercent && order.shopkeeperDiscountPercent > 0 && order.originalTotal ? (
                          <div className="flex items-baseline gap-2 flex-wrap sm:justify-end">
                            <span className="font-mono text-xs text-[#64748B] line-through tabular-nums">
                              {formatINR(order.originalTotal)}
                            </span>
                            <span className="font-mono text-base font-extrabold text-[#0F766E] tabular-nums">
                              {formatINR(order.total)}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#059669] text-[10px] font-mono font-extrabold">
                              {order.shopkeeperDiscountPercent}% OFF
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-base font-bold text-[#111827] tabular-nums">
                            {formatINR(order.total)}
                          </span>
                        )}
                        <span className="text-xs text-[#475569] tabular-nums">
                          {itemCount} {itemCount === 1 ? 'item' : 'items'} ·{' '}
                          {order.cancelled ? 'Cancelled' : `Est. ${order.estimatedDelivery}`}
                        </span>
                      </div>
                    </div>

                    {order.shopkeeperDiscountPercent && order.shopkeeperDiscountPercent > 0 && (
                      <div className="px-5 py-2.5 bg-[#ECFDF5] border-b border-[#10B981]/40 flex flex-wrap items-center justify-between gap-2 text-xs text-[#065F46]">
                        <p className="font-extrabold">
                          Shopkeeper Special Discount Applied: {order.shopkeeperDiscountPercent}% OFF (You saved{' '}
                          {formatINR(
                            order.shopkeeperDiscountAmount ??
                              Math.max(0, (order.originalTotal ?? order.total) - order.total)
                          )}
                          )
                        </p>
                        {order.shopkeeperDiscountNote && (
                          <span className="font-medium italic">
                            &ldquo;{order.shopkeeperDiscountNote}&rdquo;
                          </span>
                        )}
                      </div>
                    )}

                    {/* Visual Order Progression Timeline or Cancellation Notice */}
                    <div className="px-5 py-5 bg-white border-b border-[#E2E8F0]">
                      {order.cancelled ? (
                        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#DC2626]/35 text-xs text-[#991B1B]">
                          <p className="font-extrabold">
                            This order was cancelled{order.cancelledAt ? ` on ${order.cancelledAt}` : ''}.
                          </p>
                          {order.cancellationReason && (
                            <p className="mt-1 font-medium">Reason: {order.cancellationReason}</p>
                          )}
                        </div>
                      ) : (
                        <OrderStatusTimeline
                          statusStep={order.statusStep}
                          storeKey={order.storeKey ?? storeKey}
                          placedAt={order.placedAt}
                          estimatedDelivery={order.estimatedDelivery}
                        />
                      )}
                    </div>

                    {/* Items & Actions */}
                    <div className="px-5 py-4">
                      <div className="divide-y divide-[#E2E8F0]">
                        {(isExpanded ? order.items : order.items.slice(0, 2)).map(
                          (item, idx) => (
                            <div
                              key={idx}
                              className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 text-sm"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-[#111827]">
                                  <span className="font-mono text-xs text-[#475569] mr-1.5 tabular-nums">
                                    {item.quantity}×
                                  </span>
                                  {item.name}
                                </p>
                                <p className="text-xs text-[#475569] mt-0.5">
                                  {item.variant}
                                </p>
                                {item.customSummary && (
                                  <p className="text-xs text-[#1E40AF] mt-1 leading-relaxed">
                                    {item.customSummary}
                                  </p>
                                )}
                              </div>
                              <span className="font-mono text-sm font-semibold text-[#111827] tabular-nums shrink-0">
                                {formatINR(item.unitPrice * item.quantity)}
                              </span>
                            </div>
                          )
                        )}
                      </div>

                      {order.giftNote && (
                        <div className="mt-3 p-3 bg-[#FDF2F8] border border-[#F5C6D6] rounded-xl flex items-start gap-2 text-xs text-[#111827]">
                          <Gift
                            className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-bold">Gift Note: </span>
                            <span className="italic">
                              &ldquo;{order.giftNote}&rdquo;
                            </span>
                          </div>
                        </div>
                      )}

                      {isExpanded && (
                        <div className="mt-4 pt-4 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#475569]">
                          <div>
                            <p className="font-bold text-[#111827] mb-1">
                              Shipped To
                            </p>
                            <p>{order.customer.fullName}</p>
                            <p>
                              {order.customer.address}, {order.customer.city} —{' '}
                              {order.customer.pinCode}
                            </p>
                            <p>{order.customer.phone}</p>
                          </div>
                          <div className="sm:text-right space-y-1">
                            <p>
                              Subtotal:{' '}
                              <span className="font-mono text-[#111827] tabular-nums">
                                {formatINR(order.subtotal)}
                              </span>
                            </p>
                            {order.discount > 0 && (
                              <p className="text-[#0F766E] font-medium">
                                Promo Discount:{' '}
                                <span className="font-mono tabular-nums">
                                  -{formatINR(order.discount)}
                                </span>
                              </p>
                            )}
                            {order.shopkeeperDiscountPercent && order.shopkeeperDiscountPercent > 0 && (
                              <p className="text-[#065F46] font-bold">
                                Shopkeeper Discount ({order.shopkeeperDiscountPercent}% OFF):{' '}
                                <span className="font-mono tabular-nums">
                                  -{formatINR(
                                    order.shopkeeperDiscountAmount ??
                                      Math.max(0, (order.originalTotal ?? order.total) - order.total)
                                  )}
                                </span>
                              </p>
                            )}
                            {order.gstBreakdown && (
                              <p>
                                GST ({order.gstBreakdown.gstRate}%):{' '}
                                <span className="font-mono text-[#111827] tabular-nums">
                                  {formatINR(order.gstBreakdown.gstAmount)}
                                </span>
                              </p>
                            )}
                            <p>
                              Shipping:{' '}
                              <span className="font-mono text-[#111827] tabular-nums">
                                {order.shipping === 0
                                  ? 'Free'
                                  : formatINR(order.shipping)}
                              </span>
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="mt-4 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedOrderId(isExpanded ? null : order.orderId)
                          }
                          className="text-xs font-semibold text-[#475569] hover:text-[#111827] transition-colors cursor-pointer"
                        >
                          {isExpanded ? 'Hide Receipt Details' : 'View Receipt Details'}
                        </button>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => onReorderItems(order)}
                            className="tactile-btn-lime inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#111827] bg-[#D9F238] hover:bg-[#E5D4FF] border-2 border-[#111827] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Buy Again</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onTrackOrder(order.orderId)}
                            className="tactile-btn inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] border-2 border-[#111827] rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Full Timeline</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
