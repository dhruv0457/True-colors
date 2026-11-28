import Link from 'next/link';
import { ArrowLeft, BookOpen, Printer, Gift } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="min-h-screen bg-[#F7F5EE] text-[#111827] flex flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-[560px] bg-white border-2 border-[#111827] rounded-2xl shadow-[8px_8px_0px_#111827] p-8 sm:p-10 text-center">
        <p className="font-mono text-xs font-bold uppercase tracking-widest text-[#475569]">
          Error 404 · Page Not Found
        </p>

        <h1 className="mt-3 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827]">
          We couldn&apos;t find that page
        </h1>

        <p className="mt-3 text-sm sm:text-base text-[#475569] leading-relaxed">
          The page you are looking for may have moved or the link may be mistyped. Jump
          back to True Colors Gwalior or open one of our three stores below.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="tactile-btn inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#172554] hover:bg-[#0F766E] text-[#F7F5EE] border-2 border-[#111827] text-xs font-extrabold uppercase tracking-wider whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
          <Link
            href="/stationery"
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F5EE] border border-[#CBD5E1] hover:border-[#111827] transition-colors"
          >
            <BookOpen className="w-4 h-4 text-[#172554] shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-[#111827] whitespace-nowrap">
              Stationery
            </span>
          </Link>

          <Link
            href="/print"
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F5EE] border border-[#CBD5E1] hover:border-[#111827] transition-colors"
          >
            <Printer className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-[#111827] whitespace-nowrap">
              Print Studio
            </span>
          </Link>

          <Link
            href="/gifts"
            className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F7F5EE] border border-[#CBD5E1] hover:border-[#111827] transition-colors"
          >
            <Gift className="w-4 h-4 text-[#701A75] shrink-0" aria-hidden="true" />
            <span className="text-xs font-bold text-[#111827] whitespace-nowrap">
              Gifts Store
            </span>
          </Link>
        </div>
      </div>
    </main>
  );
}
