import { ArrowRight, CaretRight, ClipboardText, Images, TShirt } from '@phosphor-icons/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { StatusBadge, StatusTrail } from '../../components/donation/StatusDisplay'
import { CountUp } from '../../components/bits/CountUp'
import { GarmentIcon, type GarmentIconName } from '../../components/brand/GarmentIcon'
import { WovenMark } from '../../components/brand/WovenMark'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { EmptyState } from '../../components/ui/EmptyState'
import { Panel } from '../../components/ui/Panel'
import { PageHeader } from '../../components/ui/PageHeader'
import { Alert } from '../../components/ui/Alert'
import { DonationRowSkeleton, Skeleton } from '../../components/ui/Skeleton'
import { useAuth } from '../../context/auth-context'
import { firstName, formatDate, formatLongDate, greetingFor, pluralise, relativePast } from '../../lib/format'
import { STATUS_DESCRIPTIONS } from '../../lib/options'
import { usePageTitle } from '../../lib/hooks'
import { listEntranceStyle } from '../../lib/style'
import { api } from '../../services'
import type { ClothingType, Donation, DonationStats } from '../../types'

function computeStats(donations: Donation[]): DonationStats {
  const pending = donations.filter((d) => d.status !== 'Delivered').length
  const completed = donations.filter((d) => d.status === 'Delivered').length
  const itemsShared = donations
    .filter((d) => d.status === 'Delivered')
    .reduce((sum, d) => sum + d.items.reduce((n, item) => n + item.quantity, 0), 0)
  return { total: donations.length, pendingPickups: pending, completed, itemsShared }
}

function itemSummary(donation: Donation): string {
  const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
  const types = [...new Set(donation.items.map((item) => item.type))].slice(0, 3).join(', ')
  return `${quantity} ${pluralise(quantity, 'item')} · ${types}`
}

function iconFor(type: ClothingType | undefined): GarmentIconName {
  return type ?? 'Other'
}

const STAT_CELLS: { label: string; icon: GarmentIconName; pick: (stats: DonationStats) => number }[] = [
  { label: 'Total donations', icon: 'Other', pick: (stats) => stats.total },
  { label: 'Pending pickups', icon: 'Box', pick: (stats) => stats.pendingPickups },
  { label: 'Completed', icon: 'Hanger', pick: (stats) => stats.completed },
  { label: 'Items delivered', icon: 'Shirt', pick: (stats) => stats.itemsShared },
]

export function DashboardPage() {
  usePageTitle('Dashboard · Rewoven')
  const { user } = useAuth()
  const navigate = useNavigate()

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
    () => computeStats(donations ?? []),
    [donations],
  )

  const active = useMemo(
    () => donations?.find((donation) => donation.status !== 'Delivered') ?? null,
    [donations],
  )

  const recent = useMemo(() => (donations ?? []).slice(0, 4), [donations])

  const [now] = useState(() => new Date())

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={
          user ? `${greetingFor(now)}, ${firstName(user.fullName)}.` : 'Welcome back.'
        }
        description="Your Rewoven journey — everything you have donated, and what is waiting on you next."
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
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[0.625rem] uppercase leading-4 tracking-[0.14em] text-zinc-500">
                {cell.label}
              </p>
              <GarmentIcon name={cell.icon} className="size-6 text-brand-700/70" />
            </div>
            {donations === null ? (
              <Skeleton className="mt-3 h-9 w-14" />
            ) : (
              <p className="mt-1 font-display text-4xl font-semibold tracking-tight text-zinc-900">
                <CountUp
                  value={cell.pick(stats)}
                  format={(n) => String(n).padStart(2, '0')}
                  duration={900}
                />
              </p>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {/* Left column */}
        <div className="flex flex-col gap-6">
          <section aria-labelledby="active-donation">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 id="active-donation" className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Current donation
              </h2>
              {active ? <StatusBadge status={active.status} /> : null}
            </div>

            {donations === null ? (
              <Panel className="p-6">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="mt-4 h-7 w-48" />
                <Skeleton className="mt-4 h-16 w-full" />
              </Panel>
            ) : active ? (
              <Panel className="relative overflow-hidden p-6 sm:p-7">
                <WovenMark className="absolute right-5 top-5 size-7 text-sand" />
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-[0.6875rem] uppercase tracking-[0.18em] text-clay-700">
                      Donation tag · {active.id}
                    </p>
                    <p className="mt-1.5 font-display text-xl font-semibold tracking-tight text-zinc-900">
                      {itemSummary(active)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500">
                      Listed {relativePast(active.createdAt)}
                    </p>
                  </div>
                  <Link
                    to={`/app/donations/${active.id}`}
                    className={buttonClass('secondary', 'sm')}
                  >
                    Track donation
                    <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-5 border-t border-dashed border-sand pt-5">
                  <StatusTrail status={active.status} />
                </div>

                <p className="mt-4 border-t border-dashed border-sand pt-4 text-sm leading-6 text-zinc-600">
                  <span className="font-medium text-zinc-900">Next step — </span>
                  {STATUS_DESCRIPTIONS[active.status]}
                </p>
              </Panel>
            ) : (
              <EmptyState
                title="No donations yet"
                description="List the clothes sitting in your cupboard and your first donation will appear here with a live status trail."
                actionLabel="Donate Clothes"
                onAction={() => navigate('/app/donate')}
              />
            )}
          </section>

          <section aria-labelledby="recent-donations">
            <div className="mb-3 flex items-end justify-between gap-4">
              <h2 id="recent-donations" className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Donation journal
              </h2>
              {(donations?.length ?? 0) > 0 ? (
                <Link
                  to="/app/donations"
                  className="text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
                >
                  View all
                </Link>
              ) : null}
            </div>

            <Panel className="divide-y divide-dashed divide-sand/70 overflow-hidden">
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
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-sand/70 bg-paper text-brand-800 transition-colors group-hover:border-brand-300">
                      <GarmentIcon name={iconFor(donation.items[0]?.type)} className="size-7" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm text-zinc-900">{donation.id}</p>
                      <p className="mt-0.5 truncate text-xs text-zinc-500">
                        {formatDate(donation.createdAt)} · {itemSummary(donation)}
                      </p>
                    </div>
                    <StatusBadge status={donation.status} />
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
          <Panel className="p-6">
            <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              Quick actions
            </h2>
            <div className="mt-4 flex flex-col gap-3">
              <Link to="/app/donate" className={buttonClass('primary', 'md', 'w-full justify-between')}>
                <span className="inline-flex items-center gap-2">
                  <TShirt className="size-4" weight="regular" aria-hidden="true" />
                  Donate Clothes
                </span>
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
              <Link to="/app/donations" className={buttonClass('secondary', 'md', 'w-full justify-between')}>
                <span className="inline-flex items-center gap-2">
                  <ClipboardText className="size-4" weight="regular" aria-hidden="true" />
                  View My Donations
                </span>
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Link>
            </div>
          </Panel>

          <Panel className="p-6">
            <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              Before you start
            </h2>
            <ul className="mt-4 space-y-4">
              <li className="flex gap-3">
                <Images className="mt-0.5 size-4.5 shrink-0 text-brand-700" weight="regular" aria-hidden="true" />
                <p className="text-sm leading-6 text-zinc-600">
                  One or two clear photos speed up verification of the batch.
                </p>
              </li>
              <li className="flex gap-3">
                <ClipboardText className="mt-0.5 size-4.5 shrink-0 text-brand-700" weight="regular" aria-hidden="true" />
                <p className="text-sm leading-6 text-zinc-600">
                  Keep the pickup address and a six-digit PIN code ready.
                </p>
              </li>
            </ul>
            <div className="mt-5 border-t border-dashed border-sand pt-4">
              <Button variant="ghost" size="sm" onClick={() => navigate('/how-it-works')} className="px-0">
                Read the full process
                <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
              </Button>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  )
}
