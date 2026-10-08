import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { GarmentIcon } from '../../../components/brand/GarmentIcon'
import { Reveal } from '../../../components/bits/Reveal'
import { buttonClass } from '../../../components/ui/buttonClass'
import { SectionLabel } from '../../../components/ui/SectionLabel'

const STEPS = [
  {
    index: '01',
    title: 'Tell us what you have',
    text: 'Share details and photos of the clothes you want to donate.',
    icon: 'Other' as const,
  },
  {
    index: '02',
    title: 'We pick it up',
    text: 'We coordinate a convenient collection from your location.',
    icon: 'Box' as const,
  },
  {
    index: '03',
    title: 'It finds a home',
    text: 'Your clothes are delivered to people and communities in need.',
    icon: 'Hanger' as const,
  },
]

export function HowItWorksSection() {
  return (
    <section className="border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="01" title="How it works" note="Simple steps. Real impact." />
        </Reveal>

        <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-6 lg:gap-10">
          {STEPS.map((step, index) => (
            <Reveal key={step.index} as="li" delay={index * 90} className="relative">
              <div className="flex items-center gap-4">
                <span className="flex size-16 items-center justify-center rounded-2xl border border-sand bg-cream text-brand-800 shadow-[0_10px_24px_-18px_rgba(29,51,37,0.5)]">
                  <GarmentIcon name={step.icon} className="size-9" />
                </span>
                <span className="font-display text-5xl font-semibold tracking-tight text-clay-500/80">
                  {step.index}
                </span>
              </div>
              {index < STEPS.length - 1 ? (
                <span aria-hidden="true" className="rule-stitch absolute left-[4.5rem] right-0 top-8 hidden md:block" />
              ) : null}
              <h3 className="mt-5 font-display text-xl font-semibold tracking-tight text-zinc-900">
                {step.title}
              </h3>
              <p className="mt-2 max-w-xs text-[0.9375rem] leading-7 text-zinc-600">{step.text}</p>
            </Reveal>
          ))}
        </ol>

        <Reveal delay={120} className="mt-12">
          <Link to="/how-it-works" className={buttonClass('secondary', 'md')}>
            See the full process
            <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
