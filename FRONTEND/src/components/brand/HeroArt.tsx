import { GarmentTag } from './GarmentTag'

/**
 * Editorial hero collage: folded garment stack on a paper card, an overlapping
 * donation tag, and a circular "clothes connect people" stamp.
 * All artwork is inline SVG/CSS — no external image requests.
 */
export function HeroArt() {
  return (
    <div
      className="relative mx-auto w-full max-w-[26rem] lg:max-w-none"
      aria-hidden="true"
    >
      {/* Backing paper patches */}
      <div className="absolute -top-5 right-2 h-40 w-40 rotate-6 rounded-2xl bg-clay-200/70" />
      <div className="absolute -bottom-6 left-0 h-44 w-44 -rotate-3 rounded-2xl bg-parchment" />
      <div className="weave-bg absolute inset-x-6 top-10 bottom-0 rounded-2xl bg-cream/60" />

      {/* Main stack card */}
      <div className="relative rounded-2xl border border-sand/70 bg-cream p-5 shadow-[0_36px_70px_-40px_rgba(29,51,37,0.5)] sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-[0.6875rem] uppercase tracking-[0.18em] text-zinc-500">
            Fold 04 · Mixed batch
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-brand-200 bg-brand-50 px-2.5 py-1 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-brand-700">
            <span className="size-1.5 rounded-full bg-brand-500" />
            Sample
          </span>
        </div>

        <svg viewBox="0 0 300 212" className="mt-3 h-auto w-full" role="presentation">
          <ellipse cx="150" cy="198" rx="118" ry="9" fill="#1d3325" opacity="0.1" />
          <rect x="40" y="150" width="220" height="42" rx="10" fill="#233d2b" />
          <rect x="52" y="112" width="196" height="40" rx="10" fill="#b95c2e" />
          <rect x="46" y="74" width="208" height="40" rx="10" fill="#fbf7ec" stroke="#d9cba8" strokeWidth="3" />
          <rect x="62" y="36" width="176" height="40" rx="10" fill="#6d9370" />
          <path d="M150 36v156" stroke="#101f15" strokeOpacity="0.14" strokeWidth="9" />
          <g stroke="#101f15" strokeOpacity="0.12" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 7">
            <path d="M70 93h52M70 131h44M74 169h60" />
          </g>
          <g stroke="#fbf7ec" strokeOpacity="0.5" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 6">
            <path d="M88 55h50M92 131h40" />
          </g>
        </svg>

        <div className="mt-4 flex items-center justify-between border-t border-dashed border-sand pt-3">
          <span className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-500">
            06 items · Slot AM
          </span>
          <span className="font-mono text-[0.6875rem] tracking-tight text-brand-700">
            DON-1004
          </span>
        </div>
      </div>

      {/* Overlapping donation tag */}
      <div className="absolute -left-3 top-16 w-40 -rotate-6 sm:-left-8 sm:w-44">
        <GarmentTag
          eyebrow="Rewoven"
          rows={[
            ['Item', 'Sweater'],
            ['Size', 'M'],
            ['Condition', 'Good'],
          ]}
          note="A second life looks good on you."
          className="px-4 pb-4 text-left"
        />
      </div>

      {/* Circular stamp */}
      <div className="absolute -bottom-8 right-2 size-28 sm:-right-4 sm:size-32">
        <svg viewBox="0 0 120 120" className="size-full text-brand-800" role="presentation">
          <defs>
            <path id="rewoven-stamp" d="M60 14a46 46 0 1 1-0.01 0" fill="none" />
          </defs>
          <circle cx="60" cy="60" r="58" className="fill-cream" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 4" />
          <text fontSize="11.5" letterSpacing="2.5" className="fill-current font-mono uppercase">
            <textPath href="#rewoven-stamp">Clothes · Connect · People ·</textPath>
          </text>
          <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M46 54h28" strokeDasharray="3 2.4" />
            <path d="M49 60.5h22" strokeDasharray="2.2 2.6" />
            <path d="M46 67h28" strokeDasharray="3 2.4" />
            <path d="M54 46v28" strokeDasharray="3 2.4" />
            <path d="M66 46v28" strokeDasharray="3 2.4" />
          </g>
        </svg>
      </div>

      <p className="relative mt-4 text-right font-display text-sm italic leading-6 text-zinc-500">
        Reduce waste. Support communities.
        <br />
        Rewear tomorrow.
      </p>
    </div>
  )
}
