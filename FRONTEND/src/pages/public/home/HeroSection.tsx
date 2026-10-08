import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { staggerStyle } from '../../../lib/style'
import { HeroArt } from '../../../components/brand/HeroArt'
import { BlurText } from '../../../components/bits/BlurText'
import { Magnet } from '../../../components/bits/Magnet'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Eyebrow } from '../../../components/ui/SectionHeading'

const FLOW = [
  { index: '01', label: 'List clothes' },
  { index: '02', label: 'Schedule pickup' },
  { index: '03', label: 'Sorted & delivered' },
]

export function HeroSection() {
  const { user } = useAuth()

  return (
    <section className="border-b border-zinc-200/70">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-24">
          <div className="stagger" style={staggerStyle(0)}>
            <Eyebrow>Clothing donation, organised</Eyebrow>
            <BlurText
              text="Give your unused clothes a second life."
              accent="a second life."
              accentClassName="text-brand-700"
              className="mt-5 text-[2.5rem] font-semibold leading-[1.04] tracking-tighter text-zinc-950 sm:text-6xl lg:text-[3.75rem]"
            />
            <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600">
              Most of us have a pile of clothes we will never wear again — and no easy way to pass
              them on. Rewoven lets you list what you no longer need, add photos, and hand it over at
              your door. We sort each batch and route it to organisations that can use it.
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

            <dl className="mt-10 grid max-w-lg grid-cols-3 border-t border-zinc-200 pt-5">
              {FLOW.map((item, index) => (
                <div key={item.index} className={index > 0 ? 'border-l border-zinc-200 pl-4' : 'pr-4'}>
                  <dt className="font-mono text-[0.6875rem] tracking-[0.16em] text-brand-600">
                    {item.index}
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-zinc-800">{item.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="stagger" style={staggerStyle(1)}>
            <HeroArt />
          </div>
        </div>
      </div>
    </section>
  )
}
