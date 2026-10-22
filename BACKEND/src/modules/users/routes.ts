import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { profileSchema } from '../auth/schemas.js'
import { toPublicUser } from '../auth/serializers.js'
import { createAuthService } from '../auth/service.js'
import type { VerificationService } from '../verification/service.js'

export function usersRouter({
  prisma,
  requireAuth,
  verification,
}: {
  prisma: PrismaClient
  requireAuth: RequestHandler
  verification: VerificationService
}): Router {
  const router = Router()
  const service = createAuthService(prisma)

  // The only user resource is the caller's own profile, so ownership is the session itself.
  router.patch('/me', requireAuth, async (req, res) => {
    const input = profileSchema.parse(req.body)
    const previousEmail = req.auth!.user.email
    const user = await service.updateProfile(req.auth!.user.id, input)
    // A new address starts unverified (the service cleared it) and gets its own link.
    if (user.email !== previousEmail) {
      await verification.issue(user).catch(() => console.error(`Could not start email verification for user ${user.id}.`))
    }
    res.json({ user: toPublicUser(user) })
  })

  return router
}
