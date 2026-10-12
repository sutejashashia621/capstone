import { Check } from '@phosphor-icons/react'
import { ChipGroup } from '../../../components/ui/ChipGroup'
import { TextareaField, TextField } from '../../../components/ui/Field'
import { cn } from '../../../lib/format'
import {
  AGE_GROUPS,
  CONDITIONS,
  CONDITION_NOTES,
  CLOTHING_TYPES,
  GENDERS,
  SIZES,
} from '../../../lib/options'
import type { ClothingType } from '../../../types'
import { StepIntro, type DonateStepProps } from './shared'

/** Garment photography per clothing type (one image each, cropped from the category reference sheet). */
const TYPE_PHOTO: Record<ClothingType, string> = {
  Shirt: '/assets/category-shirt.jpg',
  'T-shirt': '/assets/category-tshirt.jpg',
  Trousers: '/assets/category-trousers.jpg',
  Jeans: '/assets/category-jeans.jpg',
  Jacket: '/assets/category-jacket.jpg',
  Sweater: '/assets/category-sweater.jpg',
  Dress: '/assets/category-dress.jpg',
  Saree: '/assets/category-saree.jpg',
  Kurta: '/assets/category-kurta.jpg',
  Other: '/assets/category-other.jpg',
}

/** Garment-card radio grid for the clothing type — same data, photographic presentation. */
function GarmentPicker({
  value,
  onChange,
  error,
}: {
  value: ClothingType
  onChange: (type: ClothingType) => void
  error?: string
}) {
  return (
    <fieldset aria-invalid={error ? true : undefined}>
      <legend className="text-sm font-medium text-zinc-800">Clothing type</legend>
      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5" role="presentation">
        {CLOTHING_TYPES.map((option) => {
          const active = option === value
          return (
            <label
              key={option}
              className={cn(
                'relative flex cursor-pointer flex-col overflow-hidden rounded-xl border text-center transition-all duration-200 ease-fluid focus-within:ring-4 focus-within:ring-brand-200',
                active
                  ? 'border-brand-700 bg-brand-50 shadow-[0_12px_24px_-16px_rgba(29,51,37,0.7)] ring-1 ring-brand-700'
                  : 'border-sand/80 bg-cream text-zinc-700 hover:border-brand-300 hover:bg-white active:scale-[0.98]',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-2 top-2 z-10 flex size-4 items-center justify-center rounded-[4px] border transition-colors',
                  active ? 'border-brand-700 bg-brand-700 text-cream' : 'border-zinc-300 bg-white text-transparent',
                )}
              >
                <Check className="size-3" weight="bold" />
              </span>
              <input
                type="radio"
                name="clothing-type"
                value={option}
                checked={active}
                onChange={() => onChange(option)}
                className="sr-only"
              />
              <img
                src={TYPE_PHOTO[option]}
                alt=""
                loading="lazy"
                className="h-28 w-full object-cover object-center"
              />
              <span className={cn('px-2 py-2 text-sm', active ? 'font-medium text-brand-900' : undefined)}>
                {option}
              </span>
            </label>
          )
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[0.8125rem] text-red-600">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}

export function StepClothing({ draft, errors, updateItem }: DonateStepProps) {
  const { item } = draft

  return (
    <div className="flex flex-col gap-7">
      <StepIntro text="Tell us what you are giving. These tags decide which organisation the batch is routed to." />

      <GarmentPicker
        value={item.type}
        onChange={(type) => updateItem({ type })}
        error={errors.type}
      />

      <div className="grid gap-6 sm:grid-cols-2">
        <ChipGroup
          label="Gender"
          name="gender"
          options={GENDERS}
          value={item.gender}
          onChange={(gender) => updateItem({ gender })}
          error={errors.gender}
        />
        <ChipGroup
          label="Age group"
          name="age-group"
          options={AGE_GROUPS}
          value={item.ageGroup}
          onChange={(ageGroup) => updateItem({ ageGroup })}
          error={errors.ageGroup}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <ChipGroup
          label="Size"
          name="size"
          options={SIZES}
          value={item.size}
          onChange={(size) => updateItem({ size })}
          error={errors.size}
        />
        <TextField
          id="donate-quantity"
          label="Quantity"
          type="number"
          inputMode="numeric"
          min={1}
          max={500}
          required
          value={String(item.quantity)}
          onChange={(event) => updateItem({ quantity: Math.max(1, Number(event.target.value) || 1) })}
          error={errors.quantity}
          hint="Number of pieces in this batch."
        />
      </div>

      <div className="flex flex-col gap-3">
        <ChipGroup
          label="Condition"
          name="condition"
          options={CONDITIONS}
          value={item.condition}
          onChange={(condition) => updateItem({ condition })}
          error={errors.condition}
        />
        <p className="rounded-xl border border-sand/70 bg-paper px-4 py-3 text-sm text-zinc-600">
          <span className="font-medium text-zinc-900">{item.condition} — </span>
          {CONDITION_NOTES[item.condition]}
        </p>
      </div>

      <TextareaField
        id="donate-description"
        label="Description"
        rows={4}
        placeholder="Cotton shirts, lightly worn, one has a missing button…"
        value={item.description}
        onChange={(event) => updateItem({ description: event.target.value })}
        error={errors.description}
        hint="Optional, but fabric and flaws are useful for the sorting team."
      />
    </div>
  )
}
