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
import { ROLE_LABELS } from '../auth/serializers.js'
import { STAFF_ROLES, nextActionFor, previousActionFor } from './transitions.js'

export const donationInclude = {
  items: { orderBy: { position: 'asc' } },
  /** Who recorded each event: only used to build the timeline's attribution line (see `actorFor`). */
  events: { orderBy: [{ at: 'asc' }, { id: 'asc' }], include: { actor: { select: { id: true, fullName: true, role: true } } } },
  photos: { orderBy: { position: 'asc' } },
  /** Only what staff need (name, phone) and the role label for attribution; never the email, password hash or anything else. */
  user: { select: { fullName: true, phone: true, role: true } },
} satisfies Prisma.DonationInclude

export type DonationWithRelations = Prisma.DonationGetPayload<{ include: typeof donationInclude }>

export const PUBLIC_ID_PREFIX = 'DON-'

export const toPublicId = (publicNumber: number): string => `${PUBLIC_ID_PREFIX}${publicNumber}`

/** "DON-1005" -> 1005. Anything else (including injection attempts) -> null. */
export function parsePublicId(value: string): number | null {
  const match = /^DON-(\d{1,9})$/.exec(value)
  return match ? Number(match[1]) : null
}

type EventWithActor = DonationWithRelations['events'][number]

/**
 * Who is credited for a timeline event, exposing the least that is useful:
 *  - the actor stored with the event (taken from the authenticated session when it happened);
 *  - for a donation's own first event with no stored actor (older records), the donation's owner,
 *    because creating a donation is by definition the owner's act;
 *  - otherwise nothing: the UI says "Actor not recorded". Nobody is ever guessed.
 * Names go to pickup staff and admins, and to a person for their own actions. Everyone else gets
 * only the role label ("Administrator"), so a donor never sees a staff member's name.
 */
function actorFor(event: EventWithActor, donation: DonationWithRelations, viewer?: { id: string; role: Role }) {
  const source =
    event.actor ??
    (event.status === 'SUBMITTED' && !event.revertedFrom
      ? { id: donation.userId, fullName: donation.user.fullName, role: donation.user.role }
      : null)
  if (!source) return null
  const canSeeName = viewer !== undefined && (STAFF_ROLES.includes(viewer.role) || source.id === viewer.id)
  return { ...(canSeeName ? { name: source.fullName } : {}), role: ROLE_LABELS[source.role] }
}

/** Matches the frontend's `Donation` type. `images` are authenticated photo URLs, in display order. */
export function toPublicDonation(donation: DonationWithRelations, viewer?: { id: string; role: Role }) {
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
      ...(() => {
        const actor = actorFor(event, donation, viewer)
        return actor ? { actor } : {}
      })(),
      // Present only on an administrator's correction: the stage it was returned from.
      ...(event.revertedFrom ? { revertedFrom: STATUS_LABELS[event.revertedFrom] } : {}),
    })),
    ...(donation.notes ? { notes: donation.notes } : {}),
  }
}
