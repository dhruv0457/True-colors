'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Lock, ShieldCheck } from 'lucide-react';
import ShopkeeperDesignStudio from './ShopkeeperDesignStudio';

export default function ShopkeeperPortal() {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [csrfToken, setCsrfToken] = useState<string>('');
  const [authMode, setAuthMode] = useState<'loading' | 'setup' | 'claimed' | 'env'>('loading');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [confirmPasscodeInput, setConfirmPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const fetchAuthStatus = async () => {
    try {
      const res = await fetch('/api/shopkeeper/auth', { cache: 'no-store' });
      const data = (await res.json()) as {
        mode?: 'setup' | 'claimed' | 'env';
        csrfToken?: string;
      };
      setAuthMode(data.mode ?? 'setup');
      const token = data.csrfToken || res.headers.get('X-CSRF-Token') || '';
      if (token) setCsrfToken(token);
      return token;
    } catch {
      setAuthMode('setup');
      return '';
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/shopkeeper/auth', { cache: 'no-store' })
      .then(async (res) => {
        const data = (await res.json()) as {
          mode?: 'setup' | 'claimed' | 'env';
          csrfToken?: string;
        };
        if (!active) return;
        setAuthMode(data.mode ?? 'setup');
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

      const sendRequest = async (tok: string) =>
        fetch('/api/shopkeeper/auth', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': tok,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            action: authMode === 'setup' ? 'setup' : 'login',
            passcode: passcodeInput,
          }),
        });

      let res = await sendRequest(tokenToUse);
      if (res.status === 403) {
        const refreshed = await fetchAuthStatus();
        if (refreshed) {
          res = await sendRequest(refreshed);
        }
      }

      const data = (await res.json()) as {
        authenticated?: boolean;
        token?: string;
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

      if (!res.ok || !data.authenticated || !data.token) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }

      setAuthToken(data.token);
      if (data.mode) setAuthMode(data.mode);
      setPasscodeInput('');
      setConfirmPasscodeInput('');
    } catch {
      setAuthError('Could not connect to authentication service.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  if (!authToken) {
    return (
      <div className="min-h-screen bg-[#172554] text-[#F7F5EE] flex items-center justify-center p-4">
        <div className="w-full max-w-[440px] bg-[#F7F5EE] text-[#111827] border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#D9F238] overflow-hidden">
          <div className="px-6 py-5 bg-[#0F172A] text-[#F7F5EE] border-b-2 border-[#111827] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#D9F238]">
                True Colors · Shopkeeper
              </p>
              <h1 className="font-display text-xl font-extrabold mt-0.5">
                {authMode === 'setup' ? 'Set Shopkeeper Passcode' : 'Shopkeeper Sign In'}
              </h1>
            </div>
            <span className="w-10 h-10 rounded-full bg-[#D9F238] text-[#111827] border-2 border-[#111827] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </span>
          </div>

          <form onSubmit={handleAuthSubmit} className="p-6 space-y-4">
            <div className="p-3 bg-white border border-[#CBD5E1] rounded-xl text-xs text-[#475569] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {authMode === 'setup'
                  ? 'Set your private 8+ character owner passcode to browse your complete website and enter full-screen Design Mode.'
                  : 'Sign in to preview your complete website and open the full-screen visual website designer.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="sk-passcode"
                className="block text-xs font-bold uppercase tracking-wider text-[#111827] mb-1.5"
              >
                {authMode === 'setup' ? 'Create Owner Passcode (8+ chars)' : 'Owner Passcode'}
              </label>
              <input
                id="sk-passcode"
                type="password"
                required
                minLength={authMode === 'setup' ? 8 : 4}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter private passcode"
                className="w-full px-4 py-2.5 text-sm bg-white border-2 border-[#111827] rounded-xl text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]"
              />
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
                  type="password"
                  required
                  minLength={8}
                  value={confirmPasscodeInput}
                  onChange={(e) => setConfirmPasscodeInput(e.target.value)}
                  placeholder="Re-enter passcode"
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
              disabled={authSubmitting || authMode === 'loading'}
              className="tactile-btn w-full py-3 px-5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] text-xs font-extrabold uppercase tracking-wider disabled:opacity-50 cursor-pointer"
            >
              {authSubmitting
                ? 'Verifying...'
                : authMode === 'setup'
                  ? 'Save Passcode & Open Website'
                  : 'Enter Shopkeeper View'}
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

  return <ShopkeeperDesignStudio onLock={() => setAuthToken(null)} />;
}
