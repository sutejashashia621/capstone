import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { requireRole, requireVerifiedEmail } from '../../middleware/requireAuth.js'
import { buildLimiters } from '../../middleware/rateLimit.js'
import { buildCreateDonationSchema, listQuerySchema, revertStatusSchema, statusChangeSchema } from './schemas.js'
import { toPublicDonation } from './serializers.js'
import { createDonationService } from './service.js'
import { DONOR_ROLES, REVERT_ROLES, STAFF_ROLES } from './transitions.js'

interface DonationRouterDeps {
  prisma: PrismaClient
  requireAuth: RequestHandler
  limiters: ReturnType<typeof buildLimiters>
  now: () => Date
}

export function donationsRouter({ prisma, requireAuth, limiters, now }: DonationRouterDeps): Router {
  const router = Router()
  const service = createDonationService(prisma)

  // Every donation route needs a signed-in user.
  router.use(requireAuth)

  // Donors only (staff, administrators, the owner and recipient organisations get 403 whatever the frontend shows),
  // and only once the email address is verified. Unverified donors can sign in and look around, but cannot donate.
  router.post('/', requireRole(...DONOR_ROLES), requireVerifiedEmail, limiters.donationCreate, async (req, res) => {
    const input = buildCreateDonationSchema(now).parse(req.body)
    const donation = await service.create(req.auth!.user, input)
    res.status(201).json({ donation: toPublicDonation(donation, req.auth!.user) })
  })

  // The caller's own donations, newest first. `limit` leaves room for cursors later.
  router.get('/', async (req, res) => {
    const { limit } = listQuerySchema.parse(req.query)
    const donations = await service.list(req.auth!.user, limit)
    res.json({ donations: donations.map((donation) => toPublicDonation(donation, req.auth!.user)) })
  })

  router.get('/:publicId', async (req, res) => {
    const donation = await service.get(req.auth!.user, String(req.params.publicId))
    res.json({ donation: toPublicDonation(donation, req.auth!.user) })
  })

  // Staff-only. Donors are rejected before anything else is looked at.
  router.post('/:publicId/status', requireRole(...STAFF_ROLES), async (req, res) => {
    const input = statusChangeSchema.parse(req.body)
    const donation = await service.changeStatus(req.auth!.user, String(req.params.publicId), input)
    res.json({ donation: toPublicDonation(donation, req.auth!.user) })
  })

  // Administrators only (checked before the body or the donation is looked at): returns a donation to
  // its immediately previous stage. Pickup staff and donors always get 403.
  router.post('/:publicId/revert', requireRole(...REVERT_ROLES), async (req, res) => {
    const input = revertStatusSchema.parse(req.body)
    const donation = await service.revertStatus(req.auth!.user, String(req.params.publicId), input)
    res.json({ donation: toPublicDonation(donation, req.auth!.user) })
  })

  return router
}
