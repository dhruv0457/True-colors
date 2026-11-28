'use client';

import { X, Truck, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Department } from '@/lib/catalog';

export interface OrderNotification {
  id: string;
  orderId: string;
  customerName: string;
  previousStatusStep?: 1 | 2 | 3 | 4;
  statusStep: 1 | 2 | 3 | 4;
  statusLabel: string;
  storeKey?: Department;
  updatedAt: string;
  read: boolean;
}

interface OrderAlertToastProps {
  alert: OrderNotification | null;
  onDismiss: () => void;
  onTrackOrder: (orderId: string, notificationId: string) => void;
}

export default function OrderAlertToast({
  alert,
  onDismiss,
  onTrackOrder,
}: OrderAlertToastProps) {
  return (
    <AnimatePresence>
      {alert && (
        <motion.div
          key={alert.id}
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-5 z-50 sm:w-[390px] bg-[#F7F5EE] border-2 border-[#111827] rounded-2xl shadow-[6px_6px_0px_#111827] p-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#D9F238] border-2 border-[#111827] text-[#111827] flex items-center justify-center shrink-0 mt-0.5">
              <Truck className="w-4 h-4 stroke-[2.25]" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#4B5563] truncate">
                  Order Update ·{' '}
                  <span className="font-mono text-[#111827]">
                    #{alert.orderId}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={onDismiss}
                  aria-label="Dismiss order alert"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[#4B5563] hover:text-[#111827] hover:bg-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <p className="mt-1 font-display text-sm font-extrabold text-[#111827] leading-snug">
                {alert.statusLabel}
              </p>

              <div className="mt-2.5 flex items-center justify-between gap-3">
                <span className="text-xs text-[#4B5563] font-mono tabular-nums">
                  Stage {alert.statusStep}/4 · {alert.updatedAt}
                </span>
                <button
                  type="button"
                  onClick={() => onTrackOrder(alert.orderId, alert.id)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1E40AF] hover:text-[#0F766E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Track Order</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
