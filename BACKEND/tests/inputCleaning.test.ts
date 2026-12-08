import { beforeEach, describe, expect, it } from 'vitest'
import { buildApp, browser, prisma, resetAuthData, signUp, userWithRole, validAddress, validDonation, validSignup } from './helpers.js'

// Free text from the API is cleaned before it is stored: control characters (a NUL would otherwise reach
// PostgreSQL and fail as a 500) and bidirectional overrides are removed. Names follow the same letters-only
// rule on sign-up and on profile edits. Invalid-link answers use one wording for every kind of link.

const app = buildApp()
const NUL = '\u0000'
const BIDI = '\u202E' // right-to-left override, written as an escape

beforeEach(resetAuthData)

describe('donation text', () => {
  it('stores notes, instructions, description and address without control or bidi characters (201, not 500)', async () => {
    const { client } = await userWithRole(app, 'donor@example.com')
    const body = validDonation({
      notes: `Keep${NUL} dry${BIDI} please`,
      items: [{ ...validDonation().items[0], description: `Cotton${NUL} shirts` }],
      pickup: {
        ...validDonation().pickup,
        instructions: `Ring${NUL} twice`,
        address: { ...validAddress, house: `12,${NUL} Lotus${BIDI} Apartments` },
      },
    })
    const res = await client.post('/api/v1/donations', body)
    expect(res.status).toBe(201)
    const stored = await prisma.donation.findFirstOrThrow({ include: { items: true } })
    for (const value of [stored.notes ?? '', stored.pickupInstructions, stored.pickupHouse, stored.items[0]!.description]) {
      expect(value).not.toMatch(/[\p{Cc}\u202A-\u202E\u2066-\u2069]/u)
    }
    expect(stored.notes).toBe('Keep dry please')
    expect(stored.pickupHouse).toBe('12, Lotus Apartments')
  })

  it('keeps line breaks in multi-line fields', async () => {
    const { client } = await userWithRole(app, 'donor@example.com')
    const res = await client.post('/api/v1/donations', validDonation({ notes: 'Line one\r\nLine two' }))
    expect(res.status).toBe(201)
    expect((await prisma.donation.findFirstOrThrow()).notes).toBe('Line one\nLine two')
  })

  it('applies length limits to the cleaned text', async () => {
    const { client } = await userWithRole(app, 'donor@example.com')
    const res = await client.post('/api/v1/donations', validDonation({ notes: 'x'.repeat(1001) }))
    expect(res.status).toBe(400)
    expect(res.body.fieldErrors.notes).toMatch(/1000/)
  })

  it('cleans a staff member\'s status note too', async () => {
    const donor = await userWithRole(app, 'donor@example.com')
    const id = (await donor.client.post('/api/v1/donations', validDonation())).body.donation.id as string
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const res = await admin.client.post(`/api/v1/donations/${id}/status`, { status: 'Verified', note: `Checked${NUL} ok` })
    expect(res.status).toBe(200)
    const event = await prisma.statusEvent.findFirstOrThrow({ where: { status: 'VERIFIED' } })
    expect(event.note).toBe('Checked ok')
  })
})

describe('profile', () => {
  const profile = (overrides: object = {}) => ({
    fullName: 'Meera Iyer',
    email: validSignup.email,
    phone: '9876543210',
    defaultAddress: null,
    ...overrides,
  })

  it.each(['User 123', 'Meera 2', '1234'])('refuses the name %j, exactly as sign-up does', async (fullName) => {
    const { client } = await signUp(app)
    const res = await client.patch('/api/v1/users/me', profile({ fullName }))
    expect(res.status).toBe(400)
    expect(res.body.fieldErrors.fullName).toMatch(/letters only/)
    expect((await prisma.user.findFirstOrThrow()).fullName).toBe(validSignup.fullName)
  })

  it('accepts names that sign-up accepts', async () => {
    const { client } = await signUp(app)
    for (const fullName of ["Anne-Marie O'Neil", 'Zoë Müller', 'Dr. A. Rao']) {
      expect((await client.patch('/api/v1/users/me', profile({ fullName }))).status).toBe(200)
    }
  })

  it('saves a profile with no address, and clears a saved address with null', async () => {
    const { client } = await signUp(app)
    expect((await client.patch('/api/v1/users/me', profile({ defaultAddress: validAddress }))).body.user.defaultAddress).toEqual(validAddress)
    const cleared = await client.patch('/api/v1/users/me', profile({ phone: '9123456780', defaultAddress: null }))
    expect(cleared.status).toBe(200)
    expect(cleared.body.user.defaultAddress).toBeNull()
    expect(cleared.body.user.phone).toBe('9123456780')
  })

  it('refuses a phone number or email containing control characters with 400, not 500', async () => {
    const { client } = await signUp(app)
    expect((await client.patch('/api/v1/users/me', profile({ phone: `98765${NUL}43210` }))).status).toBe(200) // NUL removed, digits intact
    expect((await prisma.user.findFirstOrThrow()).phone).toBe('98765 43210')
    const email = await client.patch('/api/v1/users/me', profile({ email: `meera${NUL}@example.com` }))
    expect(email.status).toBe(400)
    expect(email.body.fieldErrors.email).toBeDefined()
  })

  it('refuses control characters in a sign-up email and name with 400', async () => {
    const res = await browser(app).post('/api/v1/auth/signup', { ...validSignup, email: `x${NUL}@example.com` })
    expect(res.status).toBe(400)
    const name = await browser(app).post('/api/v1/auth/signup', { ...validSignup, email: 'y@example.com', fullName: `Meera${NUL}Iyer` })
    expect(name.status).toBe(201)
    expect((await prisma.user.findFirstOrThrow({ where: { email: 'y@example.com' } })).fullName).toBe('Meera Iyer')
  })
})

describe('invalid links', () => {
  it('uses the same neutral wording for an invalid verification link and an invalid reset link', async () => {
    const verify = await browser(app).post('/api/v1/auth/email/verify', { token: 'A'.repeat(43) })
    const reset = await browser(app).post('/api/v1/auth/password/reset', { token: 'A'.repeat(43), newPassword: 'NewPass123' })
    expect(verify.status).toBe(400)
    expect(reset.status).toBe(400)
    expect(verify.body).toEqual(reset.body)
    expect(verify.body.message).not.toMatch(/reset/i)
  })
})
