'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const FAQS = [
  {
    q: 'Why do Stationery, Print Studio, and Gifts have separate carts but one login?',
    a: 'Most customers visit True Colors for one focused need—like bulk school paper, custom team printing, or a festival gift box. Keeping each store personalized with its own cart and order history prevents mix-ups, while your single True Colors login carries your name, mobile, and Gwalior or pan-India address across every store automatically.',
  },
  {
    q: 'How does the Bulk Quantity Calculator work for paper and institutional orders?',
    a: 'Open any Stationery, Print Studio, or Gifts product to use our live Bulk Calculator. For example, choosing 5+ or 10+ reams (2,500–5,000 sheets) unlocks 10%–24% instant institutional savings compared to single-ream pricing, with GST tax invoices generated automatically.',
  },
  {
    q: 'Do you provide GST tax invoices for Input Tax Credit (ITC)?',
    a: 'Yes. Every True Colors order includes a compliant Indian GST tax invoice carrying our Madhya Pradesh GSTIN (23AABCT4821K1Z5) and HSN codes. Schools, coaching institutes, and corporate buyers can claim full Input Tax Credit.',
  },
  {
    q: 'How fast is dispatch from your Gwalior studio across Madhya Pradesh and India?',
    a: 'Ready-to-ship stationery and Ready-to-Gift hampers dispatch same day from our City Centre, Lashkar, Gwalior studio—with same-day local Gwalior delivery and 2–4 day express courier delivery across India via BlueDart and Delhivery.',
  },
  {
    q: 'What are the shipping charges and Cash on Delivery (COD) options?',
    a: 'Express shipping is completely free on orders above ₹999 (flat ₹99 below ₹999). We support UPI, RuPay, Credit/Debit cards, NetBanking, and Cash on Delivery across Gwalior and 19,000+ Indian PIN codes.',
  },
  {
    q: 'What is your return and print-defect replacement guarantee?',
    a: 'Unused stationery and Ready-to-Gift boxes can be returned within 7 days of delivery. Custom printed items are eligible for an immediate free reprint or full refund if there is any ink defect or transit damage.',
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="institutional-faq"
      className="bg-[#F7F5EE] border-t-2 border-[#111827]"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0F766E]">
              Institutional &amp; Shipping FAQ
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] mt-2 [text-wrap:balance]">
              answers for bulk &amp; pan-India orders
            </h2>
            <p className="mt-3 text-sm text-[#4B5563] leading-relaxed">
              Everything you need to know about GST invoicing, custom print turnaround, COD availability, and institutional gifting.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openIndex === idx;
              return (
                <div
                  key={item.q}
                  className="bg-white border-2 border-[#111827] rounded-2xl shadow-[4px_4px_0px_#111827] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F7F5EE] transition-colors cursor-pointer"
                  >
                    <span className="font-display text-base sm:text-lg font-extrabold text-[#111827]">
                      {item.q}
                    </span>
                    <span
                      className={`w-8 h-8 rounded-full border-2 border-[#111827] flex items-center justify-center shrink-0 transition-transform duration-200 ${
                        isOpen ? 'bg-[#D9F238] rotate-180' : 'bg-[#F7F5EE]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4 text-[#111827] stroke-[2.25]" />
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="overflow-hidden"
                      >
                        <div className="px-5 sm:px-6 pb-5 pt-1 text-sm leading-relaxed text-[#4B5563] border-t border-[#111827]/12">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
