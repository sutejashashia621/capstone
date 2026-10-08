import { MagnifyingGlass, Package, Truck } from '@phosphor-icons/react'
import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'
import { WovenMark } from '../../../components/brand/WovenMark'

const REASONS = [
  {
    icon: Package,
    title: 'Clothes sit idle long before they are worn out',
    text: 'Wardrobes fill up faster than they empty. A jacket that no longer fits you is still entirely wearable for someone else.',
  },
  {
    icon: MagnifyingGlass,
    title: 'Those who need clothes rarely know where to ask',
    text: 'Recipient organisations run on small budgets and ad-hoc collections. Finding them, and matching what they need, is slow work.',
  },
  {
    icon: Truck,
    title: 'Handing clothes over needs coordination',
    text: 'One-off giveaways depend on free time, transport and trust. A scheduled pickup with a clear status trail removes that friction.',
  },
]

/** Hanging rail illustration — line work over a paper card. */
function RailArt() {
  return (
    <svg viewBox="0 0 340 250" className="h-auto w-full" role="presentation">
      <rect x="8" y="8" width="324" height="234" rx="14" fill="#fbf7ec" />
      <rect x="8" y="8" width="324" height="234" rx="14" fill="none" stroke="#d9cba8" strokeWidth="2" />
      <path d="M30 34h280" stroke="#233d2b" strokeWidth="5" strokeLinecap="round" />
      <path d="M30 34v-8M310 34v-8" stroke="#233d2b" strokeWidth="5" strokeLinecap="round" />

      <g stroke="#233d2b" strokeWidth="2.5" strokeLinecap="round" fill="none">
        <path d="M80 34c0-8 12-7 12 1" />
        <path d="M92 35 68 52h48L92 35Z" />
        <path d="M156 34c0-8 12-7 12 1" />
        <path d="M168 35l-24 17h48l-24-17Z" />
        <path d="M232 34c0-8 12-7 12 1" />
        <path d="M244 35l-24 17h48l-24-17Z" />
      </g>

      <g strokeLinejoin="round">
        <path d="M72 52h36l-4 78H76l-4-78Z" fill="#b95c2e" />
        <path d="M150 52h34l6 96h-46l6-96Z" fill="#6d9370" />
        <path d="M224 52h38l-8 62h-22l-8-62Z" fill="#eae0c9" stroke="#d9cba8" strokeWidth="2" />
        <path d="M150 84h34" stroke="#fbf7ec" strokeWidth="2.5" strokeDasharray="1 6" strokeLinecap="round" />
        <path d="M72 120h36" stroke="#fbf7ec" strokeOpacity="0.55" strokeWidth="2.5" strokeDasharray="1 6" strokeLinecap="round" />
      </g>

      <g>
        <rect x="248" y="150" width="66" height="66" rx="6" fill="#f1e7d0" stroke="#d9cba8" strokeWidth="2" />
        <circle cx="281" cy="158" r="4" fill="#1d3325" />
        <text x="281" y="180" textAnchor="middle" fontSize="8" letterSpacing="1.5" fill="#233d2b" fontFamily="monospace">SUSTAINABLE</text>
        <text x="281" y="191" textAnchor="middle" fontSize="8" letterSpacing="1.5" fill="#233d2b" fontFamily="monospace">CLOTHES,</text>
        <text x="281" y="202" textAnchor="middle" fontSize="8" letterSpacing="1.5" fill="#233d2b" fontFamily="monospace">STRONGER</text>
      </g>
    </svg>
  )
}

export function WhySection() {
  return (
    <section className="bg-brand-900 text-white">
      <div className="weave-bg-light mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="02" title="Why Rewoven" tone="light" note="Small steps. Shared wardrobes." />
        </Reveal>

        <div className="mt-10 grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <Reveal>
              <h2 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight text-cream sm:text-5xl">
                Small closets.
                <br />
                <span className="italic text-clay-200">Bigger possibilities.</span>
              </h2>
            </Reveal>

            <ul className="mt-10">
              {REASONS.map((reason, index) => (
                <Reveal key={reason.title} as="li" delay={index * 90}>
                  <div className="flex gap-5 border-t border-white/15 py-6">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/5 text-clay-200">
                      <reason.icon className="size-5" weight="regular" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-semibold tracking-tight text-cream">
                        {reason.title}
                      </h3>
                      <p className="mt-1.5 max-w-md text-sm leading-6 text-white/70">{reason.text}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>

          <Reveal delay={140}>
            <div className="relative">
              <RailArt />
              <WovenMark className="absolute -left-4 -top-4 size-10 rotate-12 text-clay-300" />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
