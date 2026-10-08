import { CaretRight, Funnel, TShirt } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { StatusBadge } from '../../components/donation/StatusDisplay'
import { GarmentIcon } from '../../components/brand/GarmentIcon'
import { buttonClass } from '../../components/ui/buttonClass'
import { EmptyState } from '../../components/ui/EmptyState'
import { Alert } from '../../components/ui/Alert'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { DonationRowSkeleton } from '../../components/ui/Skeleton'
import { cn, formatDate, pluralise } from '../../lib/format'
import { usePageTitle } from '../../lib/hooks'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { Donation } from '../../types'

type Filter = 'All' | 'Active' | 'Delivered'

const FILTERS: Filter[] = ['All', 'Active', 'Delivered']

function categoriesOf(donation: Donation): string {
  return [...new Set(donation.items.map((item) => item.type))].join(', ')
}

function matchesFilter(donation: Donation, filter: Filter): boolean {
  if (filter === 'All') return true
  if (filter === 'Delivered') return donation.status === 'Delivered'
  return donation.status !== 'Delivered'
}

export function MyDonationsPage() {
  usePageTitle('My donations · Rewoven')
  const navigate = useNavigate()

  const [donations, setDonations] = useState<Donation[] | null>(null)
  const [filter, setFilter] = useState<Filter>('All')
  const [loadError, setLoadError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .getDonations()
      .then((list) => {
        setDonations(list)
        setLoadError(null)
      })
      .catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : 'Could not load donations.')
        setDonations([])
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const visible = useMemo(
    () => (donations ?? []).filter((donation) => matchesFilter(donation, filter)),
    [donations, filter],
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="My donations"
        description="Every batch you have listed, with its current stage. Select one to see the full trail."
        action={
          <Link to="/app/donate" className={buttonClass('primary', 'md')}>
            <TShirt className="size-4" weight="regular" aria-hidden="true" />
            Donate Clothes
          </Link>
        }
      />

      {loadError ? (
        <Alert tone="error" title="Could not load your donations">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-medium underline underline-offset-4">
            Try again
          </button>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 inline-flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
          <Funnel className="size-3.5" weight="regular" aria-hidden="true" />
          Filter
        </span>
        {FILTERS.map((option) => {
          const active = filter === option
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
            </button>
          )
        })}
      </div>

      {donations === null ? (
        <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
          <DonationRowSkeleton />
          <DonationRowSkeleton />
          <DonationRowSkeleton />
          <DonationRowSkeleton />
        </Panel>
      ) : visible.length > 0 ? (
        <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
          {visible.map((donation, index) => {
            const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
            return (
              <Link
                key={donation.id}
                to={`/app/donations/${donation.id}`}
                className="rb-item group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper sm:px-6"
                style={listEntranceStyle(index)}
              >
                <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-sand/70 bg-paper text-brand-800 transition-colors group-hover:border-brand-300">
                  <GarmentIcon name={donation.items[0]?.type ?? 'Other'} className="size-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-sm text-zinc-900">{donation.id}</span>
                    <span className="font-mono text-[0.6875rem] uppercase tracking-[0.12em] text-zinc-400">
                      {formatDate(donation.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-zinc-600">
                    {quantity} {pluralise(quantity, 'item')} · {categoriesOf(donation)}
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
      ) : donations && donations.length > 0 ? (
        <EmptyState
          title={`No ${filter.toLowerCase()} donations`}
          description="Nothing matches this filter right now. Switch back to All to see your complete history."
          actionLabel="Show all donations"
          onAction={() => setFilter('All')}
          actionVariant="secondary"
        />
      ) : (
        <EmptyState
          title="You have not donated yet"
          description="Your donation history will appear here — with photos, pickup details and a status trail for every batch."
          actionLabel="Donate Clothes"
          onAction={() => navigate('/app/donate')}
        />
      )}
    </div>
  )
}
