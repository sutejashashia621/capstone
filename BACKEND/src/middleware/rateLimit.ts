import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import type { Request, RequestHandler } from 'express'
import { errors } from '../lib/errors.js'

export interface LimitRule {
  windowMs: number
  max: number
}

export interface RateLimits {
  /** Failed logins per IP + email. Successful logins do not count. */
  loginFailures: LimitRule
  /** All login attempts per IP. */
  loginPerIp: LimitRule
  signup: LimitRule
  passwordChange: LimitRule
  /** Donations created per user. */
  donationCreate: LimitRule
  /** Photo upload requests per user (each may carry several files). */
  photoUpload: LimitRule
  /** Contact messages per IP, and across everyone (a ceiling against distributed floods). */
  contactPerIp: LimitRule
  contactGlobal: LimitRule
  /** Reset requests per IP and per email address (stops mail-bombing one inbox from many IPs). */
  forgotPerIp: LimitRule
  forgotPerEmail: LimitRule
  /** Reset completions per IP. */
  resetPerIp: LimitRule
  /** Email-verification link attempts per IP (token guessing), and verification mails requested per signed-in user. */
  verifyPerIp: LimitRule
  verifyResendPerUser: LimitRule
  /** Failed email-change attempts per user (each one checks the current password, so it is guessable). */
  emailChangeFailures: LimitRule
}

const MINUTE = 60 * 1000

export const defaultRateLimits: RateLimits = {
  loginFailures: { windowMs: 15 * MINUTE, max: 5 },
  loginPerIp: { windowMs: 15 * MINUTE, max: 30 },
  signup: { windowMs: 60 * MINUTE, max: 10 },
  passwordChange: { windowMs: 15 * MINUTE, max: 10 },
  donationCreate: { windowMs: 60 * MINUTE, max: 20 },
  photoUpload: { windowMs: 60 * MINUTE, max: 40 },
  contactPerIp: { windowMs: 60 * MINUTE, max: 5 },
  contactGlobal: { windowMs: 60 * MINUTE, max: 300 },
  forgotPerIp: { windowMs: 60 * MINUTE, max: 10 },
  forgotPerEmail: { windowMs: 60 * MINUTE, max: 5 },
  resetPerIp: { windowMs: 15 * MINUTE, max: 10 },
  verifyPerIp: { windowMs: 15 * MINUTE, max: 10 },
  verifyResendPerUser: { windowMs: 60 * MINUTE, max: 5 },
  emailChangeFailures: { windowMs: 15 * MINUTE, max: 10 },
}

function limiter(
  rule: LimitRule,
  options: { key?: (req: Request) => string; skipSuccessfulRequests?: boolean } = {},
): RequestHandler {
  return rateLimit({
    windowMs: rule.windowMs,
    limit: rule.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    keyGenerator: options.key ?? ((req) => ipKeyGenerator(req.ip ?? '')),
    handler: (_req, _res, next) => next(errors.rateLimited()),
  })
}

const emailOf = (req: Request): string =>
  typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase().slice(0, 254) : ''

/** In-memory counters: correct for one server process. Use a shared store if scaled out. */
export function buildLimiters(limits: RateLimits) {
  return {
    loginPerIp: limiter(limits.loginPerIp),
    loginFailures: limiter(limits.loginFailures, {
      skipSuccessfulRequests: true,
      key: (req) => `${ipKeyGenerator(req.ip ?? '')}|${emailOf(req)}`,
    }),
    signup: limiter(limits.signup),
    passwordChange: limiter(limits.passwordChange, {
      key: (req) => req.auth?.user.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
    donationCreate: limiter(limits.donationCreate, {
      key: (req) => req.auth?.user.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
    photoUpload: limiter(limits.photoUpload, {
      key: (req) => req.auth?.user.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
    contactPerIp: limiter(limits.contactPerIp),
    contactGlobal: limiter(limits.contactGlobal, { key: () => 'all' }),
    forgotPerIp: limiter(limits.forgotPerIp),
    forgotPerEmail: limiter(limits.forgotPerEmail, { key: emailOf }),
    resetPerIp: limiter(limits.resetPerIp),
    verifyPerIp: limiter(limits.verifyPerIp),
    verifyResendPerUser: limiter(limits.verifyResendPerUser, {
      key: (req) => req.auth?.user.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
    emailChangeFailures: limiter(limits.emailChangeFailures, {
      skipSuccessfulRequests: true,
      key: (req) => req.auth?.user.id ?? ipKeyGenerator(req.ip ?? ''),
    }),
  }
}
