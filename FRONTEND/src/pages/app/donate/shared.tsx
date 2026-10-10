import type { ClothingItem, DonationDraft, Pickup } from '../../../types'

export type DonateErrors = Record<string, string | undefined>

export interface DonateStepProps {
  draft: DonationDraft
  errors: DonateErrors
  update: (patch: Partial<DonationDraft>) => void
  updateItem: (patch: Partial<ClothingItem>) => void
  updatePickup: (patch: Partial<Pickup>) => void
}

/** Short guidance line under the step masthead. */
export function StepIntro({ text }: { text: string }) {
  return <p className="max-w-2xl text-sm leading-6 text-zinc-600">{text}</p>
}
