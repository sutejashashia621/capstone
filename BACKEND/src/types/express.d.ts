import type { Session, User } from '../generated/prisma/client.js'

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth` when the request carries a valid session cookie. */
      auth?: { user: User; session: Session }
    }
  }
}

export {}
