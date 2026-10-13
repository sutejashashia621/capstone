import { ArrowRight, CaretRight } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { formatDate, formatDateOnly, pluralise } from '../../lib/format'
import { typesOf } from '../../lib/garmentPhotos'
import { listEntranceStyle } from '../../lib/style'
import type { QueueList } from '../../lib/dashboard'
import { GarmentThumbs } from '../donation/GarmentThumbs'
import { StatusBadge } from '../donation/StatusDisplay'
import { DonationRowSkeleton } from '../ui/Skeleton'
import { Panel } from '../ui/Panel'

/** A short list of donations at one stage, each linking to its details page. Shows real totals only. */
export function QueueSection({
  id,
  title,
  list,
  emptyText,
}: {
  id: string
  title: string
  /** `null` while loading. */
  list: QueueList | null
  emptyText: string
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <h2 id={id} className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
          {title}
          {list ? <span className="ml-2 text-zinc-500">{list.total}</span> : null}
        </h2>
        {list && list.total > 0 ? (
          <Link
            to="/app/operations"
            className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
          >
            Open Operations
            <ArrowRight className="size-3.5" weight="regular" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
        {list === null ? (
          <>
            <DonationRowSkeleton />
            <DonationRowSkeleton />
          </>
        ) : list.rows.length === 0 ? (
          <div className="px-5 py-6">
            <p className="text-sm text-zinc-500">{emptyText}</p>
          </div>
        ) : (
          list.rows.map((donation, index) => {
            const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
            return (
              <Link
                key={donation.id}
                to={`/app/donations/${donation.id}`}
                className="rb-item group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper"
                style={listEntranceStyle(index)}
              >
                <GarmentThumbs types={typesOf(donation)} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-sm text-zinc-900">{donation.id}</span>
                    <span className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-zinc-400">
                      {formatDate(donation.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-zinc-600">
                    {quantity} {pluralise(quantity, 'item')} · {typesOf(donation).join(', ')}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-zinc-500">
                    {donation.donor ? `${donation.donor.fullName} · ${donation.donor.phone}` : 'Donor details unavailable'}
                    {' · '}Pickup {formatDateOnly(donation.pickup.preferredDate)}, {donation.pickup.timeSlot}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <StatusBadge status={donation.status} />
                  <CaretRight className="size-4 shrink-0 text-zinc-300 transition-transform duration-200 ease-fluid group-hover:translate-x-0.5" weight="regular" aria-hidden="true" />
                </div>
              </Link>
            )
          })
        )}
      </Panel>
      {list && list.total > list.rows.length ? (
        <p className="mt-2 text-xs text-zinc-500">
          Showing {list.rows.length} of {list.total}.
        </p>
      ) : null}
    </section>
  )
}
