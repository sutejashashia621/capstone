import { TextareaField, TextField, SelectField } from '../../../components/ui/Field'
import { ChipGroup } from '../../../components/ui/ChipGroup'
import { INDIAN_STATES, TIME_SLOTS, todayIso } from '../../../lib/options'
import { StepIntro, type DonateStepProps } from './shared'

export function StepPickup({ draft, errors, updatePickup, update }: DonateStepProps) {
  const { pickup } = draft

  return (
    <div className="flex flex-col gap-7">
      <StepIntro
        kicker="Rewoven donation / 03"
        title="Where do we collect?"
        text="Where should the clothes be collected from, and when suits you? Your address stays private to your account."
      />

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          id="pickup-house"
          label="House / building / apartment"
          required
          autoComplete="address-line1"
          placeholder="402, Sagar Residency"
          value={pickup.address.house}
          onChange={(event) => updatePickup({ address: { ...pickup.address, house: event.target.value } })}
          error={errors.house}
        />
        <TextField
          id="pickup-area"
          label="Area / locality"
          required
          autoComplete="address-line2"
          placeholder="12th Main, Indiranagar"
          value={pickup.address.area}
          onChange={(event) => updatePickup({ address: { ...pickup.address, area: event.target.value } })}
          error={errors.area}
        />
        <TextField
          id="pickup-city"
          label="City"
          required
          autoComplete="address-level2"
          placeholder="Bengaluru"
          value={pickup.address.city}
          onChange={(event) => updatePickup({ address: { ...pickup.address, city: event.target.value } })}
          error={errors.city}
        />
        <SelectField
          id="pickup-state"
          label="State"
          required
          autoComplete="address-level1"
          placeholder="Select a state"
          value={pickup.address.state}
          onChange={(event) => updatePickup({ address: { ...pickup.address, state: event.target.value } })}
          error={errors.state}
        >
          {INDIAN_STATES.map((state) => (
            <option key={state} value={state}>
              {state}
            </option>
          ))}
        </SelectField>
        <TextField
          id="pickup-pincode"
          label="PIN code"
          required
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={6}
          placeholder="560038"
          value={pickup.address.pincode}
          onChange={(event) =>
            updatePickup({
              address: { ...pickup.address, pincode: event.target.value.replace(/\D/g, '').slice(0, 6) },
            })
          }
          error={errors.pincode}
        />
        <TextField
          id="pickup-date"
          label="Preferred pickup date"
          type="date"
          required
          min={todayIso()}
          value={pickup.preferredDate}
          onChange={(event) => updatePickup({ preferredDate: event.target.value })}
          error={errors.preferredDate}
        />
      </div>

      <ChipGroup
        label="Preferred time slot"
        name="time-slot"
        options={TIME_SLOTS}
        value={pickup.timeSlot}
        onChange={(timeSlot) => updatePickup({ timeSlot })}
        error={errors.timeSlot}
        columns={2}
      />

      <TextareaField
        id="pickup-instructions"
        label="Additional pickup instructions"
        rows={3}
        placeholder="Ring the bell twice. If there is no answer, leave with the security desk."
        value={pickup.instructions}
        onChange={(event) => updatePickup({ instructions: event.target.value })}
        error={errors.instructions}
        hint="Optional — gate codes, landmarks or a preferred contact method."
      />

      <TextareaField
        id="donate-notes"
        label="Notes for the sorting team"
        rows={3}
        placeholder="Two shirts need a button replaced before distribution."
        value={draft.notes}
        onChange={(event) => update({ notes: event.target.value })}
        error={errors.notes}
        hint="Optional — anything the sorting team should know."
      />
    </div>
  )
}
