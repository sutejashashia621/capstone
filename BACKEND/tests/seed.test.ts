import { beforeEach, describe, expect, it } from 'vitest'
import { DEMO_ADMIN, DEMO_EMAIL, DEMO_PASSWORD, DEMO_STAFF, assertSeedAllowed, seedDevelopment } from '../scripts/seed.js'
import { browser, buildApp, prisma, resetAuthData, userWithRole, validDonation } from './helpers.js'

const app = buildApp()

beforeEach(resetAuthData)

const counts = async () => ({
  users: await prisma.user.count(),
  donations: await prisma.donation.count(),
  items: await prisma.donationItem.count(),
  events: await prisma.statusEvent.count(),
})

describe('development seed', () => {
  it('creates the demo account and the four sample donations', async () => {
    const report = await seedDevelopment(prisma)
    expect(report).toEqual({ userCreated: true, privilegedAccountsCreated: 2, privilegedAccountsSkipped: 0, donationsCreated: 4, donationsSkipped: 0 })
    expect(await counts()).toEqual({ users: 3, donations: 4, items: 6, events: 13 })

    const donations = await prisma.donation.findMany({ orderBy: { publicNumber: 'asc' } })
    expect(donations.map((d) => [d.publicNumber, d.status])).toEqual([
      [1001, 'DELIVERED'],
      [1002, 'PICKED_UP'],
      [1003, 'PICKUP_ASSIGNED'],
      [1004, 'SUBMITTED'],
    ])
  })

  it('is idempotent: running it again changes nothing', async () => {
    await seedDevelopment(prisma)
    const before = await counts()
    const second = await seedDevelopment(prisma)
    expect(second).toEqual({ userCreated: false, privilegedAccountsCreated: 0, privilegedAccountsSkipped: 0, donationsCreated: 0, donationsSkipped: 4 })
    expect(await counts()).toEqual(before)
    await seedDevelopment(prisma)
    expect(await counts()).toEqual(before)
  })

  it('completes a partially seeded database without duplicating anything', async () => {
    await seedDevelopment(prisma)
    await prisma.donation.deleteMany({ where: { publicNumber: { in: [1003, 1004] } } })
    const report = await seedDevelopment(prisma)
    expect(report).toMatchObject({ userCreated: false, donationsCreated: 2, donationsSkipped: 2 })
    expect((await counts()).donations).toBe(4)
  })

  it('lets the demo account sign in and see its history through the API', async () => {
    await seedDevelopment(prisma)
    const client = browser(app)
    const login = await client.post('/api/v1/auth/login', { email: DEMO_EMAIL, password: DEMO_PASSWORD, remember: true })
    expect(login.status).toBe(200)
    expect(login.body.user.defaultAddress).toMatchObject({ city: 'Bengaluru', pincode: '560038' })

    const list = await client.get('/api/v1/donations')
    expect(list.body.donations.map((d: { id: string }) => d.id)).toEqual(['DON-1004', 'DON-1003', 'DON-1002', 'DON-1001'])
    const first = await client.get('/api/v1/donations/DON-1001')
    expect(first.body.donation.items.map((i: { type: string }) => i.type)).toEqual(['Shirt', 'Trousers'])
    expect(first.body.donation.timeline.map((e: { status: string }) => e.status)).toEqual([
      'Submitted', 'Verified', 'Pickup Assigned', 'Picked Up', 'Delivered',
    ])
    expect(first.body.donation.notes).toBe('Two shirts need a button replaced before distribution.')
  })

  it('stores the demo password as an Argon2id hash', async () => {
    await seedDevelopment(prisma)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL } })
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    expect(user.passwordHash).not.toContain(DEMO_PASSWORD)
  })

  it('never overwrites an existing demo user’s changes', async () => {
    await seedDevelopment(prisma)
    await prisma.user.update({ where: { email: DEMO_EMAIL }, data: { fullName: 'Changed Name', passwordHash: 'x-kept' } })
    await seedDevelopment(prisma)
    const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL } })
    expect(user.fullName).toBe('Changed Name')
    expect(user.passwordHash).toBe('x-kept')
  })

  it('continues public numbering after the seeded donations', async () => {
    await seedDevelopment(prisma)
    const { client } = await userWithRole(app, 'new@example.com')
    const created = await client.post('/api/v1/donations', validDonation())
    expect(created.body.donation.id).toBe('DON-1005')
  })

  it('does not move numbering backwards when real donations already exist', async () => {
    const { client } = await userWithRole(app, 'early@example.com')
    for (let i = 0; i < 3; i++) await client.post('/api/v1/donations', validDonation())
    // 1001-1003 are taken by a real user, so the seed must refuse instead of overwriting.
    await expect(seedDevelopment(prisma)).rejects.toThrow(/already belongs to another user/)
    expect((await prisma.user.findMany({ where: { email: DEMO_EMAIL } })).length).toBe(0)
    expect(await prisma.donation.count()).toBe(3)
  })

  it('refuses to run in production and writes nothing', async () => {
    await expect(seedDevelopment(prisma, { nodeEnv: 'production' })).rejects.toThrow(/production/)
    expect(await counts()).toEqual({ users: 0, donations: 0, items: 0, events: 0 })
    expect(() => assertSeedAllowed('production')).toThrow()
    expect(() => assertSeedAllowed('development')).not.toThrow()
    expect(() => assertSeedAllowed('test')).not.toThrow()
  })

  it('rolls back completely if anything fails midway', async () => {
    const { client } = await userWithRole(app, 'blocker@example.com')
    // Occupy only DON-1003 so the seed fails after creating earlier rows.
    await prisma.$executeRaw`SELECT setval('"Donation_publicNumber_seq"', 1002, true)`
    await client.post('/api/v1/donations', validDonation())
    await expect(seedDevelopment(prisma)).rejects.toThrow(/already belongs to another user/)
    expect(await prisma.user.count({ where: { email: DEMO_EMAIL } })).toBe(0)
    expect(await prisma.donation.count()).toBe(1)
  })
})

describe('development operations accounts', () => {
  it('creates one admin and one pickup staff member, with Argon2id passwords', async () => {
    await seedDevelopment(prisma)
    const accounts = await prisma.user.findMany({ where: { email: { in: [DEMO_ADMIN.email, DEMO_STAFF.email] } }, orderBy: { email: 'asc' } })
    expect(accounts.map((a) => [a.email, a.role])).toEqual([[DEMO_ADMIN.email, 'ADMIN'], [DEMO_STAFF.email, 'PICKUP_STAFF']])
    for (const account of accounts) {
      expect(account.passwordHash).toMatch(/^\$argon2id\$/)
      expect(account.passwordHash).not.toContain(DEMO_ADMIN.password)
      expect(account.passwordHash).not.toContain(DEMO_STAFF.password)
    }
  })

  it('lets them sign in and use the operations endpoint, while the donor cannot', async () => {
    await seedDevelopment(prisma)
    const admin = browser(app)
    const staff = browser(app)
    const donor = browser(app)
    expect((await admin.post('/api/v1/auth/login', { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password })).body.user.role).toBe('admin')
    expect((await staff.post('/api/v1/auth/login', { email: DEMO_STAFF.email, password: DEMO_STAFF.password })).body.user.role).toBe('pickup_staff')
    await donor.post('/api/v1/auth/login', { email: DEMO_EMAIL, password: DEMO_PASSWORD })
    const queue = await admin.get('/api/v1/staff/donations')
    expect(queue.body.donations.map((d: { id: string }) => d.id)).toEqual(['DON-1001', 'DON-1002', 'DON-1003', 'DON-1004'])
    expect(queue.body.donations[0].donor).toMatchObject({ fullName: 'Meera Iyer' })
    expect((await staff.get('/api/v1/staff/donations')).status).toBe(200)
    expect((await donor.get('/api/v1/staff/donations')).status).toBe(403)
  })

  it('is idempotent: no duplicates, and an existing staff account is never changed', async () => {
    await seedDevelopment(prisma)
    await prisma.user.update({ where: { email: DEMO_ADMIN.email }, data: { fullName: 'Renamed Admin', passwordHash: 'x-kept' } })
    const again = await seedDevelopment(prisma)
    expect(again).toMatchObject({ privilegedAccountsCreated: 0, privilegedAccountsSkipped: 0 })
    expect(await prisma.user.count({ where: { role: { in: ['ADMIN', 'PICKUP_STAFF'] } } })).toBe(2)
    const admin = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_ADMIN.email } })
    expect([admin.fullName, admin.passwordHash]).toEqual(['Renamed Admin', 'x-kept'])
  })

  it('never promotes or alters an ordinary account that already uses a demo staff e-mail', async () => {
    await userWithRole(app, DEMO_ADMIN.email) // a donor who happened to register that address
    const before = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_ADMIN.email } })
    const report = await seedDevelopment(prisma)
    expect(report.privilegedAccountsSkipped).toBe(1)
    const taken = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_ADMIN.email } })
    expect(taken.role).toBe('DONOR')
    expect(taken.passwordHash).toBe(before.passwordHash)
    expect((await browser(app).post('/api/v1/auth/login', { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password })).status).toBe(401)
  })

  it('are never created in production', async () => {
    await expect(seedDevelopment(prisma, { nodeEnv: 'production' })).rejects.toThrow(/production/)
    expect(await prisma.user.count({ where: { role: { in: ['ADMIN', 'PICKUP_STAFF'] } } })).toBe(0)
  })

  it('cannot be reached through signup, which always creates donors', async () => {
    const res = await browser(app).post('/api/v1/auth/signup', { fullName: 'Sneaky One', email: DEMO_STAFF.email, phone: '9876543210', password: 'Sup3rSecret' })
    expect(res.status).toBe(201)
    expect(res.body.user.role).toBe('donor')
  })
})
