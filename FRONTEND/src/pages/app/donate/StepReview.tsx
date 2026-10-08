import { ArrowRight, PencilSimple, WarningCircle } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { formatAddress, formatDateOnly } from '../../../lib/format'
import { StepIntro, type DonateStepProps } from './shared'

interface StepReviewProps extends DonateStepProps {
  onEdit: (step: number) => void
  onSubmit: () => void
  submitting: boolean
  submitError: string | null
}

function ReviewBlock({
  title,
  step,
  onEdit,
  children,
}: {
  title: string
  step: number
  onEdit: (step: number) => void
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-sand/70 bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4 border-b border-dashed border-sand pb-4">
        <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
          {title}
        </h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
        >
          <PencilSimple className="size-3.5" weight="regular" aria-hidden="true" />
          Edit
        </button>
      </div>
      <div className="pt-4">{children}</div>
    </section>
  )
}

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-xs uppercase tracking-wider text-zinc-400">{label}</dt>
      <dd className="text-sm leading-6 text-zinc-800">{value}</dd>
    </div>
  )
}

export function StepReview({
  draft,
  onEdit,
  onSubmit,
  submitting,
  submitError,
}: StepReviewProps) {
  const { item, pickup, images } = draft
  const quantity = item.quantity

  return (
    <div className="flex flex-col gap-6">
      <StepIntro
        kicker="Rewoven donation / 04"
        title="Review & submit"
        text="Check everything once. You can jump back to any section before submitting."
      />

      {submitError ? (
        <Alert tone="error" title="Submission failed">
          {submitError} Your entries are still here — press Submit Donation to try again.
        </Alert>
      ) : null}

      <ReviewBlock title="Clothing information" step={0} onEdit={onEdit}>
        <dl className="divide-y divide-dashed divide-sand/70">
          <DetailRow label="Type" value={item.type} />
          <DetailRow label="Gender" value={item.gender} />
          <DetailRow label="Age group" value={item.ageGroup} />
          <DetailRow label="Size" value={item.size} />
          <DetailRow label="Condition" value={item.condition} />
          <DetailRow
            label="Quantity"
            value={<span className="font-mono">{quantity} pieces</span>}
          />
          <DetailRow label="Description" value={item.description || '—'} />
        </dl>
      </ReviewBlock>

      <ReviewBlock title="Photos" step={1} onEdit={onEdit}>
        {images.length > 0 ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {images.map((src, index) => (
              <li
                key={`${src.slice(-20)}-${index}`}
                className="aspect-square overflow-hidden rounded-xl border border-sand/70 bg-parchment"
              >
                <img
                  src={src}
                  alt={`Photo ${index + 1} of the donation batch`}
                  className="size-full object-cover"
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-500">No photos attached to this donation.</p>
        )}
      </ReviewBlock>

      <ReviewBlock title="Pickup details" step={2} onEdit={onEdit}>
        <dl className="divide-y divide-dashed divide-sand/70">
          <DetailRow label="Address" value={formatAddress(pickup.address)} />
          <DetailRow label="Date" value={formatDateOnly(pickup.preferredDate)} />
          <DetailRow label="Time slot" value={pickup.timeSlot} />
          <DetailRow label="Instructions" value={pickup.instructions || '—'} />
          <DetailRow label="Sorting notes" value={draft.notes || '—'} />
        </dl>
      </ReviewBlock>

      <section className="rounded-2xl border border-brand-200 bg-brand-50 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-brand-700">
              Submission
            </h3>
            <p className="mt-2 text-sm leading-6 text-brand-900/80">
              Submitting records this donation with status <strong>Submitted</strong> and creates a
              reference such as <span className="font-mono">DON-1005</span>.
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl tracking-tight text-brand-900">
              {String(quantity).padStart(2, '0')}
            </p>
            <p className="text-xs uppercase tracking-wider text-brand-700/70">pieces</p>
          </div>
        </div>

        <div className="mt-5 border-t border-brand-200 pt-5">
          <Button
            type="button"
            size="lg"
            onClick={onSubmit}
            loading={submitting}
            className="w-full sm:w-auto"
          >
            {submitting ? 'Submitting donation…' : 'Submit Donation'}
            {!submitting ? <ArrowRight className="size-4" weight="regular" aria-hidden="true" /> : null}
          </Button>
          {submitting ? (
            <p className="mt-3 inline-flex items-center gap-2 text-sm text-brand-800/80">
              <WarningCircle className="size-4" weight="regular" aria-hidden="true" />
              Keep this tab open while the donation is recorded.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  )
}
