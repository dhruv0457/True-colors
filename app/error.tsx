'use client';

import Link from 'next/link';
import { RefreshCw, ArrowLeft, AlertTriangle } from 'lucide-react';

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-[520px] bg-white border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#111827] p-8 sm:p-10 text-center">
        <div className="w-12 h-12 rounded-full bg-[#FEF2F2] border-2 border-[#111827] text-[#B91C1C] flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>

        <h1 className="mt-4 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111827]">
          Something went wrong
        </h1>

        <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">
          An unexpected error interrupted this page. Your saved cart and customer profile
          remain intact — try reloading the view or returning home.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="tactile-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] border-2 border-[#111827] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Try Again</span>
          </button>

          <Link
            href="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F7F5EE] hover:bg-[#D9F238] text-[#111827] border-2 border-[#111827] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
