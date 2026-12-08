import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createUnconfiguredMailer } from '../src/modules/recovery/mailer.js'
import { browser as browserFor, buildApp, makeJpeg, mailbox, prisma, resetAuthData, signUp, userWithRole, validDonation, validSignup } from './helpers.js'

// Email verification: a new account starts unverified, cannot create donations or upload photos until the
// emailed link is used, and links are single-use, expiring, superseded by newer ones and bound to an address.

const app = buildApp()
const verifyPath = '/api/v1/auth/email/verify'
const resendPath = '/api/v1/auth/email/resend'

beforeEach(resetAuthData)

const tokenOfLink = (url: string) => new URL(url).searchParams.get('token')!
const lastToken = () => tokenOfLink(mailbox.verifications.at(-1)!.verifyUrl)

/** An unverified account, signed in, plus the token from the mail it was sent. */
async function unverified(email = validSignup.email) {
  const { client, res } = await signUp(app, { email }, false)
  expect(res.status).toBe(201)
  return { client, token: lastToken() }
}

describe('signing up', () => {
  it('starts unverified and sends one verification link to the address given', async () => {
    const { client } = await unverified()
    expect(mailbox.verifications).toHaveLength(1)
    expect(mailbox.verifications[0]!.to).toBe(validSignup.email)
    expect((await client.get('/api/v1/auth/me')).body.user.emailVerified).toBe(false)
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).toBeNull()
  })

  it('stores only a hash of the token, never the token itself', async () => {
    const { token } = await unverified()
    const rows = await prisma.emailVerificationToken.findMany()
    expect(rows).toHaveLength(1)
    expect(rows[0]!.tokenHash).not.toContain(token)
    expect(rows[0]!.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(rows[0]!.email).toBe(validSignup.email)
  })

  it('still creates the account when the provider is not configured (the person can ask again later)', async () => {
    const silent = buildApp({ mailer: createUnconfiguredMailer(() => {}) })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { res } = await signUp(silent, {}, false)
    spy.mockRestore()
    expect(res.status).toBe(201)
    expect(await prisma.user.count()).toBe(1)
  })
})

describe('the verification gate', () => {
  it('refuses to create a donation for an unverified account (403 email_not_verified) and creates nothing', async () => {
    const { client } = await unverified()
    const res = await client.post('/api/v1/donations', validDonation())
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('email_not_verified')
    expect(await prisma.donation.count()).toBe(0)
  })

  it('refuses a photo upload for an unverified account (403 email_not_verified) and stores nothing', async () => {
    const { client } = await unverified()
    const res = await client.upload([{ buffer: await makeJpeg() }])
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('email_not_verified')
    expect(await prisma.donationPhoto.count()).toBe(0)
  })

  it('still lets an unverified account sign in and read its own profile', async () => {
    const { client } = await unverified()
    expect((await client.get('/api/v1/auth/me')).status).toBe(200)
    expect((await client.get('/api/v1/donations')).status).toBe(200)
  })

  it('allows donations once the link has been used', async () => {
    const { client, token } = await unverified()
    expect((await client.post(verifyPath, { token })).status).toBe(204)
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).not.toBeNull()
    expect((await client.get('/api/v1/auth/me')).body.user.emailVerified).toBe(true)
    expect((await client.post('/api/v1/donations', validDonation())).status).toBe(201)
  })
})

describe('using a link', () => {
  it('works from a browser where nobody is signed in (the token alone decides)', async () => {
    const { token } = await unverified()
    const stranger = userlessClient()
    expect((await stranger.post(verifyPath, { token })).status).toBe(204)
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).not.toBeNull()
  })

  it('works once only: a second use gets the same generic answer as an unknown token', async () => {
    const { client, token } = await unverified()
    expect((await client.post(verifyPath, { token })).status).toBe(204)
    const second = await client.post(verifyPath, { token })
    const unknown = await client.post(verifyPath, { token: 'A'.repeat(43) })
    expect(second.status).toBe(400)
    expect(second.body).toEqual(unknown.body)
    expect(second.body.code).toBe('invalid_token')
  })

  it.each([
    ['empty', ''],
    ['too short', 'abc'],
    ['wrong characters', '!'.repeat(43)],
  ])('rejects a %s token without verifying anyone', async (_label, token) => {
    const { client } = await unverified()
    const res = await client.post(verifyPath, { token })
    expect(res.status).toBe(400)
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).toBeNull()
  })

  it('rejects a link after it has expired (24 hours) but accepts it just before', async () => {
    const { token } = await unverified()
    const HOUR = 60 * 60 * 1000
    const justAfter = buildApp({ now: () => new Date(Date.now() + 25 * HOUR) })
    const expired = await userlessClient(justAfter).post(verifyPath, { token })
    expect(expired.status).toBe(400)
    expect(expired.body.code).toBe('invalid_token')
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).toBeNull()

    const justBefore = buildApp({ now: () => new Date(Date.now() + 23 * HOUR) })
    expect((await userlessClient(justBefore).post(verifyPath, { token })).status).toBe(204)
  })

  it('rejects an unknown, well-formed token', async () => {
    const { client } = await unverified()
    expect((await client.post(verifyPath, { token: 'Z'.repeat(43) })).status).toBe(400)
  })
})

describe('asking for a new link', () => {
  it('requires a session', async () => {
    expect((await userlessClient().post(resendPath, {})).status).toBe(401)
  })

  it('sends a new link to the current address and retires the old one', async () => {
    const { client, token: first } = await unverified()
    const res = await client.post(resendPath, {})
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ sent: true, alreadyVerified: false })
    expect(mailbox.verifications).toHaveLength(2)
    const second = lastToken()
    expect(second).not.toBe(first)
    expect((await client.post(verifyPath, { token: first })).status).toBe(400)
    expect((await client.post(verifyPath, { token: second })).status).toBe(204)
  })

  it('sends nothing to an account that is already verified', async () => {
    const { client } = await userWithRole(app, 'verified@example.com')
    mailbox.clear()
    const res = await client.post(resendPath, {})
    expect(res.body).toEqual({ sent: false, alreadyVerified: true })
    expect(mailbox.verifications).toHaveLength(0)
  })

  it('tells the truth when the provider is not configured: 503 email_failed, never "sent"', async () => {
    const silent = buildApp({ mailer: createUnconfiguredMailer(() => {}) })
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = await signUp(silent, {}, false)
    const res = await client.post(resendPath, {})
    spy.mockRestore()
    expect(res.status).toBe(503)
    expect(res.body.code).toBe('email_failed')
  })
})

describe('changing the email address', () => {
  // Changing the email needs the current password (see emailChange.test.ts); every account here uses validSignup's.
  const profile = (email: string) => ({
    fullName: 'Meera Iyer',
    email,
    phone: '9876543210',
    defaultAddress: null,
    currentPassword: validSignup.password,
  })

  it('clears verification and sends a link to the NEW address only', async () => {
    const { client } = await userWithRole(app, 'before@example.com')
    mailbox.clear()
    const res = await client.patch('/api/v1/users/me', profile('after@example.com'))
    expect(res.status).toBe(200)
    expect(res.body.user.emailVerified).toBe(false)
    expect(mailbox.verifications).toHaveLength(1)
    expect(mailbox.verifications[0]!.to).toBe('after@example.com')
  })

  it('a link sent to the old address can never verify the new one', async () => {
    const { client, token } = await unverified('old@example.com')
    expect((await client.patch('/api/v1/users/me', profile('new@example.com'))).status).toBe(200)
    // The change issued a new link (retiring the old one); even forcing the old token live must not verify the new address.
    await prisma.emailVerificationToken.updateMany({ where: { email: 'old@example.com' }, data: { usedAt: null, expiresAt: new Date(Date.now() + 60_000) } })
    const res = await client.post(verifyPath, { token })
    expect(res.status).toBe(400)
    expect((await prisma.user.findFirstOrThrow()).emailVerifiedAt).toBeNull()
  })

  it('keeps verification when the address is unchanged', async () => {
    const { client } = await userWithRole(app, 'same@example.com')
    const res = await client.patch('/api/v1/users/me', profile('same@example.com'))
    expect(res.body.user.emailVerified).toBe(true)
  })
})

function userlessClient(application = app) {
  // A browser with no session cookie.
  return browserFor(application)
}
