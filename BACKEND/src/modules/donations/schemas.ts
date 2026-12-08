import { z } from 'zod'
import {
  AGE_GROUP_LABELS,
  CLOTHING_TYPE_LABELS,
  CONDITION_LABELS,
  GENDER_LABELS,
  SIZE_LABELS,
  STATUS_LABELS,
  TIME_SLOT_LABELS,
  labelEnum,
} from '../../constants/labels.js'
import { ISO_DATE, isRealDate, todayInIST } from '../../lib/dates.js'
import { multiLine, singleLine } from '../../lib/text.js'
import { addressSchema } from '../auth/schemas.js'

// Limits mirror the donate form (quantity 1-500, description 600). The rest are
// generous safety caps. Objects are strict so clients cannot set ids, owners or status.

export const MAX_ITEMS_PER_DONATION = 10
export const MAX_PHOTOS_PER_DONATION = 6

const itemSchema = z
  .object({
    type: labelEnum(CLOTHING_TYPE_LABELS, 'Choose a clothing type.'),
    gender: labelEnum(GENDER_LABELS, 'Choose a gender.'),
    ageGroup: labelEnum(AGE_GROUP_LABELS, 'Choose an age group.'),
    size: labelEnum(SIZE_LABELS, 'Choose a size.'),
    condition: labelEnum(CONDITION_LABELS, 'Choose a condition.'),
    quantity: z
      .number({ message: 'Quantity must be a whole number.' })
      .int('Quantity must be a whole number.')
      .min(1, 'Quantity must be at least 1.')
      .max(500, 'For batches above 500 pieces, split the donation.'),
    // Cleaned before the limit applies: control characters (a NUL would fail in PostgreSQL) and bidi overrides go.
    description: z.string().transform(multiLine).pipe(z.string().max(600, 'Keep the description under 600 characters.')).default(''),
  })
  .strict()

/** Built per request so "today" (in IST) comes from an injectable clock. */
export function buildCreateDonationSchema(now: () => Date) {
  const pickupSchema = z
    .object({
      address: addressSchema,
      instructions: z.string().transform(multiLine).pipe(z.string().max(1000, 'Keep instructions under 1000 characters.')).default(''),
      preferredDate: z
        .string({ message: 'Choose a preferred pickup date.' })
        .refine((value) => ISO_DATE.test(value) && isRealDate(value), 'Enter a valid date (YYYY-MM-DD).')
        .refine((value) => !isRealDate(value) || value >= todayInIST(now()), 'Pickup date cannot be in the past.'),
      timeSlot: labelEnum(TIME_SLOT_LABELS, 'Choose a time slot.'),
    })
    .strict()

  return z
    .object({
      items: z
        .array(itemSchema)
        .min(1, 'Add at least one clothing item.')
        .max(MAX_ITEMS_PER_DONATION, `A donation can have at most ${MAX_ITEMS_PER_DONATION} item groups.`),
      pickup: pickupSchema,
      notes: z.string().transform(multiLine).pipe(z.string().max(1000, 'Keep notes under 1000 characters.')).default(''),
      /** Ids returned by POST /photos. They must be the caller's own and not yet attached. */
      photoIds: z
        .array(z.string().uuid('Invalid photo.'))
        .max(MAX_PHOTOS_PER_DONATION, `You can attach up to ${MAX_PHOTOS_PER_DONATION} photos per donation.`)
        .refine((ids) => new Set(ids).size === ids.length, 'Each photo can only be attached once.')
        .default([]),
    })
    .strict()
}

/**
 * Marking a donation Delivered requires the recipient organisation's name, which is recorded in
 * the status event's note ("Delivered to <name>"). It is rejected for every other status.
 */
export const statusChangeSchema = z
  .object({
    status: labelEnum(STATUS_LABELS, 'Choose a valid status.'),
    note: z.string().transform(multiLine).pipe(z.string().max(500, 'Keep the note under 500 characters.')).optional(),
    recipientOrganisation: z
      .string({ message: 'Enter the recipient organisation.' })
      .transform(singleLine)
      .pipe(z.string().min(2, 'Enter the recipient organisation.').max(120, 'Keep the organisation name under 120 characters.'))
      .optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.status === 'DELIVERED' && value.recipientOrganisation === undefined) {
      context.addIssue({ code: 'custom', path: ['recipientOrganisation'], message: 'Enter the recipient organisation.' })
    }
    if (value.status !== 'DELIVERED' && value.recipientOrganisation !== undefined) {
      context.addIssue({ code: 'custom', path: ['recipientOrganisation'], message: 'The recipient organisation is only recorded when marking a donation as delivered.' })
    }
  })

/**
 * Returning a donation to its previous stage. `expectedStatus` is the stage the administrator was
 * looking at; if the donation has moved since, the request is refused instead of overwriting the
 * newer status. `reason` is optional and is recorded in the timeline.
 */
export const revertStatusSchema = z
  .object({
    expectedStatus: labelEnum(STATUS_LABELS, 'Choose a valid status.'),
    reason: z
      .string()
      .transform(singleLine)
      .pipe(z.string().max(500, 'Keep the reason under 500 characters.'))
      .optional(),
  })
  .strict()

/** Staff worklist query: optional status filter and a bounded page size. Unknown parameters are rejected. */
export const staffListQuerySchema = z
  .object({
    status: labelEnum(STATUS_LABELS, 'Choose a valid status.').optional(),
    limit: z.coerce.number().int().min(1, 'Limit must be between 1 and 100.').max(100, 'Limit must be between 1 and 100.').default(50),
  })
  .strict()

export const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(100),
})

export type CreateDonationInput = z.infer<ReturnType<typeof buildCreateDonationSchema>>
export type StatusChangeInput = z.infer<typeof statusChangeSchema>
export type StaffListQuery = z.infer<typeof staffListQuerySchema>
export type RevertStatusInput = z.infer<typeof revertStatusSchema>
