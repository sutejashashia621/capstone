import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { AppError, errors } from '../../lib/errors.js'
import { verifyPassword } from '../../lib/password.js'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { profileSchema } from '../auth/schemas.js'
import { toPublicUser } from '../auth/serializers.js'
import { createAuthService } from '../auth/service.js'
import { maskEmail, type Mailer } from '../recovery/mailer.js'
import type { VerificationService } from '../verification/service.js'

export function usersRouter({
  prisma,
  requireAuth,
  verification,
  mailer,
  limiters,
  now = () => new Date(),
}: {
  prisma: PrismaClient
  requireAuth: RequestHandler
  verification: VerificationService
  mailer: Mailer
  limiters: ReturnType<typeof buildLimiters>
  now?: () => Date
}): Router {
  const router = Router()
  const service = createAuthService(prisma)

  /** Rate-limits (failed) requests that try to change the email, since each one checks the current password. */
  const limitEmailChanges: RequestHandler = (req, res, next) => {
    const requested = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : undefined
    if (requested !== undefined && requested !== req.auth!.user.email) return limiters.emailChangeFailures(req, res, next)
    next()
  }

  // The only user resource is the caller's own profile, so ownership is the session itself.
  router.patch('/me', requireAuth, limitEmailChanges, async (req, res) => {
    const input = profileSchema.parse(req.body)
    const current = req.auth!.user
    const previousEmail = current.email
    const emailChanges = input.email !== previousEmail

    // Changing the email is how an account is recovered (reset links go there), so it needs the current
    // password: a stolen session alone must not be enough to take the account over.
    if (emailChanges) {
      if (!input.currentPassword) {
        throw new AppError(400, 'validation', 'Enter your current password to change your email.', {
          currentPassword: 'Enter your current password to change your email.',
        })
      }
      if (!(await verifyPassword(current.passwordHash, input.currentPassword))) throw errors.wrongCurrentPassword()
    }

    const user = await service.updateProfile(current.id, input)
    if (user.email !== previousEmail) {
      // A new address starts unverified (the service cleared it) and gets its own link.
      await verification.issue(user).catch(() => console.error(`Could not start email verification for user ${user.id}.`))
      // The previous address is told, so the real owner notices a change they did not make.
      await mailer
        .sendEmailChangedNotice({ to: previousEmail, maskedNewEmail: maskEmail(user.email), changedAt: now() })
        .catch(() => console.error(`Could not send the email-changed notice for user ${user.id}.`))
    }
    res.json({ user: toPublicUser(user) })
  })

  return router
}
