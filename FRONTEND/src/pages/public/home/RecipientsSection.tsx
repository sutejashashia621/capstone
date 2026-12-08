import { Reveal } from '../../../components/bits/Reveal'
import { GarmentIcon, type GarmentIconName } from '../../../components/brand/GarmentIcon'
import { SectionLabel } from '../../../components/ui/SectionLabel'

const RECIPIENTS: { icon: GarmentIconName; title: string; text: string; points: string[]; dark: boolean }[] = [
  {
    icon: 'Box',
    title: 'NGOs',
    text: 'Registered organisations that run relief drives, community wardrobes and relief workshops. They tell us the sizes and categories they can put to use, so that donated batches can be matched instead of dumped (planned).',
    points: ['Size and category wish-lists', 'Batch-level delivery notes'],
    dark: true,
  },
  {
    icon: 'Sweater',
    title: 'Orphanages',
    text: 'Homes that clothe children year-round and need steady, size-appropriate stock as kids outgrow everything quickly.',
    points: [],
    dark: false,
  },
  {
    icon: 'Jacket',
    title: 'Old-age homes',
    text: 'Resident care homes that need warm layers, easy fastenings and clean everyday wear in adult and senior sizes.',
    points: [],
    dark: false,
  },
  {
    icon: 'Hanger',
    title: 'Community organisations',
    text: 'Self-help groups, student clubs and neighbourhood collectives that run local distribution. They are often the fastest route from a sorted batch to a household that needs it.',
    points: ['Local, low-cost distribution', 'Seasonal collection drives'],
    dark: false,
  },
]

export function RecipientsSection() {
  return (
    <section className="border-b border-sand/60">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel
            title="Where donations go"
            note="Planned recipients"
          />
        </Reveal>

        <Reveal>
          <div className="mt-8 max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
              Sorted clothes, for the organisations that{' '}
              <span className="italic text-brand-800">need them</span>.
            </h2>
            <p className="mt-4 text-base leading-7 text-zinc-600">
              ClothRelay plans to work with a spread of recipient organisations. This is the structure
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
              className={`flex flex-col rounded-2xl border p-7 transition-colors duration-300 ${
                recipient.dark
                  ? 'border-brand-950 bg-brand-900 md:col-span-2'
                  : 'border-sand/70 bg-cream hover:border-brand-300 md:col-span-1'
              } ${recipient.title === 'Community organisations' ? 'md:col-span-2' : ''}`}
            >
              <span
                className={`flex size-12 items-center justify-center rounded-xl border ${
                  recipient.dark
                    ? 'border-white/15 bg-white/10 text-clay-200'
                    : 'border-sand bg-paper text-brand-800'
                }`}
              >
                <GarmentIcon name={recipient.icon} className="size-7" />
              </span>
              <h3
                className={`mt-5 font-display text-xl font-semibold tracking-tight ${
                  recipient.dark ? 'text-cream' : 'text-zinc-900'
                }`}
              >
                {recipient.title}
              </h3>
              <p className={`mt-2.5 text-sm leading-6 ${recipient.dark ? 'text-white/70' : 'text-zinc-600'}`}>
                {recipient.text}
              </p>
              {recipient.points.length > 0 ? (
                <ul
                  className={`mt-5 space-y-2 border-t border-dashed pt-4 ${
                    recipient.dark ? 'border-white/15' : 'border-sand'
                  }`}
                >
                  {recipient.points.map((point) => (
                    <li
                      key={point}
                      className={`font-mono text-[0.6875rem] uppercase tracking-[0.12em] ${
                        recipient.dark ? 'text-clay-200/80' : 'text-zinc-500'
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
