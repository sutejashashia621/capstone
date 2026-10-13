import { env } from '../../config/env.js'
import type { PrismaClient, Session, User } from '../../generated/prisma/client.js'
import { generateToken, hashToken } from '../../lib/tokens.js'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

export interface CreatedSession {
  token: string
  session: Session
}

/** Opens a session and returns the raw token (shown once, to the cookie) and its row. */
export async function createSession(prisma: PrismaClient, userId: string, remember: boolean): Promise<CreatedSession> {
  const token = generateToken()
  const ttl = remember ? env.SESSION_REMEMBER_DAYS * DAY : env.SESSION_SHORT_HOURS * HOUR
  const session = await prisma.session.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      persistent: remember,
      expiresAt: new Date(Date.now() + ttl),
    },
  })
  return { token, session }
}

export interface ActiveSession {
  session: Session
  user: User
}

/** Resolves a cookie token to a live session. Expired sessions are deleted on sight. */
export async function findActiveSession(prisma: PrismaClient, token: string): Promise<ActiveSession | null> {
  const found = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  })
  if (!found) return null
  if (found.expiresAt.getTime() <= Date.now()) {
    await prisma.session.deleteMany({ where: { id: found.id } })
    return null
  }
  const { user, ...session } = found
  return { session, user }
}

export async function destroySession(prisma: PrismaClient, token: string): Promise<void> {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } })
}

/** Revokes every session of a user, optionally keeping one (used after a password change). */
export async function destroyUserSessions(prisma: PrismaClient, userId: string, exceptSessionId?: string): Promise<void> {
  await prisma.session.deleteMany({
    where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  })
}

export async function purgeExpiredSessions(prisma: PrismaClient): Promise<number> {
  const result = await prisma.session.deleteMany({ where: { expiresAt: { lte: new Date() } } })
  return result.count
}
