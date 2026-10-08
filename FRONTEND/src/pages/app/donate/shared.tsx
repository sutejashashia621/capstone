import type { ClothingItem, DonationDraft, Pickup } from '../../../types'

export type DonateErrors = Record<string, string | undefined>

export interface DonateStepProps {
  draft: DonationDraft
  errors: DonateErrors
  update: (patch: Partial<DonationDraft>) => void
  updateItem: (patch: Partial<ClothingItem>) => void
  updatePickup: (patch: Partial<Pickup>) => void
}

/** Tag-style step intro: mono kicker, serif title, short guidance. */
export function StepIntro({ kicker, title, text }: { kicker: string; title: string; text: string }) {
  return (
    <div className="border-b border-dashed border-sand pb-5">
      <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-clay-700">{kicker}</p>
      <h2 className="mt-2 font-display text-2xl font-semibold tracking-tight text-zinc-900">
        {title}
      </h2>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-600">{text}</p>
    </div>
  )
}
