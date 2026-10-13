import type { RequestHandler } from 'express'
import { errors } from '../lib/errors.js'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF defence for cookie auth, on top of SameSite=Lax: a state-changing request
 * from a browser must come from an allowed origin. Requests with no Origin header
 * (non-browser clients) are only accepted when they carry no session cookie.
 */
export function originCheck(allowedOrigins: readonly string[], cookieName: string): RequestHandler {
  const allowed = new Set(allowedOrigins)
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next()
    const origin = req.get('origin')
    if (origin) {
      if (!allowed.has(origin)) throw errors.forbidden()
      return next()
    }
    if (req.cookies?.[cookieName]) throw errors.forbidden()
    next()
  }
}
