import { ArrowRight, CaretRight, TShirt } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GarmentThumbs } from '../../components/donation/GarmentThumbs'
import { StatusBadge } from '../../components/donation/StatusDisplay'
import { CountUp } from '../../components/bits/CountUp'
import { GarmentIcon, type GarmentIconName } from '../../components/brand/GarmentIcon'

import { buttonClass } from '../../components/ui/buttonClass'
import { Panel } from '../../components/ui/Panel'
import { PageHeader } from '../../components/ui/PageHeader'
import { Alert } from '../../components/ui/Alert'
import { DonationRowSkeleton, Skeleton } from '../../components/ui/Skeleton'
import { formatDate, formatLongDate, pluralise } from '../../lib/format'
import { typesOf } from '../../lib/garmentPhotos'
import { useAuth } from '../../context/auth-context'
import { computeDonorStats, dashboardKindFor } from '../../lib/dashboard'
import { usePageTitle } from '../../lib/hooks'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { Donation, DonationStats } from '../../types'
import { AdminDashboard } from './AdminDashboard'
import { StaffDashboard } from './StaffDashboard'

function itemSummary(donation: Donation): string {
  const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
  const types = [...new Set(donation.items.map((item) => item.type))].slice(0, 3).join(', ')
  return `${quantity} ${pluralise(quantity, 'item')} · ${types}`
}

const STAT_CELLS: { label: string; icon: GarmentIconName; pick: (stats: DonationStats) => number }[] = [
  { label: 'Total donations', icon: 'Other', pick: (stats) => stats.total },
  { label: 'Pending pickups', icon: 'Box', pick: (stats) => stats.pendingPickups },
  { label: 'Completed', icon: 'Hanger', pick: (stats) => stats.completed },
  { label: 'Items delivered', icon: 'Shirt', pick: (stats) => stats.itemsShared },
]

/**
 * One route, three dashboards: donors see their own donation overview (below, unchanged), pickup
 * staff see pickups and deliveries, and administrators see operational totals.
 */
export function DashboardPage() {
  const { user } = useAuth()
  const kind = dashboardKindFor(user?.role)
  if (kind === 'staff') return <StaffDashboard />
  if (kind === 'admin') return <AdminDashboard />
  return <DonorDashboard />
}

function DonorDashboard() {
  usePageTitle('Dashboard · ClothRelay')

  const [donations, setDonations] = useState<Donation[] | null>(null)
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

  const stats = useMemo(
    () => computeDonorStats(donations ?? []),
    [donations],
  )

  const recent = useMemo(() => (donations ?? []).slice(0, 4), [donations])

  const [now] = useState(() => new Date())

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Your ClothRelay journey"
        description="Thank you for being part of a more sustainable and compassionate future."
        meta={
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
            {formatLongDate(now)}
          </p>
        }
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

      {/* Stats strip — garment tag cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT_CELLS.map((cell, index) => (
          <div
            key={cell.label}
            className="rb-item rounded-2xl border border-sand/70 bg-cream px-5 py-5"
            style={listEntranceStyle(index)}
          >
            <div className="flex items-start justify-between gap-2">
              {donations === null ? (
                <Skeleton className="h-9 w-14" />
              ) : (
                <p className="font-display text-[2.5rem] font-semibold leading-none tracking-tight text-zinc-900">
                  <CountUp
                    value={cell.pick(stats)}
                    format={(n) => String(n).padStart(2, '0')}
                    duration={900}
                  />
                </p>
              )}
              <GarmentIcon name={cell.icon} className="mt-1 size-6 text-brand-700/70" />
            </div>
            <p className="mt-2.5 font-mono text-[0.625rem] uppercase leading-4 tracking-[0.14em] text-zinc-500">
              {cell.label}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <section aria-labelledby="recent-donations">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 id="recent-donations" className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Recent donations
              </h2>
              {(donations?.length ?? 0) > 0 ? (
                <Link
                  to="/app/donations"
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  View all
                  <ArrowRight className="size-3.5" weight="regular" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <Panel className="divide-y divide-sand/70 overflow-hidden">
              {donations === null ? (
                <>
                  <DonationRowSkeleton />
                  <DonationRowSkeleton />
                  <DonationRowSkeleton />
                </>
              ) : recent.length > 0 ? (
                recent.map((donation, index) => (
                  <Link
                    key={donation.id}
                    to={`/app/donations/${donation.id}`}
                    className="rb-item group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper"
                    style={listEntranceStyle(index)}
                  >
                    <GarmentThumbs types={typesOf(donation)} />
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm text-zinc-900">{donation.id}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {itemSummary(donation)}
                      </p>
                    </div>
                    <StatusBadge status={donation.status} />
                    <span className="hidden w-24 shrink-0 text-right text-xs text-zinc-500 md:block">
                      {formatDate(donation.createdAt)}
                    </span>
                    <CaretRight className="size-4 shrink-0 text-zinc-300 transition-transform duration-200 ease-fluid group-hover:translate-x-0.5" weight="regular" aria-hidden="true" />
                  </Link>
                ))
              ) : (
                <div className="px-5 py-6">
                  <p className="text-sm text-zinc-500">Nothing here yet.</p>
                </div>
              )}
            </Panel>
          </section>
        </div>

        {/* Right column */}
        <div className="flex flex-col gap-6">
          <aside className="hidden overflow-hidden rounded-2xl border border-sand/70 lg:block">
            <img
              src="/assets/rail-dashboard.jpg"
              alt="ClothRelay editorial collage — clothes connect people"
              loading="lazy"
              className="h-auto w-full"
            />
          </aside>
        </div>
      </div>
    </div>
  )
}
