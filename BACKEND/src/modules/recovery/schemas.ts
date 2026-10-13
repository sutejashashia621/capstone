import { z } from 'zod'
import { email, newPassword } from '../auth/schemas.js'

export const forgotPasswordSchema = z.object({ email }).strict()

/**
 * The token is checked for shape later, with one generic "invalid link" answer, so any
 * string is accepted here (bounded in length). The new password must satisfy the same
 * policy as signup and is validated BEFORE the token is touched, so a typo does not burn it.
 */
export const resetPasswordSchema = z
  .object({
    token: z.string({ message: 'The reset link is incomplete.' }).max(256),
    newPassword,
  })
  .strict()

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
