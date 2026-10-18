import { z } from 'zod'
import { singleLine } from '../../lib/text.js'

/** The roles the owner may hand out. "owner" is never assignable, and recipient organisations have no screens yet. */
export const ASSIGNABLE_ROLES = { donor: 'DONOR', pickup_staff: 'PICKUP_STAFF', admin: 'ADMIN' } as const

/** The owner's own password is required for every change, so a stolen session alone cannot hand out privileges. */
export const changeRoleSchema = z
  .object({
    role: z.enum(['donor', 'pickup_staff', 'admin'], { message: 'Choose a role.' }),
    password: z.string({ message: 'Enter your password to confirm.' }).min(1, 'Enter your password to confirm.').max(128),
  })
  .strict()

export const userListQuerySchema = z
  .object({
    /** Matches part of a name or email address. */
    q: z.string().transform(singleLine).pipe(z.string().max(100, 'Keep the search under 100 characters.')).optional(),
    limit: z.coerce.number().int().min(1, 'Limit must be between 1 and 100.').max(100, 'Limit must be between 1 and 100.').default(50),
  })
  .strict()

export type ChangeRoleInput = z.infer<typeof changeRoleSchema>
export type UserListQuery = z.infer<typeof userListQuerySchema>
