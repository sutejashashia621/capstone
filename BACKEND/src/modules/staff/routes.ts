import { Router, type RequestHandler } from 'express'
import { STATUS_LABELS } from '../../constants/labels.js'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { requireRole } from '../../middleware/requireAuth.js'
import { staffListQuerySchema } from '../donations/schemas.js'
import { toPublicDonation } from '../donations/serializers.js'
import { createDonationService } from '../donations/service.js'
import { STAFF_ROLES } from '../donations/transitions.js'

/**
 * Operations endpoints for pickup staff and admins. Authorisation is enforced here, on the
 * server, before anything is read: donors and recipient organisations get 403, signed-out
 * callers 401, whatever the frontend shows or hides.
 */
export function staffRouter({ prisma, requireAuth }: { prisma: PrismaClient; requireAuth: RequestHandler }): Router {
  const router = Router()
  const donations = createDonationService(prisma)

  router.use(requireAuth, requireRole(...STAFF_ROLES))

  // GET /staff/donations?status=Verified&limit=50
  router.get('/donations', async (req, res) => {
    const query = staffListQuerySchema.parse(req.query)
    const result = await donations.listAll(query)
    const counts = Object.fromEntries(
      Object.entries(STATUS_LABELS).map(([key, label]) => [label, result.counts[key as keyof typeof STATUS_LABELS] ?? 0]),
    )
    res.json({
      donations: result.donations.map((donation) => toPublicDonation(donation, req.auth!.user)),
      total: result.total,
      counts,
    })
  })

  return router
}
