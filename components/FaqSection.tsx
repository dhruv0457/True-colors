'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface FaqItem {
  q: string;
  a: string;
}

interface FaqSectionProps {
  bulkOfferPercent?: number;
  deliveryDaysLabel?: string;
  deliveryDaysSubtext?: string;
  freeShippingAbove?: number;
}

export default function FaqSection({
  bulkOfferPercent: _bulkOfferPercent,
  deliveryDaysLabel = 'Same Day',
  deliveryDaysSubtext = 'Gwalior delivery (Mon–Sat)',
  freeShippingAbove = 999,
}: FaqSectionProps) {
  void _bulkOfferPercent;
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const faqs: FaqItem[] = [
    {
      q: 'Why do Stationery, Print Studio, and Gifts have separate carts?',
      a: 'Most customers visit for a specific need — everyday stationery, custom printed apparel or mugs, or a curated gift box. Separate carts keep each order clean and organized, while your single True Colors login keeps your name, phone, and address ready across all three stores.',
    },
    {
      q: 'What if I am not satisfied with the price at checkout?',
      a: 'Click the "Not satisfied with the price?" button right on the checkout screen to call or message our shopkeeper directly. You can place your order and talk to our shopkeeper — if we agree on a special discount, the shopkeeper can lower your order price directly and your exact % OFF savings will show live on your order.',
    },
    {
      q: 'How does Direct UPI payment work without extra gateway fees?',
      a: 'At checkout, pick Direct UPI to scan our QR code with Google Pay, PhonePe, Paytm, or BHIM. Once you pay, enter the 12-digit UTR number from your receipt. Our shop matches the UTR with our bank message and approves your order right away — with zero extra fee.',
    },
    {
      q: 'Do you provide GST bills for personal, school, and office orders?',
      a: 'Yes. Every order comes with a GST invoice showing our Madhya Pradesh GSTIN (23AABCT4821K1Z5) and item HSN codes for clean accounting and Input Tax Credit.',
    },
    {
      q: 'How fast do you deliver in Gwalior and across India?',
      a: `Ready stationery and gift boxes go out from our City Centre, Lashkar shop (${deliveryDaysLabel} · ${deliveryDaysSubtext}). Orders to other Indian cities arrive in 2 to 4 working days via courier.`,
    },
    {
      q: 'What are the delivery charges and return rules?',
      a: `Delivery is free on orders above ₹${freeShippingAbove} (flat ₹99 below that). Cash on Delivery and Direct UPI are both available. Unused stationery or ready gift boxes can be returned within 7 days, and any print mistake on our side is reprinted free.`,
    },
  ];

  return (
    <section
      id="institutional-faq"
      className="bg-[#F7F5EE] border-t-2 border-[#111827] [content-visibility:auto] [contain-intrinsic-size:1px_520px]"
    >
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#0F766E]">
              Common Questions
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] mt-2 [text-wrap:balance]">
              Quick answers before you order
            </h2>
            <p className="mt-3 text-sm text-[#4B5563] leading-relaxed">
              Clear details on Direct UPI, Cash on Delivery, GST bills, shopkeeper price
              inquiries, and local Gwalior delivery.
            </p>
          </div>

          <div className="lg:col-span-8 space-y-3">
            {faqs.map((item, idx) => {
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
                      className={`w-8 h-8 rounded-full border-2 border-[#111827] flex items-center justify-center shrink-0 transition-transform duration-150 ${
                        isOpen ? 'bg-[#D9F238] rotate-180' : 'bg-[#F7F5EE]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4 text-[#111827] stroke-[2.25]" />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 pt-3 text-sm leading-relaxed text-[#4B5563] border-t border-[#111827]/12">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
