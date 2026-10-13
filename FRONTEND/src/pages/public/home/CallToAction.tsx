import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'
import { TornEdge } from '../../../components/brand/TornEdge'
import { WovenMark } from '../../../components/brand/WovenMark'
import { buttonClass } from '../../../components/ui/buttonClass'
import { donateCta } from '../../../lib/navigation'

export function CallToAction() {
  const { user } = useAuth()

  return (
    <>
      <TornEdge className="text-brand-900" />
      <section className="bg-brand-900 text-white">
      <div className="weave-bg-light mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel index="04" title="Make a difference" tone="light" />
        </Reveal>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <Reveal>
            <h2 className="max-w-2xl font-display text-3xl font-semibold leading-[1.08] tracking-tight text-cream sm:text-5xl">
              There is probably a pile of clothes waiting for{' '}
              <span className="italic text-clay-200">a better home</span>.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-white/70">
              List them once. Pick a time. Follow the trail from your cupboard to the organisation
              that receives them.
            </p>
          </Reveal>

          <Reveal delay={140}>
            <div className="flex flex-col gap-3 sm:flex-row lg:justify-end">
              <Link to={donateCta(user?.role, Boolean(user)).to} className={buttonClass('light', 'lg')}>
                {donateCta(user?.role, Boolean(user)).label}
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
              <Link to="/how-it-works" className={buttonClass('light-outline', 'lg')}>
                How It Works
              </Link>
            </div>
            <WovenMark className="mt-8 size-9 text-white/25 lg:ml-auto" />
          </Reveal>
        </div>
      </div>
    </section>
    </>
  )
}
