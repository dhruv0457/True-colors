'use client';

import { Check, ClipboardCheck, Package, ShieldCheck, Truck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { Department } from '@/lib/catalog';

export type OrderTimelineStatus = 'Placed' | 'Confirm Processing' | 'Confirmed' | 'Delivered';

export interface OrderTimelineStepDef {
  step: 1 | 2 | 3 | 4;
  status: OrderTimelineStatus;
  descriptions: Record<Department, string>;
}

export const ORDER_TIMELINE_STEPS: OrderTimelineStepDef[] = [
  {
    step: 1,
    status: 'Placed',
    descriptions: {
      stationery: 'Order received — awaiting shopkeeper review',
      printing: 'Order received — artwork awaiting review',
      gifts: 'Order received — hamper awaiting review',
    },
  },
  {
    step: 2,
    status: 'Confirm Processing',
    descriptions: {
      stationery: 'Checking stock, payment & final details',
      printing: 'Reviewing print proof & payment details',
      gifts: 'Confirming gift note, stock & payment',
    },
  },
  {
    step: 3,
    status: 'Confirmed',
    descriptions: {
      stationery: 'Confirmed by shopkeeper for delivery',
      printing: 'Approved & scheduled for delivery',
      gifts: 'Confirmed & packed for delivery',
    },
  },
  {
    step: 4,
    status: 'Delivered',
    descriptions: {
      stationery: 'Order delivered to customer',
      printing: 'Custom print order delivered',
      gifts: 'Gift order delivered to recipient',
    },
  },
];

export function statusStepToTimelineStatus(step: 1 | 2 | 3 | 4): OrderTimelineStatus {
  const found = ORDER_TIMELINE_STEPS.find((s) => s.step === step);
  return found ? found.status : 'Placed';
}

export function timelineStatusToStep(status: OrderTimelineStatus): 1 | 2 | 3 | 4 {
  const found = ORDER_TIMELINE_STEPS.find((s) => s.status === status);
  return found ? found.step : 1;
}

interface StoreAccentStyles {
  completedNode: string;
  activeNode: string;
  activeRing: string;
  progressFill: string;
  activeTitleText: string;
  activeMetaText: string;
}

const STORE_ACCENTS: Record<Department, StoreAccentStyles> = {
  stationery: {
    completedNode: 'bg-[#172554] border-[#111827] text-[#F7F5EE]',
    activeNode: 'bg-[#172554] border-[#111827] text-[#D9F238]',
    activeRing: 'ring-4 ring-[#172554]/18',
    progressFill: 'bg-[#172554]',
    activeTitleText: 'text-[#172554]',
    activeMetaText: 'text-[#1E40AF]',
  },
  printing: {
    completedNode: 'bg-[#0F766E] border-[#111827] text-[#F7F5EE]',
    activeNode: 'bg-[#0F766E] border-[#111827] text-[#D9F238]',
    activeRing: 'ring-4 ring-[#0F766E]/20',
    progressFill: 'bg-[#0F766E]',
    activeTitleText: 'text-[#0F766E]',
    activeMetaText: 'text-[#0F766E]',
  },
  gifts: {
    completedNode: 'bg-[#701A75] border-[#111827] text-[#F7F5EE]',
    activeNode: 'bg-[#701A75] border-[#111827] text-[#D9F238]',
    activeRing: 'ring-4 ring-[#701A75]/18',
    progressFill: 'bg-[#701A75]',
    activeTitleText: 'text-[#701A75]',
    activeMetaText: 'text-[#701A75]',
  },
};

function TimelineStepIcon({
  status,
  completed,
  className,
}: {
  status: OrderTimelineStatus;
  completed: boolean;
  className?: string;
}) {
  if (completed) {
    return <Check className={className} strokeWidth={2.5} aria-hidden="true" />;
  }
  switch (status) {
    case 'Placed':
      return <ClipboardCheck className={className} aria-hidden="true" />;
    case 'Confirm Processing':
      return <Package className={className} aria-hidden="true" />;
    case 'Confirmed':
      return <ShieldCheck className={className} aria-hidden="true" />;
    case 'Delivered':
      return <Truck className={className} aria-hidden="true" />;
  }
}

export interface OrderStatusTimelineProps {
  /** Numeric step from OrderRecord (1=Placed, 2=Confirm Processing, 3=Confirmed, 4=Delivered) */
  statusStep: 1 | 2 | 3 | 4;
  /** Optional explicit status override */
  currentStatus?: OrderTimelineStatus;
  storeKey?: Department;
  placedAt?: string;
  estimatedDelivery?: string;
  /** Optional interactive handler (used in preview mode to inspect stages) */
  onSelectStep?: (step: 1 | 2 | 3 | 4) => void;
}

export default function OrderStatusTimeline({
  statusStep,
  currentStatus,
  storeKey = 'stationery',
  placedAt,
  estimatedDelivery,
  onSelectStep,
}: OrderStatusTimelineProps) {
  const prefersReducedMotion = useReducedMotion();
  const activeStep: 1 | 2 | 3 | 4 = currentStatus
    ? timelineStatusToStep(currentStatus)
    : statusStep;
  const activeStatus = statusStepToTimelineStatus(activeStep);
  const accent = STORE_ACCENTS[storeKey];

  // Progress ratio between 4 evenly spaced nodes (0, 1/3, 2/3, 1)
  const progressRatio = (activeStep - 1) / (ORDER_TIMELINE_STEPS.length - 1);

  return (
    <div className="space-y-4">
      {/* Top Unboxed Metadata Row */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <div className="flex flex-wrap items-center gap-1.5 text-[#475569]">
          <span className="font-semibold text-[#111827]">Order Progress</span>
          <span aria-hidden="true">·</span>
          <span className={`font-bold ${accent.activeTitleText}`}>
            {activeStatus}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[#475569]">
            Step {activeStep} of 4
          </span>
        </div>

        {estimatedDelivery && (
          <span className="text-xs text-[#475569] tabular-nums">
            {activeStep === 4 ? 'Completed ·' : 'Est. delivery'}{' '}
            <strong className="font-semibold text-[#111827]">
              {activeStep === 4 ? 'Delivered' : estimatedDelivery}
            </strong>
          </span>
        )}
      </div>

      {/* Desktop Horizontal Visual Timeline (sm+) */}
      <div className="hidden sm:block pt-1">
        <div className="relative">
          {/* Background Rail spanning between center of first & last column (12.5% to 87.5%) */}
          <div
            className="absolute top-5 left-[12.5%] right-[12.5%] h-1 bg-[#E2E8F0] rounded-full overflow-hidden"
            aria-hidden="true"
          >
            <motion.div
              className={`h-full w-full origin-left rounded-full ${accent.progressFill}`}
              initial={prefersReducedMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: progressRatio }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }
              }
            />
          </div>

          {/* 4 Status Nodes */}
          <ol
            aria-label="Order status timeline"
            className="relative grid grid-cols-4 gap-3"
          >
            {ORDER_TIMELINE_STEPS.map((item) => {
              const isCompleted = activeStep > item.step;
              const isCurrent = activeStep === item.step;
              const isUpcoming = activeStep < item.step;

              const detailText =
                item.step === 1 && placedAt
                  ? placedAt
                  : item.step === 4 && activeStep === 4
                    ? 'Order received by customer'
                    : item.descriptions[storeKey];

              const nodeClasses = isCompleted
                ? accent.completedNode
                : isCurrent
                  ? `${accent.activeNode} ${accent.activeRing}`
                  : 'bg-white border-[#CBD5E1] text-[#94A3B8]';

              const nodeInner = (
                <span
                  className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-colors ${nodeClasses}`}
                >
                  <TimelineStepIcon
                    status={item.status}
                    completed={isCompleted}
                    className="w-4 h-4"
                  />
                </span>
              );

              return (
                <li
                  key={item.status}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="flex flex-col items-center text-center min-w-0"
                >
                  {onSelectStep ? (
                    <button
                      type="button"
                      onClick={() => onSelectStep(item.step)}
                      aria-label={`Preview ${item.status} stage`}
                      className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111827] cursor-pointer"
                    >
                      {nodeInner}
                    </button>
                  ) : (
                    nodeInner
                  )}

                  <div className="mt-2.5 space-y-0.5 px-1 min-w-0 w-full">
                    <p
                      className={`text-xs leading-snug ${
                        isCurrent
                          ? `font-extrabold ${accent.activeTitleText}`
                          : isCompleted
                            ? 'font-bold text-[#111827]'
                            : 'font-medium text-[#94A3B8]'
                      }`}
                    >
                      {item.status}
                    </p>
                    <p
                      className={`text-[11px] leading-snug line-clamp-2 ${
                        isUpcoming ? 'text-[#94A3B8]' : 'text-[#475569]'
                      }`}
                    >
                      {detailText}
                    </p>
                    <p className="text-[10px] font-mono tabular-nums text-[#64748B] pt-0.5">
                      {isCompleted ? 'Done' : isCurrent ? 'Current' : `0${item.step}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Mobile Vertical Visual Timeline (< sm) */}
      <ol
        aria-label="Order status timeline"
        className="sm:hidden relative space-y-0"
      >
        {ORDER_TIMELINE_STEPS.map((item, idx) => {
          const isCompleted = activeStep > item.step;
          const isCurrent = activeStep === item.step;
          const isUpcoming = activeStep < item.step;
          const isLast = idx === ORDER_TIMELINE_STEPS.length - 1;
          const segmentFilled = activeStep > item.step;

          const detailText =
            item.step === 1 && placedAt
              ? placedAt
              : item.step === 4 && activeStep === 4
                ? 'Order received by customer'
                : item.descriptions[storeKey];

          const nodeClasses = isCompleted
            ? accent.completedNode
            : isCurrent
              ? `${accent.activeNode} ${accent.activeRing}`
              : 'bg-white border-[#CBD5E1] text-[#94A3B8]';

          return (
            <li
              key={item.status}
              aria-current={isCurrent ? 'step' : undefined}
              className="relative flex items-start gap-3.5 pb-4 last:pb-0"
            >
              {/* Vertical Connector Rail */}
              {!isLast && (
                <div
                  className="absolute left-[17px] top-9 bottom-0 w-0.5 bg-[#E2E8F0] overflow-hidden"
                  aria-hidden="true"
                >
                  <motion.div
                    className={`w-full h-full origin-top ${accent.progressFill}`}
                    initial={prefersReducedMotion ? false : { scaleY: 0 }}
                    animate={{ scaleY: segmentFilled ? 1 : 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: 0.35, ease: [0.16, 1, 0.3, 1] }
                    }
                  />
                </div>
              )}

              {/* Step Node */}
              {onSelectStep ? (
                <button
                  type="button"
                  onClick={() => onSelectStep(item.step)}
                  aria-label={`Preview ${item.status} stage`}
                  className={`relative z-10 w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${nodeClasses}`}
                >
                  <TimelineStepIcon
                    status={item.status}
                    completed={isCompleted}
                    className="w-4 h-4"
                  />
                </button>
              ) : (
                <span
                  className={`relative z-10 w-9 h-9 rounded-full border-2 flex items-center justify-center shrink-0 ${nodeClasses}`}
                >
                  <TimelineStepIcon
                    status={item.status}
                    completed={isCompleted}
                    className="w-4 h-4"
                  />
                </span>
              )}

              {/* Step Copy */}
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className={`text-sm ${
                      isCurrent
                        ? `font-extrabold ${accent.activeTitleText}`
                        : isCompleted
                          ? 'font-bold text-[#111827]'
                          : 'font-medium text-[#94A3B8]'
                    }`}
                  >
                    {item.status}
                  </p>
                  <span className="text-[11px] font-mono tabular-nums text-[#64748B] shrink-0">
                    {isCompleted ? 'Done' : isCurrent ? 'Current' : `0${item.step}`}
                  </span>
                </div>
                <p
                  className={`text-xs mt-0.5 leading-snug ${
                    isUpcoming ? 'text-[#94A3B8]' : 'text-[#475569]'
                  }`}
                >
                  {detailText}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
