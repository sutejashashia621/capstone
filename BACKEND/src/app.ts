import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import type { PrismaClient } from './generated/prisma/client.js'
import { errors } from './lib/errors.js'
import { errorHandler } from './middleware/errorHandler.js'
import { originCheck } from './middleware/originCheck.js'
import { buildLimiters, defaultRateLimits, type RateLimits } from './middleware/rateLimit.js'
import { requireAuth } from './middleware/requireAuth.js'
import { adminRouter } from './modules/admin/routes.js'
import { authRouter } from './modules/auth/routes.js'
import { cookieConfig } from './modules/auth/cookies.js'
import { donationsRouter } from './modules/donations/routes.js'
import { defaultPhotoLimits, type PhotoLimits } from './modules/photos/limits.js'
import { photosRouter } from './modules/photos/routes.js'
import type { PhotoStorage } from './modules/photos/storage.js'
import { contactRouter } from './modules/contact/routes.js'
import type { Mailer } from './modules/recovery/mailer.js'
import { recoveryRouter, type MailDelivery } from './modules/recovery/routes.js'
import { createRecoveryService } from './modules/recovery/service.js'
import { ownerRouter } from './modules/owner/routes.js'
import { staffRouter } from './modules/staff/routes.js'
import { usersRouter } from './modules/users/routes.js'
import { verificationRouter } from './modules/verification/routes.js'
import { createVerificationService } from './modules/verification/service.js'

export interface AppDeps {
  prisma: PrismaClient
  /** Resolves when the database answers; rejects otherwise. */
  checkDatabase: () => Promise<void>
  rateLimits?: RateLimits
  /** Private photo storage. Built by the server from the environment; injected in tests. */
  photoStorage: PhotoStorage
  photoLimits?: PhotoLimits
  /** Delivers password-reset instructions. Built by the server from the environment; injected in tests. */
  mailer: Mailer
  /** How the mailer delivers links, reported to the forgot-password page. Defaults to MAIL_DRIVER. */
  mailDelivery?: MailDelivery
  /** Test hook: forces contact reference values (to exercise collision handling). */
  newContactReference?: () => string
  /** Clock used for IST date checks; injectable for tests. */
  now?: () => Date
  /** Test hook: extra routes mounted under /api/v1 after the standard ones. */
  extraRoutes?: (api: express.Router, guards: { requireAuth: express.RequestHandler }) => void
}

export function createApp({
  prisma,
  checkDatabase,
  rateLimits = defaultRateLimits,
  photoStorage,
  photoLimits = defaultPhotoLimits,
  mailer,
  mailDelivery = env.MAIL_DRIVER === 'resend' ? 'email' : env.MAIL_DRIVER,
  newContactReference,
  now = () => new Date(),
  extraRoutes,
}: AppDeps): Express {
  const app = express()
  const cookie = cookieConfig(env.NODE_ENV === 'production')
  const limiters = buildLimiters(rateLimits)
  const authGuard = requireAuth(prisma, cookie)

  app.disable('x-powered-by')
  app.set('trust proxy', env.TRUST_PROXY)
  app.use(helmet())
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }))
  app.use(express.json({ limit: '100kb' }))
  app.use(cookieParser())
  app.use(originCheck(env.CORS_ORIGIN, cookie.name))

  const api = express.Router()

  api.get('/health', async (_req, res) => {
    try {
      await checkDatabase()
      res.json({ status: 'ok', database: 'up' })
    } catch {
      res.status(503).json({ status: 'degraded', database: 'down' })
    }
  })

  const recovery = createRecoveryService({
    prisma,
    mailer,
    resetPageUrl: env.PASSWORD_RESET_URL,
    ttlMs: env.PASSWORD_RESET_TTL_MINUTES * 60 * 1000,
    now,
  })
  const verification = createVerificationService({ prisma, mailer, verifyPageUrl: env.EMAIL_VERIFICATION_URL, now })
  api.use('/auth/password', recoveryRouter({ service: recovery, limiters, delivery: mailDelivery }))
  api.use('/auth/email', verificationRouter({ service: verification, limiters, requireAuth: authGuard }))
  api.use('/contact', contactRouter({ prisma, limiters, now, ...(newContactReference ? { newReference: newContactReference } : {}) }))
  api.use('/auth', authRouter({ prisma, cookie, limiters, requireAuth: authGuard, verification }))
  api.use('/users', usersRouter({ prisma, requireAuth: authGuard, verification, mailer, limiters, now }))
  api.use('/photos', photosRouter({ prisma, storage: photoStorage, limits: photoLimits, requireAuth: authGuard, limiters, now }))
  api.use('/owner', ownerRouter({ prisma, requireAuth: authGuard, limiters }))
  api.use('/admin', adminRouter({ prisma, requireAuth: authGuard }))
  api.use('/staff', staffRouter({ prisma, requireAuth: authGuard }))
  api.use('/donations', donationsRouter({ prisma, requireAuth: authGuard, limiters, now }))
  extraRoutes?.(api, { requireAuth: authGuard })

  app.use('/api/v1', api)

  app.use(() => {
    throw errors.notFound('Route not found.')
  })
  app.use(errorHandler)

  return app
}
