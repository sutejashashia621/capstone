import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { buttonClass } from '../../components/ui/buttonClass'
import { usePageTitle } from '../../lib/hooks'
import { staggerStyle } from '../../lib/style'

const WHAT_IT_DOES = [
  {
    index: '01',
    title: 'Organised collection',
    text: 'Donations are requested with an address, a time slot and a photo record, so nothing depends on whoever happens to be free that day.',
  },
  {
    index: '02',
    title: 'Categorisation',
    text: 'Every batch is tagged by type, age group, size and condition — the detail recipient organisations actually need before they accept a delivery.',
  },
  {
    index: '03',
    title: 'Trackable handover',
    text: 'A donation moves through submitted, verified, pickup assigned, picked up and delivered, with each stage timestamped for the donor.',
  },
  {
    index: '04',
    title: 'Matched distribution (planned)',
    text: 'The plan is to route sorted batches to organisations that have asked for that specific mix. Today, staff record which organisation received each delivery.',
  },
]

const PRINCIPLES = [
  {
    title: 'Say only what is true',
    text: 'This prototype shows sample records and placeholder figures, clearly labelled. No partnerships, volumes or beneficiaries are invented.',
  },
  {
    title: 'Protect personal details',
    text: 'Email, phone and pickup addresses belong to the donor. They never appear in public views or in another donor’s account.',
  },
  {
    title: 'Make status obvious',
    text: 'A donation should never be a black box. Every stage has a name, a timestamp and a plain-language explanation.',
  },
  {
    title: 'Keep the interface usable',
    text: 'Works on a phone as well as a desktop, works with a keyboard, and keeps motion subtle enough for people who prefer reduced motion.',
  },
]

export function AboutPage() {
  usePageTitle('About · ClothRelay')

  return (
    <>
      <section className="border-b border-sand/70 bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-end">
            <div>
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
                About the project
              </p>
              <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-zinc-950 sm:text-5xl">
                Clothes are rarely the problem. Routing them is.
              </h1>
            </div>
            <p className="text-base leading-7 text-zinc-600 lg:pb-2">
              ClothRelay is a capstone project exploring how a small platform can sit between people
              with spare clothing and organisations that need a steady supply of it.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <h2 className="text-2xl font-semibold tracking-tighter text-zinc-900 sm:text-3xl">
                The problem it is designed to address
              </h2>
              <img
                src="/assets/about-clothing-donation.webp"
                alt="Folded sweaters and a ClothRelay donation box on a sunlit sorting table, with volunteers in green ClothRelay shirts behind"
                width={1536}
                height={1024}
                loading="lazy"
                className="mt-8 h-auto w-full rounded-2xl border border-sand/70"
              />
            </div>
            <div className="space-y-6 text-[0.9375rem] leading-7 text-zinc-600">
              <p>
                Households accumulate clothing faster than they spend it. Garments that still have
                years of wear are set aside because nobody in the house will use them again — and
                throwing them away feels wrong.
              </p>
              <p>
                At the other end, organisations that clothe people — NGOs, orphanages, old-age homes
                and neighbourhood groups — collect clothing irregularly. They often learn what is
                available only after it has already been gathered, by which point the sizes,
                conditions and quantities may not match what they can actually use.
              </p>
              <p>
                Connecting the two sides takes unglamorous work: someone has to receive the offer,
                check it, categorise it, store it briefly, and move it to a place where it is
                wanted. That is the gap ClothRelay is built around — a single flow for collection,
                categorisation and distribution, with a visible status trail for the person
                donating.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70 bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-2xl">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
              What the platform does
            </p>
            <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">
              Four moving parts.
            </h2>
          </div>

          <div className="mt-10 border-t border-sand">
            {WHAT_IT_DOES.map((item, index) => (
              <div
                key={item.index}
                className="stagger grid gap-3 border-b border-sand py-6 md:grid-cols-[4rem_1fr_1.6fr] md:gap-8"
                style={staggerStyle(index)}
              >
                <span className="font-mono text-sm text-brand-600">{item.index}</span>
                <h3 className="text-lg font-semibold tracking-tight text-zinc-900">{item.title}</h3>
                <p className="text-[0.9375rem] leading-7 text-zinc-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-900 sm:text-3xl">
                How we are building it
              </h2>
              <p className="mt-4 text-sm leading-6 text-zinc-600">
                The current release is a working prototype: a React frontend with an Express and
                PostgreSQL backend, run locally for evaluation. It is not deployed yet, and no real
                pickups or deliveries take place.
              </p>
            </div>
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {PRINCIPLES.map((principle, index) => (
                <div key={principle.title} className="stagger" style={staggerStyle(index)}>
                  <h3 className="text-[0.9375rem] font-semibold text-zinc-900">{principle.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-zinc-600">{principle.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-14 flex flex-col gap-4 rounded-2xl border border-sand bg-cream p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <h2 className="font-display text-xl font-semibold tracking-tight text-zinc-900">
                Have a question about the project?
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600">
                This is a student build for CSET400C — feedback is welcome.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link to="/contact" className={buttonClass('primary', 'md')}>
                Contact
              </Link>
              <Link to="/how-it-works" className={buttonClass('secondary', 'md')}>
                How it works
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
