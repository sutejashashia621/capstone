import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Mailer } from '../src/modules/recovery/mailer.js'
import { maskEmail } from '../src/modules/recovery/mailer.js'
import { browser, buildApp, mailbox, memoryMailer, prisma, relaxedLimits, resetAuthData, signUp, validSignup } from './helpers.js'

// Changing the account's email address is how an account is recovered (reset links go there), so it needs the
// current password, and the previous address is told about the change. Other profile edits need neither.

const app = buildApp()
const PASSWORD = validSignup.password

beforeEach(resetAuthData)

const profile = (overrides: object = {}) => ({
  fullName: validSignup.fullName,
  email: validSignup.email,
  phone: '9876543210',
  defaultAddress: null,
  ...overrides,
})
const stored = () => prisma.user.findFirstOrThrow()

describe('changing the email address', () => {
  it('refuses without the current password (400, field error) and changes nothing', async () => {
    const { client } = await signUp(app)
    mailbox.clear()
    const res = await client.patch('/api/v1/users/me', profile({ email: 'new@example.com' }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(res.body.fieldErrors.currentPassword).toMatch(/current password/)
    expect((await stored()).email).toBe(validSignup.email)
    expect(mailbox.notices).toHaveLength(0)
    expect(mailbox.verifications).toHaveLength(0)
  })

  it('refuses a wrong password (400 invalid_credentials) and changes nothing', async () => {
    const { client } = await signUp(app)
    mailbox.clear()
    const res = await client.patch('/api/v1/users/me', profile({ email: 'new@example.com', currentPassword: 'Wrong12345' }))
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('invalid_credentials')
    expect((await stored()).email).toBe(validSignup.email)
    expect(mailbox.notices).toHaveLength(0)
  })

  it('accepts the correct password: new address saved, unverified, link to the new address, notice to the old one', async () => {
    const { client } = await signUp(app)
    mailbox.clear()
    const res = await client.patch('/api/v1/users/me', profile({ email: 'New@Example.com', currentPassword: PASSWORD }))
    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('new@example.com')
    expect(res.body.user.emailVerified).toBe(false)
    expect(mailbox.verifications.map((m) => m.to)).toEqual(['new@example.com'])
    expect(mailbox.notices).toHaveLength(1)
    expect(mailbox.notices[0]).toMatchObject({ to: validSignup.email, maskedNewEmail: 'n•••@example.com' })
    // The notice never contains the full new address or anything secret.
    expect(JSON.stringify(mailbox.notices[0])).not.toContain('new@example.com')
  })

  it('does not ask for a password, or send a notice, when the email is unchanged (case and spaces ignored)', async () => {
    const { client } = await signUp(app)
    mailbox.clear()
    for (const email of [validSignup.email, `  ${validSignup.email.toUpperCase()} `]) {
      const res = await client.patch('/api/v1/users/me', profile({ email, fullName: 'Meera Renamed' }))
      expect(res.status).toBe(200)
    }
    expect(mailbox.notices).toHaveLength(0)
    expect((await stored()).fullName).toBe('Meera Renamed')
  })

  it('still answers 409 for an address that belongs to another account (only after the password is checked)', async () => {
    await signUp(app, { email: 'other@example.com', fullName: 'Other Person' })
    const { client } = await signUp(app)
    expect((await client.patch('/api/v1/users/me', profile({ email: 'other@example.com' }))).status).toBe(400)
    const taken = await client.patch('/api/v1/users/me', profile({ email: 'other@example.com', currentPassword: PASSWORD }))
    expect(taken.status).toBe(409)
    expect(taken.body.code).toBe('email_taken')
  })

  it('keeps the change when the notice cannot be sent (and does not log the address)', async () => {
    const failing: Mailer = {
      ...memoryMailer,
      async sendEmailChangedNotice() {
        throw new Error('provider down')
      },
    }
    const broken = buildApp({ mailer: failing })
    const { client } = await signUp(broken)
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await client.patch('/api/v1/users/me', profile({ email: 'new@example.com', currentPassword: PASSWORD }))
    const logged = errors.mock.calls.flat().join(' ')
    errors.mockRestore()
    expect(res.status).toBe(200)
    expect((await stored()).email).toBe('new@example.com')
    expect(logged).not.toContain('@example.com')
  })

  it('rate-limits repeated failed attempts per user (password guessing), without blocking other profile edits', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, emailChangeFailures: { windowMs: 60_000, max: 3 } } })
    const { client } = await signUp(limited)
    for (let i = 0; i < 3; i++) {
      expect((await client.patch('/api/v1/users/me', profile({ email: 'new@example.com', currentPassword: `Wrong${i}1234` }))).status).toBe(400)
    }
    const blocked = await client.patch('/api/v1/users/me', profile({ email: 'new@example.com', currentPassword: PASSWORD }))
    expect(blocked.status).toBe(429)
    expect((await stored()).email).toBe(validSignup.email)
    // Editing other fields is not affected by the email-change limit.
    expect((await client.patch('/api/v1/users/me', profile({ phone: '9123456780' }))).status).toBe(200)
  })

  it('the new address can sign in afterwards; the old one cannot', async () => {
    const { client } = await signUp(app)
    await client.patch('/api/v1/users/me', profile({ email: 'new@example.com', currentPassword: PASSWORD }))
    expect((await browser(app).post('/api/v1/auth/login', { email: 'new@example.com', password: PASSWORD })).status).toBe(200)
    expect((await browser(app).post('/api/v1/auth/login', { email: validSignup.email, password: PASSWORD })).status).toBe(401)
  })
})

describe('maskEmail', () => {
  it.each([
    ['meera@example.com', 'm•••@example.com'],
    ['a@b.co', 'a•••@b.co'],
    ['no-at-sign', '•••'],
  ])('%s -> %s', (input, expected) => {
    expect(maskEmail(input)).toBe(expected)
  })
})
