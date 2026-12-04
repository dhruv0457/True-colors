'use client';

import Link from 'next/link';
import {
  ShieldCheck,
  Truck,
  Phone,
  Award,
  Sparkles,
  ArrowUpRight,
  BookOpen,
  Printer,
  Gift,
} from 'lucide-react';
import { motion, MotionConfig } from 'motion/react';

const WHY_TRUE_COLORS_ITEMS = [
  {
    id: 'gst',
    icon: ShieldCheck,
    iconColor: '#0F766E',
    title: 'Proper GST Tax Bills',
    body: 'Every order comes with a valid MP GSTIN invoice for personal records, offices, and institutions.',
  },
  {
    id: 'delivery',
    icon: Truck,
    iconColor: '#1E40AF',
    title: 'Quick Gwalior & All-India Dispatch',
    body: 'Orders placed before 4 PM leave our City Centre counter promptly, with free shipping above threshold.',
  },
  {
    id: 'direct',
    icon: Phone,
    iconColor: '#701A75',
    title: 'Direct Shopkeeper Support',
    body: 'Have a question about pricing or customization? Call or message our shopkeeper right from checkout.',
  },
  {
    id: 'quality',
    icon: Award,
    iconColor: '#CA8A04',
    title: 'Checked Before Packing',
    body: 'We check paper finish, print sharpness, and gift wrapping by hand at our Gwalior shop before sealing the box.',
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
  bulkOfferPercent?: number;
}

export default function WhyTrueColorsSection({
  // Prop retained for API compatibility
  bulkOfferPercent: _bulkOfferPercent,
}: WhyTrueColorsSectionProps) {
  void _bulkOfferPercent;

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
              Why Shop at True Colors · Gwalior
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] [text-wrap:balance]">
              Crafted Stationery, Custom Prints &amp; Thoughtful Gifts
            </h2>
            <p className="text-sm sm:text-base text-[#4B5563] leading-relaxed">
              Whether you need a fresh notebook for your desk, a personalized mug or T-shirt,
              or a ready-to-gift box for a celebration — True Colors brings all three together
              with honest pricing and real local accountability.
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

        {/* Three Focused Departments Showcase Card */}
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
                  True Colors · Three Dedicated Stores
                </p>
                <h3 className="font-display text-xl font-extrabold mt-0.5">
                  Everything You Need, Cleanly Organized
                </h3>
              </div>
              <Sparkles className="w-6 h-6 text-[#D9F238]" />
            </div>

            <div className="p-4 sm:p-6 space-y-3.5">
              <Link
                href="/stationery"
                className="group p-3.5 sm:p-4 rounded-xl border-2 border-[#1E40AF] bg-[#EFF6FF] hover:bg-[#DBEAFE] transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-[#1E40AF] text-white flex items-center justify-center shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#111827]">
                      Stationery Store
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      Linen notebooks, smooth fountain pens, desk organizers &amp; crisp A4 paper.
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#1E40AF] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <Link
                href="/print"
                className="group p-3.5 sm:p-4 rounded-xl border-2 border-[#0F766E] bg-[#F0FDFA] hover:bg-[#CCFBF1] transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                    <Printer className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#111827]">
                      Custom Print Studio
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      Live preview custom text &amp; logos on T-shirts, mugs, totes, and visiting cards.
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#0F766E] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <Link
                href="/gifts"
                className="group p-3.5 sm:p-4 rounded-xl border-2 border-[#701A75] bg-[#FDF2F8] hover:bg-[#FCE7F3] transition-colors flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-[#701A75] text-white flex items-center justify-center shrink-0">
                    <Gift className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-[#111827]">
                      Gifts Store
                    </p>
                    <p className="text-xs text-[#4B5563]">
                      Ready-to-gift hampers &amp; engraved keepsakes with complimentary 300gsm note cards.
                    </p>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#701A75] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
}
