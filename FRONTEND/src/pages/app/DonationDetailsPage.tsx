import { ArrowRight, LockKey, MapPin, Truck } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { StatusBadge, StatusTimeline } from '../../components/donation/StatusDisplay'
import { GarmentIcon } from '../../components/brand/GarmentIcon'
import { GarmentTag } from '../../components/brand/GarmentTag'
import { Reveal } from '../../components/bits/Reveal'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { Skeleton } from '../../components/ui/Skeleton'
import { formatAddress, formatDate, formatDateOnly, pluralise, relativePast } from '../../lib/format'
import { STATUS_DESCRIPTIONS } from '../../lib/options'
import { usePageTitle } from '../../lib/hooks'
import { api } from '../../services'
import type { ClothingItem, Donation } from '../../types'

function ItemCard({ item }: { item: ClothingItem }) {
  const rows: [string, string][] = [
    ['Type', item.type],
    ['Gender', item.gender],
    ['Age group', item.ageGroup],
    ['Size', item.size],
    ['Condition', item.condition],
    ['Quantity', `${item.quantity} ${pluralise(item.quantity, 'piece')}`],
  ]

  return (
    <div className="rounded-xl border border-sand/70 bg-paper p-4 sm:p-5">
      <dl className="divide-y divide-dashed divide-sand/70">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">{label}</dt>
            <dd className="text-sm text-zinc-800">{value}</dd>
          </div>
        ))}
        {item.description ? (
          <div className="grid gap-1 py-2 sm:grid-cols-[8rem_1fr] sm:gap-4">
            <dt className="text-xs uppercase tracking-wider text-zinc-400">Description</dt>
            <dd className="text-sm leading-6 text-zinc-700">{item.description}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  )
}

export function DonationDetailsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const [record, setRecord] = useState<{ id: string; donation: Donation | null } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [advancing, setAdvancing] = useState(false)

  const load = useCallback(() => {
    api
      .getDonation(id)
      .then((found) => setRecord({ id, donation: found }))
      .catch(() => setRecord({ id, donation: null }))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const donation = record && record.id === id ? record.donation : undefined

  usePageTitle(donation ? `${donation.id} · Rewoven` : 'Donation · Rewoven')

  const advance = async () => {
    setActionError(null)
    setAdvancing(true)
    try {
      const updated = await api.advanceDonationStatus(id)
      setRecord({ id, donation: updated })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not update the status.')
    } finally {
      setAdvancing(false)
    }
  }

  if (donation === undefined) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      </div>
    )
  }

  if (donation === null) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader back={{ to: '/app/donations', label: 'My donations' }} title="Donation not found" />
        <EmptyState
          size="page"
          title="We could not find this donation"
          description="It may have been removed, or the reference number does not belong to your account."
          actionLabel="Back to my donations"
          onAction={() => navigate('/app/donations')}
        />
      </div>
    )
  }

  const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
  const complete = donation.status === 'Delivered'

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={{ to: '/app/donations', label: 'My donations' }}
        title={<span className="font-mono">{donation.id}</span>}
        description={`Listed ${relativePast(donation.createdAt)} · ${quantity} ${pluralise(
          quantity,
          'item',
        )} · ${donation.items.map((item) => item.type).join(', ')}`}
        meta={
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
            Created {formatDate(donation.createdAt)}
          </p>
        }
        action={<StatusBadge status={donation.status} className="px-4 py-1.5 text-sm" />}
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6">
            <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              Clothing information
            </h2>
            <div className="mt-4 flex flex-col gap-4">
              {donation.items.map((item, index) => (
                <div key={`${item.type}-${index}`} className="flex gap-4">
                  <span className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-sand/70 bg-paper text-brand-800">
                    <GarmentIcon name={item.type} className="size-9" />
                  </span>
                  <div className="min-w-0 flex-1">
                    {donation.items.length > 1 ? (
                      <p className="mb-2 font-mono text-[0.6875rem] text-brand-700">
                        Group {String(index + 1).padStart(2, '0')}
                      </p>
                    ) : null}
                    <ItemCard item={item} />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Photos
              </h2>
              <span className="font-mono text-[0.6875rem] text-zinc-400">
                {String(donation.images.length).padStart(2, '0')}
              </span>
            </div>
            {donation.images.length > 0 ? (
              <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {donation.images.map((src, index) => (
                  <li
                    key={`${src.slice(-20)}-${index}`}
                    className="aspect-[4/3] overflow-hidden rounded-xl border border-sand/70 bg-parchment"
                  >
                    <img
                      src={src}
                      alt={`Photo ${index + 1} attached to donation ${donation.id}`}
                      className="size-full object-cover"
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-xl border border-dashed border-sand bg-paper px-4 py-6 text-center text-sm text-zinc-500">
                No photos were attached to this donation.
              </p>
            )}
          </Panel>

          {donation.notes ? (
            <Panel className="p-5 sm:p-6">
              <h2 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                Notes
              </h2>
              <p className="mt-3 text-sm leading-6 text-zinc-700">{donation.notes}</p>
            </Panel>
          ) : null}
        </div>

        <div className="flex flex-col gap-6">
          <Panel className="p-5 sm:p-6">
            <h2 className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
              <MapPin className="size-4 text-brand-600" weight="regular" aria-hidden="true" />
              Pickup
            </h2>
            <p className="mt-3 text-sm leading-6 text-zinc-800">{formatAddress(donation.pickup.address)}</p>

            <dl className="mt-4 divide-y divide-dashed divide-sand/70 border-t border-dashed border-sand/70">
              <div className="grid gap-1 py-3 sm:grid-cols-[7rem_1fr] sm:gap-4">
                <dt className="text-xs uppercase tracking-wider text-zinc-400">Date</dt>
                <dd className="text-sm text-zinc-800">{formatDateOnly(donation.pickup.preferredDate)}</dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[7rem_1fr] sm:gap-4">
                <dt className="text-xs uppercase tracking-wider text-zinc-400">Time slot</dt>
                <dd className="text-sm text-zinc-800">{donation.pickup.timeSlot}</dd>
              </div>
              <div className="grid gap-1 py-3 sm:grid-cols-[7rem_1fr] sm:gap-4">
                <dt className="text-xs uppercase tracking-wider text-zinc-400">Instructions</dt>
                <dd className="text-sm text-zinc-700">{donation.pickup.instructions || '—'}</dd>
              </div>
            </dl>

            <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-paper px-3.5 py-3 text-xs leading-5 text-zinc-500">
              <LockKey className="mt-0.5 size-3.5 shrink-0 text-brand-600" weight="regular" aria-hidden="true" />
              This address is visible only to you and the coordinator assigned to this pickup.
            </p>
          </Panel>

          <Reveal y={12}>
            <Panel className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                  <Truck className="size-4 text-brand-600" weight="regular" aria-hidden="true" />
                  Status timeline
                </h2>
                <span className="rounded-md border border-sand/70 bg-paper px-2.5 py-1 text-[0.6875rem] text-zinc-500">
                  {STATUS_DESCRIPTIONS[donation.status]}
                </span>
              </div>

              <div className="mt-5">
                <StatusTimeline timeline={donation.timeline} status={donation.status} />
              </div>

              {actionError ? (
                <Alert tone="error" title="Could not update" className="mt-4">
                  {actionError}
                </Alert>
              ) : null}

              {!complete ? (
                <div className="mt-5 border-t border-dashed border-sand pt-4">
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={advancing}
                    onClick={advance}
                    leadingIcon={<ArrowRight className="size-4" weight="regular" aria-hidden="true" />}
                  >
                    {advancing ? 'Updating…' : 'Prototype: advance to next stage'}
                  </Button>
                  <p className="mt-2 text-xs leading-5 text-zinc-400">
                    Demo control — simulates the next status update a real backend would send.
                  </p>
                </div>
              ) : (
                <p className="mt-5 border-t border-dashed border-sand pt-4 text-sm text-zinc-500">
                  This donation has completed its journey.{' '}
                  <Link to="/app/donate" className="font-medium text-brand-700 underline-offset-4 hover:underline">
                    Start another one
                  </Link>
                  .
                </p>
              )}
            </Panel>
          </Reveal>

          <GarmentTag
            eyebrow="Rewoven"
            title="Thank you"
            note="For making a difference, one garment at a time."
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to="/app/donations" className={buttonClass('secondary', 'md')}>
          All donations
        </Link>
        <Link to="/app" className={buttonClass('ghost', 'md')}>
          Dashboard
        </Link>
      </div>
    </div>
  )
}
