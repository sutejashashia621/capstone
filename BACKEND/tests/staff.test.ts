import { beforeEach, describe, expect, it } from 'vitest'
import { browser, buildApp, prisma, resetAuthData, userWithRole, validDonation } from './helpers.js'

const app = buildApp()
const STATUSES = ['Submitted', 'Verified', 'Pickup Assigned', 'Picked Up', 'Delivered'] as const

beforeEach(resetAuthData)

/** Three donors, each with one donation, and the operations roles. */
async function world() {
  const a = await userWithRole(app, 'alice@example.com')
  const b = await userWithRole(app, 'bob@example.com')
  const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
  const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
  const org = await userWithRole(app, 'org@example.com', 'RECIPIENT_ORG')
  const first = (await a.client.post('/api/v1/donations', validDonation())).body.donation.id as string
  const second = (await b.client.post('/api/v1/donations', validDonation())).body.donation.id as string
  const third = (await a.client.post('/api/v1/donations', validDonation())).body.donation.id as string
  return { a, b, admin, staff, org, ids: [first, second, third] }
}

const move = (client: { post: (u: string, b?: object) => Promise<any> }, id: string, status: string, extra: object = {}) =>
  client.post(`/api/v1/donations/${id}/status`, { status, ...(status === 'Delivered' ? { recipientOrganisation: 'Asha Foundation' } : {}), ...extra })

describe('GET /staff/donations: who may call it', () => {
  it('requires a session', async () => {
    const res = await browser(app).get('/api/v1/staff/donations')
    expect(res.status).toBe(401)
    expect(res.body.code).toBe('unauthenticated')
  })

  it('refuses donors and recipient organisations, however the request is built', async () => {
    const { a, org } = await world()
    for (const who of [a, org]) {
      for (const url of ['/api/v1/staff/donations', '/api/v1/staff/donations?status=Submitted', '/api/v1/staff/donations?limit=1', '/api/v1/staff/donations?status=Bogus']) {
        const res = await who.client.get(url)
        expect(res.status).toBe(403)
        expect(res.body.code).toBe('forbidden')
      }
    }
  })

  it('answers pickup staff and admins', async () => {
    const { admin, staff } = await world()
    for (const who of [admin, staff]) expect((await who.client.get('/api/v1/staff/donations')).status).toBe(200)
  })

  it('applies the role on every request, so a demoted user loses access immediately', async () => {
    const { staff } = await world()
    expect((await staff.client.get('/api/v1/staff/donations')).status).toBe(200)
    await prisma.user.update({ where: { email: 'staff@example.com' }, data: { role: 'DONOR' } })
    expect((await staff.client.get('/api/v1/staff/donations')).status).toBe(403)
  })

  it('does not accept writes', async () => {
    const { admin } = await world()
    expect((await admin.client.post('/api/v1/staff/donations', {})).status).toBe(404)
  })
})

describe('GET /staff/donations: content and ordering', () => {
  it('lists donations from every donor, oldest first', async () => {
    const { admin, ids } = await world()
    const res = await admin.client.get('/api/v1/staff/donations')
    expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual(ids)
    expect(res.body.total).toBe(3)
  })

  it('has a deterministic order even when donations share a timestamp', async () => {
    const { admin, ids } = await world()
    await prisma.donation.updateMany({ data: { createdAt: new Date('2026-01-01T00:00:00Z') } })
    for (let i = 0; i < 3; i++) {
      const res = await admin.client.get('/api/v1/staff/donations')
      expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual(ids)
    }
  })

  it('keeps that order even after rows are rewritten (their physical position changes)', async () => {
    const { admin, ids } = await world()
    await prisma.donation.updateMany({ data: { createdAt: new Date('2026-01-01T00:00:00Z') } })
    // Rewriting a row moves its storage position; without an explicit tiebreak the order would follow it.
    await prisma.donation.update({ where: { publicNumber: 1001 }, data: { notes: 'touched' } })
    await prisma.donation.update({ where: { publicNumber: 1002 }, data: { notes: 'touched' } })
    const res = await admin.client.get('/api/v1/staff/donations')
    expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual(ids)
  })

  it('returns what the operations screen needs: id, status, dates, items, pickup and donor contact', async () => {
    const { admin } = await world()
    const [first] = (await admin.client.get('/api/v1/staff/donations')).body.donations
    expect(first).toMatchObject({
      id: 'DON-1001',
      status: 'Submitted',
      items: [{ type: 'Shirt', quantity: 3 }],
      pickup: { address: { city: 'Bengaluru' }, timeSlot: expect.any(String), preferredDate: expect.any(String) },
      donor: { fullName: 'User alice', phone: '+91 98765 43210' },
    })
    expect(Date.parse(first.createdAt)).not.toBeNaN()
  })

  it('exposes only the donor’s name and phone, never their email, id-less secrets or hash', async () => {
    const { admin } = await world()
    const res = await admin.client.get('/api/v1/staff/donations')
    for (const donation of res.body.donations) expect(Object.keys(donation.donor).sort()).toEqual(['fullName', 'phone'])
    const text = JSON.stringify(res.body)
    expect(text).not.toMatch(/alice@example|bob@example|passwordHash|argon2|tokenHash/)
  })

  it('reports per-status counts across all donations, whatever the filter', async () => {
    const { admin, ids } = await world()
    await move(admin.client, ids[0]!, 'Verified')
    const all = (await admin.client.get('/api/v1/staff/donations')).body
    expect(all.counts).toEqual({ Submitted: 2, Verified: 1, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 })
    const filtered = (await admin.client.get('/api/v1/staff/donations?status=Submitted')).body
    expect(filtered.counts).toEqual(all.counts)
    expect(filtered.total).toBe(2)
  })

  it('returns an empty queue cleanly', async () => {
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    expect((await admin.client.get('/api/v1/staff/donations')).body).toEqual({
      donations: [],
      total: 0,
      counts: { Submitted: 0, Verified: 0, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 },
    })
  })
})

describe('GET /staff/donations: filtering and limits', () => {
  it.each(STATUSES)('filters by %s', async (status) => {
    const { admin, ids } = await world()
    await move(admin.client, ids[0]!, 'Verified')
    const res = await admin.client.get(`/api/v1/staff/donations?status=${encodeURIComponent(status)}`)
    expect(res.status).toBe(200)
    const expected = status === 'Submitted' ? [ids[1], ids[2]] : status === 'Verified' ? [ids[0]] : []
    expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual(expected)
    expect(res.body.donations.every((d: { status: string }) => d.status === status)).toBe(true)
  })

  it.each([['bogus'], ['VERIFIED'], ['verified'], ['PICKUP_ASSIGNED'], [''], ['Submitted&status=Verified']])('rejects the status filter %j', async (status) => {
    const { admin } = await world()
    const res = await admin.client.get(`/api/v1/staff/donations?status=${status}`)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
  })

  it('applies the limit, keeping the oldest first, and reports the full total', async () => {
    const { admin, ids } = await world()
    const res = await admin.client.get('/api/v1/staff/donations?limit=2')
    expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual([ids[0], ids[1]])
    expect(res.body.total).toBe(3)
  })

  it('defaults to 50 results and caps the limit at 100', async () => {
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const donor = await userWithRole(app, 'donor@example.com')
    const user = await prisma.user.findUniqueOrThrow({ where: { email: 'donor@example.com' } })
    const base = {
      userId: user.id, pickupHouse: '12 Lotus', pickupArea: 'Indiranagar', pickupCity: 'Bengaluru', pickupState: 'Karnataka',
      pickupPincode: '560038', preferredDate: new Date('2099-01-01T00:00:00Z'), timeSlot: 'MORNING' as const,
    }
    await prisma.donation.createMany({ data: Array.from({ length: 120 }, () => base) })
    expect((await admin.client.get('/api/v1/staff/donations')).body.donations).toHaveLength(50)
    expect((await admin.client.get('/api/v1/staff/donations?limit=100')).body.donations).toHaveLength(100)
    expect((await admin.client.get('/api/v1/staff/donations?limit=100')).body.total).toBe(120)
    void donor
  })

  it.each([['0'], ['101'], ['-1'], ['1.5'], ['abc'], ['']])('rejects the limit %j', async (limit) => {
    const { admin } = await world()
    expect((await admin.client.get(`/api/v1/staff/donations?limit=${limit}`)).status).toBe(400)
  })

  it('rejects unknown query parameters', async () => {
    const { admin } = await world()
    expect((await admin.client.get('/api/v1/staff/donations?donor=alice')).status).toBe(400)
    expect((await admin.client.get('/api/v1/staff/donations?userId=x')).status).toBe(400)
  })
})

describe('donor contact details stay restricted', () => {
  it('never appear in a donor’s own responses (list, detail or creation)', async () => {
    const { a } = await world()
    const created = await a.client.post('/api/v1/donations', validDonation())
    const detail = await a.client.get(`/api/v1/donations/${created.body.donation.id}`)
    const list = await a.client.get('/api/v1/donations')
    for (const body of [created.body.donation, detail.body.donation, ...list.body.donations]) {
      expect(body).not.toHaveProperty('donor')
      expect(body).not.toHaveProperty('nextAction')
    }
  })

  it('never reach another donor, who cannot even open the donation', async () => {
    const { b, ids } = await world()
    const res = await b.client.get(`/api/v1/donations/${ids[0]}`)
    expect(res.status).toBe(404)
    expect(JSON.stringify(res.body)).not.toMatch(/alice|98765/)
  })

  it('are not available to recipient organisations', async () => {
    const { org, ids } = await world()
    const res = await org.client.get(`/api/v1/donations/${ids[0]}`)
    expect(res.status).toBe(404)
    expect(JSON.stringify(res.body)).not.toMatch(/alice|98765/)
  })

  it('are shown to staff and admins on the donation they open', async () => {
    const { admin, staff, ids } = await world()
    for (const who of [admin, staff]) {
      const res = await who.client.get(`/api/v1/donations/${ids[0]}`)
      expect(res.body.donation.donor).toEqual({ fullName: 'User alice', phone: '+91 98765 43210' })
    }
  })

  it('stay current: a donor’s later phone change is what staff see', async () => {
    const { a, admin, ids } = await world()
    await a.client.patch('/api/v1/users/me', { fullName: 'Alice Renamed', email: 'alice@example.com', phone: '9000000000', defaultAddress: null })
    const res = await admin.client.get(`/api/v1/donations/${ids[0]}`)
    expect(res.body.donation.donor).toEqual({ fullName: 'Alice Renamed', phone: '9000000000' })
  })
})

describe('nextAction: the server says what the caller may do', () => {
  const expected: Record<string, { admin: unknown; staff: unknown }> = {
    Submitted: { admin: { status: 'Verified', permitted: true }, staff: { status: 'Verified', permitted: false } },
    Verified: { admin: { status: 'Pickup Assigned', permitted: true }, staff: { status: 'Pickup Assigned', permitted: false } },
    'Pickup Assigned': { admin: { status: 'Picked Up', permitted: true }, staff: { status: 'Picked Up', permitted: true } },
    'Picked Up': { admin: { status: 'Delivered', permitted: true }, staff: { status: 'Delivered', permitted: true } },
    Delivered: { admin: null, staff: null },
  }

  it('matches the role split at every stage, for admins and pickup staff', async () => {
    const { admin, staff, ids } = await world()
    const id = ids[0]!
    for (const [index, status] of STATUSES.entries()) {
      for (const [role, who] of [['admin', admin], ['staff', staff]] as const) {
        const res = await who.client.get(`/api/v1/donations/${id}`)
        expect(res.body.donation.status).toBe(status)
        expect(res.body.donation.nextAction).toEqual(expected[status]![role])
      }
      const next = STATUSES[index + 1]
      if (next) expect((await move(admin.client, id, next)).status).toBe(200)
    }
  })

  it('agrees with what the server then actually allows', async () => {
    const { staff, ids } = await world()
    const detail = await staff.client.get(`/api/v1/donations/${ids[0]}`)
    expect(detail.body.donation.nextAction).toEqual({ status: 'Verified', permitted: false })
    expect((await move(staff.client, ids[0]!, 'Verified')).status).toBe(403)
  })

  it('is included in the staff list, per donation', async () => {
    const { admin, staff } = await world()
    const forAdmin = (await admin.client.get('/api/v1/staff/donations')).body.donations
    const forStaff = (await staff.client.get('/api/v1/staff/donations')).body.donations
    expect(forAdmin.every((d: { nextAction: { permitted: boolean } }) => d.nextAction.permitted)).toBe(true)
    expect(forStaff.every((d: { nextAction: { permitted: boolean } }) => !d.nextAction.permitted)).toBe(true)
  })

  it('is returned from a status change too, for the next step', async () => {
    const { admin, ids } = await world()
    const res = await move(admin.client, ids[0]!, 'Verified')
    expect(res.body.donation.nextAction).toEqual({ status: 'Pickup Assigned', permitted: true })
    expect(res.body.donation.donor.fullName).toBe('User alice')
  })
})

describe('the full lifecycle through the API, with the role split', () => {
  it('admin verifies and assigns, pickup staff collect and deliver, the donor sees the result', async () => {
    const { a, admin, staff, ids } = await world()
    const id = ids[0]!
    expect((await move(staff.client, id, 'Verified')).status).toBe(403)
    expect((await move(admin.client, id, 'Verified')).status).toBe(200)
    expect((await move(staff.client, id, 'Pickup Assigned')).status).toBe(403)
    expect((await move(admin.client, id, 'Pickup Assigned')).status).toBe(200)
    expect((await move(staff.client, id, 'Picked Up')).status).toBe(200)
    const delivered = await move(staff.client, id, 'Delivered', { recipientOrganisation: '  Asha   Foundation ' })
    expect(delivered.status).toBe(200)

    const mine = await a.client.get(`/api/v1/donations/${id}`)
    expect(mine.body.donation.status).toBe('Delivered')
    expect(mine.body.donation.timeline.map((e: { status: string }) => e.status)).toEqual([...STATUSES])
    expect(mine.body.donation.timeline.at(-1).note).toBe('Delivered to Asha Foundation')
    expect(mine.body.donation).not.toHaveProperty('donor')

    const actors = await prisma.statusEvent.findMany({ where: { donation: { publicNumber: 1001 } }, orderBy: { at: 'asc' }, select: { status: true, actor: { select: { role: true } } } })
    expect(actors.map((e) => [e.status, e.actor?.role])).toEqual([
      ['SUBMITTED', 'DONOR'], ['VERIFIED', 'ADMIN'], ['PICKUP_ASSIGNED', 'ADMIN'], ['PICKED_UP', 'PICKUP_STAFF'], ['DELIVERED', 'PICKUP_STAFF'],
    ])
  })
})
