import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { Reveal } from '../../../components/bits/Reveal'
import { buttonClass } from '../../../components/ui/buttonClass'

export function CallToAction() {
  const { user } = useAuth()

  return (
    <section className="bg-brand-900 text-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <Reveal>
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-200">
              Start here
            </p>
            <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-[1.08] tracking-tighter sm:text-5xl">
              There is probably a pile of clothes waiting for a better home.
            </h2>
            <p className="mt-5 max-w-xl text-base leading-7 text-brand-100/75">
              List them once. Pick a time. Follow the trail from your cupboard to the organisation
              that receives them.
            </p>
          </Reveal>

          <Reveal delay={140} className="flex flex-col gap-3 sm:flex-row lg:justify-end">
            <Link to={user ? '/app/donate' : '/signup'} className={buttonClass('light', 'lg')}>
              Donate Clothes
              <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
            </Link>
            <Link to="/how-it-works" className={buttonClass('light-outline', 'lg')}>
              How It Works
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
