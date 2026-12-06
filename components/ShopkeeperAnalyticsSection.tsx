'use client';

import { useState } from 'react';
import {
  BarChart3,
  CreditCard,
  IndianRupee,
  Package,
  PieChart,
  ReceiptText,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatINR, STORE_THEMES, type OrderRecord } from '@/lib/catalog';
import {
  getOrderDashboardState,
  type ShopkeeperAnalytics,
} from '@/lib/shopkeeper-commerce';

interface DonutSegment {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  sublabel?: string;
  color: string;
}

function InteractiveDonutChart({
  title,
  subtitle,
  segments,
  centerLabel,
  centerValue,
  emptyMessage,
}: {
  title: string;
  subtitle: string;
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  emptyMessage: string;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);

  const radius = 64;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const activeSegment = segments.find((s) => s.id === hoveredId) ?? null;

  let cumulativeFraction = 0;
  const renderedSlices =
    total > 0
      ? segments
          .filter((s) => s.value > 0)
          .map((seg) => {
            const fraction = seg.value / total;
            const dashLength = Math.max(2, fraction * circumference);
            const dashOffset = -cumulativeFraction * circumference;
            cumulativeFraction += fraction;
            return {
              ...seg,
              fraction,
              percent: Math.round(fraction * 1000) / 10,
              dashLength,
              dashOffset,
            };
          })
      : [];

  return (
    <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] flex flex-col justify-between gap-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-extrabold text-[#111827]">{title}</h3>
          <PieChart className="w-4 h-4 text-[#172554] shrink-0" />
        </div>
        <p className="text-xs text-[#4B5563] mt-0.5">{subtitle}</p>
      </div>

      {total <= 0 ? (
        <div className="py-8 px-4 rounded-xl bg-[#FAF9F5] border border-dashed border-[#CBD5E1] text-center space-y-2">
          <svg
            viewBox="0 0 180 180"
            className="w-32 h-32 mx-auto"
            role="img"
            aria-label={`${title}: no data yet`}
          >
            <circle
              cx="90"
              cy="90"
              r={radius}
              fill="none"
              stroke="#E2E8F0"
              strokeWidth={strokeWidth}
            />
            <text
              x="90"
              y="86"
              textAnchor="middle"
              className="fill-[#64748B] text-[10px] font-mono font-bold uppercase"
            >
              {centerLabel}
            </text>
            <text
              x="90"
              y="105"
              textAnchor="middle"
              className="fill-[#111827] text-sm font-mono font-extrabold"
            >
              {centerValue}
            </text>
          </svg>
          <p className="text-xs text-[#4B5563] max-w-xs mx-auto">{emptyMessage}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
          <div className="sm:col-span-5 flex items-center justify-center">
            <svg
              viewBox="0 0 180 180"
              className="w-44 h-44 overflow-visible"
              role="img"
              aria-label={`${title} donut chart`}
            >
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke="#F1F5F9"
                strokeWidth={strokeWidth}
              />
              <g transform="rotate(-90 90 90)">
                {renderedSlices.map((slice) => {
                  const isHovered = hoveredId === slice.id;
                  return (
                    <circle
                      key={slice.id}
                      cx="90"
                      cy="90"
                      r={radius}
                      fill="none"
                      stroke={slice.color}
                      strokeWidth={isHovered ? strokeWidth + 5 : strokeWidth}
                      strokeDasharray={`${slice.dashLength} ${circumference}`}
                      strokeDashoffset={slice.dashOffset}
                      className="transition-all duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredId(slice.id)}
                      onMouseLeave={() => setHoveredId(null)}
                    >
                      <title>
                        {slice.label}: {slice.displayValue} ({slice.percent}%)
                      </title>
                    </circle>
                  );
                })}
              </g>
              <text
                x="90"
                y="82"
                textAnchor="middle"
                className="fill-[#64748B] text-[9px] font-mono font-bold uppercase"
              >
                {activeSegment ? activeSegment.label.slice(0, 16) : centerLabel}
              </text>
              <text
                x="90"
                y="102"
                textAnchor="middle"
                className="fill-[#111827] text-[15px] font-mono font-extrabold"
              >
                {activeSegment ? activeSegment.displayValue : centerValue}
              </text>
              {activeSegment && total > 0 && (
                <text
                  x="90"
                  y="118"
                  textAnchor="middle"
                  className="fill-[#0F766E] text-[10px] font-mono font-bold"
                >
                  {Math.round((activeSegment.value / total) * 1000) / 10}%
                </text>
              )}
            </svg>
          </div>

          <div className="sm:col-span-7 space-y-2">
            {segments.map((seg) => {
              const pct = total > 0 ? Math.round((seg.value / total) * 1000) / 10 : 0;
              const isHovered = hoveredId === seg.id;
              return (
                <div
                  key={seg.id}
                  onMouseEnter={() => setHoveredId(seg.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                    isHovered
                      ? 'bg-[#F7F5EE] border-[#111827]'
                      : 'bg-[#FAF9F5] border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-sm border border-[#111827] shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#111827] truncate">{seg.label}</p>
                      {seg.sublabel && (
                        <p className="text-[10px] text-[#6B7280] truncate">{seg.sublabel}</p>
                      )}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono font-extrabold text-[#111827] tabular-nums">
                      {seg.displayValue}
                    </p>
                    <p className="text-[10px] font-mono font-bold text-[#4B5563] tabular-nums">
                      {pct}%
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

interface ShopkeeperAnalyticsSectionProps {
  analytics: ShopkeeperAnalytics;
  orders: OrderRecord[];
  onGoToProducts: () => void;
}

export default function ShopkeeperAnalyticsSection({
  analytics,
  orders,
  onGoToProducts,
}: ShopkeeperAnalyticsSectionProps) {
  const statusCounts = {
    pending: 0,
    processing: 0,
    confirmed: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const ord of orders) {
    statusCounts[getOrderDashboardState(ord)] += 1;
  }

  const storeSegments: DonutSegment[] = analytics.storeBreakdown.map((s) => ({
    id: s.storeKey,
    label: s.label,
    value: s.revenue,
    displayValue: formatINR(s.revenue),
    sublabel: `${s.ordersCount} ${s.ordersCount === 1 ? 'order' : 'orders'} · Profit ${formatINR(s.netProfit)}`,
    color: s.colorHex,
  }));

  const statusSegments: DonutSegment[] = [
    {
      id: 'pending',
      label: 'Pending',
      value: statusCounts.pending,
      displayValue: `${statusCounts.pending}`,
      sublabel: 'Awaiting review',
      color: '#D97706',
    },
    {
      id: 'processing',
      label: 'Confirm Processing',
      value: statusCounts.processing,
      displayValue: `${statusCounts.processing}`,
      sublabel: 'Verifying with customer',
      color: '#2563EB',
    },
    {
      id: 'confirmed',
      label: 'Confirmed',
      value: statusCounts.confirmed,
      displayValue: `${statusCounts.confirmed}`,
      sublabel: 'Approved for delivery',
      color: '#059669',
    },
    {
      id: 'delivered',
      label: 'Delivered',
      value: statusCounts.delivered,
      displayValue: `${statusCounts.delivered}`,
      sublabel: 'Received by customer',
      color: '#4F46E5',
    },
    {
      id: 'cancelled',
      label: 'Cancelled',
      value: statusCounts.cancelled,
      displayValue: `${statusCounts.cancelled}`,
      sublabel: 'Excluded from profit',
      color: '#DC2626',
    },
  ];

  const totalPaymentRevenue = analytics.paymentBreakdown.reduce((sum, p) => sum + p.revenue, 0);
  const maxTopRevenue = Math.max(1, ...analytics.topProducts.map((p) => p.revenue));

  const profitMarginPct =
    analytics.grossRevenue > 0
      ? Math.round((analytics.netProfit / analytics.grossRevenue) * 1000) / 10
      : 0;

  return (
    <section aria-label="Real-time business analytics" className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#111827]">
              Live Profit &amp; Store Analytics
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#D1FAE5] text-[#065F46] border border-[#059669] text-[11px] font-mono font-bold">
              100% Real Order Data
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#4B5563] mt-0.5">
            Every rupee below comes directly from actual non-cancelled customer orders — zero estimates or demo numbers.
          </p>
        </div>

        {!analytics.hasProductCosts && (
          <button
            type="button"
            onClick={onGoToProducts}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F7F5EE] hover:bg-[#D9F238] border-2 border-[#111827] text-xs font-extrabold text-[#111827] cursor-pointer shrink-0"
          >
            <Package className="w-3.5 h-3.5" />
            <span>Add Product Purchase Costs</span>
          </button>
        )}
      </div>

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#172554] text-[#F7F5EE] border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#D9F238]">
          <div className="flex items-center justify-between text-xs font-bold text-[#CBD5E1]">
            <span>Real Net Profit</span>
            <TrendingUp className="w-4 h-4 text-[#D9F238]" />
          </div>
          <p
            data-testid="analytics-net-profit"
            className="mt-2 font-display text-3xl font-extrabold text-[#D9F238] tabular-nums"
          >
            {formatINR(analytics.netProfit)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#CBD5E1] leading-snug">
            {analytics.activeOrdersCount === 0
              ? 'Starts at ₹0 until a real customer places an order.'
              : analytics.totalProductCost > 0
                ? `${profitMarginPct}% net margin after ${formatINR(analytics.totalProductCost)} product cost.`
                : 'Net realized sales (set optional Cost ₹ on products to subtract purchase cost).'}
          </p>
        </div>

        <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827]">
          <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
            <span>Realized Gross Sales</span>
            <IndianRupee className="w-4 h-4 text-[#0F766E]" />
          </div>
          <p
            data-testid="analytics-gross-sales"
            className="mt-2 font-display text-3xl font-extrabold text-[#0F766E] tabular-nums"
          >
            {formatINR(analytics.grossRevenue)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#4B5563] tabular-nums">
            {analytics.activeOrdersCount} active{' '}
            {analytics.activeOrdersCount === 1 ? 'order' : 'orders'} · {analytics.cancelledOrdersCount}{' '}
            cancelled excluded
          </p>
        </div>

        <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827]">
          <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
            <span>Discounts Given</span>
            <ReceiptText className="w-4 h-4 text-[#701A75]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#701A75] tabular-nums">
            {formatINR(analytics.totalDiscountsGiven)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#4B5563] tabular-nums">
            Pre-discount bill total: {formatINR(analytics.grossOriginalRevenue)}
          </p>
        </div>

        <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827]">
          <div className="flex items-center justify-between text-xs font-bold text-[#4B5563]">
            <span>Average Order Value</span>
            <Users className="w-4 h-4 text-[#1E40AF]" />
          </div>
          <p className="mt-2 font-display text-3xl font-extrabold text-[#111827] tabular-nums">
            {formatINR(analytics.averageOrderValue)}
          </p>
          <p className="mt-1.5 text-[11px] text-[#4B5563] tabular-nums">
            {analytics.uniqueCustomersCount} unique{' '}
            {analytics.uniqueCustomersCount === 1 ? 'customer' : 'customers'}
          </p>
        </div>
      </div>

      {/* Interactive Pie / Donut Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <InteractiveDonutChart
          title="Revenue Share by Store"
          subtitle="Realized non-cancelled sales across Stationery, Print Studio & Gifts"
          segments={storeSegments}
          centerLabel="Total Sales"
          centerValue={formatINR(analytics.grossRevenue)}
          emptyMessage="No sales recorded yet. When customers order from Stationery, Print Studio, or Gifts, the store revenue pie chart updates live."
        />

        <InteractiveDonutChart
          title="Order Fulfillment Breakdown"
          subtitle="Live distribution of all received customer orders by status"
          segments={statusSegments}
          centerLabel="Total Orders"
          centerValue={`${analytics.totalOrders}`}
          emptyMessage="No orders placed yet. Status breakdown appears automatically as orders arrive."
        />
      </div>

      {/* Bottom Row: Top Selling Products Bar Chart + Payment Method Split & Profit Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Top Selling Products */}
        <div className="lg:col-span-7 bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-extrabold text-[#111827]">
                Top Selling Products
              </h3>
              <p className="text-xs text-[#4B5563]">
                Ranked by real billed revenue from active customer orders
              </p>
            </div>
            <BarChart3 className="w-4 h-4 text-[#172554] shrink-0" />
          </div>

          {analytics.topProducts.length === 0 ? (
            <div className="py-10 px-4 rounded-xl bg-[#FAF9F5] border border-dashed border-[#CBD5E1] text-center text-xs text-[#4B5563]">
              No products sold yet. Real product sales rankings will populate as soon as orders come in.
            </div>
          ) : (
            <div className="space-y-3">
              {analytics.topProducts.map((item, index) => {
                const widthPct = Math.max(6, Math.round((item.revenue / maxTopRevenue) * 100));
                const theme = STORE_THEMES[item.department];
                return (
                  <div key={item.productId} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] font-extrabold text-[#6B7280] w-5 shrink-0">
                          #{index + 1}
                        </span>
                        <span className="font-bold text-[#111827] truncate">{item.name}</span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold text-white shrink-0"
                          style={{ backgroundColor: theme.accentHex }}
                        >
                          {theme.shortName}
                        </span>
                      </div>
                      <div className="font-mono text-xs font-extrabold text-[#111827] shrink-0 tabular-nums">
                        {formatINR(item.revenue)}{' '}
                        <span className="text-[10px] font-semibold text-[#6B7280]">
                          ({item.unitsSold} {item.unitsSold === 1 ? 'unit' : 'units'})
                        </span>
                      </div>
                    </div>
                    <div className="h-3 w-full rounded-full bg-[#F1F5F9] border border-[#111827]/20 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: theme.accentHex,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Payment Method Split + Profit Ledger */}
        <div className="lg:col-span-5 space-y-5">
          {/* Payment Split */}
          <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-[#111827]">
                Payment Method Split
              </h3>
              <CreditCard className="w-4 h-4 text-[#0F766E]" />
            </div>

            {totalPaymentRevenue <= 0 ? (
              <p className="text-xs text-[#4B5563] py-3 text-center bg-[#FAF9F5] rounded-xl border border-dashed border-[#CBD5E1]">
                UPI vs Cash on Delivery split updates automatically with your first order.
              </p>
            ) : (
              <>
                <div className="h-4 w-full rounded-full bg-[#F1F5F9] border-2 border-[#111827] overflow-hidden flex">
                  {analytics.paymentBreakdown.map((p) => {
                    const pct = (p.revenue / totalPaymentRevenue) * 100;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={p.method}
                        style={{ width: `${pct}%`, backgroundColor: p.colorHex }}
                        title={`${p.label}: ${formatINR(p.revenue)}`}
                      />
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {analytics.paymentBreakdown.map((p) => {
                    const pct =
                      totalPaymentRevenue > 0
                        ? Math.round((p.revenue / totalPaymentRevenue) * 1000) / 10
                        : 0;
                    return (
                      <div
                        key={p.method}
                        className="p-3 rounded-xl bg-[#FAF9F5] border border-[#CBD5E1]"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#4B5563]">
                          <span
                            className="w-2.5 h-2.5 rounded-sm border border-[#111827]"
                            style={{ backgroundColor: p.colorHex }}
                          />
                          <span>{p.label}</span>
                        </div>
                        <p className="mt-1 font-mono text-sm font-extrabold text-[#111827] tabular-nums">
                          {formatINR(p.revenue)}
                        </p>
                        <p className="text-[10px] text-[#6B7280] tabular-nums">
                          {p.ordersCount} {p.ordersCount === 1 ? 'order' : 'orders'} · {pct}%
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Profit & Discount Ledger */}
          <div className="bg-white border-2 border-[#111827] rounded-2xl p-5 shadow-[4px_4px_0px_#111827] space-y-2.5">
            <h3 className="font-display text-base font-extrabold text-[#111827]">
              Profit &amp; Discount Ledger
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-[#E2E8F0]">
                <dt className="text-[#4B5563]">Original Order Value (Active)</dt>
                <dd className="font-mono font-bold text-[#111827] tabular-nums">
                  {formatINR(analytics.grossOriginalRevenue)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E2E8F0]">
                <dt className="text-[#4B5563]">Discounts &amp; Shopkeeper Concessions</dt>
                <dd className="font-mono font-bold text-[#701A75] tabular-nums">
                  −{formatINR(analytics.totalDiscountsGiven)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E2E8F0]">
                <dt className="text-[#4B5563]">Realized Gross Sales</dt>
                <dd className="font-mono font-bold text-[#0F766E] tabular-nums">
                  {formatINR(analytics.grossRevenue)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-[#E2E8F0]">
                <dt className="text-[#4B5563]">Recorded Product Purchase Cost</dt>
                <dd className="font-mono font-bold text-[#991B1B] tabular-nums">
                  −{formatINR(analytics.totalProductCost)}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-1.5 text-sm">
                <dt className="font-extrabold text-[#111827]">Real Net Profit</dt>
                <dd className="font-mono font-extrabold text-[#172554] tabular-nums">
                  {formatINR(analytics.netProfit)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
