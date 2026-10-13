import { z } from 'zod'
import { multiLine, singleLine } from '../../lib/text.js'
import { email } from '../auth/schemas.js'

// Limits: the minimums match the contact form (name 2, subject 3, message 15). The
// maximums are safety caps chosen here. Text is cleaned first, so limits apply to what
// would actually be stored. Strict: unknown keys (reference, id, ...) are rejected.

const line = (min: number, max: number, tooShort: string, tooLong: string) =>
  z
    .string({ message: tooShort })
    .transform(singleLine)
    .pipe(z.string().min(min, tooShort).max(max, tooLong))

export const contactSchema = z
  .object({
    name: line(2, 100, 'Please enter your name.', 'Keep your name under 100 characters.'),
    email,
    subject: line(3, 150, 'Add a short subject.', 'Keep the subject under 150 characters.'),
    message: z
      .string({ message: 'Tell us a little more (15+ characters).' })
      .transform(multiLine)
      .pipe(
        z
          .string()
          .min(15, 'Tell us a little more (15+ characters).')
          .max(5000, 'Keep your message under 5,000 characters.'),
      ),
  })
  .strict()

export type ContactInput = z.infer<typeof contactSchema>
