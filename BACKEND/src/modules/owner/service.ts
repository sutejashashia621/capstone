import type { PrismaClient, Role, User } from '../../generated/prisma/client.js'
import { AppError, errors } from '../../lib/errors.js'
import { verifyPassword } from '../../lib/password.js'
import { ROLE_LABELS } from '../auth/serializers.js'
import { ASSIGNABLE_ROLES, type ChangeRoleInput, type UserListQuery } from './schemas.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** Only what the roles screen needs: never the password hash, phone, address or sessions. */
const select = { id: true, fullName: true, email: true, role: true, createdAt: true } as const

const toManaged = (user: { id: string; fullName: string; email: string; role: Role; createdAt: Date }) => ({
  id: user.id,
  fullName: user.fullName,
  email: user.email,
  role: ROLE_LABELS[user.role],
  createdAt: user.createdAt.toISOString(),
})

export function createOwnerService(prisma: PrismaClient) {
  return {
    async listUsers(query: UserListQuery) {
      const users = await prisma.user.findMany({
        where: query.q
          ? { OR: [{ fullName: { contains: query.q, mode: 'insensitive' } }, { email: { contains: query.q, mode: 'insensitive' } }] }
          : {},
        orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
        take: query.limit,
        select,
      })
      return users.map(toManaged)
    },

    /**
     * Changes one person's role. The caller must already be the owner (the route checks). Rules:
     *  - the owner's password is verified first;
     *  - nobody changes their own role, and the owner account itself can never be changed here;
     *  - "owner" is not assignable, so there is exactly one owner (created by scripts/create-owner.ts);
     *  - the update is conditional on the role that was read, so two simultaneous changes cannot both apply;
     *  - the change is recorded in RoleChange, and the person's sessions are ended so every screen
     *    they have open is rebuilt for the new role at their next sign-in.
     */
    async changeRole(actor: User, userId: string, input: ChangeRoleInput) {
      if (!(await verifyPassword(actor.passwordHash, input.password))) throw errors.wrongCurrentPassword()

      const target = UUID_PATTERN.test(userId) ? await prisma.user.findUnique({ where: { id: userId }, select }) : null
      if (!target) throw errors.notFound('That person could not be found.')
      if (target.id === actor.id) throw new AppError(403, 'forbidden', 'You cannot change your own role.')
      if (target.role === 'OWNER') throw new AppError(403, 'forbidden', 'The owner account cannot be changed here.')

      const next = ASSIGNABLE_ROLES[input.role]
      if (target.role === next) throw errors.conflict(`${target.fullName} already has that role.`)

      await prisma.$transaction(async (tx) => {
        const moved = await tx.user.updateMany({ where: { id: target.id, role: target.role }, data: { role: next } })
        if (moved.count !== 1) throw errors.conflict('This person was changed by someone else. Refresh and try again.')
        await tx.roleChange.create({ data: { userId: target.id, actorId: actor.id, fromRole: target.role, toRole: next } })
        await tx.session.deleteMany({ where: { userId: target.id } })
      })
      return toManaged(await prisma.user.findUniqueOrThrow({ where: { id: target.id }, select }))
    },
  }
}
