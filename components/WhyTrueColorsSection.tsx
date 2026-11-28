'use client';

import Link from 'next/link';
import {
  ShieldCheck,
  Truck,
  Calculator,
  Award,
  Sparkles,
  ArrowUpRight,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';

const WHY_TRUE_COLORS_ITEMS = [
  {
    id: 'gst',
    icon: ShieldCheck,
    iconColor: '#0F766E',
    title: 'Proper GST Tax Bills',
    body: 'Every order comes with a valid MP GSTIN bill so your office, school, or coaching centre can claim ITC easily.',
  },
  {
    id: 'delivery',
    icon: Truck,
    iconColor: '#1E40AF',
    title: 'Quick Gwalior & All-India Dispatch',
    body: 'Orders placed before 4 PM leave our City Centre counter quickly, with free shipping on eligible cart totals.',
  },
  {
    id: 'tier',
    icon: Calculator,
    iconColor: '#701A75',
    title: 'Clear Wholesale Slab Rates',
    body: 'See the exact per-ream or per-piece price drop before you add to cart — no haggling or hidden charges.',
  },
  {
    id: 'quality',
    icon: Award,
    iconColor: '#CA8A04',
    title: 'Checked Before Packing',
    body: 'We check paper GSM, print sharpness, and gift wrapping by hand at our Gwalior shop before sealing the box.',
  },
] as const;

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const WHY_GRID_VARIANTS = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.09,
    },
  },
};

const WHY_CARD_VARIANTS = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.36,
      ease: REVEAL_EASE,
    },
  },
};

interface WhyTrueColorsSectionProps {
  bulkOfferPercent: number;
}

export default function WhyTrueColorsSection({
  bulkOfferPercent,
}: WhyTrueColorsSectionProps) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-6 space-y-5">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.4, ease: REVEAL_EASE }}
            className="space-y-4"
          >
            <p className="text-xs font-mono font-bold uppercase tracking-[0.16em] text-[#1E40AF]">
              Why Shop at True Colors · Direct Gwalior Rates
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
              Save More When You Buy in Bundles
            </h2>
            <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Running a coaching class in Lashkar, a school office, or a local business?
              Our bulk calculator shows the exact per-ream price drop right on the product
              page — up to {bulkOfferPercent}% off on bigger orders.
            </p>
          </motion.div>

          <motion.div
            variants={WHY_GRID_VARIANTS}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.15 }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2"
          >
            {WHY_TRUE_COLORS_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <motion.article
                  key={item.id}
                  variants={WHY_CARD_VARIANTS}
                  whileHover={{ scale: 1.03, y: -3 }}
                  transition={{ duration: 0.2, ease: REVEAL_EASE }}
                  className="bg-white border-2 border-[#111827] rounded-2xl p-4 shadow-[4px_4px_0px_#111827] will-change-transform"
                >
                  <Icon className="w-5 h-5 mb-2" style={{ color: item.iconColor }} />
                  <h3 className="font-display text-base font-extrabold text-[#111827]">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#4B5563] mt-1 leading-relaxed">
                    {item.body}
                  </p>
                </motion.article>
              );
            })}
          </motion.div>
        </div>

        {/* Interactive Comparison Card: 500 vs 2,000 vs 5,000 Sheets */}
        <motion.div
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, delay: 0.12, ease: REVEAL_EASE }}
          className="lg:col-span-6"
        >
          <div className="bg-white border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#111827] overflow-hidden">
            <div className="px-6 py-4 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#D9F238]">
                  Live Example · 75 GSM Bright A4 Copier Paper
                </p>
                <h3 className="font-display text-xl font-extrabold mt-0.5">
                  Smart Bulk Slab Breakdown
                </h3>
              </div>
              <Sparkles className="w-6 h-6 text-[#D9F238]" />
            </div>

            <div className="p-4 sm:p-6 space-y-3.5">
              <div className="p-3.5 sm:p-4 rounded-xl border-2 border-[#E2E8F0] bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-mono font-bold uppercase text-[#64748B]">
                    Standard Pack
                  </p>
                  <p className="font-display text-base sm:text-lg font-extrabold text-[#111827]">
                    1 Ream (500 Sheets)
                  </p>
                  <p className="text-xs text-[#4B5563]">Good for light home printing</p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-mono text-base sm:text-lg font-extrabold text-[#111827] tabular-nums">
                    ₹340
                  </p>
                  <p className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    ₹340 / ream
                  </p>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border-2 border-[#111827] bg-[#D9F238]/35 shadow-[3px_3px_0px_#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                <div className="min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#172554] text-[#D9F238] text-[10px] font-mono font-extrabold uppercase">
                    Recommended Value · Save 10%
                  </span>
                  <p className="font-display text-base sm:text-lg font-extrabold text-[#111827] mt-1">
                    5 Reams (2,500 Sheets)
                  </p>
                  <p className="text-xs text-[#111827] font-medium">
                    Free express shipping unlocked + GST invoice
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-mono text-base sm:text-lg font-extrabold text-[#0F766E] tabular-nums">
                    ₹1,530
                  </p>
                  <p className="text-[11px] font-mono font-bold text-[#0F766E] tabular-nums">
                    ₹306 / ream · Save ₹170
                  </p>
                </div>
              </div>

              <div className="p-3.5 sm:p-4 rounded-xl border-2 border-[#1E40AF] bg-[#EFF6FF] flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
                <div className="min-w-0">
                  <span className="inline-block px-2 py-0.5 rounded bg-[#1E40AF] text-white text-[10px] font-mono font-extrabold uppercase">
                    Institutional Box · Save up to {bulkOfferPercent}%
                  </span>
                  <p className="font-display text-base sm:text-lg font-extrabold text-[#111827] mt-1">
                    10–25 Reams (5,000+ Sheets)
                  </p>
                  <p className="text-xs text-[#4B5563]">
                    Best for schools, coaching centres &amp; offices
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <p className="font-mono text-base sm:text-lg font-extrabold text-[#1E40AF] tabular-nums">
                    From ₹258/ream
                  </p>
                  <p className="text-[11px] font-mono font-bold text-[#1E40AF] tabular-nums">
                    Up to ₹2,050 saved
                  </p>
                </div>
              </div>

              <Link
                href="/stationery"
                className="tactile-btn w-full min-h-[44px] py-3 px-5 rounded-full bg-[#172554] hover:bg-[#1E40AF] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 mt-2 text-center"
              >
                <span>Try Live Calculator in Stationery Store</span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
