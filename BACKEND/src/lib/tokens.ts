import { createHmac, randomBytes } from 'node:crypto'
import { env } from '../config/env.js'

/** A fresh, unguessable session token (256 bits, URL-safe). Sent to the browser only. */
export function generateToken(): string {
  return randomBytes(32).toString('base64url')
}

/**
 * Keyed hash stored in the database instead of the token itself, so a database leak
 * alone cannot be replayed as a login cookie.
 */
export function hashToken(token: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(token).digest('hex')
}

/**
 * Hash stored for a password-reset token. The "reset:" prefix keeps it in a different
 * hash space from session tokens, so a token from one flow can never match the other.
 */
export function hashResetToken(token: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(`reset:${token}`).digest('hex')
}

/** Hash stored for an email-verification token: its own hash space, so it can never match a session or reset token. */
export function hashVerificationToken(token: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(`verify:${token}`).digest('hex')
}

/** Reset tokens are 32 random bytes in base64url: exactly 43 characters. */
export const RESET_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/
