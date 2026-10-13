import { randomInt } from 'node:crypto'
import { Prisma, type PrismaClient } from '../../generated/prisma/client.js'
import type { ContactInput } from './schemas.js'

/** An identical message from the same address inside this window is treated as a double submit. */
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000

const MAX_REFERENCE_ATTEMPTS = 5

/** "MSG-" plus six random digits: unguessable enough not to reveal how many messages exist. */
export const generateContactReference = (): string => `MSG-${randomInt(100_000, 1_000_000)}`

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export function createContactService(deps: {
  prisma: PrismaClient
  now?: () => Date
  newReference?: () => string
}) {
  const { prisma } = deps
  const now = deps.now ?? (() => new Date())
  const newReference = deps.newReference ?? generateContactReference

  return {
    /**
     * Stores the message and returns its reference. Resubmitting the exact same message from
     * the same address within ten minutes (a double click, a retry) returns the original
     * reference instead of storing a second copy; the caller cannot tell the difference.
     */
    async submit(input: ContactInput): Promise<{ reference: string }> {
      const recent = await prisma.contactMessage.findFirst({
        where: {
          email: input.email,
          subject: input.subject,
          message: input.message,
          createdAt: { gte: new Date(now().getTime() - DUPLICATE_WINDOW_MS) },
        },
        select: { reference: true },
      })
      if (recent) return { reference: recent.reference }

      // A reference collision is astronomically unlikely but handled: try a fresh one.
      for (let attempt = 1; ; attempt++) {
        const reference = newReference()
        try {
          await prisma.contactMessage.create({ data: { reference, ...input } })
          return { reference }
        } catch (error) {
          if (!isUniqueViolation(error) || attempt >= MAX_REFERENCE_ATTEMPTS) throw error
        }
      }
    },
  }
}
