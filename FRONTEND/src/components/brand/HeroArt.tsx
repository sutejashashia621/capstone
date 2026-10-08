/**
 * Layered hero composition: a sample pickup card with floating status chips.
 * All artwork is inline SVG — no external image requests.
 */
export function HeroArt() {
  return (
    <div className="relative mx-auto w-full max-w-[24rem] sm:max-w-[27rem] lg:max-w-none">
      <div className="relative overflow-hidden rounded-[2rem] border border-zinc-200/80 bg-white p-5 shadow-[0_30px_60px_-32px_rgba(20,58,53,0.35)] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[0.6875rem] uppercase tracking-[0.18em] text-zinc-400">
            Pickup card
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[0.6875rem] font-medium text-brand-700">
            <span className="size-1.5 rounded-full bg-brand-500" />
            Sample data
          </span>
        </div>

        <div className="mt-4 rounded-[1.25rem] bg-zinc-50 px-4 pb-2 pt-6">
          <svg viewBox="0 0 260 176" className="h-auto w-full" role="img" aria-label="Illustration of neatly folded clothes stacked in a pile">
            <ellipse cx="130" cy="160" rx="104" ry="9" fill="#143a35" opacity="0.08" />
            <rect x="44" y="118" width="172" height="40" rx="11" fill="#1a564d" />
            <rect x="52" y="80" width="156" height="40" rx="11" fill="#8dbfba" />
            <rect x="46" y="42" width="168" height="40" rx="11" fill="#ffffff" stroke="#dcecea" strokeWidth="3" />
            <rect x="60" y="6" width="140" height="38" rx="11" fill="#37857e" />
            <path d="M130 6v152" stroke="#0b2421" strokeOpacity="0.1" strokeWidth="9" />
            <path d="M66 62h44M66 100h38M70 138h52" stroke="#0b2421" strokeOpacity="0.08" strokeWidth="5" strokeLinecap="round" />
          </svg>
        </div>

        <dl className="mt-5 grid grid-cols-3 divide-x divide-zinc-200 border-t border-zinc-100 pt-4 text-center">
          <div className="px-1">
            <dt className="text-[0.6875rem] uppercase tracking-wider text-zinc-400">Items</dt>
            <dd className="mt-1 font-mono text-lg text-zinc-900">06</dd>
          </div>
          <div className="px-1">
            <dt className="text-[0.6875rem] uppercase tracking-wider text-zinc-400">Slot</dt>
            <dd className="mt-1 font-mono text-lg text-zinc-900">AM</dd>
          </div>
          <div className="px-1">
            <dt className="text-[0.6875rem] uppercase tracking-wider text-zinc-400">Stage</dt>
            <dd className="mt-1 font-mono text-lg text-zinc-900">03</dd>
          </div>
        </dl>
      </div>

      <div className="absolute -left-6 top-24 hidden items-center gap-2 rounded-full border border-zinc-200 bg-white px-3.5 py-2 shadow-[0_18px_30px_-22px_rgba(20,58,53,0.5)] sm:inline-flex">
        <span className="size-2 rounded-full bg-brand-500 animate-pulse-dot" />
        <span className="font-mono text-[0.6875rem] tracking-tight text-zinc-700">
          Pickup assigned · 11:00
        </span>
      </div>

      <div className="absolute -right-4 bottom-6 hidden rounded-2xl border border-zinc-200 bg-white px-4 py-3 shadow-[0_18px_34px_-24px_rgba(20,58,53,0.55)] sm:block">
        <p className="font-mono text-xs text-zinc-900">DON-1004</p>
        <p className="mt-0.5 text-[0.75rem] text-zinc-500">5 items · Indiranagar</p>
      </div>
    </div>
  )
}
