import { cn, formatDate } from '../../lib/format'
import { STATUS_DESCRIPTIONS, STATUS_ORDER } from '../../lib/options'
import { actorLine, buildTimeline, type TimelineEvent } from '../../lib/timeline'
import type { DonationStatus } from '../../types'

const STYLES: Record<DonationStatus, string> = {
  Submitted: 'border-sand bg-paper text-zinc-600',
  Verified: 'border-sky-200 bg-sky-50 text-sky-700',
  'Pickup Assigned': 'border-amber-200 bg-amber-50 text-amber-700',
  'Picked Up': 'border-brand-200 bg-brand-50 text-brand-700',
  Delivered: 'border-brand-700 bg-brand-700 text-white',
}

const DOTS: Record<DonationStatus, string> = {
  Submitted: 'bg-zinc-400',
  Verified: 'bg-sky-500',
  'Pickup Assigned': 'bg-amber-500',
  'Picked Up': 'bg-brand-500',
  Delivered: 'bg-white',
}

export function StatusBadge({
  status,
  className,
}: {
  status: DonationStatus
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tracking-tight',
        STYLES[status],
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', DOTS[status])} aria-hidden="true" />
      {status}
    </span>
  )
}

export function StatusTimeline({
  timeline,
  status,
  showActors = false,
}: {
  timeline: TimelineEvent[]
  status: DonationStatus
  /** Real donations show who did each step; the marketing sample has no actors, so it leaves this off. */
  showActors?: boolean
}) {
  const { stages, corrections } = buildTimeline(timeline, status)

  return (
    <>
      <ol className="relative">
        {stages.map(({ stage, state, event }, index) => {
          const last = index === stages.length - 1
          const done = state === 'done'
          const current = state === 'current'
          return (
            <li key={stage} className="relative flex gap-4 pb-6 last:pb-0">
              {!last ? (
                <span
                  aria-hidden="true"
                  className="absolute left-[11px] top-7 h-[calc(100%-1.5rem)] border-l-2 border-dashed border-sand"
                />
              ) : null}
              <span
                aria-hidden="true"
                className={cn(
                  'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2 font-mono text-[0.625rem]',
                  done
                    ? 'border-brand-700 bg-brand-700 text-cream'
                    : current
                      ? 'border-brand-700 bg-cream text-brand-800 animate-pulse-dot'
                      : 'border-sand bg-cream text-zinc-400',
                )}
              >
                {index + 1}
              </span>
              <div className="-mt-0.5 min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className={cn('text-sm', done || current ? 'font-medium text-zinc-900' : 'text-zinc-400')}>
                    {stage}
                    {current ? <span className="sr-only">(current stage)</span> : null}
                  </p>
                  <span className="font-mono text-[0.6875rem] uppercase tracking-wider text-zinc-400">
                    {event ? <time dateTime={event.at}>{formatDate(event.at)}</time> : 'Pending'}
                  </span>
                </div>
                {showActors && (done || current) ? (
                  <p className="mt-0.5 text-xs text-zinc-400">{actorLine(event?.actor)}</p>
                ) : null}
                {done || current ? (
                  <p className="mt-1 text-sm leading-6 text-zinc-500">{event?.note ?? STATUS_DESCRIPTIONS[stage]}</p>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>

      {corrections.length > 0 ? (
        <div className="mt-5 border-t border-dashed border-sand pt-4">
          <h3 className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-zinc-400">Corrections</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {corrections.map((entry) => (
              <li key={`${entry.at}-${entry.status}`} className="text-xs leading-5 text-zinc-500">
                <time dateTime={entry.at} className="font-mono uppercase tracking-wider text-zinc-400">
                  {formatDate(entry.at)}
                </time>
                {' · '}
                {entry.note ?? `Returned to ${entry.status}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

/** Compact horizontal version of the trail, used on the dashboard. */
export function StatusTrail({ status }: { status: DonationStatus }) {
  const activeIndex = STATUS_ORDER.indexOf(status)

  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
      {STATUS_ORDER.map((step, index) => {
        const done = index <= activeIndex
        const current = index === activeIndex
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium tracking-tight transition-colors',
                done
                  ? 'border-brand-200 bg-brand-50 text-brand-800'
                  : 'border-sand/70 bg-cream text-zinc-400',
              )}
            >
              <span
                className={cn('size-1.5 rounded-full', done ? 'bg-brand-600' : 'bg-zinc-300')}
                aria-hidden="true"
              />
              {step}
            </span>
            {index < STATUS_ORDER.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn('h-px w-3', index < activeIndex ? 'bg-brand-400' : 'bg-sand')}
              />
            ) : null}
            {current ? <span className="sr-only">(current stage)</span> : null}
          </li>
        )
      })}
    </ol>
  )
}
