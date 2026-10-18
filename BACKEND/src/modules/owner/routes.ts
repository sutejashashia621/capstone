import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { requireRole } from '../../middleware/requireAuth.js'
import { changeRoleSchema, userListQuerySchema } from './schemas.js'
import { createOwnerService } from './service.js'

/**
 * Role assignment: the owner account only. Authentication and the role are checked before anything is
 * read, so everyone else (administrators included) gets 403 and signed-out callers 401.
 */
export function ownerRouter(deps: {
  prisma: PrismaClient
  requireAuth: RequestHandler
  limiters: ReturnType<typeof buildLimiters>
}): Router {
  const router = Router()
  const service = createOwnerService(deps.prisma)

  router.use(deps.requireAuth, requireRole('OWNER'))

  // GET /owner/users?q=meera&limit=50
  router.get('/users', async (req, res) => {
    const query = userListQuerySchema.parse(req.query)
    res.json({ users: await service.listUsers(query) })
  })

  // POST /owner/users/:userId/role  { role: "admin", password: "<the owner's own>" }
  // Verifying a password is guessable, so it shares the per-user password-attempt limit.
  router.post('/users/:userId/role', deps.limiters.passwordChange, async (req, res) => {
    const input = changeRoleSchema.parse(req.body)
    const user = await service.changeRole(req.auth!.user, String(req.params.userId), input)
    res.json({ user })
  })

  return router
}
