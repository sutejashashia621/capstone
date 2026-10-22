import type { RequestHandler } from 'express'
import type { PrismaClient, Role } from '../generated/prisma/client.js'
import { errors } from '../lib/errors.js'
import type { CookieConfig } from '../modules/auth/cookies.js'
import { findActiveSession } from '../modules/auth/sessions.js'

/** Rejects the request unless it carries a valid, unexpired session cookie. */
export function requireAuth(prisma: PrismaClient, cookie: CookieConfig): RequestHandler {
  return async (req, _res, next) => {
    const token: unknown = req.cookies?.[cookie.name]
    if (typeof token !== 'string' || token.length === 0) throw errors.unauthenticated()
    const active = await findActiveSession(prisma, token)
    if (!active) throw errors.unauthenticated()
    req.auth = active
    next()
  }
}

/** Allows only the listed roles. Must run after `requireAuth`. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw errors.unauthenticated()
    if (!roles.includes(req.auth.user.role)) throw errors.forbidden()
    next()
  }
}

/** Blocks accounts whose email address is not verified yet. Must run after `requireAuth`. */
export const requireVerifiedEmail: RequestHandler = (req, _res, next) => {
  if (!req.auth) throw errors.unauthenticated()
  if (!req.auth.user.emailVerifiedAt) throw errors.emailNotVerified()
  next()
}
