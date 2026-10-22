/**
 * Creates the OWNER account, or recovers it. The owner can only ever be made here, never through the app.
 *
 *   OWNER_EMAIL=you@example.com OWNER_PASSWORD='...' OWNER_FULL_NAME='Your Name' OWNER_PHONE='+91 98000 00000' \
 *     npm run owner:create
 *
 * - New e-mail: creates the owner (name and phone are required).
 * - Existing account: makes it the owner and sets the given password (recovery for a lost password).
 * - Exactly one owner: refuses if a different account is already the owner.
 * - Every session of the account is ended, and the change is recorded in RoleChange.
 * The password comes from the environment, not the command line, so it never shows in a process list;
 * nothing secret is printed. Run it against the database named by DATABASE_URL.
 */
import { z } from 'zod'
import { env } from '../src/config/env.js'
import { hashPassword } from '../src/lib/password.js'
import { prisma } from '../src/lib/prisma.js'
import { email, newPassword } from '../src/modules/auth/schemas.js'

const input = z.object({
  email,
  password: newPassword,
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((value) => {
      const digits = value.replace(/\D/g, '')
      return digits.length >= 10 && digits.length <= 15
    }, 'must have 10-15 digits')
    .optional(),
})

async function main(): Promise<void> {
  const parsed = input.safeParse({
    email: process.env.OWNER_EMAIL,
    password: process.env.OWNER_PASSWORD,
    fullName: process.env.OWNER_FULL_NAME || undefined,
    phone: process.env.OWNER_PHONE || undefined,
  })
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n')
    throw new Error(`Invalid input (set OWNER_EMAIL and OWNER_PASSWORD, plus OWNER_FULL_NAME and OWNER_PHONE for a new account):\n${problems}`)
  }
  const { email: address, password, fullName, phone } = parsed.data

  const currentOwner = await prisma.user.findFirst({ where: { role: 'OWNER' } })
  if (currentOwner && currentOwner.email !== address) {
    throw new Error(`Refusing: ${currentOwner.email} is already the owner. There is exactly one owner.`)
  }

  const passwordHash = await hashPassword(password)
  const existing = await prisma.user.findUnique({ where: { email: address } })

  if (!existing && (!fullName || !phone)) {
    throw new Error('A new owner account needs OWNER_FULL_NAME and OWNER_PHONE.')
  }

  await prisma.$transaction(async (tx) => {
    if (!existing) {
      await tx.user.create({ data: { fullName: fullName!, email: address, phone: phone!, passwordHash, role: 'OWNER', emailVerifiedAt: new Date() } })
      return
    }
    await tx.user.update({ where: { id: existing.id }, data: { passwordHash, role: 'OWNER', emailVerifiedAt: existing.emailVerifiedAt ?? new Date() } })
    await tx.session.deleteMany({ where: { userId: existing.id } })
    if (existing.role !== 'OWNER') {
      await tx.roleChange.create({ data: { userId: existing.id, actorId: null, fromRole: existing.role, toRole: 'OWNER' } })
    }
  })
  const database = decodeURIComponent(new URL(env.DATABASE_URL).pathname.slice(1))
  console.log(`Owner ${existing ? (existing.role === 'OWNER' ? 'password reset' : 'promoted') : 'created'} in "${database}".`)
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
