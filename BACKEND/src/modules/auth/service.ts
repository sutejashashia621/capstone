import { Prisma, type PrismaClient, type User } from '../../generated/prisma/client.js'
import { errors } from '../../lib/errors.js'
import { burnPasswordCheck, hashPassword, verifyPassword } from '../../lib/password.js'
import type { ChangePasswordInput, LoginInput, ProfileInput, SignupInput } from './schemas.js'
import { createSession, destroyUserSessions, purgeExpiredSessions, type CreatedSession } from './sessions.js'

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'
}

export interface AuthResult extends CreatedSession {
  user: User
}

export function createAuthService(prisma: PrismaClient) {
  return {
    /** New accounts are always donors; privileged roles are never self-assigned. */
    async signup(input: SignupInput): Promise<AuthResult> {
      const passwordHash = await hashPassword(input.password)
      let user: User
      try {
        user = await prisma.user.create({
          data: {
            fullName: input.fullName,
            email: input.email,
            phone: input.phone,
            passwordHash,
            role: 'DONOR',
          },
        })
      } catch (error) {
        if (isUniqueViolation(error)) throw errors.emailTaken()
        throw error
      }
      // Matches the existing frontend: signing up also signs you in, remembered.
      const created = await createSession(prisma, user.id, true)
      return { ...created, user }
    },

    /** One generic failure for unknown email and wrong password, with equalised timing. */
    async login(input: LoginInput): Promise<AuthResult> {
      const user = await prisma.user.findUnique({ where: { email: input.email } })
      if (!user) {
        await burnPasswordCheck(input.password)
        throw errors.invalidCredentials()
      }
      if (!(await verifyPassword(user.passwordHash, input.password))) throw errors.invalidCredentials()

      await purgeExpiredSessions(prisma)
      const created = await createSession(prisma, user.id, input.remember)
      return { ...created, user }
    },

    async updateProfile(userId: string, input: ProfileInput): Promise<User> {
      const address = input.defaultAddress
      const current = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } })
      try {
        return await prisma.user.update({
          where: { id: userId },
          data: {
            fullName: input.fullName,
            email: input.email,
            // A different address must be proven again; the same address keeps its status.
            ...(input.email !== current.email ? { emailVerifiedAt: null } : {}),
            phone: input.phone,
            addressHouse: address?.house ?? null,
            addressArea: address?.area ?? null,
            addressCity: address?.city ?? null,
            addressState: address?.state ?? null,
            addressPincode: address?.pincode ?? null,
          },
        })
      } catch (error) {
        if (isUniqueViolation(error)) throw errors.emailTaken()
        throw error
      }
    },

    /** Changes the password and signs out every other device. */
    async changePassword(user: User, currentSessionId: string, input: ChangePasswordInput): Promise<void> {
      if (!(await verifyPassword(user.passwordHash, input.currentPassword))) throw errors.wrongCurrentPassword()
      const passwordHash = await hashPassword(input.newPassword)
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } })
      await destroyUserSessions(prisma, user.id, currentSessionId)
    },
  }
}

export type AuthService = ReturnType<typeof createAuthService>
