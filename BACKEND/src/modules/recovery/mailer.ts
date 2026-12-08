import type { Env } from '../../config/env.js'

export interface PasswordResetMail {
  to: string
  /** Full link including the secret token. Handle like a password. */
  resetUrl: string
  expiresAt: Date
}

/**
 * A delivery failure whose message is safe to log: the HTTP status, Resend's error kind (e.g. "validation_error")
 * and a scrubbed, shortened copy of its message: never the recipient, link or key.
 */
export class MailDeliveryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MailDeliveryError'
  }
}

export interface EmailVerificationMail {
  to: string
  /** Full link including the secret token. Handle like a password. */
  verifyUrl: string
  expiresAt: Date
}

export interface EmailChangedNotice {
  /** The OLD address: the notice goes to the address the account had before the change. */
  to: string
  /** The new address, already masked for display (e.g. "m•••@example.com"). */
  maskedNewEmail: string
  changedAt: Date
}

/** "meera@example.com" -> "m•••@example.com": enough to recognise, not enough to harvest. */
export function maskEmail(address: string): string {
  const at = address.lastIndexOf('@')
  if (at <= 0) return '•••'
  return `${address[0]}•••${address.slice(at)}`
}

/**
 * Delivery of password-reset instructions. The recovery flow only talks to this interface,
 * so a real email provider is added by implementing it (and selecting it in `createMailer`),
 * with no change to the endpoints.
 */
export interface Mailer {
  sendPasswordReset(mail: PasswordResetMail): Promise<void>
  /** Must throw if the message was not accepted for delivery, so callers never report a false success. */
  sendEmailVerification(mail: EmailVerificationMail): Promise<void>
  /** Tells the previous address that the account's email was changed. Contains no link or secret. */
  sendEmailChangedNotice(mail: EmailChangedNotice): Promise<void>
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
    async sendEmailChangedNotice({ to, maskedNewEmail, changedAt }) {
      print(['', '[dev mail] Email address changed', `  To:      ${to}`, `  New:     ${maskedNewEmail}`, `  At:      ${changedAt.toISOString()}`, ''].join('\n'))
    },
    async sendEmailVerification({ to, verifyUrl, expiresAt }) {
      print(
        [
          '',
          '[dev mail] Email verification requested',
          `  To:      ${to}`,
          `  Link:    ${verifyUrl}`,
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
    async sendEmailChangedNotice() {
      warn('An email address was changed, but no email provider is configured; no notice was sent to the old address.')
    },
    // Unlike a reset (whose answer is deliberately the same either way), a verification request comes from a
    // signed-in person who must be told the truth: nothing was sent.
    async sendEmailVerification() {
      warn('Email verification requested, but no email provider is configured; nothing was sent.')
      throw new Error('No email provider is configured.')
    },
  }
}

const RESEND_ENDPOINT = 'https://api.resend.com/emails'

const IST_FORMAT = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/** Formats a moment for donors in India, e.g. "8 Dec 2026, 3:45 pm IST". */
export function formatIst(date: Date): string {
  return `${IST_FORMAT.format(date)} IST`
}

/**
 * Sends through Resend's HTTPS API (no SDK needed). Anything but a 2xx answer throws, so a rejected or
 * unreachable provider is never reported as a sent email. Errors carry no recipient, link or response body.
 * Until a domain is verified in Resend, only the account owner's own address can receive mail (use
 * "onboarding@resend.dev" as MAIL_FROM for that); see BACKEND/README.md.
 */
export function createResendMailer(options: { apiKey: string; from: string; fetchImpl?: typeof fetch }): Mailer {
  const doFetch = options.fetchImpl ?? fetch
  async function send(to: string, subject: string, text: string, html: string): Promise<void> {
    let response: Response
    try {
      response = await doFetch(RESEND_ENDPOINT, {
        method: 'POST',
        headers: { Authorization: `Bearer ${options.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: options.from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new MailDeliveryError('The email provider could not be reached.')
    }
    if (!response.ok) {
      // Resend answers { name, message, statusCode }. Keep the machine-readable kind and a scrubbed copy of the
      // message (addresses, links and key-like strings removed, shortened), enough to see WHY it was refused.
      const body = (await response.json().catch(() => null)) as { name?: unknown; message?: unknown } | null
      const kind = typeof body?.name === 'string' && /^[a-z_]{1,40}$/.test(body.name) ? `, ${body.name}` : ''
      const reason =
        typeof body?.message === 'string'
          ? body.message
              .replace(/\S+@\S+/g, '[address]')
              .replace(/https?:\/\/\S+/g, '[link]')
              .replace(/\bre_\w+/g, '[key]')
              .replace(/\s+/g, ' ')
              .trim()
              .slice(0, 200)
          : ''
      throw new MailDeliveryError(`The email provider rejected the message (HTTP ${response.status}${kind})${reason ? `: ${reason}` : '.'}`)
    }
  }

  const escapeHtml = (value: string): string =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const page = (heading: string, intro: string, label: string, url: string, outro: string): string =>
    `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#18181b">` +
    `<h2 style="color:#233d2b">${heading}</h2><p>${intro}</p>` +
    `<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#2c4c34;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">${label}</a></p>` +
    `<p style="font-size:13px;color:#52525b">${outro}</p></div>`

  return {
    async sendPasswordReset({ to, resetUrl, expiresAt }) {
      const until = formatIst(expiresAt)
      await send(
        to,
        'Reset your ClothRelay password',
        `Use this link to choose a new ClothRelay password (valid until ${until}):\n${resetUrl}\n\nIf you did not ask for this, ignore this email; your password has not changed.`,
        page('Reset your password', 'We received a request to reset your ClothRelay password.', 'Choose a new password', resetUrl, `This link works once and expires ${until}. If you did not ask for it, ignore this email; your password has not changed.`),
      )
    },
    async sendEmailChangedNotice({ to, maskedNewEmail, changedAt }) {
      const when = formatIst(changedAt)
      const safeNew = escapeHtml(maskedNewEmail)
      await send(
        to,
        'Your ClothRelay email address was changed',
        `The email address on your ClothRelay account was changed to ${maskedNewEmail} on ${when}.\n\nIf you made this change, you do not need to do anything. If you did not, someone may have access to your account: contact us through the Contact page on the ClothRelay website and quote this email.`,
        `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#18181b"><h2 style="color:#233d2b">Your email address was changed</h2>` +
          `<p>The email address on your ClothRelay account was changed to <strong>${safeNew}</strong> on ${when}.</p>` +
          `<p style="font-size:13px;color:#52525b">If you made this change, you do not need to do anything. If you did not, someone may have access to your account: contact us through the Contact page on the ClothRelay website and quote this email.</p></div>`,
      )
    },
    async sendEmailVerification({ to, verifyUrl, expiresAt }) {
      const until = formatIst(expiresAt)
      await send(
        to,
        'Verify your email for ClothRelay',
        `Confirm this email address for your ClothRelay account (valid until ${until}):\n${verifyUrl}\n\nIf you did not create an account, ignore this email.`,
        page('Verify your email', 'Confirm that this is your email address so you can start donating on ClothRelay.', 'Verify my email', verifyUrl, `This link works once and expires ${until}. If you did not create a ClothRelay account, ignore this email.`),
      )
    },
  }
}

export function createMailer(env: Pick<Env, 'MAIL_DRIVER' | 'NODE_ENV' | 'RESEND_API_KEY' | 'MAIL_FROM'>): Mailer {
  switch (env.MAIL_DRIVER) {
    case 'resend':
      if (!env.RESEND_API_KEY || !env.MAIL_FROM) throw new Error('MAIL_DRIVER=resend needs RESEND_API_KEY and MAIL_FROM.')
      return createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.MAIL_FROM })
    case 'console':
      if (env.NODE_ENV !== 'development') throw new Error('The console mailer is for development only.')
      return createConsoleMailer()
    case 'none':
      return createUnconfiguredMailer()
  }
}
