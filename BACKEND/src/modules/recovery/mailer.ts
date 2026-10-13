import type { Env } from '../../config/env.js'

export interface PasswordResetMail {
  to: string
  /** Full link including the secret token. Handle like a password. */
  resetUrl: string
  expiresAt: Date
}

/**
 * Delivery of password-reset instructions. The recovery flow only talks to this interface,
 * so a real email provider is added by implementing it (and selecting it in `createMailer`),
 * with no change to the endpoints.
 */
export interface Mailer {
  sendPasswordReset(mail: PasswordResetMail): Promise<void>
}

/**
 * Development only: prints the reset link to the server console so the flow can be tried
 * without an email service. The link (and so the token) is NEVER returned by the API.
 */
export function createConsoleMailer(print: (line: string) => void = console.log): Mailer {
  return {
    async sendPasswordReset({ to, resetUrl, expiresAt }) {
      print(
        [
          '',
          '[dev mail] Password reset requested',
          `  To:      ${to}`,
          `  Link:    ${resetUrl}`,
          `  Expires: ${expiresAt.toISOString()}`,
          '',
        ].join('\n'),
      )
    },
  }
}

/**
 * Used wherever no provider is configured (every non-development environment today).
 * Nothing is sent and, deliberately, nothing sensitive is logged: no token, no address.
 */
export function createUnconfiguredMailer(warn: (line: string) => void = console.warn): Mailer {
  return {
    async sendPasswordReset() {
      warn('Password reset requested, but no email provider is configured; nothing was sent.')
    },
  }
}

export function createMailer(env: Pick<Env, 'MAIL_DRIVER' | 'NODE_ENV'>): Mailer {
  switch (env.MAIL_DRIVER) {
    case 'console':
      if (env.NODE_ENV !== 'development') throw new Error('The console mailer is for development only.')
      return createConsoleMailer()
    case 'none':
      return createUnconfiguredMailer()
  }
}
