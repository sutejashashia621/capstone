import type { CookieOptions, Response } from 'express'

export interface CookieConfig {
  /** Production uses the "__Host-" prefix, which browsers only accept with Secure + Path=/. */
  name: string
  secure: boolean
}

export function cookieConfig(isProduction: boolean): CookieConfig {
  return { name: isProduction ? '__Host-cr_sid' : 'cr_sid', secure: isProduction }
}

function baseOptions(config: CookieConfig): CookieOptions {
  return { httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/' }
}

/** Persistent sessions get an expiry; others omit it so the browser drops them on close. */
export function setSessionCookie(
  res: Response,
  config: CookieConfig,
  token: string,
  session: { persistent: boolean; expiresAt: Date },
): void {
  res.cookie(config.name, token, {
    ...baseOptions(config),
    ...(session.persistent ? { expires: session.expiresAt } : {}),
  })
}

export function clearSessionCookie(res: Response, config: CookieConfig): void {
  res.clearCookie(config.name, baseOptions(config))
}
