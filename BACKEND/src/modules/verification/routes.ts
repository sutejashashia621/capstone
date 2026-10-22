import { Router, type RequestHandler } from 'express'
import { errors } from '../../lib/errors.js'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { verifyEmailSchema } from './schemas.js'
import type { VerificationService } from './service.js'

export function verificationRouter(deps: {
  service: VerificationService
  limiters: ReturnType<typeof buildLimiters>
  requireAuth: RequestHandler
}): Router {
  const router = Router()
  const { service, limiters } = deps

  // Public: the link may be opened in a browser where nobody is signed in. The token alone decides.
  router.post('/verify', limiters.verifyPerIp, async (req, res) => {
    const { token } = verifyEmailSchema.parse(req.body)
    await service.verify(token)
    res.status(204).end()
  })

  // Signed-in only. The person and the address come from the session, never from the request.
  router.post('/resend', deps.requireAuth, limiters.verifyResendPerUser, async (req, res) => {
    const user = req.auth!.user
    if (user.emailVerifiedAt) {
      res.json({ sent: false, alreadyVerified: true })
      return
    }
    if (!(await service.issue(user))) throw errors.emailFailed()
    res.json({ sent: true, alreadyVerified: false })
  })

  return router
}
