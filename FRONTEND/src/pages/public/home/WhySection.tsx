import { Eye, Recycle, Truck, UsersThree } from '@phosphor-icons/react'
import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'
import { TornEdge } from '../../../components/brand/TornEdge'

const REASONS = [
  {
    icon: Recycle,
    title: 'Reduce textile waste',
    text: 'Give good clothes a longer life.',
  },
  {
    icon: UsersThree,
    title: 'Support communities',
    text: 'Help people who need it most.',
  },
  {
    icon: Truck,
    title: 'Simple and convenient',
    text: 'We handle the logistics.',
  },
  {
    icon: Eye,
    title: 'Transparent and trustworthy',
    text: 'See the impact of your donations.',
  },
]

export function WhySection() {
  return (
    <>
      <TornEdge className="text-brand-900" />
      <section className="bg-brand-900 text-white">
      <div className="weave-bg-light mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="02" title="Why ClothRelay" tone="light" note="Small steps. Shared wardrobes." />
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
                  <div className="flex items-center gap-5 border-t border-white/15 py-5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/5 text-cream">
                      <reason.icon className="size-5" weight="regular" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-[0.9375rem] font-semibold tracking-tight text-cream">
                        {reason.title}
                      </h3>
                      <p className="mt-0.5 text-sm leading-6 text-white/65">{reason.text}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </ul>
          </div>

          <Reveal delay={140} className="h-full">
            <img
              src="/assets/wardrobe.jpg"
              alt="Donated clothes hanging on wooden hangers in their next wardrobe"
              loading="lazy"
              className="h-72 w-full object-cover object-top sm:h-96 lg:h-full lg:min-h-[26rem]"
            />
          </Reveal>
        </div>
      </div>
    </section>
      <TornEdge flip className="text-brand-900" />
    </>
  )
}
