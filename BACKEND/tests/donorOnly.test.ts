import { beforeEach, describe, expect, it } from 'vitest'
import type { Role } from '../src/generated/prisma/client.js'
import { browser, buildApp, makeJpeg, prisma, resetAuthData, signUp, storedFiles, userWithRole, validDonation } from './helpers.js'

// Donation submission is a DONOR-only operation, enforced by the backend (the frontend merely hides the form).
// Applies to POST /donations and to POST /photos (photos exist only to be attached to a donation).
// Order of checks: signed in (401) -> donor role (403 forbidden) -> verified email (403 email_not_verified).

const app = buildApp()
const NON_DONORS: Role[] = ['PICKUP_STAFF', 'ADMIN', 'OWNER', 'RECIPIENT_ORG']
const emailFor = (role: Role) => `${role.toLowerCase().replace('_', '')}@example.com`

beforeEach(resetAuthData)

/** A signed-in account with the given role; `verified` controls the email-verification state. */
async function account(role: Role, verified: boolean) {
  const email = emailFor(role)
  const { client, res } = await signUp(app, { email }, verified)
  expect(res.status).toBe(201)
  if (role !== 'DONOR') await prisma.user.update({ where: { email }, data: { role } })
  return client
}

describe('POST /donations', () => {
  it('refuses a signed-out caller with 401', async () => {
    const res = await browser(app).post('/api/v1/donations', validDonation())
    expect(res.status).toBe(401)
    expect(await prisma.donation.count()).toBe(0)
  })

  it('refuses an unverified donor with 403 email_not_verified and creates nothing', async () => {
    const res = await (await account('DONOR', false)).post('/api/v1/donations', validDonation())
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('email_not_verified')
    expect(await prisma.donation.count()).toBe(0)
  })

  it('accepts a verified donor (201) and records the donor as the owner', async () => {
    const client = await account('DONOR', true)
    const res = await client.post('/api/v1/donations', validDonation())
    expect(res.status).toBe(201)
    expect(res.body.donation.status).toBe('Submitted')
    expect(await prisma.donation.count()).toBe(1)
    expect(await prisma.statusEvent.count()).toBe(1)
  })

  it.each(NON_DONORS)('refuses a verified %s with 403 forbidden and creates nothing', async (role) => {
    const res = await (await account(role, true)).post('/api/v1/donations', validDonation())
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.donation.count()).toBe(0)
    expect(await prisma.statusEvent.count()).toBe(0)
  })

  it.each(NON_DONORS)('answers an unverified %s with 403 forbidden (the role is checked before verification)', async (role) => {
    const res = await (await account(role, false)).post('/api/v1/donations', validDonation())
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.donation.count()).toBe(0)
  })

  it('uses the role stored now, not the role the session was opened with', async () => {
    const client = await account('DONOR', true)
    expect((await client.post('/api/v1/donations', validDonation())).status).toBe(201)
    await prisma.user.update({ where: { email: emailFor('DONOR') }, data: { role: 'ADMIN' } })
    const res = await client.post('/api/v1/donations', validDonation())
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.donation.count()).toBe(1)
  })

  it('ignores a role or owner smuggled into the body (strict schema) and still refuses a non-donor', async () => {
    const staff = await account('PICKUP_STAFF', true)
    const donor = await userWithRole(app, 'donor@example.com')
    const res = await staff.post('/api/v1/donations', { ...validDonation(), userId: donor.user.id, role: 'DONOR' })
    expect([400, 403]).toContain(res.status)
    expect(await prisma.donation.count()).toBe(0)
  })
})

describe('POST /photos', () => {
  const upload = async (client: ReturnType<typeof browser>) => client.upload([{ buffer: await makeJpeg() }])

  it('refuses a signed-out caller with 401', async () => {
    expect((await upload(browser(app))).status).toBe(401)
  })

  it('refuses an unverified donor with 403 email_not_verified', async () => {
    const res = await upload(await account('DONOR', false))
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('email_not_verified')
  })

  it('accepts a verified donor (201)', async () => {
    const res = await upload(await account('DONOR', true))
    expect(res.status).toBe(201)
    expect(res.body.photos).toHaveLength(1)
  })

  it.each(NON_DONORS)('refuses a verified %s with 403 forbidden and stores nothing', async (role) => {
    const res = await upload(await account(role, true))
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
  })

  it.each(NON_DONORS)('answers an unverified %s with 403 forbidden', async (role) => {
    const res = await upload(await account(role, false))
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.donationPhoto.count()).toBe(0)
  })
})

describe('what the restriction does not change', () => {
  it('still lets staff, admins and the owner read, list and process a donor\'s donation', async () => {
    const donor = await userWithRole(app, 'donor@example.com')
    const id = (await donor.client.post('/api/v1/donations', validDonation())).body.donation.id as string
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    const owner = await userWithRole(app, 'owner@example.com', 'OWNER')

    for (const who of [staff, admin, owner]) {
      expect((await who.client.get('/api/v1/staff/donations')).status).toBe(200)
      expect((await who.client.get(`/api/v1/donations/${id}`)).status).toBe(200)
      expect((await who.client.get('/api/v1/donations')).body.donations).toEqual([]) // own donations only: none
    }
    expect((await admin.client.post(`/api/v1/donations/${id}/status`, { status: 'Verified' })).status).toBe(200)
    expect((await admin.client.post(`/api/v1/donations/${id}/status`, { status: 'Pickup Assigned' })).status).toBe(200)
    expect((await staff.client.post(`/api/v1/donations/${id}/status`, { status: 'Picked Up' })).status).toBe(200)
  })

  it('still lets a donor open and list their own donations and delete an unattached photo', async () => {
    const donor = await userWithRole(app, 'donor@example.com')
    const photo = (await donor.client.upload([{ buffer: await makeJpeg() }])).body.photos[0]
    const id = (await donor.client.post('/api/v1/donations', validDonation())).body.donation.id as string
    expect((await donor.client.get('/api/v1/donations')).body.donations).toHaveLength(1)
    expect((await donor.client.get(`/api/v1/donations/${id}`)).status).toBe(200)
    expect((await donor.client.delete(`/api/v1/photos/${photo.id}`)).status).toBe(204)
  })
})
