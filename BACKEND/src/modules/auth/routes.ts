import { Router, type RequestHandler } from 'express'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { buildLimiters } from '../../middleware/rateLimit.js'
import { clearSessionCookie, setSessionCookie, type CookieConfig } from './cookies.js'
import { changePasswordSchema, loginSchema, signupSchema } from './schemas.js'
import { toPublicUser } from './serializers.js'
import { createAuthService } from './service.js'
import { destroySession } from './sessions.js'
import type { VerificationService } from '../verification/service.js'

interface AuthRouterDeps {
  prisma: PrismaClient
  cookie: CookieConfig
  limiters: ReturnType<typeof buildLimiters>
  requireAuth: RequestHandler
  verification: VerificationService
}

export function authRouter({ prisma, cookie, limiters, requireAuth, verification }: AuthRouterDeps): Router {
  const router = Router()
  const service = createAuthService(prisma)

  router.post('/signup', limiters.signup, async (req, res) => {
    const input = signupSchema.parse(req.body)
    const { user, token, session } = await service.signup(input)
    setSessionCookie(res, cookie, token, session)
    // The account exists either way; if the mail cannot be sent the person can ask again from the banner.
    await verification.issue(user).catch(() => console.error(`Could not start email verification for user ${user.id}.`))
    res.status(201).json({ user: toPublicUser(user) })
  })

  router.post('/login', limiters.loginPerIp, limiters.loginFailures, async (req, res) => {
    const input = loginSchema.parse(req.body)
    const previous: unknown = req.cookies?.[cookie.name]
    const { user, token, session } = await service.login(input)
    // Rotate: a cookie that was already present is revoked so it cannot be fixated.
    if (typeof previous === 'string' && previous) await destroySession(prisma, previous)
    setSessionCookie(res, cookie, token, session)
    res.json({ user: toPublicUser(user) })
  })

  // Always succeeds, so signing out twice (or with a stale cookie) is harmless.
  router.post('/logout', async (req, res) => {
    const token: unknown = req.cookies?.[cookie.name]
    if (typeof token === 'string' && token) await destroySession(prisma, token)
    clearSessionCookie(res, cookie)
    res.status(204).end()
  })

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: toPublicUser(req.auth!.user) })
  })

  router.post('/password/change', requireAuth, limiters.passwordChange, async (req, res) => {
    const input = changePasswordSchema.parse(req.body)
    const { user, session } = req.auth!
    await service.changePassword(user, session.id, input)
    res.status(204).end()
  })

  return router
}
