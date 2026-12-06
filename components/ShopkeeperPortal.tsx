'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { validatePasscodeInput } from '@/lib/shopkeeper-commerce';
import { clearCachedPqcHandshake, sealPayloadWithPqc } from '@/lib/pqc-client';
import { retryDynamicImport } from '@/lib/chunk-retry';
import BrandLogo from './BrandLogo';

const ShopkeeperHub = dynamic(
  () => retryDynamicImport(() => import('./ShopkeeperHub')),
  {
  ssr: false,
  loading: () => (
    <div className="min-h-screen bg-[#F7F5EE] text-[#111827] flex items-center justify-center">
      <div className="text-center space-y-2">
        <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#172554] border-t-transparent animate-spin" />
        <p className="text-xs font-mono uppercase tracking-wider text-[#4B5563]">
          Opening Shopkeeper Hub...
        </p>
      </div>
    </div>
  ),
});

export default function ShopkeeperPortal() {
  const [authenticated, setAuthenticated] = useState(false);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [authMode, setAuthMode] = useState<'loading' | 'setup' | 'claimed' | 'env'>('loading');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/shopkeeper/auth', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = (await res.json()) as {
        mode?: 'setup' | 'claimed' | 'env';
        authenticated?: boolean;
        csrfToken?: string;
      };
      setAuthMode(data.mode ?? 'setup');
      if (typeof data.authenticated === 'boolean') {
        setAuthenticated(data.authenticated);
      }
      const token = data.csrfToken || res.headers.get('X-CSRF-Token') || '';
      if (token) setCsrfToken(token);
      return token;
    } catch {
      setAuthMode('setup');
      return '';
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/shopkeeper/auth', {
      cache: 'no-store',
      credentials: 'same-origin',
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          mode?: 'setup' | 'claimed' | 'env';
          authenticated?: boolean;
          csrfToken?: string;
        };
        if (!active) return;
        setAuthMode(data.mode ?? 'setup');
        setAuthenticated(Boolean(data.authenticated));
        const token = data.csrfToken || res.headers.get('X-CSRF-Token') || '';
        if (token) setCsrfToken(token);
      })
      .catch(() => {
        if (!active) return;
        setAuthMode('setup');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const check = validatePasscodeInput(
      passcodeInput,
      authMode === 'setup' ? 'setup' : 'login'
    );
    if (!check.valid) {
      setAuthError(check.error || 'Please enter a valid passcode.');
      return;
    }

    if (authMode === 'setup' && passcodeInput !== confirmPasscodeInput) {
      setAuthError('Passcodes do not match. Please re-enter.');
      return;
    }

    setAuthSubmitting(true);
    try {
      let tokenToUse = csrfToken;
      if (!tokenToUse) {
        tokenToUse = await fetchAuthStatus();
      }

      const sendRequest = async (tok: string, forceRefreshKey = false) => {
        const authPayload = {
          action: authMode === 'setup' ? 'setup' : 'login',
          passcode: passcodeInput,
        };
        const sealed = await sealPayloadWithPqc(
          authPayload,
          'shopkeeper-auth',
          forceRefreshKey
        );
        return fetch('/api/shopkeeper/auth', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': tok,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify(sealed ? { pqcEnvelope: sealed.envelope } : authPayload),
        });
      };

      let res = await sendRequest(tokenToUse, false);
      if (res.status === 403 || res.status === 400) {
        clearCachedPqcHandshake();
        const refreshed = await fetchAuthStatus();
        if (refreshed) {
          res = await sendRequest(refreshed, true);
        }
      }

      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
        csrfToken?: string;
        mode?: 'claimed' | 'env';
        error?: string;
      };

      if (res.status === 429) {
        const retryAfter = res.headers.get('Retry-After');
        setAuthError(
          data.error ||
            `Too many sign-in attempts. Please wait ${retryAfter ?? '60'} seconds and try again.`
        );
        return;
      }

      if (!res.ok || !data.authenticated) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }

      setAuthenticated(true);
      if (data.mode) setAuthMode(data.mode);
      if (data.csrfToken) setCsrfToken(data.csrfToken);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Could not connect to authentication service.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLock = useCallback(async () => {
    try {
      let tok = csrfToken;
      if (!tok) tok = await fetchAuthStatus();
      const res = await fetch('/api/shopkeeper/auth', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-CSRF-Token': tok,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      const data = (await res.json()) as { csrfToken?: string };
      if (data.csrfToken) setCsrfToken(data.csrfToken);
    } catch {
      // Clear local authenticated state even if request fails
    } finally {
      setAuthenticated(false);
    }
  }, [csrfToken, fetchAuthStatus]);

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen bg-[#172554] text-[#F7F5EE] flex items-center justify-center p-4">
        <div className="text-center space-y-2.5">
          <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#D9F238] border-t-transparent animate-spin" />
          <p className="text-xs font-mono uppercase tracking-wider text-[#D9F238]">
            Checking Shopkeeper Session...
          </p>
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="min-h-screen tc-prism-backdrop text-[#F7F5EE] flex items-center justify-center p-4">
        <div className="w-full max-w-[448px] bg-[#F7F5EE] text-[#111827] border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#D9F238] overflow-hidden">
          <div className="tc-prism-strip h-1.5 w-full" aria-hidden="true" />
          <div className="px-6 py-5 bg-[#0F172A] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo size="md" priority />
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D9F238]">
                  True Colors Shop · Admin
                </p>
                <h1 className="font-display text-xl font-extrabold mt-0.5 truncate">
                  {authMode === 'setup' ? 'Create Shopkeeper Passcode' : 'Shopkeeper Sign In'}
                </h1>
              </div>
            </div>
            <span className="w-9 h-9 rounded-full bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
          </div>

          <form onSubmit={handleAuthSubmit} className="p-6 space-y-4">
            <div className="p-3 bg-white border border-[#CBD5E1] rounded-xl text-xs text-[#475569] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {authMode === 'setup'
                  ? 'Set your private owner passcode once. You stay signed in for 8 hours across page switches and refreshes until you click Lock.'
                  : 'Sign in once to manage orders, products, prices, reviews, and full-screen website design. Your session stays active across navigation.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="sk-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-[#111827] mb-1.5"
              >
                {authMode === 'setup' ? 'Create Owner Passcode' : 'Owner Passcode'}
              </label>
              <div className="relative">
                <input
                  id="sk-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  inputMode="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  minLength={authMode === 'setup' ? 4 : 1}
                  maxLength={128}
                  autoComplete={authMode === 'setup' ? 'new-password' : 'current-password'}
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter any word, letters, hyphens, or symbols"
                  className="w-full pl-4 pr-11 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((s) => !s)}
                  aria-label={showPasscode ? 'Hide passcode' : 'Show passcode'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#4B5563] hover:text-[#111827] cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[#4B5563]">
                Accepts uppercase &amp; lowercase letters, numbers, hyphens, spaces, and symbols (4–128 chars).
              </p>
            </div>

            {authMode === 'setup' && (
              <div>
                <label
                  htmlFor="sk-confirm"
                  className="block text-xs font-bold uppercase tracking-wider text-[#111827] mb-1.5"
                >
                  Confirm Passcode
                </label>
                <input
                  id="sk-confirm"
                  type={showPasscode ? 'text' : 'password'}
                  inputMode="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  minLength={4}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter your passcode"
                  className="w-full px-4 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
                />
              </div>
            )}

            {authError && (
              <p className="text-xs font-bold text-[#991B1B] bg-[#FEE2E2] border border-[#991B1B] rounded-lg px-3 py-2">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="tactile-btn w-full py-3 px-5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : authMode === 'setup'
                  ? 'Save Passcode & Open Hub'
                  : 'Open Shopkeeper Hub'}
            </button>

            <div className="pt-2 text-center">
              <Link
                href="/"
                className="text-xs font-bold text-[#4B5563] hover:text-[#111827] underline"
              >
                Return to True Colors Storefront
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <ShopkeeperHub
      authMode={authMode}
      csrfToken={csrfToken}
      onRefreshCsrf={fetchAuthStatus}
      onLock={() => void handleLock()}
    />
  );
}
