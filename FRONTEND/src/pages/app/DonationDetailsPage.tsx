import { ArrowCounterClockwise, ArrowRight, Leaf, LockKey, MapPin, Truck, UserCircle } from '@phosphor-icons/react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { StatusBadge, StatusTimeline } from '../../components/donation/StatusDisplay'
import { GarmentIcon } from '../../components/brand/GarmentIcon'
import { Reveal } from '../../components/bits/Reveal'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { buttonClass } from '../../components/ui/buttonClass'
import { Alert } from '../../components/ui/Alert'
import { EmptyState } from '../../components/ui/EmptyState'
import { PageHeader } from '../../components/ui/PageHeader'
import { Panel } from '../../components/ui/Panel'
import { TextField } from '../../components/ui/Field'
import { Skeleton } from '../../components/ui/Skeleton'
import { cn, formatAddress, formatDateOnly, pluralise } from '../../lib/format'
import { TYPE_PHOTO } from '../../lib/garmentPhotos'
import { STATUS_DESCRIPTIONS } from '../../lib/options'
import { usePageTitle } from '../../lib/hooks'
import { useAuth } from '../../context/auth-context'
import { canDonate, donationListLink } from '../../lib/navigation'
import { RECIPIENT_MAX, reversalSummary, validateRecipientOrganisation, type ReversalSummary } from '../../lib/operations'
import { ApiError, api } from '../../services'
import type { ClothingItem, ClothingType, Donation, Gender } from '../../types'

const TYPE_PLURAL: Record<ClothingType, string> = {
  Shirt: 'Shirts',
  'T-shirt': 'T-shirts',
  Trousers: 'Trousers',
  Jeans: 'Jeans',
  Jacket: 'Jackets',
  Sweater: 'Sweaters',
  Dress: 'Dresses',
  Saree: 'Sarees',
  Kurta: 'Kurtas',
  Other: 'Mixed batch',
}

const GENDER_OWNER: Record<Gender, string> = {
  Male: "Men's",
  Female: "Women's",
  Unisex: 'Unisex',
}

/** Garment summary card: photograph, batch title, metadata, photo shortcut. */
function DonationSummaryCard({ donation }: { donation: Donation }) {
  const first = donation.items[0]
  const quantity = donation.items.reduce((sum, item) => sum + item.quantity, 0)
  const title =
    first.type === 'Other'
      ? 'Mixed batch'
      : `${GENDER_OWNER[first.gender]} ${TYPE_PLURAL[first.type]}`
  const conditions = [...new Set(donation.items.map((item) => item.condition))].join(', ')

  return (
    <Panel className="p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <img
          src={donation.images[0] ?? TYPE_PHOTO[first.type] ?? TYPE_PHOTO.Other}
          alt={
            donation.images[0]
              ? `First photo attached to donation ${donation.id}`
              : `Stock photo of ${first.type.toLowerCase()} for this batch`
          }
          loading="lazy"
          className={cn(
            'h-32 w-28 shrink-0 rounded-2xl border border-sand/70 bg-paper',
            // Both fill the tile. An uploaded photo is anchored to the top; the category stock photo (600x400, garment
            // centred on a plain ground) is centred, so the middle crop keeps the whole garment.
            donation.images[0] ? 'object-cover object-top' : 'object-cover object-center',
          )}
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-zinc-900">
            {title}
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {quantity} {pluralise(quantity, 'item')} · {conditions}
          </p>
          <a href="#donation-photos" className={buttonClass('secondary', 'sm', 'mt-4')}>
            View Photos
          </a>
        </div>
      </div>
    </Panel>
  )
}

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
  const { user } = useAuth()
  const listLink = donationListLink(user?.role)

  // `error` is set when the donation could not be LOADED (network, server); `donation: null` alone means it does not exist.
  const [record, setRecord] = useState<{ id: string; donation: Donation | null; error?: string } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [advancing, setAdvancing] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [recipientError, setRecipientError] = useState<string | undefined>()
  // The correction being confirmed. The stages are captured when the dialog opens, so a page that
  // refreshes underneath can never change what the administrator agreed to.
  const [returning, setReturning] = useState<ReversalSummary | null>(null)
  const [reason, setReason] = useState('')
  const [reverting, setReverting] = useState(false)

  const load = useCallback(() => {
    api
      .getDonation(id)
      .then((found) => setRecord({ id, donation: found }))
      .catch((error: unknown) =>
        setRecord({ id, donation: null, error: error instanceof Error ? error.message : 'Could not load this donation.' }),
      )
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const donation = record && record.id === id ? record.donation : undefined

  usePageTitle(donation ? `${donation.id} · ClothRelay` : 'Donation · ClothRelay')

  const advance = async () => {
    setActionError(null)
    // Delivery needs the recipient organisation. (The server checks it too; this just saves a round trip.)
    const needsRecipient = donation?.nextAction?.status === 'Delivered'
    if (needsRecipient) {
      const problem = validateRecipientOrganisation(recipient)
      setRecipientError(problem)
      if (problem) return
    }
    setAdvancing(true)
    try {
      const updated = await api.advanceDonationStatus(id, needsRecipient ? { recipientOrganisation: recipient } : undefined)
      setRecipient('')
      setRecord({ id, donation: updated })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not update the status.')
    } finally {
      setAdvancing(false)
    }
  }

  const confirmReturn = async () => {
    if (!returning) return
    setActionError(null)
    setReverting(true)
    try {
      // Sends the stage that was confirmed; the server refuses the change if the donation has moved since.
      const updated = await api.revertDonationStatus(id, { expectedStatus: returning.from, reason })
      setRecord({ id, donation: updated })
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not return the donation to the previous stage.')
      // The donation changed under us: show its real, current state.
      if (error instanceof ApiError && (error.code === 'invalid_transition' || error.code === 'conflict')) load()
    } finally {
      setReverting(false)
      setReturning(null)
      setReason('')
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

  if (donation === null && record?.error) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader back={{ to: listLink.to, label: listLink.label }} title="Could not load this donation" />
        <Alert tone="error" title="Something went wrong">
          {record.error}{' '}
          <button
            type="button"
            onClick={() => {
              setRecord(null)
              load()
            }}
            className="font-medium underline underline-offset-4"
          >
            Try again
          </button>
        </Alert>
      </div>
    )
  }

  if (donation === null) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader
          back={{ to: listLink.to, label: canDonate(user?.role) ? 'My donations' : listLink.label }}
          title="Donation not found"
        />
        <EmptyState
          size="page"
          title="We could not find this donation"
          description="The reference number may be wrong, or the donation does not belong to your account."
          actionLabel={canDonate(user?.role) ? 'Back to my donations' : 'Back to Operations'}
          onAction={() => navigate(listLink.to)}
        />
      </div>
    )
  }

  const complete = donation.status === 'Delivered'
  // Present only for administrators, and only when there is an earlier stage (decided by the server).
  const summary = reversalSummary(donation)

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        back={donation.donor ? { to: '/app/operations', label: 'Back to Operations' } : { to: '/app/donations', label: 'Back to My Donations' }}
        title="Donation Details"
        description={
          <span className="font-mono text-[0.6875rem] uppercase tracking-[0.16em]">
            {donation.id} · {formatDateOnly(donation.createdAt)}
          </span>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-stretch">
        <div className="flex flex-col gap-6">
          <DonationSummaryCard donation={donation} />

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

          <Panel id="donation-photos" className="scroll-mt-20 p-5 sm:p-6">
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
          {donation.donor ? (
            <Panel className="p-5 sm:p-6">
              <h2 className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
                <UserCircle className="size-4 text-brand-600" weight="regular" aria-hidden="true" />
                Donor
              </h2>
              <p className="mt-3 text-sm font-medium text-zinc-900">{donation.donor.fullName}</p>
              <p className="mt-1 text-sm text-zinc-700">
                <a href={`tel:${donation.donor.phone.replace(/[^+\d]/g, '')}`} className="underline-offset-4 hover:underline">
                  {donation.donor.phone}
                </a>
              </p>
              <p className="mt-4 flex items-start gap-2.5 rounded-xl bg-paper px-3.5 py-3 text-xs leading-5 text-zinc-500">
                <LockKey className="mt-0.5 size-3.5 shrink-0 text-brand-600" weight="regular" aria-hidden="true" />
                Contact details are shown to pickup staff and administrators only, to arrange this pickup.
              </p>
            </Panel>
          ) : null}

          <Panel className="order-last p-5 sm:p-6">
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
              This address is shown only to you and to ClothRelay’s pickup staff and administrators.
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
                <StatusTimeline timeline={donation.timeline} status={donation.status} showActors />
              </div>

              {actionError ? (
                <Alert tone="error" title="Could not update" className="mt-4">
                  {actionError}
                </Alert>
              ) : null}

              {!complete && donation.nextAction?.permitted ? (
                <div className="mt-5 border-t border-dashed border-sand pt-4">
                  {donation.nextAction.status === 'Delivered' ? (
                    <div className="mb-4">
                      <TextField
                        id="recipient-organisation"
                        label="Recipient organisation"
                        hint="Who received this donation? It is recorded in the timeline."
                        value={recipient}
                        onChange={(event) => {
                          setRecipient(event.target.value)
                          setRecipientError(undefined)
                        }}
                        error={recipientError}
                        maxLength={RECIPIENT_MAX}
                        autoComplete="off"
                        required
                      />
                    </div>
                  ) : null}
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={advancing}
                    onClick={advance}
                    leadingIcon={<ArrowRight className="size-4" weight="regular" aria-hidden="true" />}
                  >
                    {advancing ? 'Updating…' : 'Advance to next stage'}
                  </Button>
                  <p className="mt-2 text-xs leading-5 text-zinc-400">
                    Next stage: {donation.nextAction.status}. Staff action: you are allowed to perform this step.
                  </p>
                </div>
              ) : !complete && donation.nextAction ? (
                <p className="mt-5 border-t border-dashed border-sand pt-4 text-sm text-zinc-500">
                  Next stage: {donation.nextAction.status}. Your role cannot perform this step.
                </p>
              ) : complete ? (
                <p className="mt-5 border-t border-dashed border-sand pt-4 text-sm text-zinc-500">
                  This donation has completed its journey.
                  {canDonate(user?.role) ? (
                    <>
                      {' '}
                      <Link to="/app/donate" className="font-medium text-brand-700 underline-offset-4 hover:underline">
                        Start another one
                      </Link>
                      .
                    </>
                  ) : null}
                </p>
              ) : null}

              {summary ? (
                <div className="mt-6 rounded-xl border border-dashed border-red-200 bg-red-50/40 px-4 py-4">
                  <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-red-700/80">Correct a mistake</p>
                  <p className="mt-1.5 text-xs leading-5 text-zinc-600">
                    Advanced this donation by mistake? You can return it to <span className="font-medium">{summary.to}</span>. The
                    timeline keeps a record of the correction; nothing is deleted.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    leadingIcon={<ArrowCounterClockwise className="size-4" weight="regular" aria-hidden="true" />}
                    onClick={() => {
                      setActionError(null)
                      setReturning(summary)
                    }}
                  >
                    Return to previous stage
                  </Button>
                </div>
              ) : null}
            </Panel>
          </Reveal>

          {/* Takes whatever height the grid leaves between the cards above and below on lg. */}
          <Panel className="flex flex-col items-center justify-center gap-3 p-5 text-center sm:p-6 lg:flex-1">
            <Leaf className="size-7 text-brand-600" weight="duotone" aria-hidden="true" />
            <p className="font-display text-xl font-semibold tracking-tight text-zinc-900">
              Thank you for making a difference.
            </p>
            <span className="h-px w-10 bg-sand" aria-hidden="true" />
          </Panel>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link to={listLink.to} className={buttonClass('secondary', 'md')}>
          {listLink.label}
        </Link>
        <Link to="/app" className={buttonClass('ghost', 'md')}>
          Dashboard
        </Link>
      </div>

      <ConfirmDialog
        open={returning !== null}
        title="Return to previous stage?"
        confirmLabel={returning ? `Return to ${returning.to}` : 'Return'}
        busy={reverting}
        onConfirm={confirmReturn}
        onCancel={() => {
          setReturning(null)
          setReason('')
        }}
      >
        {returning ? (
          <>
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-sand/70 bg-paper px-4 py-3">
              <div>
                <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-zinc-400">Current stage</p>
                <div className="mt-1.5">
                  <StatusBadge status={returning.from} />
                </div>
              </div>
              <ArrowRight className="size-4 text-zinc-400" weight="regular" aria-hidden="true" />
              <div>
                <p className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-zinc-400">Return to</p>
                <div className="mt-1.5">
                  <StatusBadge status={returning.to} />
                </div>
              </div>
            </div>
            <p className="mt-3">
              This adds a correction to the timeline. Earlier entries stay on record, and the donor will see the
              donation at <span className="font-medium text-zinc-800">{returning.to}</span> again.
            </p>
            <div className="mt-4">
              <TextField
                id="reversal-reason"
                label="Reason (optional)"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                autoComplete="off"
              />
            </div>
          </>
        ) : null}
      </ConfirmDialog>
    </div>
  )
}
