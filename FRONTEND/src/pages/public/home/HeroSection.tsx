import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { BlurText } from '../../../components/bits/BlurText'
import { CountUp } from '../../../components/bits/CountUp'
import { Magnet } from '../../../components/bits/Magnet'
import { HeroArt } from '../../../components/brand/HeroArt'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Eyebrow } from '../../../components/ui/SectionHeading'
import { IMPACT_STATS } from '../../../lib/impact'

export function HeroSection() {
  const { user } = useAuth()

  return (
    <section className="overflow-hidden border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10 lg:py-20">
          <div>
            <Eyebrow>People × Clothes × Brighter tomorrows</Eyebrow>
            <BlurText
              text="Give your unused clothes a second life."
              accent="a second life."
              accentClassName="italic text-brand-800"
              className="mt-5 font-display text-5xl font-semibold leading-[1.02] tracking-tight text-zinc-950 sm:text-6xl lg:text-[4.25rem]"
            />
            <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600">
              Donate. We collect. They find a home. Together, we reduce waste and
              support communities in need.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Magnet>
                <Link to={user ? '/app/donate' : '/signup'} className={buttonClass('primary', 'lg')}>
                  Donate Clothes
                  <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
                </Link>
              </Magnet>
              <Link to="/how-it-works" className={buttonClass('secondary', 'lg')}>
                How It Works
              </Link>
            </div>
          </div>

          <div className="pb-8 lg:pb-4">
            <HeroArt />
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-6 border-t border-dashed border-sand py-8 sm:grid-cols-3 sm:gap-8">
          {IMPACT_STATS.map((stat) => (
            <div key={stat.label} className="flex items-baseline gap-4">
              <dt className="order-2 max-w-[11rem] font-mono text-[0.6875rem] uppercase leading-5 tracking-[0.16em] text-zinc-500">
                {stat.label}
              </dt>
              <dd className="order-1 font-display text-4xl font-semibold tracking-tight text-zinc-900 sm:text-[2.75rem]">
                <CountUp value={stat.value} format={(n) => n.toLocaleString('en-US')} duration={1200} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
