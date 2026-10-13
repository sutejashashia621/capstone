import type { DonationStatus, PrismaClient, User } from '../../generated/prisma/client.js'
import { AppError, errors } from '../../lib/errors.js'
import { donationInclude, parsePublicId, type DonationWithRelations } from './serializers.js'
import type { CreateDonationInput, RevertStatusInput, StaffListQuery, StatusChangeInput } from './schemas.js'
import { PREVIOUS_STATUS, REVERT_ROLES, STAFF_ROLES, checkTransition } from './transitions.js'
import { STATUS_LABELS } from '../../constants/labels.js'

/** Timeline notes for each step; same wording as the existing mock service. */
const DEFAULT_NOTES = {
  SUBMITTED: 'Donation recorded from the donor dashboard.',
  VERIFIED: 'Item list and photos reviewed.',
  PICKUP_ASSIGNED: 'Pickup slot reserved for your address.',
  PICKED_UP: 'Collected and moved to the sorting centre.',
  DELIVERED: 'Handed to a recipient organisation.',
} as const

/** The timeline text for a change: delivery records the recipient organisation, others keep the optional note. */
function deliveryAwareNote(input: StatusChangeInput): string {
  if (input.status === 'DELIVERED') {
    return `Delivered to ${input.recipientOrganisation}${input.note ? `. ${input.note}` : ''}`
  }
  return input.note || DEFAULT_NOTES[input.status]
}

export function createDonationService(prisma: PrismaClient) {
  /** Owner or staff may see a donation; everyone else gets the same 404 as a missing one. */
  async function findVisible(viewer: User, publicId: string): Promise<DonationWithRelations> {
    const number = parsePublicId(publicId)
    const donation =
      number === null
        ? null
        : await prisma.donation.findUnique({ where: { publicNumber: number }, include: donationInclude })
    const allowed = donation && (donation.userId === viewer.id || STAFF_ROLES.includes(viewer.role))
    if (!donation || !allowed) throw errors.notFound('This donation could not be found.')
    return donation
  }

  return {
    /**
     * The owner always comes from the session and the pickup address is copied (snapshot).
     * Photos are attached atomically: if any photo is not the caller's, is already attached,
     * or has gone, no donation is created.
     */
    async create(user: User, input: CreateDonationInput): Promise<DonationWithRelations> {
      const { address } = input.pickup
      const photosUnavailable = () =>
        new AppError(400, 'validation', 'One or more photos are not available.', {
          photoIds: 'One or more photos are not available. Upload them again.',
        })

      // Checked before creating anything, so ordinary mistakes do not burn a donation number.
      if (input.photoIds.length > 0) {
        const usable = await prisma.donationPhoto.count({
          where: { id: { in: input.photoIds }, ownerId: user.id, donationId: null },
        })
        if (usable !== input.photoIds.length) throw photosUnavailable()
      }

      // Only the id leaves the transaction: loading several relations inside it would run
      // overlapping queries on its single connection. The full record is read afterwards.
      const donationId = await prisma.$transaction(async (tx) => {
        const donation = await tx.donation.create({
          data: {
            userId: user.id,
            notes: input.notes || null,
            pickupHouse: address.house,
            pickupArea: address.area,
            pickupCity: address.city,
            pickupState: address.state,
            pickupPincode: address.pincode,
            pickupInstructions: input.pickup.instructions,
            preferredDate: new Date(`${input.pickup.preferredDate}T00:00:00Z`),
            timeSlot: input.pickup.timeSlot,
            items: { create: input.items.map((item, position) => ({ ...item, position })) },
            events: { create: { status: 'SUBMITTED', note: DEFAULT_NOTES.SUBMITTED, actorId: user.id } },
          },
        })

        // Conditional on "still unattached and mine": a photo claimed by a racing request
        // fails here and rolls the whole donation back.
        for (const [position, photoId] of input.photoIds.entries()) {
          const attached = await tx.donationPhoto.updateMany({
            where: { id: photoId, ownerId: user.id, donationId: null },
            data: { donationId: donation.id, position },
          })
          if (attached.count !== 1) throw photosUnavailable()
        }

        return donation.id
      })
      return prisma.donation.findUniqueOrThrow({ where: { id: donationId }, include: donationInclude })
    },

    list(user: User, limit: number): Promise<DonationWithRelations[]> {
      return prisma.donation.findMany({
        where: { userId: user.id },
        orderBy: [{ createdAt: 'desc' }, { publicNumber: 'desc' }],
        take: limit,
        include: donationInclude,
      })
    },

    get: findVisible,

    /**
     * Every donor's donations, for the staff worklist. Oldest first (the ones waiting longest),
     * with the donation number as a tiebreak so the order never varies. The caller must already
     * have been authorised as staff by the route. `counts` always covers ALL statuses so filter
     * chips can show totals regardless of the active filter.
     */
    async listAll(query: StaffListQuery) {
      const where = query.status ? { status: query.status } : {}
      const [donations, total, grouped] = await Promise.all([
        prisma.donation.findMany({
          where,
          orderBy: [{ createdAt: 'asc' }, { publicNumber: 'asc' }],
          take: query.limit,
          include: donationInclude,
        }),
        prisma.donation.count({ where }),
        prisma.donation.groupBy({ by: ['status'], _count: { _all: true } }),
      ])
      const counts = Object.fromEntries(grouped.map((row) => [row.status, row._count._all])) as Partial<Record<DonationStatus, number>>
      return { donations, total, counts }
    },

    /**
     * Moves a donation one step forward. The update is conditional on the status the
     * decision was based on, so two simultaneous requests cannot both succeed.
     */
    async changeStatus(actor: User, publicId: string, input: StatusChangeInput): Promise<DonationWithRelations> {
      const current = await findVisible(actor, publicId)
      const check = checkTransition(current.status, input.status, actor.role)
      if (check === 'invalid') {
        throw errors.invalidTransition('That is not a valid next status for this donation.')
      }
      if (check === 'forbidden') throw errors.forbidden()

      await prisma.$transaction(async (tx) => {
        const moved = await tx.donation.updateMany({
          where: { id: current.id, status: current.status },
          data: { status: input.status },
        })
        if (moved.count !== 1) {
          throw errors.invalidTransition('This donation was updated by someone else. Refresh and try again.')
        }
        await tx.statusEvent.create({
          data: {
            donationId: current.id,
            status: input.status,
            note: deliveryAwareNote(input),
            actorId: actor.id,
          },
        })
      })
      return prisma.donation.findUniqueOrThrow({ where: { id: current.id }, include: donationInclude })
    },

    /**
     * Returns a donation to its immediately previous stage (an administrator's correction).
     *
     * Safety rules, all enforced here and not by the caller:
     *  - administrators only (the route also checks this before anything is read);
     *  - the request must name the stage the administrator saw (`expectedStatus`); if the donation
     *    has since moved, nothing is changed and the caller is told to refresh;
     *  - the update itself is conditional on that stage, so two simultaneous requests (two reversals,
     *    or a reversal racing an advance) cannot both succeed or overwrite each other;
     *  - history is append-only: a new event records who returned it, from which stage, and why.
     *    No earlier event is edited or removed.
     */
    async revertStatus(actor: User, publicId: string, input: RevertStatusInput): Promise<DonationWithRelations> {
      if (!REVERT_ROLES.includes(actor.role)) throw errors.forbidden()
      const current = await findVisible(actor, publicId)

      if (current.status !== input.expectedStatus) {
        throw errors.invalidTransition(
          `This donation is now "${STATUS_LABELS[current.status]}", not "${STATUS_LABELS[input.expectedStatus]}". Refresh the page and review it before returning it to a previous stage.`,
        )
      }
      const previous = PREVIOUS_STATUS[current.status]
      if (!previous) {
        throw errors.invalidTransition(`A donation at "${STATUS_LABELS[current.status]}" has no earlier stage to return to.`)
      }

      await prisma.$transaction(async (tx) => {
        const moved = await tx.donation.updateMany({
          where: { id: current.id, status: current.status },
          data: { status: previous },
        })
        if (moved.count !== 1) {
          throw errors.invalidTransition('This donation was updated by someone else. Refresh the page and review it before returning it to a previous stage.')
        }
        await tx.statusEvent.create({
          data: {
            donationId: current.id,
            status: previous,
            revertedFrom: current.status,
            note: `Returned to ${STATUS_LABELS[previous]} from ${STATUS_LABELS[current.status]} by an administrator${input.reason ? `. Reason: ${input.reason}` : ''}`,
            actorId: actor.id,
          },
        })
      })
      return prisma.donation.findUniqueOrThrow({ where: { id: current.id }, include: donationInclude })
    },
  }
}
