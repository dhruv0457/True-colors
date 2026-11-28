'use client';

import { useState, useRef, useEffect } from 'react';
import { Bell, ArrowRight, ArrowUpRight, CheckCheck, Package } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { STORE_THEMES, type Department, type OrderRecord } from '@/lib/catalog';
import type { OrderNotification } from './OrderAlertToast';
import { statusStepToTimelineStatus } from './OrderStatusTimeline';

export interface OrderNotificationBellProps {
  notifications: OrderNotification[];
  orders?: OrderRecord[];
  /** Optional store label context when rendered inside an isolated department store */
  storeName?: string;
  onSelectNotification: (orderId: string, notificationId: string) => void;
  onMarkAllRead: () => void;
  onOpenTracker: () => void;
  onOpenOrders?: () => void;
}

export default function OrderNotificationBell({
  notifications,
  orders = [],
  storeName,
  onSelectNotification,
  onMarkAllRead,
  onOpenTracker,
  onOpenOrders,
}: OrderNotificationBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const resolveStoreMeta = (note: OrderNotification): { label: string; color: string } | null => {
    let dept: Department | undefined = note.storeKey;
    if (!dept) {
      const matched = orders.find((o) => o.orderId === note.orderId);
      dept = matched?.storeKey;
    }
    if (!dept) return null;
    const theme = STORE_THEMES[dept];
    return { label: theme.shortName, color: theme.accentHex };
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Order notifications, ${unreadCount} unread`
            : 'Order notifications'
        }
        title={
          unreadCount > 0
            ? `${unreadCount} unread order status ${unreadCount === 1 ? 'update' : 'updates'}`
            : 'Order status notifications'
        }
        className={`relative w-10 h-10 rounded-full border-2 border-[#111827] flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
          open
            ? 'bg-[#172554] text-[#D9F238]'
            : unreadCount > 0
              ? 'bg-[#D9F238] text-[#111827] hover:bg-[#E5D4FF]'
              : 'bg-white text-[#111827] hover:bg-[#D9F238]'
        }`}
      >
        <Bell className="w-4 h-4 stroke-[2.2]" aria-hidden="true" />

        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={prefersReducedMotion ? false : { scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? undefined : { scale: 0.7, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] border border-[#111827] text-white text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center leading-none"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-label="Order status notifications"
            className="absolute right-0 top-[calc(100%+10px)] z-50 w-[310px] sm:w-[360px] bg-white border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs min-w-0">
                <span className="font-extrabold text-[#111827] truncate">
                  {storeName ? `${storeName} Updates` : 'Order Updates'}
                </span>
                <span className="text-[#64748B]" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-[#475569] shrink-0">
                  {unreadCount} unread
                </span>
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E40AF] hover:text-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all read</span>
                </button>
              )}
            </div>

            {/* Notification List */}
            <div className="max-h-[340px] overflow-y-auto divide-y divide-[#E2E8F0]">
              {notifications.length === 0 ? (
                <div className="px-5 py-8 text-center">
                  <Package
                    className="w-7 h-7 text-[#64748B] stroke-[1.6] mx-auto mb-2"
                    aria-hidden="true"
                  />
                  <p className="text-sm font-bold text-[#111827]">
                    No order status updates yet
                  </p>
                  <p className="mt-1 text-xs text-[#475569] leading-relaxed">
                    You will see a badge here whenever an order progresses from Placed to
                    Processing, Confirmed, or Shipped.
                  </p>
                </div>
              ) : (
                notifications.slice(0, 10).map((note) => {
                  const nextStatus = statusStepToTimelineStatus(note.statusStep);
                  const prevStatus =
                    note.previousStatusStep && note.previousStatusStep !== note.statusStep
                      ? statusStepToTimelineStatus(note.previousStatusStep)
                      : null;
                  const storeMeta = resolveStoreMeta(note);

                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectNotification(note.orderId, note.id);
                      }}
                      className={`w-full px-4 py-3 text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                        note.read
                          ? 'bg-white hover:bg-[#F7F5EE]'
                          : 'bg-[#FAF9F0] hover:bg-[#F3F0DF]'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        {/* Clean unboxed metadata row */}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#475569]">
                          <span className="font-mono font-bold text-[#111827]">
                            #{note.orderId}
                          </span>
                          {storeMeta && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                className="font-bold"
                                style={{ color: storeMeta.color }}
                              >
                                {storeMeta.label}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{note.updatedAt}</span>
                          {!note.read && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-extrabold text-[#B91C1C]">New</span>
                            </>
                          )}
                        </div>

                        {/* Status Transition Headline */}
                        <p className="text-xs font-extrabold text-[#111827] flex flex-wrap items-center gap-1 leading-snug">
                          {prevStatus ? (
                            <>
                              <span className="text-[#475569] font-semibold">
                                {prevStatus}
                              </span>
                              <ArrowRight
                                className="w-3 h-3 text-[#0F766E] shrink-0"
                                aria-hidden="true"
                              />
                              <span className="text-[#0F766E]">{nextStatus}</span>
                            </>
                          ) : (
                            <>
                              <span>Status:</span>
                              <span className="text-[#0F766E]">{nextStatus}</span>
                            </>
                          )}
                        </p>

                        <p className="text-[11px] text-[#475569] truncate">
                          {note.statusLabel}
                        </p>
                      </div>

                      <ArrowUpRight
                        className="w-4 h-4 text-[#475569] shrink-0 mt-1"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-4 py-2.5 bg-[#F7F5EE] border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenTracker();
                }}
                className="font-bold text-[#172554] hover:text-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Track by Order ID
              </button>

              {onOpenOrders && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenOrders();
                  }}
                  className="font-bold text-[#1E40AF] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View {storeName ? `${storeName} ` : ''}Orders
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
