import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { errors } from '../../lib/errors.js'
import { requireRole } from '../../middleware/requireAuth.js'
import { ADMIN_ROLES } from '../donations/transitions.js'
import { adminMessagesQuerySchema } from '../contact/schemas.js'

/**
 * Administrator-only endpoints. Authentication and the role are checked before anything is read, so
 * donors and pickup staff get 403 and signed-out callers 401, whatever the frontend shows or hides.
 */
export function adminRouter({ prisma, requireAuth }: { prisma: PrismaClient; requireAuth: RequestHandler }): Router {
  const router = Router()

  router.use(requireAuth, requireRole(...ADMIN_ROLES))

  // GET /admin/messages?reference=MSG-123456&limit=50 — read-only inbox of Contact Us submissions.
  router.get('/messages', async (req, res) => {
    const { reference, limit } = adminMessagesQuerySchema.parse(req.query)
    const rows = await prisma.contactMessage.findMany({
      where: reference ? { reference } : {},
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: { reference: true, name: true, email: true, subject: true, message: true, createdAt: true },
    })
    if (reference && rows.length === 0) throw errors.notFound('No message has that reference.')
    res.json({ messages: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) })
  })

  return router
}
