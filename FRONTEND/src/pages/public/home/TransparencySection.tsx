import { LockKey } from '@phosphor-icons/react'
import { StatusTimeline } from '../../../components/donation/StatusDisplay'
import { Reveal } from '../../../components/bits/Reveal'
import { SectionLabel } from '../../../components/ui/SectionLabel'
import type { DonationStatus, StatusEvent } from '../../../types'

function isoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString()
}

const SAMPLE_STATUS: DonationStatus = 'Picked Up'

const SAMPLE_TIMELINE: StatusEvent[] = [
  { status: 'Submitted', at: isoDaysAgo(5), note: 'Recorded with 5 items and 2 photos.' },
  { status: 'Verified', at: isoDaysAgo(4), note: 'Item list and condition reviewed.' },
  { status: 'Pickup Assigned', at: isoDaysAgo(3), note: 'Morning slot reserved for your address.' },
  { status: 'Picked Up', at: isoDaysAgo(2), note: 'Collected and moved to the sorting centre.' },
]

const TRACKED = [
  { label: 'Donation ID', text: 'A stable reference such as DON-1004 you can quote anywhere.' },
  { label: 'Photo record', text: 'Images you upload stay attached to the donation through every stage.' },
  { label: 'Status trail', text: 'Each stage is timestamped — you always know what happened and when.' },
  { label: 'Limited sharing', text: 'Your address and phone are visible only to your own account and the coordinator handling that pickup.' },
]

export function TransparencySection() {
  return (
    <section className="border-b border-sand/60 bg-cream">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
        <Reveal>
          <SectionLabel title="A transparent process" note="Nothing moves unseen." />
        </Reveal>

        <div className="mt-8 grid gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <div>
            <Reveal>
              <h2 className="font-display text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
                You can see exactly where your donation is.
              </h2>
              <p className="mt-4 text-base leading-7 text-zinc-600">
                Every donation gets a reference number, a photo record and a status trail. Nothing
                moves to the next stage without showing up in your dashboard first.
              </p>
            </Reveal>

            <dl className="mt-9 border-t border-dashed border-sand">
              {TRACKED.map((item, index) => (
                <Reveal key={item.label} as="div" delay={index * 60}>
                  <div className="grid gap-1 border-b border-dashed border-sand py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
                    <dt className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
                      {item.label}
                    </dt>
                    <dd className="text-sm leading-6 text-zinc-600">{item.text}</dd>
                  </div>
                </Reveal>
              ))}
            </dl>

            <Reveal delay={120}>
              <p className="mt-6 flex items-start gap-3 text-sm leading-6 text-zinc-500">
                <LockKey className="mt-0.5 size-4 shrink-0 text-brand-700" weight="regular" aria-hidden="true" />
                Personal details are never shown to other donors or to recipient organisations.
              </p>
            </Reveal>
          </div>

          <Reveal delay={100}>
            <div className="rounded-2xl border border-sand/70 bg-paper p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                    Live tracking view
                  </p>
                  <h3 className="mt-1.5 font-mono text-sm text-zinc-900">DON-1004</h3>
                </div>
                <span className="rounded-md border border-sand bg-cream px-3 py-1 font-mono text-[0.625rem] uppercase tracking-[0.14em] text-zinc-500">
                  Sample record
                </span>
              </div>

              <div className="mt-6 rounded-xl border border-sand/70 bg-cream p-5 sm:p-6">
                <StatusTimeline timeline={SAMPLE_TIMELINE} status={SAMPLE_STATUS} />
              </div>

              <p className="mt-5 text-xs leading-5 text-zinc-500">
                Illustrative example. Real timelines are generated from your own donations in the
                dashboard.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
