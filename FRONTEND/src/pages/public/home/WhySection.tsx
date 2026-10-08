import { MagnifyingGlass, Package, Truck } from '@phosphor-icons/react'
import { CountUp } from '../../../components/bits/CountUp'
import { Reveal } from '../../../components/bits/Reveal'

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

const SAMPLE_FIGURES = [
  { label: 'Items pledged', value: 1284, width: '78%' },
  { label: 'Pickups scheduled this week', value: 36, width: '44%' },
  { label: 'Batches sorted last month', value: 218, width: '63%' },
]

export function WhySection() {
  return (
    <section className="border-b border-zinc-200/70 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <Reveal>
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
                Why it matters
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tighter text-zinc-900 sm:text-4xl">
                Clothing waste and clothing need exist in the same city.
              </h2>
              <p className="mt-5 text-base leading-7 text-zinc-600">
                The gap is rarely goodwill — it is organisation. Someone has to collect, check,
                categorise and move clothes to the places where they are actually required.
              </p>
            </Reveal>

            <ul className="mt-9 space-y-7">
              {REASONS.map((reason, index) => (
                <Reveal key={reason.title} as="li" delay={index * 90} className="flex gap-4">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 text-brand-700">
                    <reason.icon className="size-5" weight="regular" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-[0.9375rem] font-semibold text-zinc-900">{reason.title}</h3>
                    <p className="mt-1.5 text-sm leading-6 text-zinc-600">{reason.text}</p>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-7">
            <Reveal delay={120} y={20}>
              <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-6 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                      Dashboard metrics
                    </p>
                    <h3 className="mt-2 text-lg font-semibold tracking-tight text-zinc-900">
                      What the numbers will look like
                    </h3>
                  </div>
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-amber-700">
                    Illustrative
                  </span>
                </div>

                <dl className="mt-7 space-y-6">
                  {SAMPLE_FIGURES.map((figure) => (
                    <div key={figure.label}>
                      <div className="flex items-baseline justify-between gap-4">
                        <dt className="text-sm text-zinc-600">{figure.label}</dt>
                        <dd className="font-mono text-2xl tracking-tight text-zinc-900">
                          <CountUp
                            value={figure.value}
                            format={(n) => n.toLocaleString('en-US')}
                          />
                        </dd>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200">
                        <div className="h-full rounded-full bg-brand-600/70" style={{ width: figure.width }} />
                      </div>
                    </div>
                  ))}
                </dl>

                <p className="mt-7 border-t border-zinc-200 pt-5 text-xs leading-5 text-zinc-500">
                  These are placeholder figures used to demonstrate layout. The prototype makes no
                  claims about real donation volumes, partners or beneficiaries.
                </p>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  )
}
