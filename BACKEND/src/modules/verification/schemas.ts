import { z } from 'zod'

/** Shape is checked later, with one generic "invalid link" answer, so any bounded string is accepted here. */
export const verifyEmailSchema = z.object({ token: z.string({ message: 'The verification link is incomplete.' }).max(256) }).strict()
