import { CaretRight, Funnel } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { GarmentThumbs } from '../../components/donation/GarmentThumbs'
import { StatusBadge } from '../../components/donation/StatusDisplay'
import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { DonationRowSkeleton } from '../../components/ui/Skeleton'
import { cn, formatDate, formatDateOnly, pluralise } from '../../lib/format'
import { typesOf } from '../../lib/garmentPhotos'
import { usePageTitle } from '../../lib/hooks'
import { STATUS_FILTERS, filterToQuery, type StatusFilter } from '../../lib/operations'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { StaffDonationList } from '../../types'

/**
 * The operations worklist for pickup staff and admins: every donor's donations, oldest first,
 * filtered by stage on the server. Each row opens the existing donation details page, where the
 * next stage can be applied. Access is enforced by the backend; the Operations menu item and
 * route guard only hide this screen from people who could not use it.
 */
export function OperationsPage() {
  usePageTitle('Operations · ClothRelay')

  const [filter, setFilter] = useState<StatusFilter>('All')
  // The result is tagged with the filter that produced it, so a slow answer for an old filter can
  // never be shown under a newer one.
  const [loaded, setLoaded] = useState<{ filter: StatusFilter; list: StaffDonationList } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .listStaffDonations(filterToQuery(filter))
      .then((list) => {
        setLoadError(null)
        setLoaded({ filter, list })
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Could not load the donations.')
        setLoaded({ filter, list: { donations: [], total: 0, counts: { Submitted: 0, Verified: 0, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 } } })
      })
  }, [filter])

  useEffect(() => {
    load()
  }, [load])

  const result = loaded && loaded.filter === filter ? loaded.list : null
  const allCount = loaded ? Object.values(loaded.list.counts).reduce((sum, n) => sum + n, 0) : null

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Operations"
        description="Every donor's donations, oldest first. Select one to review it and move it to its next stage."
      />

      {loadError ? (
        <Alert tone="error" title="Could not load the donations">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
          <Funnel className="size-3.5" weight="regular" aria-hidden="true" />
          Stage
        </span>
        {STATUS_FILTERS.map((option) => {
          const active = filter === option
          const count = loaded ? (option === 'All' ? allCount : loaded.list.counts[option]) : null
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(option)}
              className={cn(
                'rounded-md border px-3.5 py-1.5 text-sm transition-all duration-200 ease-fluid',
                active
                  ? 'border-brand-800 bg-brand-800 text-cream'
                  : 'border-sand bg-cream text-zinc-600 hover:border-brand-300 hover:text-zinc-900',
              )}
            >
              {option}
              {count !== null && count !== undefined ? (
                <span className={cn('ml-1.5 font-mono text-xs', active ? 'text-cream/70' : 'text-zinc-400')}>{count}</span>
              ) : null}
            </button>
          )
        })}
      </div>

      {result === null ? (
        <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
          <DonationRowSkeleton />
          <DonationRowSkeleton />
          <DonationRowSkeleton />
          <DonationRowSkeleton />
        </Panel>
      ) : result.donations.length > 0 ? (
        <>
          <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
            {result.donations.map((donation, index) => {
              const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
              return (
                <Link
                  key={donation.id}
                  to={`/app/donations/${donation.id}`}
                  className="rb-item group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper sm:px-6"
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
                    <CaretRight className="size-4 text-zinc-300 transition-transform duration-200 ease-fluid group-hover:translate-x-0.5" weight="regular" aria-hidden="true" />
                  </div>
                </Link>
              )
            })}
          </Panel>
          {result.total > result.donations.length ? (
            <p className="text-center text-xs text-zinc-500">
              Showing the oldest {result.donations.length} of {result.total}. Use the stage filters to narrow the list.
            </p>
          ) : null}
        </>
      ) : loadError ? null : (
        <EmptyState
          size="page"
          title={filter === 'All' ? 'No donations yet' : `Nothing at "${filter}"`}
          description={filter === 'All' ? 'Donations appear here as soon as donors submit them.' : 'No donations are at this stage right now.'}
        />
      )}
    </div>
  )
}
