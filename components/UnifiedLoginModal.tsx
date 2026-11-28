'use client';

import { useState, useEffect } from 'react';
import { X, UserCheck, LogOut, ShieldCheck, MapPin, Phone, Mail, User, Truck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DEFAULT_CUSTOMER_PROFILE,
  type UnifiedCustomerProfile,
} from '@/lib/store-client';

interface UnifiedLoginModalProps {
  isOpen: boolean;
  profile: UnifiedCustomerProfile;
  onSaveProfile: (next: UnifiedCustomerProfile) => void;
  onSignOut: () => void;
  onOpenOrderTracker?: () => void;
  onClose: () => void;
}

function UnifiedLoginContent({
  profile,
  onSaveProfile,
  onSignOut,
  onOpenOrderTracker,
  onClose,
}: Omit<UnifiedLoginModalProps, 'isOpen'>) {
  const [draft, setDraft] = useState<UnifiedCustomerProfile>(() => ({
    ...DEFAULT_CUSTOMER_PROFILE,
    ...profile,
  }));
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!draft.phone.trim() || draft.phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!draft.address.trim() || !draft.city.trim()) {
      setError('Please enter your delivery street address and city.');
      return;
    }
    if (!/^\d{6}$/.test(draft.pinCode.trim())) {
      setError('Please enter a valid 6-digit PIN code (e.g., 474011 for Gwalior).');
      return;
    }

    setError('');
    onSaveProfile({
      ...draft,
      fullName: draft.fullName.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      address: draft.address.trim(),
      city: draft.city.trim(),
      state: draft.state.trim() || 'Madhya Pradesh',
      pinCode: draft.pinCode.trim(),
      isSignedIn: true,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/75 p-2.5 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unified-login-title"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[560px] max-h-[94dvh] flex flex-col bg-[#F7F5EE] border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#111827] overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 sm:py-5 bg-[#172554] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D9F238] truncate">
              True Colors · One Login for All 3 Stores
            </p>
            <h2
              id="unified-login-title"
              className="font-display text-lg sm:text-2xl font-extrabold mt-0.5 truncate"
            >
              {profile.isSignedIn ? 'Your Unified True Colors Account' : 'Sign In Once, Shop Anywhere'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in modal"
            className="w-10 h-10 sm:w-9 sm:h-9 rounded-full border-2 border-[#111827] bg-[#F7F5EE] text-[#111827] hover:bg-[#D9F238] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner + Direct Order Tracker Integration */}
        <div className="px-4 sm:px-6 py-3 bg-[#E5D4FF] border-b-2 border-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-[#111827] shrink-0">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#172554]" />
            <p className="leading-relaxed">
              <strong>Single Identity, Separate Store Carts:</strong> Your name, mobile number, and address stay synced across <strong>Stationery</strong>, <strong>Print Studio</strong>, and <strong>Gifts</strong>.
            </p>
          </div>
          {onOpenOrderTracker && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenOrderTracker();
              }}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-[#D9F238] border-2 border-[#111827] text-[11px] font-extrabold text-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Track Order ID</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="ul-name"
                className="flex items-center gap-1.5 text-xs font-bold text-[#111827] mb-1"
              >
                <User className="w-3.5 h-3.5 text-[#1E40AF]" />
                <span>Full Name *</span>
              </label>
              <input
                id="ul-name"
                type="text"
                required
                value={draft.fullName}
                onChange={(e) => setDraft((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="e.g. Aarav Shrivastava"
                className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>

            <div>
              <label
                htmlFor="ul-phone"
                className="flex items-center gap-1.5 text-xs font-bold text-[#111827] mb-1"
              >
                <Phone className="w-3.5 h-3.5 text-[#1E40AF]" />
                <span>Mobile Number *</span>
              </label>
              <input
                id="ul-phone"
                type="tel"
                required
                value={draft.phone}
                onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98264 51190"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="ul-email"
              className="flex items-center gap-1.5 text-xs font-bold text-[#111827] mb-1"
            >
              <Mail className="w-3.5 h-3.5 text-[#1E40AF]" />
              <span>Email Address (for GST Invoices)</span>
            </label>
            <input
              id="ul-email"
              type="email"
              value={draft.email}
              onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
            />
          </div>

          <div>
            <label
              htmlFor="ul-address"
              className="flex items-center gap-1.5 text-xs font-bold text-[#111827] mb-1"
            >
              <MapPin className="w-3.5 h-3.5 text-[#1E40AF]" />
              <span>Delivery Street Address *</span>
            </label>
            <input
              id="ul-address"
              type="text"
              required
              value={draft.address}
              onChange={(e) => setDraft((p) => ({ ...p, address: e.target.value }))}
              placeholder="House / Office No., Patel Nagar, City Centre"
              className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="ul-city" className="block text-xs font-bold text-[#111827] mb-1">
                City *
              </label>
              <input
                id="ul-city"
                type="text"
                required
                value={draft.city}
                onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                placeholder="Gwalior"
                className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>

            <div>
              <label htmlFor="ul-state" className="block text-xs font-bold text-[#111827] mb-1">
                State
              </label>
              <input
                id="ul-state"
                type="text"
                value={draft.state}
                onChange={(e) => setDraft((p) => ({ ...p, state: e.target.value }))}
                placeholder="Madhya Pradesh"
                className="w-full px-3.5 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>

            <div>
              <label htmlFor="ul-pin" className="block text-xs font-bold text-[#111827] mb-1">
                PIN Code *
              </label>
              <input
                id="ul-pin"
                type="text"
                required
                maxLength={6}
                value={draft.pinCode}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, pinCode: e.target.value.replace(/\D/g, '') }))
                }
                placeholder="474011"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            {profile.isSignedIn ? (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2] rounded-full transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <span className="text-xs text-[#475569]">
                Saved details encrypted on your device (AES-256-GCM)
              </span>
            )}

            <button
              type="submit"
              className="tactile-btn inline-flex items-center gap-2 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F7F5EE] bg-[#172554] hover:bg-[#0F766E] rounded-full cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{profile.isSignedIn ? 'Update My Account' : 'Save & Sign In'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default function UnifiedLoginModal({
  isOpen,
  profile,
  onSaveProfile,
  onSignOut,
  onOpenOrderTracker,
  onClose,
}: UnifiedLoginModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <UnifiedLoginContent
          key={profile.isSignedIn ? `signed-${profile.phone}` : 'guest'}
          profile={profile}
          onSaveProfile={onSaveProfile}
          onSignOut={onSignOut}
          onOpenOrderTracker={onOpenOrderTracker}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
}
