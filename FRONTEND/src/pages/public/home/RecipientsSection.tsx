import { Baby, Buildings, Heart, UsersThree } from '@phosphor-icons/react'
import { Reveal } from '../../../components/bits/Reveal'

const RECIPIENTS = [
  {
    icon: Buildings,
    title: 'NGOs',
    text: 'Registered organisations that run relief drives, community wardrobes and relief workshops. They tell us the sizes and categories they can put to use, so donated batches are matched instead of dumped.',
    points: ['Size and category wish-lists', 'Batch-level delivery notes'],
    dark: true,
  },
  {
    icon: Baby,
    title: 'Orphanages',
    text: 'Homes that clothe children year-round and need steady, size-appropriate stock as kids outgrow everything quickly.',
    points: [],
    dark: false,
  },
  {
    icon: Heart,
    title: 'Old-age homes',
    text: 'Resident care homes that need warm layers, easy fastenings and clean everyday wear in adult and senior sizes.',
    points: [],
    dark: false,
  },
  {
    icon: UsersThree,
    title: 'Community organisations',
    text: 'Self-help groups, student clubs and neighbourhood collectives that run local distribution. They are often the fastest route from a sorted batch to a household that needs it.',
    points: ['Local, low-cost distribution', 'Seasonal collection drives'],
    dark: false,
  },
]

export function RecipientsSection() {
  return (
    <section className="border-b border-zinc-200/70">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <div className="max-w-2xl">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
              Where donations go
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tighter text-zinc-900 sm:text-4xl">
              Sorted clothes, matched to the organisations that asked for them.
            </h2>
            <p className="mt-4 text-base leading-7 text-zinc-600">
              Rewoven plans to work with a spread of recipient organisations. This is the structure
              the platform is being built around — no partnerships are being claimed here.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {RECIPIENTS.map((recipient, index) => (
            <Reveal
              key={recipient.title}
              as="article"
              delay={index * 90}
              className={`flex flex-col rounded-3xl border p-7 transition-colors duration-300 ${
                recipient.dark
                  ? 'border-brand-800 bg-brand-900 md:col-span-2'
                  : 'border-zinc-200 bg-white hover:border-brand-300 md:col-span-1'
              } ${recipient.title === 'Community organisations' ? 'md:col-span-2' : ''}`}
            >
              <span
                className={`flex size-10 items-center justify-center rounded-2xl border ${
                  recipient.dark ? 'border-white/15 bg-white/10 text-brand-100' : 'border-zinc-200 bg-zinc-50 text-brand-700'
                }`}
              >
                <recipient.icon className="size-5" weight="regular" aria-hidden="true" />
              </span>
              <h3
                className={`mt-5 text-xl font-semibold tracking-tight ${
                  recipient.dark ? 'text-white' : 'text-zinc-900'
                }`}
              >
                {recipient.title}
              </h3>
              <p className={`mt-2.5 text-sm leading-6 ${recipient.dark ? 'text-brand-100/75' : 'text-zinc-600'}`}>
                {recipient.text}
              </p>
              {recipient.points.length > 0 ? (
                <ul
                  className={`mt-5 space-y-2 border-t pt-4 ${
                    recipient.dark ? 'border-white/15' : 'border-zinc-200'
                  }`}
                >
                  {recipient.points.map((point) => (
                    <li
                      key={point}
                      className={`font-mono text-[0.6875rem] uppercase tracking-[0.12em] ${
                        recipient.dark ? 'text-brand-200/80' : 'text-zinc-500'
                      }`}
                    >
                      {point}
                    </li>
                  ))}
                </ul>
              ) : null}
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
