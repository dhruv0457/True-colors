'use client';

import { useState, useEffect } from 'react';
import { X, ShieldCheck, FileText, RotateCcw, Truck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { StoreLegalConfig } from '@/lib/catalog';

export type LegalTabId = 'privacy' | 'terms' | 'refunds' | 'shipping';

interface LegalPolicyModalProps {
  isOpen: boolean;
  initialTab?: LegalTabId;
  legal: StoreLegalConfig;
  onClose: () => void;
}

function LegalPolicyContent({
  initialTab = 'privacy',
  legal,
  onClose,
}: Omit<LegalPolicyModalProps, 'isOpen'>) {
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const tabs: { id: LegalTabId; label: string }[] = [
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms of Service' },
    { id: 'refunds', label: 'Returns & Refunds' },
    { id: 'shipping', label: 'Shipping & GST' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#161211]/70 p-0 sm:p-4 lg:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[820px] h-[100dvh] sm:h-auto sm:max-h-[88vh] bg-[#F7F4EA] sm:rounded-2xl border-0 sm:border-2 border-[#161211] sm:shadow-[8px_8px_0px_#161211] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 bg-[#F5C6D6] border-b-2 border-[#161211] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#161211]/80 truncate">
              {legal.legalBusinessName} · Updated {legal.lastUpdated}
            </p>
            <h2
              id="legal-modal-title"
              className="font-display text-lg sm:text-2xl font-extrabold text-[#161211] mt-0.5 truncate"
            >
              Legal Policies &amp; Compliance
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal policies"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 border-[#161211] bg-[#F7F4EA] flex items-center justify-center text-[#161211] hover:bg-[#D9F238] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Policy Tabs */}
        <div className="px-4 sm:px-6 py-3 border-b-2 border-[#161211] bg-white shrink-0 overflow-x-auto no-scrollbar">
          <div className="inline-flex items-center gap-2">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider rounded-full border-2 border-[#161211] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[#161211] text-[#F7F4EA]'
                    : 'bg-white text-[#161211] hover:bg-[#D9F238]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Policy Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#161211]">
                <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
                <h3 className="font-display text-xl font-extrabold">Privacy &amp; Data Protection</h3>
              </div>
              <p className="text-sm leading-relaxed text-[#161211]/85 whitespace-pre-line">
                {legal.privacyPolicy}
              </p>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#161211]">
                <FileText className="w-5 h-5 text-[#0F766E]" />
                <h3 className="font-display text-xl font-extrabold">Terms of Service</h3>
              </div>
              <p className="text-sm leading-relaxed text-[#161211]/85 whitespace-pre-line">
                {legal.termsOfService}
              </p>
            </div>
          )}

          {activeTab === 'refunds' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#161211]">
                <RotateCcw className="w-5 h-5 text-[#0F766E]" />
                <h3 className="font-display text-xl font-extrabold">
                  Returns, Replacements &amp; Refunds ({legal.returnWindowDays}-Day Window)
                </h3>
              </div>
              <p className="text-sm leading-relaxed text-[#161211]/85 whitespace-pre-line">
                {legal.refundPolicy}
              </p>
            </div>
          )}

          {activeTab === 'shipping' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#161211]">
                <Truck className="w-5 h-5 text-[#0F766E]" />
                <h3 className="font-display text-xl font-extrabold">Shipping, Dispatch &amp; Tax Invoices</h3>
              </div>
              <p className="text-sm leading-relaxed text-[#161211]/85 whitespace-pre-line">
                {legal.shippingPolicy}
              </p>
            </div>
          )}

          {/* Mandatory Business & Grievance Disclosures */}
          <div className="pt-5 border-t-2 border-[#161211]/15 bg-white border-2 border-[#161211] rounded-2xl p-5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#161211] mb-3">
              Registered Business &amp; Statutory Disclosure
            </h4>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
              <div>
                <dt className="text-[#5C534E]">Legal Entity</dt>
                <dd className="text-[#161211] font-bold mt-0.5">{legal.legalBusinessName}</dd>
              </div>
              <div>
                <dt className="text-[#5C534E]">GSTIN / Tax ID</dt>
                <dd className="font-mono text-[#161211] font-bold mt-0.5">{legal.gstin}</dd>
              </div>
              <div>
                <dt className="text-[#5C534E]">Corporate ID (CIN)</dt>
                <dd className="font-mono text-[#161211] font-bold mt-0.5">{legal.cinNumber}</dd>
              </div>
              <div>
                <dt className="text-[#5C534E]">Grievance Officer</dt>
                <dd className="text-[#161211] font-bold mt-0.5">{legal.grievanceOfficer}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[#5C534E]">Registered Address</dt>
                <dd className="text-[#161211] font-bold mt-0.5">{legal.registeredAddress}</dd>
              </div>
              <div>
                <dt className="text-[#5C534E]">Customer Support Email</dt>
                <dd className="text-[#0F766E] font-bold mt-0.5">{legal.supportEmail}</dd>
              </div>
              <div>
                <dt className="text-[#5C534E]">Support Phone</dt>
                <dd className="font-mono text-[#161211] font-bold mt-0.5">{legal.supportPhone}</dd>
              </div>
            </dl>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default function LegalPolicyModal({
  isOpen,
  initialTab = 'privacy',
  legal,
  onClose,
}: LegalPolicyModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <LegalPolicyContent
          key={`legal-${initialTab}`}
          initialTab={initialTab}
          legal={legal}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}
