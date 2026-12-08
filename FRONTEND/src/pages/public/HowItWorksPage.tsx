import { ArrowRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { buttonClass } from '../../components/ui/buttonClass'
import { SectionHeading } from '../../components/ui/SectionHeading'
import { useAuth } from '../../context/auth-context'
import { usePageTitle } from '../../lib/hooks'
import { donateCta } from '../../lib/navigation'
import { staggerStyle } from '../../lib/style'

const STEPS = [
  {
    title: 'Create your account',
    owner: 'You',
    text: 'Sign up with your name, email and phone number. The account keeps your donations, addresses and status history in one place.',
  },
  {
    title: 'Add the clothes you want to donate',
    owner: 'You',
    text: 'Choose the clothing type, gender, age group, size and condition, then enter how many pieces you are giving. A short description helps the sorting team later.',
  },
  {
    title: 'Upload photographs',
    owner: 'You',
    text: 'Add a few clear photos of the clothes. Photos let the team verify the batch before anyone travels to your address, and they stay attached to the donation.',
  },
  {
    title: 'Categorise everything',
    owner: 'You',
    text: 'Each batch is tagged by type, gender, age group, size and condition, so the team knows what it contains before anyone collects it.',
  },
  {
    title: 'Provide pickup details',
    owner: 'You',
    text: 'Enter the full pickup address, any instructions for the pickup team, a preferred date and a time slot. Your details are shown only to you and to ClothRelay’s pickup staff and administrators.',
  },
  {
    title: 'Pickup from your door',
    owner: 'ClothRelay',
    text: 'The donation moves to pickup assigned, then picked up. You can watch each stage with timestamps in your dashboard — no calls needed to find out what is happening.',
  },
  {
    title: 'Sorting and categorisation',
    owner: 'ClothRelay',
    text: 'Collected clothes are checked against the photos you uploaded, cleaned up where needed, and sorted into type, size and condition groups.',
  },
  {
    title: 'Distribution to recipients',
    owner: 'ClothRelay',
    text: 'When the batch is handed over, staff mark the donation delivered and record the receiving organisation on your timeline. Matching batches to organisations’ requests is planned for a later version.',
  },
]

const SIDES = [
  {
    heading: 'What you should keep ready',
    items: [
      'The clothes themselves — washed, dry and folded',
      'One or two photos of the batch',
      'A full pickup address with a PIN code',
      'A date and time slot when someone is home',
    ],
  },
  {
    heading: 'What happens after handover',
    items: [
      'The batch is checked against your photo record',
      'Items are sorted by type, size and condition',
      'Recipient requests matched to sorted batches (planned)',
      'Your donation timeline is closed with a delivery note',
    ],
  },
]

export function HowItWorksPage() {
  usePageTitle('How it works · ClothRelay')
  const { user } = useAuth()

  return (
    <>
      <section className="border-b border-sand/70 bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-end">
            <div>
              <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
                The complete process
              </p>
              <h1 className="mt-4 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-zinc-950 sm:text-5xl">
                From your cupboard to an organisation that needs it.
              </h1>
            </div>
            <p className="text-base leading-7 text-zinc-600 lg:pb-2">
              Eight stages, two of them yours. This page walks through the entire flow so you know
              what happens before, during and after you press submit — written for someone who has
              never used a donation platform before.
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70">
        <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <ol>
            {STEPS.map((step, index) => {
              const last = index === STEPS.length - 1
              return (
                <li
                  key={step.title}
                  className="stagger grid grid-cols-[2.5rem_1fr] gap-x-5 pb-9 last:pb-0 md:grid-cols-[3.5rem_1fr] md:gap-x-8"
                  style={staggerStyle(Math.min(index, 6))}
                >
                  <div className="flex flex-col items-center">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-brand-300 bg-cream font-mono text-xs text-brand-700">
                      {index + 1}
                    </span>
                    {!last ? <span className="mt-2 w-px flex-1 bg-sand" aria-hidden="true" /> : null}
                  </div>
                  <div className="min-w-0 pb-1">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h2 className="text-lg font-semibold tracking-tight text-zinc-900 sm:text-xl">
                        {step.title}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[0.625rem] uppercase tracking-[0.14em] ${
                          step.owner === 'You'
                            ? 'bg-brand-50 text-brand-700'
                            : 'bg-parchment text-zinc-500'
                        }`}
                      >
                        {step.owner === 'You' ? 'You do this' : 'We do this'}
                      </span>
                    </div>
                    <p className="mt-2 max-w-2xl text-[0.9375rem] leading-7 text-zinc-600">
                      {step.text}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>

          <div className="mt-14 grid gap-4 md:grid-cols-2">
            {SIDES.map((side, index) => (
              <div
                key={side.heading}
                className="stagger rounded-2xl border border-sand bg-cream p-6 sm:p-7"
                style={staggerStyle(index)}
              >
                <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                  {side.heading}
                </h2>
                <ul className="mt-4 space-y-3">
                  {side.items.map((item) => (
                    <li key={item} className="flex gap-3 text-sm leading-6 text-zinc-600">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-sand/70 bg-cream">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <SectionHeading
            eyebrow="Ready?"
            title="Try the flow yourself."
            description="The prototype runs entirely in your browser — create an account, submit a donation and watch the status trail move."
          />
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link to={donateCta(user?.role, Boolean(user)).to} className={buttonClass('primary', 'lg')}>
              {donateCta(user?.role, Boolean(user)).label}
              <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
            </Link>
            <Link to="/contact" className={buttonClass('secondary', 'lg')}>
              Ask a question
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
