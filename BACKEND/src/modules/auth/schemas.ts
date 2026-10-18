import { z } from 'zod'
import { INDIAN_STATES } from '../../constants/options.js'

// Rules mirror FRONTEND/src/lib/validation.ts. Objects are strict: unknown keys
// (e.g. "role") are rejected so clients can never set fields they should not.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Enter a valid email address.')
  .regex(EMAIL_PATTERN, 'Enter a valid email address.')

const fullName = z.string().trim().min(2, 'Enter your full name (at least 2 characters).').max(100)

const phone = z
  .string()
  .trim()
  .max(30)
  .refine((value) => {
    const digits = value.replace(/\D/g, '')
    return digits.length >= 10 && digits.length <= 15
  }, 'Enter a valid phone number with 10–15 digits.')

/** At least 8 characters with a letter and a number; capped to bound hashing work. */
export const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine((value) => /[a-zA-Z]/.test(value) && /\d/.test(value), 'Include at least one letter and one number.')

/** Sign-up only: a name must be made of letters (any script), not numbers. Mirrors FRONTEND/src/lib/validation.ts. */
const signupFullName = fullName.regex(
  /^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u,
  'Enter a valid name using letters only (spaces, hyphens and apostrophes are fine).',
)

export const signupSchema = z
  .object({ fullName: signupFullName, email, phone, password: newPassword })
  .strict()

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1, 'Enter your password.').max(128),
    remember: z.boolean().default(false),
  })
  .strict()

export const addressSchema = z
  .object({
    house: z.string().trim().min(3, 'Enter the house or building details.').max(200),
    area: z.string().trim().min(2, 'Enter the area or locality.').max(200),
    city: z.string().trim().min(2, 'Enter the city.').max(100),
    state: z.enum(INDIAN_STATES, { message: 'Select the state.' }),
    pincode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits.'),
  })
  .strict()

export const profileSchema = z
  .object({ fullName, email, phone, defaultAddress: addressSchema.nullable() })
  .strict()

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(128),
    newPassword,
  })
  .strict()

export type SignupInput = z.infer<typeof signupSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ProfileInput = z.infer<typeof profileSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
