import { describe, expect, it } from 'vitest'
import { createResendMailer, formatIst, MailDeliveryError } from '../src/modules/recovery/mailer.js'

// Emails show times in Indian Standard Time (UTC+5:30), the time zone of every ClothRelay donor, not GMT.
// The Resend driver is exercised with a stubbed fetch, so no network request is made.

type Captured = { url: string; body: { from: string; to: string[]; subject: string; text: string; html: string } }

function stubMailer(status = 200) {
  const sent: Captured[] = []
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) })
    return new Response(status === 200 ? '{"id":"x"}' : '{"name":"validation_error","message":"bad"}', { status })
  }) as typeof fetch
  return { sent, mailer: createResendMailer({ apiKey: 're_test_key', from: 'ClothRelay <mail@clothrelay.test>', fetchImpl }) }
}

function first(sent: Captured[]): Captured['body'] {
  const mail = sent[0]
  if (!mail) throw new Error('nothing was sent')
  return mail.body
}

const moment = new Date('2026-12-08T10:15:00Z') // 3:45 pm in India

describe('formatIst', () => {
  it('converts UTC to IST and labels it', () => {
    expect(formatIst(moment)).toMatch(/^8 Dec 2026, 3:45\spm IST$/)
  })

  it('rolls over the date when IST is already the next day', () => {
    expect(formatIst(new Date('2026-12-08T20:00:00Z'))).toMatch(/^9 Dec 2026, 1:30\sam IST$/)
  })
})

describe('Resend mailer times', () => {
  it('password reset shows the expiry in IST, not GMT', async () => {
    const { sent, mailer } = stubMailer()
    await mailer.sendPasswordReset({ to: 'donor@clothrelay.test', resetUrl: 'http://localhost:5173/reset-password?token=t', expiresAt: moment })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toBe('https://api.resend.com/emails')
    expect(first(sent).to).toEqual(['donor@clothrelay.test'])
    for (const part of [first(sent).text, first(sent).html]) {
      expect(part).toMatch(/8 Dec 2026, 3:45\spm IST/)
      expect(part).not.toMatch(/GMT|UTC/)
    }
  })

  it('email verification shows the expiry in IST, not GMT', async () => {
    const { sent, mailer } = stubMailer()
    await mailer.sendEmailVerification({ to: 'donor@clothrelay.test', verifyUrl: 'http://localhost:5173/verify-email?token=t', expiresAt: moment })
    for (const part of [first(sent).text, first(sent).html]) {
      expect(part).toMatch(/3:45\spm IST/)
      expect(part).not.toMatch(/GMT|UTC/)
    }
  })

  it('email-changed notice shows the time of the change in IST, not GMT', async () => {
    const { sent, mailer } = stubMailer()
    await mailer.sendEmailChangedNotice({ to: 'old@clothrelay.test', maskedNewEmail: 'n***@clothrelay.test', changedAt: moment })
    for (const part of [first(sent).text, first(sent).html]) {
      expect(part).toMatch(/3:45\spm IST/)
      expect(part).not.toMatch(/GMT|UTC/)
    }
  })

  it('a refused message still throws MailDeliveryError', async () => {
    const { mailer } = stubMailer(422)
    await expect(
      mailer.sendPasswordReset({ to: 'donor@clothrelay.test', resetUrl: 'http://localhost:5173/x', expiresAt: moment }),
    ).rejects.toBeInstanceOf(MailDeliveryError)
  })
})
