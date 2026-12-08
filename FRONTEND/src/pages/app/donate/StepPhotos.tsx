import { PhotoUploader } from '../../../components/donation/PhotoUploader'
import { isMockApi } from '../../../services'
import { StepIntro, type DonateStepProps } from './shared'

const TIPS = [
  'Use daylight so colours and stains are visible.',
  'One wide shot of the whole batch, plus a close-up of any damage.',
  isMockApi
    ? 'Photos stay on this device — nothing is uploaded to a server.'
    : 'Photos are uploaded privately when you submit. Only you and ClothRelay’s pickup staff and administrators can see them.',
]

export function StepPhotos({ draft, errors, update }: DonateStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <StepIntro text="Attach one or two clear pictures of the batch. They are checked before a pickup is scheduled." />

      <PhotoUploader
        images={draft.images}
        onAdd={(urls) => update({ images: [...draft.images, ...urls] })}
        onRemove={(index) => update({ images: draft.images.filter((_, i) => i !== index) })}
        error={errors.images}
      />

      <ul className="rounded-xl border border-sand/70 bg-paper p-5">
        <li className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
          What helps most
        </li>
        {TIPS.map((tip) => (
          <li key={tip} className="mt-2.5 flex gap-3 text-sm leading-6 text-zinc-600">
            <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden="true" />
            {tip}
          </li>
        ))}
      </ul>
    </div>
  )
}
