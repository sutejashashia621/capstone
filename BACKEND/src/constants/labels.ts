import { z } from 'zod'
import type {
  AgeGroup,
  ClothingSize,
  ClothingType,
  Condition,
  DonationStatus,
  Gender,
  TimeSlot,
} from '../generated/prisma/client.js'

// Database enum key -> the exact label the frontend shows and sends
// (see FRONTEND/src/types/index.ts and lib/options.ts).

export const CLOTHING_TYPE_LABELS = {
  SHIRT: 'Shirt',
  T_SHIRT: 'T-shirt',
  TROUSERS: 'Trousers',
  JEANS: 'Jeans',
  JACKET: 'Jacket',
  SWEATER: 'Sweater',
  DRESS: 'Dress',
  SAREE: 'Saree',
  KURTA: 'Kurta',
  OTHER: 'Other',
} as const satisfies Record<ClothingType, string>

export const GENDER_LABELS = {
  MALE: 'Male',
  FEMALE: 'Female',
  UNISEX: 'Unisex',
} as const satisfies Record<Gender, string>

export const AGE_GROUP_LABELS = {
  INFANT: 'Infant',
  CHILD: 'Child',
  TEENAGER: 'Teenager',
  ADULT: 'Adult',
  SENIOR: 'Senior',
} as const satisfies Record<AgeGroup, string>

export const SIZE_LABELS = {
  XS: 'XS',
  S: 'S',
  M: 'M',
  L: 'L',
  XL: 'XL',
  XXL: 'XXL',
  OTHER: 'Other',
} as const satisfies Record<ClothingSize, string>

export const CONDITION_LABELS = {
  LIKE_NEW: 'Like New',
  GOOD: 'Good',
  USABLE: 'Usable',
  NEEDS_MINOR_REPAIR: 'Needs Minor Repair',
} as const satisfies Record<Condition, string>

/** Labels contain an en dash (U+2013), exactly as in the frontend. */
export const TIME_SLOT_LABELS = {
  MORNING: 'Morning (8:00 – 11:00)',
  AFTERNOON: 'Afternoon (11:00 – 14:00)',
  EVENING: 'Evening (16:00 – 19:00)',
  NIGHT: 'Night (19:00 – 21:00)',
} as const satisfies Record<TimeSlot, string>

export const STATUS_LABELS = {
  SUBMITTED: 'Submitted',
  VERIFIED: 'Verified',
  PICKUP_ASSIGNED: 'Pickup Assigned',
  PICKED_UP: 'Picked Up',
  DELIVERED: 'Delivered',
} as const satisfies Record<DonationStatus, string>

/** Zod schema accepting a UI label and producing the database enum key. */
export function labelEnum<K extends string>(labels: Record<K, string>, message = 'Choose a valid option.') {
  const byLabel = new Map<string, K>((Object.entries(labels) as [K, string][]).map(([key, label]) => [label, key]))
  return z
    .string({ message })
    .refine((value) => byLabel.has(value), message)
    .transform((value) => byLabel.get(value)!)
}
