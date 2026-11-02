import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { errors } from '../../lib/errors.js'
import { hashPassword } from '../../lib/password.js'
import { RESET_TOKEN_SHAPE, generateToken, hashResetToken } from '../../lib/tokens.js'
import { MailDeliveryError, type Mailer } from './mailer.js'

const MINUTE = 60 * 1000
const DAY = 24 * 60 * MINUTE

export function createRecoveryService(deps: {
  prisma: PrismaClient
  mailer: Mailer
  /** Page the link points to; the token is appended as ?token=... */
  resetPageUrl: string
  ttlMs: number
  now?: () => Date
}) {
  const { prisma, mailer, ttlMs } = deps
  const now = deps.now ?? (() => new Date())

  const buildLink = (token: string): string => {
    const url = new URL(deps.resetPageUrl)
    url.searchParams.set('token', token)
    return url.toString()
  }

  return {
    /**
     * Always completes the same way, whether or not the address belongs to an account, so the
     * caller learns nothing. For an unknown address the same kinds of work are done (token
     * generation, two database round-trips) to keep response times alike.
     */
    async requestReset(emailAddress: string): Promise<void> {
      const user = await prisma.user.findUnique({ where: { email: emailAddress } })
      const token = generateToken()
      const tokenHash = hashResetToken(token)

      // Housekeeping: reset rows that expired more than a day ago are not needed any more.
      await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date(now().getTime() - DAY) } } })

      if (!user) {
        await prisma.$transaction([
          prisma.passwordResetToken.deleteMany({ where: { userId: randomUUID(), usedAt: null } }),
          prisma.passwordResetToken.count({ where: { userId: randomUUID() } }),
        ])
        return
      }

      const expiresAt = new Date(now().getTime() + ttlMs)
      // Only the newest link works: earlier unused links for this account are removed.
      await prisma.$transaction([
        prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
        prisma.passwordResetToken.create({ data: { tokenHash, userId: user.id, expiresAt } }),
      ])

      try {
        await mailer.sendPasswordReset({ to: user.email, resetUrl: buildLink(token), expiresAt })
      } catch (error) {
        // Never reveal a delivery problem to the caller, and never log the link or the address.
        console.error(`Password reset could not be delivered for user ${user.id}.${error instanceof MailDeliveryError ? ` ${error.message}` : ''}`)
      }
    },

    /**
     * Completes a reset with a link token. One answer ("invalid or expired") covers an unknown,
     * expired and already-used token. On success the password is replaced, every session of
     * that one user is ended, and any other outstanding links for that user are retired.
     * The token is claimed with a conditional update, so two simultaneous attempts cannot
     * both succeed.
     */
    async completeReset(token: string, newPassword: string): Promise<void> {
      if (!RESET_TOKEN_SHAPE.test(token)) throw errors.invalidToken()
      const tokenHash = hashResetToken(token)

      const live = await prisma.passwordResetToken.findFirst({
        where: { tokenHash, usedAt: null, expiresAt: { gt: now() } },
        select: { id: true, userId: true },
      })
      if (!live) throw errors.invalidToken()

      const passwordHash = await hashPassword(newPassword)

      await prisma.$transaction(async (tx) => {
        const claimed = await tx.passwordResetToken.updateMany({
          where: { id: live.id, usedAt: null, expiresAt: { gt: now() } },
          data: { usedAt: now() },
        })
        if (claimed.count !== 1) throw errors.invalidToken()

        await tx.user.update({ where: { id: live.userId }, data: { passwordHash } })
        await tx.session.deleteMany({ where: { userId: live.userId } })
        await tx.passwordResetToken.updateMany({
          where: { userId: live.userId, usedAt: null },
          data: { usedAt: now() },
        })
      })
    },
  }
}

export type RecoveryService = ReturnType<typeof createRecoveryService>
