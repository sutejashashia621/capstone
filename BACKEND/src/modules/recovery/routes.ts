import { Router } from 'express'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { forgotPasswordSchema, resetPasswordSchema } from './schemas.js'
import type { RecoveryService } from './service.js'

/** How reset links leave this server. A server setting, identical for every address, so it reveals nothing about accounts. */
export type MailDelivery = 'email' | 'console' | 'none'

export function recoveryRouter(deps: {
  service: RecoveryService
  limiters: ReturnType<typeof buildLimiters>
  /** Lets the page say truthfully whether an email will arrive. */
  delivery: MailDelivery
}): Router {
  const router = Router()
  const { service, limiters } = deps

  // Same answer for every well-formed address. The reset link is delivered out of band
  // (see mailer.ts) and is never part of any response.
  router.post('/forgot', limiters.forgotPerIp, limiters.forgotPerEmail, async (req, res) => {
    const { email } = forgotPasswordSchema.parse(req.body)
    await service.requestReset(email)
    res.status(202).json({ accepted: true, delivery: deps.delivery })
  })

  // Deliberately signs nobody in: after a reset the user logs in with the new password.
  router.post('/reset', limiters.resetPerIp, async (req, res) => {
    const { token, newPassword } = resetPasswordSchema.parse(req.body)
    await service.completeReset(token, newPassword)
    res.status(204).end()
  })

  return router
}
