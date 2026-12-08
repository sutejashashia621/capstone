import { useState } from 'react'
import { ArrowRight, Play } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/auth-context'
import { CountUp } from '../../../components/bits/CountUp'
import WarpText from '../../../components/bits/WarpText'
import { buttonClass } from '../../../components/ui/buttonClass'
import { Eyebrow } from '../../../components/ui/SectionHeading'
import { IMPACT_STATS } from '../../../lib/impact'
import { donateCta } from '../../../lib/navigation'

export function HeroSection() {
  const { user } = useAuth()
  // The static <em> always renders (a11y, layout, no-WebGL / reduced-motion
  // fallback) and only turns transparent once the WebGL overlay has drawn.
  const [warped, setWarped] = useState(false)

  return (
    <section className="overflow-hidden border-b border-sand/60 bg-hero-beige">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 py-14 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-2 lg:py-20 lg:pb-16">
          <div>
            <Eyebrow>People × Clothes × Brighter tomorrows</Eyebrow>
            <h1 className="mt-5 font-display text-5xl font-semibold leading-[1.02] tracking-tight text-zinc-950 sm:text-6xl lg:text-[4.25rem]">
              Give your
              <br />
              unused clothes
              <br />
              <span className="relative inline-block">
                <em
                  className={`font-medium italic ${warped ? 'text-transparent' : 'text-brand-800'}`}
                >
                  a second life.
                </em>
                <span aria-hidden="true">
                  <WarpText
                    text="a second life."
                    color="currentColor"
                    className="text-brand-800"
                    fontSize="inherit"
                    fontFamily="inherit"
                    fontWeight={500}
                    fontStyle="italic"
                    letterSpacing="inherit"
                    lineHeight="inherit"
                    fitWidth={1}
                    fitHeight={1}
                    warpStrength={0.06}
                    warpScale={1.7}
                    speed={0.2}
                    pointerInfluence={0.5}
                    pointerStrength={0.45}
                    refraction={0.015}
                    ripple
                    // Overlay the static line (with padding so the warp isn't
                    // clipped) and drop the component's 220px min-height.
                    style={{
                      position: 'absolute',
                      inset: '-0.2em -0.15em',
                      width: 'auto',
                      minHeight: 0,
                    }}
                    onReady={() => setWarped(true)}
                    onError={() => setWarped(false)}
                  />
                </span>
              </span>
            </h1>
            <p className="mt-6 max-w-[23rem] text-lg leading-8 text-zinc-600">
              Donate. We collect. They find a home. Together, we reduce waste and
              support communities in need.
            </p>

            <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
              <Link to={donateCta(user?.role, Boolean(user)).to} className={buttonClass('primary', 'lg')}>
                {donateCta(user?.role, Boolean(user)).label}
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

          <div className="relative pb-8 lg:-ml-10 lg:-mr-10 lg:mt-0 lg:translate-y-10 lg:pb-0">
            {/* The artwork carries its own paper textures, botanicals, paint,
                garment tag and stamp on a cream ground matching the page, so
                it renders plainly with no mask, blend mode or filter. */}
            <div className="relative mx-auto w-full max-w-[34rem] lg:max-w-none">
              <img
                src="/assets/hero-cutout.webp"
                alt="Folded donated sweaters with a ClothRelay kraft-paper garment tag, botanical illustrations, torn paper, paint textures and a circular clothes-connect-people stamp"
                className="h-auto w-full"
                loading="eager"
              />
            </div>
            <p className="mt-2 text-right font-display text-xs italic leading-snug text-zinc-600 sm:text-sm">
              Reduce waste. Support communities. Rewear tomorrow.
            </p>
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
        <p className="-mt-4 pb-8 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
          Sample figures for this prototype, not measured results
        </p>
      </div>
    </section>
  )
}
