import { ArrowRight, Play } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { CountUp } from '../../../components/bits/CountUp'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Eyebrow } from '../../../components/ui/SectionHeading'
import { IMPACT_STATS } from '../../../lib/impact'

export function HeroSection() {
  const { user } = useAuth()

  return (
    <section className="overflow-hidden border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[0.94fr_1.06fr] lg:gap-6 lg:py-20">
          <div>
            <Eyebrow>People × Clothes × Brighter tomorrows</Eyebrow>
            <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.02] tracking-tight text-zinc-950 sm:text-6xl lg:text-[4.25rem]">
              Give your
              <br />
              unused clothes
              <br />
              <em className="font-medium italic text-brand-800">a second life.</em>
            </h1>
            <p className="mt-6 max-w-[23rem] text-lg leading-8 text-zinc-600">
              Donate. We collect. They find a home. Together, we reduce waste and
              support communities in need.
            </p>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <Link to={user ? '/app/donate' : '/signup'} className={buttonClass('primary', 'lg')}>
                Donate Clothes
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
              <Link
                to="/how-it-works"
                className="group inline-flex items-center gap-2.5 rounded-lg px-2 py-2 text-[0.9375rem] font-medium text-zinc-900 transition-colors hover:text-brand-800"
              >
                How it works
                <span className="flex size-8 items-center justify-center rounded-full border border-zinc-900/70 transition-colors duration-200 group-hover:border-brand-700 group-hover:bg-brand-700 group-hover:text-cream">
                  <Play className="size-3.5" weight="fill" aria-hidden="true" />
                </span>
              </Link>
            </div>
          </div>

          <div className="relative pb-8 lg:-ml-8 lg:-mr-6 lg:-mt-14 lg:pb-0">
            <img
              src="/assets/hero-collage-cutout.png"
              alt="Folded donated sweaters with a Rewoven garment tag, botanicals and paper-collage background"
              className="mx-auto h-auto w-full max-w-[30rem] object-contain lg:max-w-none"
              loading="eager"
            />
          </div>
        </div>

        <dl className="grid grid-cols-1 gap-6 border-t border-sand py-8 sm:grid-cols-3 sm:gap-8">
          {IMPACT_STATS.map((stat) => (
            <div key={stat.label}>
              <dd className="font-display text-4xl font-semibold tracking-tight text-zinc-900 sm:text-[2.75rem]">
                <CountUp value={stat.value} format={(n) => n.toLocaleString('en-US')} duration={1200} />
              </dd>
              <dt className="mt-1 font-mono text-[0.6875rem] uppercase leading-5 tracking-[0.16em] text-zinc-500">
                {stat.label}
              </dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
