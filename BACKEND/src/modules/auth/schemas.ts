import { z } from 'zod'
import { INDIAN_STATES } from '../../constants/options.js'
import { singleLine } from '../../lib/text.js'

// Rules mirror FRONTEND/src/lib/validation.ts. Objects are strict: unknown keys
// (e.g. "role") are rejected so clients can never set fields they should not.
// Free-text fields are cleaned with singleLine() before their limits apply: control characters (a NUL would
// otherwise reach PostgreSQL and fail as a 500) and bidirectional overrides are removed, whitespace tidied.

/** No whitespace or control characters anywhere in the address. */
const EMAIL_PATTERN = /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]{2,}$/u

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Enter a valid email address.')
  .regex(EMAIL_PATTERN, 'Enter a valid email address.')

/** A line of text, cleaned first, then checked by `rules`. */
const cleanLine = <T extends z.ZodType<string, string>>(rules: T) => z.string().transform(singleLine).pipe(rules)

/**
 * A person's name: letters of any script plus spaces, full stops, hyphens and apostrophes, starting with a letter.
 * Used for sign-up AND profile edits, so a name rejected at sign-up cannot be set afterwards. Mirrors NAME_PATTERN
 * in FRONTEND/src/lib/validation.ts.
 */
const fullName = cleanLine(
  z
    .string()
    .min(2, 'Enter your full name (at least 2 characters).')
    .max(100)
    .regex(/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u, 'Enter a valid name using letters only (spaces, hyphens and apostrophes are fine).'),
)

const phone = cleanLine(
  z
    .string()
    .max(30)
    .refine((value) => {
      const digits = value.replace(/\D/g, '')
      return digits.length >= 10 && digits.length <= 15
    }, 'Enter a valid phone number with 10–15 digits.'),
)

/** At least 8 characters with a letter and a number; capped to bound hashing work. */
export const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.')
  .refine((value) => /[a-zA-Z]/.test(value) && /\d/.test(value), 'Include at least one letter and one number.')

export const signupSchema = z
  .object({ fullName, email, phone, password: newPassword })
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
    house: cleanLine(z.string().min(3, 'Enter the house or building details.').max(200)),
    area: cleanLine(z.string().min(2, 'Enter the area or locality.').max(200)),
    city: cleanLine(z.string().min(2, 'Enter the city.').max(100)),
    state: z.enum(INDIAN_STATES, { message: 'Select the state.' }),
    pincode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits.'),
  })
  .strict()

/** `currentPassword` is required (by the route) only when the email address changes. */
export const profileSchema = z
  .object({
    fullName,
    email,
    phone,
    defaultAddress: addressSchema.nullable(),
    currentPassword: z.string().max(128).optional(),
  })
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
