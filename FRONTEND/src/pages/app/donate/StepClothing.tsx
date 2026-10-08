import { ChipGroup } from '../../../components/ui/ChipGroup'
import { TextareaField, TextField } from '../../../components/ui/Field'
import {
  AGE_GROUPS,
  CONDITIONS,
  CONDITION_NOTES,
  CLOTHING_TYPES,
  GENDERS,
  SIZES,
} from '../../../lib/options'
import { StepIntro, type DonateStepProps } from './shared'

export function StepClothing({ draft, errors, updateItem }: DonateStepProps) {
  const { item } = draft

  return (
    <div className="flex flex-col gap-7">
      <StepIntro
        title="Clothing information"
        text="Tell us what you are giving. These tags decide which organisation the batch is routed to."
      />

      <ChipGroup
        label="Clothing type"
        name="clothing-type"
        options={CLOTHING_TYPES}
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
        <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-600">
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
