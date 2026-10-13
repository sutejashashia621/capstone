import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { profileSchema } from '../auth/schemas.js'
import { toPublicUser } from '../auth/serializers.js'
import { createAuthService } from '../auth/service.js'

export function usersRouter({ prisma, requireAuth }: { prisma: PrismaClient; requireAuth: RequestHandler }): Router {
  const router = Router()
  const service = createAuthService(prisma)

  // The only user resource is the caller's own profile, so ownership is the session itself.
  router.patch('/me', requireAuth, async (req, res) => {
    const input = profileSchema.parse(req.body)
    const user = await service.updateProfile(req.auth!.user.id, input)
    res.json({ user: toPublicUser(user) })
  })

  return router
}
