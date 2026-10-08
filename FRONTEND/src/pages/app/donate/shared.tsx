import type { ClothingItem, DonationDraft, Pickup } from '../../../types'

export type DonateErrors = Record<string, string | undefined>

export interface DonateStepProps {
  draft: DonationDraft
  errors: DonateErrors
  update: (patch: Partial<DonationDraft>) => void
  updateItem: (patch: Partial<ClothingItem>) => void
  updatePickup: (patch: Partial<Pickup>) => void
}

export function StepIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="border-b border-zinc-100 pb-5">
      <h2 className="text-lg font-semibold tracking-tight text-zinc-900">{title}</h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-600">{text}</p>
    </div>
  )
}
