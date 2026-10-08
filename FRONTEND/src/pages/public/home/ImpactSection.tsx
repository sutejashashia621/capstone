import { CountUp } from '../../../components/bits/CountUp'
import { Reveal } from '../../../components/bits/Reveal'
import { GarmentTag } from '../../../components/brand/GarmentTag'
import { SectionLabel } from '../../../components/ui/SectionLabel'
import { IMPACT_STATS } from '../../../lib/impact'

/** Sorted-pile illustration — the journey's end, ready for matching. */
function PileArt() {
  return (
    <svg viewBox="0 0 320 240" className="h-auto w-full" role="presentation">
      <rect x="10" y="10" width="300" height="220" rx="14" fill="#eae0c9" />
      <ellipse cx="160" cy="200" rx="110" ry="10" fill="#1d3325" opacity="0.12" />
      <g strokeLinejoin="round">
        <rect x="55" y="160" width="210" height="36" rx="9" fill="#233d2b" />
        <rect x="66" y="126" width="188" height="36" rx="9" fill="#fbf7ec" stroke="#d9cba8" strokeWidth="2.5" />
        <rect x="58" y="92" width="204" height="36" rx="9" fill="#b95c2e" />
        <rect x="74" y="58" width="172" height="36" rx="9" fill="#6d9370" />
        <rect x="92" y="26" width="136" height="34" rx="9" fill="#f1e7d0" stroke="#d9cba8" strokeWidth="2.5" />
      </g>
      <path d="M160 26v170" stroke="#101f15" strokeOpacity="0.12" strokeWidth="8" />
      <g stroke="#101f15" strokeOpacity="0.14" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="1 6">
        <path d="M84 109h48M90 143h40M82 177h56" />
      </g>
      <g stroke="#fbf7ec" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 6">
        <path d="M104 75h44M116 43h40" />
      </g>
    </svg>
  )
}

export function ImpactSection() {
  return (
    <section className="border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel
            index="03"
            title="Real impact"
            note="Clothes today. Brighter tomorrows."
          />
        </Reveal>

        <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
          <Reveal className="relative">
            <PileArt />
            <div className="absolute -bottom-6 left-4 w-48 -rotate-3 sm:left-8">
              <GarmentTag
                eyebrow="Sorted"
                title="Ready to match"
                note="Every batch finds its shelf."
                className="px-4 pb-4"
              />
            </div>
          </Reveal>

          <div className="pt-2 lg:pt-8">
            <Reveal>
              <blockquote className="font-display text-3xl font-medium leading-[1.2] tracking-tight text-zinc-900 sm:text-4xl">
                “Your donated clothes bring warmth, dignity and{" "}
                <span className="italic text-brand-800">new beginnings</span>.”
              </blockquote>
              <p className="mt-4 font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-zinc-400">
                — Rewoven
              </p>
            </Reveal>

            <dl className="mt-10">
              {IMPACT_STATS.map((stat, index) => (
                <Reveal key={stat.label} as="div" delay={index * 80}>
                  <div className="flex items-baseline justify-between gap-6 border-t border-dashed border-sand py-5">
                    <dt className="max-w-[14rem] text-sm leading-6 text-zinc-600">{stat.label}</dt>
                    <dd className="font-display text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl">
                      <CountUp
                        value={stat.value}
                        format={(n) => n.toLocaleString('en-US')}
                      />
                    </dd>
                  </div>
                </Reveal>
              ))}
            </dl>

            <Reveal delay={120}>
              <p className="mt-6 text-xs leading-5 text-zinc-500">
                Illustrative figures used to demonstrate layout — they will be replaced by
                backend-driven values.
              </p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
