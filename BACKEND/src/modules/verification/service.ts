import type { PrismaClient } from '../../generated/prisma/client.js'
import { errors } from '../../lib/errors.js'
import { RESET_TOKEN_SHAPE, generateToken, hashVerificationToken } from '../../lib/tokens.js'
import { MailDeliveryError, type Mailer } from '../recovery/mailer.js'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
/** A verification link works for 24 hours. */
export const VERIFICATION_TTL_MS = DAY

export function createVerificationService(deps: {
  prisma: PrismaClient
  mailer: Mailer
  /** Page the link points to; the token is appended as ?token=... */
  verifyPageUrl: string
  now?: () => Date
}) {
  const { prisma, mailer } = deps
  const now = deps.now ?? (() => new Date())

  return {
    /**
     * Issues a fresh link for the user's CURRENT address (earlier unused links are retired) and sends it.
     * Returns whether the provider accepted the message; it never throws for a delivery problem, so the
     * caller decides what to tell the person. Nothing here logs the address, link or token.
     */
    async issue(user: { id: string; email: string }): Promise<boolean> {
      const token = generateToken()
      const expiresAt = new Date(now().getTime() + VERIFICATION_TTL_MS)

      // Housekeeping: rows that expired more than a day ago are not needed any more.
      await prisma.emailVerificationToken.deleteMany({ where: { expiresAt: { lt: new Date(now().getTime() - DAY) } } })
      await prisma.$transaction([
        prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
        prisma.emailVerificationToken.create({
          data: { tokenHash: hashVerificationToken(token), userId: user.id, email: user.email, expiresAt },
        }),
      ])

      const url = new URL(deps.verifyPageUrl)
      url.searchParams.set('token', token)
      try {
        await mailer.sendEmailVerification({ to: user.email, verifyUrl: url.toString(), expiresAt })
        return true
      } catch (error) {
        console.error(`Verification email could not be delivered for user ${user.id}.${error instanceof MailDeliveryError ? ` ${error.message}` : ''}`)
        return false
      }
    },

    /**
     * Completes verification with a link token. One answer ("invalid or expired") covers an unknown, expired,
     * used, superseded and wrong-address token. The token is claimed with a conditional update, and the
     * account is verified only if its address is still the one the link was sent to, so two simultaneous
     * attempts cannot both succeed and a link for an old address can never verify a new one.
     */
    async verify(token: string): Promise<void> {
      if (!RESET_TOKEN_SHAPE.test(token)) throw errors.invalidToken()
      const tokenHash = hashVerificationToken(token)

      const live = await prisma.emailVerificationToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now() } },
        select: { id: true, userId: true, email: true },
      })
      if (!live) throw errors.invalidToken()

      await prisma.$transaction(async (tx) => {
        const claimed = await tx.emailVerificationToken.updateMany({
          where: { id: live.id, usedAt: null, expiresAt: { gt: now() } },
          data: { usedAt: now() },
        })
        if (claimed.count !== 1) throw errors.invalidToken()

        const verified = await tx.user.updateMany({
          where: { id: live.userId, email: live.email },
          data: { emailVerifiedAt: now() },
        })
        if (verified.count !== 1) throw errors.invalidToken()

        await tx.emailVerificationToken.updateMany({ where: { userId: live.userId, usedAt: null }, data: { usedAt: now() } })
      })
    },
  }
}

export type VerificationService = ReturnType<typeof createVerificationService>
