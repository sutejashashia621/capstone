import { ArrowRight, CheckCircle, House } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { StatusBadge } from '../../components/donation/StatusDisplay'
import { buttonClass } from '../../components/ui/buttonClass'
import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { Skeleton } from '../../components/ui/Skeleton'
import { formatAddress, formatDateOnly, pluralise } from '../../lib/format'
import { STATUS_DESCRIPTIONS } from '../../lib/options'
import { usePageTitle } from '../../lib/hooks'
import { api, isMockApi } from '../../services'
import type { Donation } from '../../types'

export function DonationConfirmationPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [donation, setDonation] = useState<Donation | null | undefined>(undefined)
  // Set when the donation could not be LOADED (network, server), as opposed to not existing.
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => {
    setLoadError(null)
    setDonation(undefined)
    setAttempt((n) => n + 1)
  }, [])

  usePageTitle('Donation submitted · ClothRelay')

  useEffect(() => {
    let cancelled = false
    api
      .getDonation(id)
      .then((result) => {
        if (!cancelled) setDonation(result)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setLoadError(error instanceof Error ? error.message : 'Could not load this donation.')
        setDonation(null)
      })
    return () => {
      cancelled = true
    }
  }, [id, attempt])

  if (donation === undefined) {
    return (
      <div className="flex flex-col gap-5">
        <Skeleton className="mx-auto size-14 rounded-2xl" />
        <Skeleton className="mx-auto h-8 w-64" />
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    )
  }

  if (donation === null && loadError) {
    return (
      <Alert tone="error" title="Could not load this donation">
        {loadError} Your donation may still have been recorded: check your dashboard, or{' '}
        <button type="button" onClick={retry} className="font-medium underline underline-offset-4">
          try again
        </button>
        .
      </Alert>
    )
  }

  if (donation === null) {
    return (
      <EmptyState
        size="page"
        title="Confirmation not found"
        description="We could not load a donation with this reference. Head back to your dashboard to check your history."
        actionLabel="Return to dashboard"
        onAction={() => navigate('/app')}
      />
    )
  }

  const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <div className="mx-auto w-full max-w-2xl" role="status">
      <div className="text-center">
        <span className="inline-flex size-14 items-center justify-center rounded-2xl border border-brand-200 bg-brand-50 text-brand-700">
          <CheckCircle className="size-8" weight="regular" aria-hidden="true" />
        </span>
        <p className="mt-5 font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-brand-600">
          Submission complete
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-zinc-900">
          Your donation is recorded.
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-zinc-600">
          Keep the reference below — it stays in your dashboard and can be quoted any time you
          need to check on this batch.
        </p>
      </div>

      <div className="mt-8 overflow-hidden rounded-2xl border border-sand/70 bg-cream">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-sand/70 px-6 py-5">
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-400">Donation ID</p>
            <p className="mt-1 font-mono text-2xl tracking-tight text-zinc-900">{donation.id}</p>
          </div>
          <StatusBadge status={donation.status} />
        </div>

        <dl className="divide-y divide-dashed divide-sand/70 px-6">
          <div className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">Summary</dt>
            <dd className="text-sm text-zinc-800">
              {quantity} {pluralise(quantity, 'item')} ·{' '}
              {[...new Set(donation.items.map((item) => item.type))].join(', ')} ·{' '}
              {[...new Set(donation.items.map((item) => item.condition))].join(', ')}
            </dd>
          </div>
          <div className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">Photos</dt>
            <dd className="text-sm text-zinc-800">
              {donation.images.length > 0
                ? `${donation.images.length} attached`
                : 'No photos attached'}
            </dd>
          </div>
          <div className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">Pickup</dt>
            <dd className="text-sm text-zinc-800">
              {formatAddress(donation.pickup.address)}
              <span className="mt-1 block text-zinc-500">
                {formatDateOnly(donation.pickup.preferredDate)} · {donation.pickup.timeSlot}
              </span>
            </dd>
          </div>
          <div className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">Next step</dt>
            <dd className="text-sm leading-6 text-zinc-700">{STATUS_DESCRIPTIONS[donation.status]}</dd>
          </div>
        </dl>

        <div className="border-t border-dashed border-sand/70 bg-paper px-6 py-4">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
            Status: {donation.status} · recorded {formatDateOnly(donation.createdAt)}
          </p>
        </div>
      </div>

      <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link to={`/app/donations/${donation.id}`} className={buttonClass('primary', 'lg')}>
          View this donation
          <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
        </Link>
        <Link to="/app" className={buttonClass('secondary', 'lg')}>
          <House className="size-4" weight="regular" aria-hidden="true" />
          Return to dashboard
        </Link>
      </div>

      <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-zinc-400">
        <CheckCircle className="size-3.5" weight="regular" aria-hidden="true" />
        {isMockApi ? 'Prototype: this donation lives in your browser storage only.' : 'Saved to your account. Track its progress from your dashboard.'}
      </p>
    </div>
  )
}
