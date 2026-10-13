import {
  AGE_GROUP_LABELS,
  CLOTHING_TYPE_LABELS,
  CONDITION_LABELS,
  GENDER_LABELS,
  SIZE_LABELS,
  STATUS_LABELS,
  TIME_SLOT_LABELS,
} from '../../constants/labels.js'
import type { Prisma, Role } from '../../generated/prisma/client.js'
import { STAFF_ROLES, nextActionFor, previousActionFor } from './transitions.js'

export const donationInclude = {
  items: { orderBy: { position: 'asc' } },
  events: { orderBy: [{ at: 'asc' }, { id: 'asc' }] },
  photos: { orderBy: { position: 'asc' } },
  /** Only the two contact fields staff need; never the email, password hash or anything else. */
  user: { select: { fullName: true, phone: true } },
} satisfies Prisma.DonationInclude

export type DonationWithRelations = Prisma.DonationGetPayload<{ include: typeof donationInclude }>

export const PUBLIC_ID_PREFIX = 'DON-'

export const toPublicId = (publicNumber: number): string => `${PUBLIC_ID_PREFIX}${publicNumber}`

/** "DON-1005" -> 1005. Anything else (including injection attempts) -> null. */
export function parsePublicId(value: string): number | null {
  const match = /^DON-(\d{1,9})$/.exec(value)
  return match ? Number(match[1]) : null
}

/** Matches the frontend's `Donation` type. `images` are authenticated photo URLs, in display order. */
export function toPublicDonation(donation: DonationWithRelations, viewer?: { role: Role }) {
  // Operational fields are added for pickup staff and admins ONLY. Anyone else, including the
  // donor themselves, gets exactly the donor-facing shape.
  const staffView = viewer && STAFF_ROLES.includes(viewer.role)
    ? {
        donor: { fullName: donation.user.fullName, phone: donation.user.phone },
        nextAction: (() => {
          const action = nextActionFor(donation.status, viewer.role)
          return action ? { status: STATUS_LABELS[action.status], permitted: action.permitted } : null
        })(),
        previousAction: (() => {
          const action = previousActionFor(donation.status, viewer.role)
          return action ? { status: STATUS_LABELS[action.status], permitted: action.permitted } : null
        })(),
      }
    : {}
  return {
    ...staffView,
    id: toPublicId(donation.publicNumber),
    userId: donation.userId,
    createdAt: donation.createdAt.toISOString(),
    items: donation.items.map((item) => ({
      type: CLOTHING_TYPE_LABELS[item.type],
      gender: GENDER_LABELS[item.gender],
      ageGroup: AGE_GROUP_LABELS[item.ageGroup],
      size: SIZE_LABELS[item.size],
      condition: CONDITION_LABELS[item.condition],
      quantity: item.quantity,
      description: item.description,
    })),
    images: donation.photos.map((photo) => `/api/v1/photos/${photo.id}`),
    pickup: {
      address: {
        house: donation.pickupHouse,
        area: donation.pickupArea,
        city: donation.pickupCity,
        state: donation.pickupState,
        pincode: donation.pickupPincode,
      },
      instructions: donation.pickupInstructions,
      preferredDate: donation.preferredDate.toISOString().slice(0, 10),
      timeSlot: TIME_SLOT_LABELS[donation.timeSlot],
    },
    status: STATUS_LABELS[donation.status],
    timeline: donation.events.map((event) => ({
      status: STATUS_LABELS[event.status],
      at: event.at.toISOString(),
      ...(event.note ? { note: event.note } : {}),
      // Present only on an administrator's correction: the stage it was returned from.
      ...(event.revertedFrom ? { revertedFrom: STATUS_LABELS[event.revertedFrom] } : {}),
    })),
    ...(donation.notes ? { notes: donation.notes } : {}),
  }
}
