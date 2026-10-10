import { ArrowLeft, ArrowRight, WarningCircle } from '@phosphor-icons/react'
import { useRef, useState, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { Stepper } from '../../components/ui/Stepper'
import { WovenMark } from '../../components/brand/WovenMark'
import { useAuth } from '../../context/auth-context'
import { hasErrors, validateAddress, validatePickupDate } from '../../lib/validation'
import { usePageTitle } from '../../lib/hooks'
import { TIME_SLOTS } from '../../lib/options'
import { api } from '../../services'
import type { Address, ClothingItem, DonationDraft, Pickup } from '../../types'
import { StepClothing } from './donate/StepClothing'
import { StepPhotos } from './donate/StepPhotos'
import { StepPickup } from './donate/StepPickup'
import { StepReview } from './donate/StepReview'
import type { DonateErrors } from './donate/shared'

const STEPS = ['Clothing', 'Photos', 'Pickup', 'Review']

const STEP_TITLES = [
  'What are you giving?',
  'Show us the batch',
  'Where do we collect?',
  'Review & submit',
]

const STEP_SUBS = [
  'Select the type(s) of clothing you want to donate.',
  'Attach one or two clear pictures of the batch.',
  'Tell us where and when to collect the batch.',
  'Check the tag once, then tie it off by submitting.',
]

/** Editorial photographic rail beside the wizard. */
function DonateRail() {
  return (
    <aside className="hidden overflow-hidden rounded-2xl border border-sand/70 xl:block">
      <img
        src="/assets/rail-donate.jpg"
        alt="Rewoven editorial collage — good clothes, great communities"
        loading="lazy"
        className="h-auto w-full"
      />
    </aside>
  )
}

const EMPTY_ADDRESS: Address = { house: '', area: '', city: '', state: '', pincode: '' }

function initialDraft(preferred: Address | null): DonationDraft {
  const item: ClothingItem = {
    type: 'Shirt',
    gender: 'Unisex',
    ageGroup: 'Adult',
    size: 'M',
    condition: 'Good',
    quantity: 1,
    description: '',
  }
  const pickup: Pickup = {
    address: preferred ?? EMPTY_ADDRESS,
    instructions: '',
    preferredDate: '',
    timeSlot: TIME_SLOTS[0],
  }
  return { item, images: [], pickup, notes: '' }
}

function validateStep(step: number, draft: DonationDraft): DonateErrors {
  const errors: DonateErrors = {}

  if (step === 0) {
    if (!Number.isFinite(draft.item.quantity) || draft.item.quantity < 1) {
      errors.quantity = 'Quantity must be at least 1.'
    }
    if (draft.item.quantity > 500) {
      errors.quantity = 'For batches above 500 pieces, split the donation.'
    }
    if (draft.item.description.length > 600) {
      errors.description = 'Keep the description under 600 characters.'
    }
  }

  if (step === 2) {
    Object.assign(errors, validateAddress(draft.pickup.address))
    const dateError = validatePickupDate(draft.pickup.preferredDate)
    if (dateError) errors.preferredDate = dateError
    if (!draft.pickup.timeSlot) errors.timeSlot = 'Choose a time slot.'
  }

  return errors
}

export function DonatePage() {
  usePageTitle('Donate clothes · Rewoven')
  const { user } = useAuth()
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [draft, setDraft] = useState<DonationDraft>(() => initialDraft(user?.defaultAddress ?? null))
  const [errors, setErrors] = useState<DonateErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const stepRef: RefObject<HTMLDivElement | null> = useRef(null)

  const focusStep = () => {
    requestAnimationFrame(() => stepRef.current?.focus())
  }

  const update = (patch: Partial<DonationDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }))
    setErrors({})
    setFormError(null)
  }

  const updateItem = (patch: Partial<ClothingItem>) => {
    setDraft((prev) => ({ ...prev, item: { ...prev.item, ...patch } }))
    setErrors({})
    setFormError(null)
  }

  const updatePickup = (patch: Partial<Pickup>) => {
    setDraft((prev) => ({ ...prev, pickup: { ...prev.pickup, ...patch } }))
    setErrors({})
    setFormError(null)
  }

  const goNext = () => {
    const found = validateStep(step, draft)
    setErrors(found)
    if (hasErrors(found)) {
      setFormError('Please correct the highlighted fields before continuing.')
      return
    }
    setFormError(null)
    setStep((current) => Math.min(current + 1, STEPS.length - 1))
    focusStep()
  }

  const goBack = () => {
    setErrors({})
    setFormError(null)
    setSubmitError(null)
    setStep((current) => Math.max(current - 1, 0))
    focusStep()
  }

  const jumpTo = (index: number) => {
    if (index >= step) return
    setErrors({})
    setFormError(null)
    setStep(index)
    focusStep()
  }

  const submit = async () => {
    setSubmitError(null)

    const all: DonateErrors = {
      ...validateStep(0, draft),
      ...validateStep(2, draft),
    }
    if (hasErrors(all)) {
      setErrors(all)
      setFormError('Some sections still need attention. Jump back to fix them.')
      setStep(0)
      focusStep()
      return
    }

    setSubmitting(true)
    try {
      const donation = await api.createDonation({
        item: draft.item,
        images: draft.images,
        pickup: draft.pickup,
        notes: draft.notes,
      })
      navigate(`/app/donate/confirmation/${donation.id}`, { replace: true })
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'The donation could not be recorded. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const stepProps = { draft, errors, update, updateItem, updatePickup }

  return (
    <div className="flex flex-col gap-8">
      <header className="stagger">
        <Link
          to="/app"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-zinc-900"
        >
          <ArrowLeft className="size-4" weight="regular" aria-hidden="true" />
          Dashboard
        </Link>
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-zinc-500">
              <WovenMark className="size-4 text-brand-800" />
              Donation / {String(step + 1).padStart(2, '0')}
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-zinc-900 sm:text-4xl">
              {STEP_TITLES[step]}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
              {STEP_SUBS[step]}
            </p>
          </div>
          <p className="shrink-0 font-mono text-[0.6875rem] uppercase tracking-[0.16em] text-zinc-400">
            Draft saved in this tab
          </p>
        </div>
      </header>

      <Stepper steps={STEPS} current={step} onSelect={jumpTo} />

      {formError ? (
        <Alert tone="error" title="Check the form" onDismiss={() => setFormError(null)}>
          {formError}
        </Alert>
      ) : null}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_13rem]">
        <Panel className="min-w-0 p-5 sm:p-7 lg:p-8">
        <div ref={stepRef} tabIndex={-1} className="outline-none">
          {step === 0 ? <StepClothing {...stepProps} /> : null}
          {step === 1 ? <StepPhotos {...stepProps} /> : null}
          {step === 2 ? <StepPickup {...stepProps} /> : null}
          {step === 3 ? (
            <StepReview
              {...stepProps}
              onEdit={jumpTo}
              onSubmit={submit}
              submitting={submitting}
              submitError={submitError}
            />
          ) : null}
        </div>
        </Panel>
        <DonateRail />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="md"
          onClick={goBack}
          disabled={step === 0 || submitting}
          leadingIcon={<ArrowLeft className="size-4" weight="regular" aria-hidden="true" />}
        >
          Back
        </Button>

        {step < STEPS.length - 1 ? (
          <Button size="md" onClick={goNext}>
            Continue
            <ArrowRight className="size-4" weight="regular" aria-hidden="true" />
          </Button>
        ) : (
          <p className="inline-flex items-center gap-2 text-sm text-zinc-500">
            <WarningCircle className="size-4 text-zinc-400" weight="regular" aria-hidden="true" />
            You can edit every section before submitting.
          </p>
        )}
      </div>
    </div>
  )
}
