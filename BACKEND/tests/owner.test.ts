import { beforeEach, describe, expect, it } from 'vitest'
import { buildApp, browser, prisma, resetAuthData, userWithRole, validSignup } from './helpers.js'

// Owner-only role management: GET /owner/users and POST /owner/users/:id/role.

const app = buildApp()
const PASSWORD = validSignup.password // userWithRole signs everyone up with this password

beforeEach(resetAuthData)

async function world() {
  const owner = await userWithRole(app, 'owner@example.com', 'OWNER')
  const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
  const donor = await userWithRole(app, 'donor@example.com')
  return { owner, admin, donor }
}
const changeRole = (client: ReturnType<typeof browser>, userId: string, role: unknown, password: unknown = PASSWORD) =>
  client.post(`/api/v1/owner/users/${userId}/role`, { role, password })

describe('who may use the owner endpoints', () => {
  it('refuses signed-out callers (401) on both routes', async () => {
    const { donor } = await world()
    expect((await browser(app).get('/api/v1/owner/users')).status).toBe(401)
    expect((await changeRole(browser(app), donor.user.id, 'admin')).status).toBe(401)
  })

  it('refuses administrators, staff and donors (403) on both routes, even for a valid request', async () => {
    const { admin, donor } = await world()
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    for (const who of [admin, donor, staff]) {
      expect((await who.client.get('/api/v1/owner/users')).status).toBe(403)
      expect((await changeRole(who.client, donor.user.id, 'pickup_staff')).status).toBe(403)
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: donor.user.id } })).role).toBe('DONOR')
  })
})

describe('listing people', () => {
  it('returns only what the roles screen needs: never the password hash, phone, address or sessions', async () => {
    const { owner } = await world()
    const res = await owner.client.get('/api/v1/owner/users')
    expect(res.status).toBe(200)
    expect(res.body.users).toHaveLength(3)
    for (const user of res.body.users) {
      expect(Object.keys(user).sort()).toEqual(['createdAt', 'email', 'fullName', 'id', 'role'])
    }
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|passwordHash|phone/i)
  })

  it('searches by part of a name or email, ignoring case', async () => {
    const { owner } = await world()
    const res = await owner.client.get('/api/v1/owner/users?q=DONOR')
    expect(res.body.users.map((u: { email: string }) => u.email)).toEqual(['donor@example.com'])
  })

  it('rejects an out-of-range limit and unknown parameters', async () => {
    const { owner } = await world()
    expect((await owner.client.get('/api/v1/owner/users?limit=0')).status).toBe(400)
    expect((await owner.client.get('/api/v1/owner/users?limit=101')).status).toBe(400)
    expect((await owner.client.get('/api/v1/owner/users?x=1')).status).toBe(400)
  })
})

describe('changing a role', () => {
  it('changes the role, records who did it, and ends the person\'s sessions', async () => {
    const { owner, donor } = await world()
    expect((await donor.client.get('/api/v1/auth/me')).status).toBe(200)

    const res = await changeRole(owner.client, donor.user.id, 'pickup_staff')
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ id: donor.user.id, role: 'pickup_staff' })
    expect(Object.keys(res.body.user).sort()).toEqual(['createdAt', 'email', 'fullName', 'id', 'role'])

    expect((await prisma.user.findUniqueOrThrow({ where: { id: donor.user.id } })).role).toBe('PICKUP_STAFF')
    const audit = await prisma.roleChange.findMany()
    expect(audit).toHaveLength(1)
    expect(audit[0]).toMatchObject({ userId: donor.user.id, actorId: owner.user.id, fromRole: 'DONOR', toRole: 'PICKUP_STAFF' })
    // The person's open session is gone, so they must sign in again to get the new role's screens.
    expect((await donor.client.get('/api/v1/auth/me')).status).toBe(401)
    expect(await prisma.session.count({ where: { userId: donor.user.id } })).toBe(0)
  })

  it('does not end anybody else\'s sessions', async () => {
    const { owner, admin, donor } = await world()
    await changeRole(owner.client, donor.user.id, 'admin')
    expect((await owner.client.get('/api/v1/auth/me')).status).toBe(200)
    expect((await admin.client.get('/api/v1/auth/me')).status).toBe(200)
  })

  it('requires the owner\'s own password and changes nothing without it', async () => {
    const { owner, donor } = await world()
    const wrong = await changeRole(owner.client, donor.user.id, 'admin', 'Wrong1234')
    expect(wrong.status).toBe(400)
    expect(wrong.body.code).toBe('invalid_credentials')
    const missing = await owner.client.post(`/api/v1/owner/users/${donor.user.id}/role`, { role: 'admin' })
    expect(missing.status).toBe(400)
    expect(missing.body.code).toBe('validation')
    expect((await prisma.user.findUniqueOrThrow({ where: { id: donor.user.id } })).role).toBe('DONOR')
    expect(await prisma.roleChange.count()).toBe(0)
  })

  it('never lets the owner change their own role or the owner account', async () => {
    const { owner } = await world()
    const own = await changeRole(owner.client, owner.user.id, 'donor')
    expect(own.status).toBe(403)
    expect((await prisma.user.findUniqueOrThrow({ where: { id: owner.user.id } })).role).toBe('OWNER')
  })

  it('cannot hand out "owner" or "recipient_org" (not assignable) and rejects unknown roles', async () => {
    const { owner, donor } = await world()
    for (const role of ['owner', 'recipient_org', 'superuser', '', null]) {
      expect((await changeRole(owner.client, donor.user.id, role)).status).toBe(400)
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: donor.user.id } })).role).toBe('DONOR')
  })

  it('answers 409 when the person already has that role', async () => {
    const { owner, admin } = await world()
    const res = await changeRole(owner.client, admin.user.id, 'admin')
    expect(res.status).toBe(409)
    expect(await prisma.roleChange.count()).toBe(0)
  })

  it('answers 404 for an unknown or malformed person id', async () => {
    const { owner } = await world()
    expect((await changeRole(owner.client, '00000000-0000-4000-8000-000000000000', 'admin')).status).toBe(404)
    expect((await changeRole(owner.client, 'not-a-uuid', 'admin')).status).toBe(404)
  })

  it('rejects extra body fields (strict schema)', async () => {
    const { owner, donor } = await world()
    const res = await owner.client.post(`/api/v1/owner/users/${donor.user.id}/role`, { role: 'admin', password: PASSWORD, extra: 1 })
    expect(res.status).toBe(400)
  })

  it('lets a freshly promoted administrator use admin routes after signing in again, and a demoted one lose them', async () => {
    const { owner, donor } = await world()
    await changeRole(owner.client, donor.user.id, 'admin')
    const again = browser(app)
    expect((await again.post('/api/v1/auth/login', { email: 'donor@example.com', password: PASSWORD })).status).toBe(200)
    expect((await again.get('/api/v1/admin/messages')).status).toBe(200)
    await changeRole(owner.client, donor.user.id, 'donor')
    expect((await again.get('/api/v1/admin/messages')).status).toBe(401) // session ended by the change
    const third = browser(app)
    await third.post('/api/v1/auth/login', { email: 'donor@example.com', password: PASSWORD })
    expect((await third.get('/api/v1/admin/messages')).status).toBe(403)
  })
})
