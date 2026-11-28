export default function Loading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-[#F7F5EE] text-[#111827] flex items-center justify-center px-6"
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <span className="w-12 h-12 rounded-xl bg-[#172554] border-2 border-[#111827] shadow-[4px_4px_0px_#D9F238] flex items-center justify-center font-display text-lg font-extrabold text-[#D9F238]">
          TC
        </span>
        <p className="text-sm font-semibold text-[#475569]">
          Loading True Colors Gwalior...
        </p>
      </div>
    </div>
  );
}
