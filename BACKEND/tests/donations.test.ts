import { beforeEach, describe, expect, it } from 'vitest'
import { browser, buildApp, dateInDays, prisma, relaxedLimits, resetAuthData, userWithRole, validAddress, validDonation, validItem } from './helpers.js'

const app = buildApp()
const SLOT = 'Morning (8:00 – 11:00)'

beforeEach(resetAuthData)

describe('creating a donation', () => {
  it('creates a Submitted donation in the frontend’s shape, starting at DON-1001', async () => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    const res = await client.post('/api/v1/donations', validDonation())
    expect(res.status).toBe(201)
    const donation = res.body.donation
    expect(donation).toMatchObject({
      id: 'DON-1001',
      userId: user.id,
      status: 'Submitted',
      images: [],
      notes: 'Please keep in a bag.',
      items: [
        { type: 'Shirt', gender: 'Male', ageGroup: 'Adult', size: 'L', condition: 'Good', quantity: 3, description: 'Cotton shirts, washed and folded.' },
      ],
      pickup: { address: validAddress, instructions: 'Ring twice.', preferredDate: dateInDays(2), timeSlot: SLOT },
    })
    expect(donation.timeline).toHaveLength(1)
    expect(donation.timeline[0]).toMatchObject({ status: 'Submitted', note: 'Donation recorded from the donor dashboard.' })
    expect(Date.parse(donation.createdAt)).not.toBeNaN()
  })

  it('stores owner, status and internal id separately from the public id', async () => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    await client.post('/api/v1/donations', validDonation())
    const row = await prisma.donation.findFirstOrThrow()
    expect(row.userId).toBe(user.id)
    expect(row.status).toBe('SUBMITTED')
    expect(row.publicNumber).toBe(1001)
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(row.id).not.toContain('1001')
  })

  it('keeps multiple item groups in the order given and omits empty notes', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.post(
      '/api/v1/donations',
      validDonation({
        notes: '',
        items: [
          { ...validItem, type: 'Saree', quantity: 4 },
          { ...validItem, type: 'Kurta', quantity: 2 },
          { ...validItem, type: 'T-shirt', quantity: 1 },
        ],
      }),
    )
    expect(res.status).toBe(201)
    expect(res.body.donation.items.map((i: { type: string }) => i.type)).toEqual(['Saree', 'Kurta', 'T-shirt'])
    expect(res.body.donation).not.toHaveProperty('notes')
    const fetched = await client.get('/api/v1/donations/DON-1001')
    expect(fetched.body.donation.items.map((i: { type: string }) => i.type)).toEqual(['Saree', 'Kurta', 'T-shirt'])
  })

  it('accepts every clothing type, condition and time slot the UI offers', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const types = ['Shirt', 'T-shirt', 'Trousers', 'Jeans', 'Jacket', 'Sweater', 'Dress', 'Saree', 'Kurta', 'Other']
    const res = await client.post(
      '/api/v1/donations',
      validDonation({ items: types.map((type) => ({ ...validItem, type })) }),
    )
    expect(res.status).toBe(201)
    for (const condition of ['Like New', 'Good', 'Usable', 'Needs Minor Repair']) {
      expect((await client.post('/api/v1/donations', validDonation({ items: [{ ...validItem, condition }] }))).status).toBe(201)
    }
    for (const timeSlot of [
      'Morning (8:00 – 11:00)',
      'Afternoon (11:00 – 14:00)',
      'Evening (16:00 – 19:00)',
      'Night (19:00 – 21:00)',
    ]) {
      const body = validDonation()
      body.pickup.timeSlot = timeSlot
      expect((await client.post('/api/v1/donations', body)).status).toBe(201)
    }
  })

  it('requires authentication', async () => {
    const res = await browser(app).post('/api/v1/donations', validDonation())
    expect(res.status).toBe(401)
    expect(await prisma.donation.count()).toBe(0)
  })
})

describe('validation', () => {
  async function submit(body: unknown) {
    const { client } = await userWithRole(app, 'v@example.com')
    return client.post('/api/v1/donations', body as object)
  }
  const withItem = (patch: object) => validDonation({ items: [{ ...validItem, ...patch }] })
  const withPickup = (patch: object) => {
    const body = validDonation()
    Object.assign(body.pickup, patch)
    return body
  }

  it.each([
    ['unknown clothing type', withItem({ type: 'Hat' }), 'items.0.type'],
    ['database enum key instead of label', withItem({ type: 'T_SHIRT' }), 'items.0.type'],
    ['bad gender', withItem({ gender: 'Other' }), 'items.0.gender'],
    ['bad age group', withItem({ ageGroup: 'Elder' }), 'items.0.ageGroup'],
    ['bad size', withItem({ size: 'XXXL' }), 'items.0.size'],
    ['bad condition', withItem({ condition: 'Mint' }), 'items.0.condition'],
    ['zero quantity', withItem({ quantity: 0 }), 'items.0.quantity'],
    ['negative quantity', withItem({ quantity: -2 }), 'items.0.quantity'],
    ['fractional quantity', withItem({ quantity: 1.5 }), 'items.0.quantity'],
    ['quantity above 500', withItem({ quantity: 501 }), 'items.0.quantity'],
    ['quantity as text', withItem({ quantity: '3' }), 'items.0.quantity'],
    ['description over 600 characters', withItem({ description: 'x'.repeat(601) }), 'items.0.description'],
    ['no items', validDonation({ items: [] }), 'items'],
    ['too many items', validDonation({ items: Array.from({ length: 11 }, () => validItem) }), 'items'],
    ['invalid time slot', withPickup({ timeSlot: 'Midnight' }), 'pickup.timeSlot'],
    ['time slot with a plain hyphen', withPickup({ timeSlot: 'Morning (8:00 - 11:00)' }), 'pickup.timeSlot'],
    ['bad pincode', withPickup({ address: { ...validAddress, pincode: '12' } }), 'pickup.address.pincode'],
    ['unknown state', withPickup({ address: { ...validAddress, state: 'Atlantis' } }), 'pickup.address.state'],
    ['short house', withPickup({ address: { ...validAddress, house: 'x' } }), 'pickup.address.house'],
    ['instructions too long', withPickup({ instructions: 'x'.repeat(1001) }), 'pickup.instructions'],
    ['notes too long', validDonation({ notes: 'x'.repeat(1001) }), 'notes'],
    ['date in the past', withPickup({ preferredDate: dateInDays(-1) }), 'pickup.preferredDate'],
    ['impossible date', withPickup({ preferredDate: '2099-02-30' }), 'pickup.preferredDate'],
    ['wrong date format', withPickup({ preferredDate: '12/10/2099' }), 'pickup.preferredDate'],
    ['missing date', withPickup({ preferredDate: undefined }), 'pickup.preferredDate'],
  ])('rejects %s', async (_name, body, field) => {
    const res = await submit(body)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(Object.keys(res.body.fieldErrors)).toContain(field)
    expect(await prisma.donation.count()).toBe(0)
  })

  it.each([
    ['status', { status: 'Delivered' }],
    ['id', { id: 'DON-9999' }],
    ['publicNumber', { publicNumber: 5 }],
    ['userId', { userId: 'someone-else' }],
    ['images', { images: ['data:image/png;base64,AAAA'] }],
    ['timeline', { timeline: [] }],
  ])('refuses a client-supplied %s', async (_name, extra) => {
    const res = await submit({ ...validDonation(), ...extra })
    expect(res.status).toBe(400)
    expect(await prisma.donation.count()).toBe(0)
  })

  it('refuses unknown keys inside items and pickup', async () => {
    const { client } = await userWithRole(app, 'unknown-keys@example.com')
    expect((await client.post('/api/v1/donations', withItem({ id: 'x' }))).status).toBe(400)
    expect((await client.post('/api/v1/donations', withPickup({ status: 'Verified' }))).status).toBe(400)
    expect(await prisma.donation.count()).toBe(0)
  })

  it('applies defaults for optional text fields', async () => {
    const body = validDonation()
    delete (body as Record<string, unknown>).notes
    delete (body.items[0] as Record<string, unknown>).description
    delete (body.pickup as Record<string, unknown>).instructions
    const res = await submit(body)
    expect(res.status).toBe(201)
    expect(res.body.donation.items[0].description).toBe('')
    expect(res.body.donation.pickup.instructions).toBe('')
  })
})

describe('IST pickup-date rule', () => {
  // 2026-10-12 19:00 UTC is already 00:30 on 2026-10-13 in IST.
  const afterIstMidnight = () => new Date('2026-10-12T19:00:00Z')
  const beforeIstMidnight = () => new Date('2026-10-12T18:29:00Z')

  async function postOn(now: () => Date, date: string) {
    const clocked = buildApp({ now })
    const { client } = await userWithRole(clocked, `ist${Math.random().toString(36).slice(2, 8)}@example.com`)
    const body = validDonation()
    body.pickup.preferredDate = date
    return client.post('/api/v1/donations', body)
  }

  it('treats the IST calendar day as "today", not the UTC day', async () => {
    const yesterdayInIst = await postOn(afterIstMidnight, '2026-10-12')
    expect(yesterdayInIst.status).toBe(400)
    expect(yesterdayInIst.body.fieldErrors['pickup.preferredDate']).toMatch(/past/)
    expect((await postOn(afterIstMidnight, '2026-10-13')).status).toBe(201)
  })

  it('still accepts today while it is still today in IST', async () => {
    expect((await postOn(beforeIstMidnight, '2026-10-12')).status).toBe(201)
    expect((await postOn(beforeIstMidnight, '2026-10-11')).status).toBe(400)
  })
})

describe('ownership and retrieval', () => {
  async function twoUsers() {
    const alice = await userWithRole(app, 'alice@example.com')
    const bob = await userWithRole(app, 'bob@example.com')
    const a = await alice.client.post('/api/v1/donations', validDonation())
    const b = await bob.client.post('/api/v1/donations', validDonation({ notes: 'Bob’s batch' }))
    return { alice, bob, aId: a.body.donation.id as string, bId: b.body.donation.id as string }
  }

  it('lists only the caller’s donations, newest first', async () => {
    const { alice, aId } = await twoUsers()
    const second = await alice.client.post('/api/v1/donations', validDonation())
    const res = await alice.client.get('/api/v1/donations')
    expect(res.status).toBe(200)
    expect(res.body.donations.map((d: { id: string }) => d.id)).toEqual([second.body.donation.id, aId])
  })

  it('returns an empty list for a user with no donations', async () => {
    const carol = await userWithRole(app, 'carol@example.com')
    expect((await carol.client.get('/api/v1/donations')).body).toEqual({ donations: [] })
  })

  it('supports a limit now so pagination can be added later', async () => {
    const { alice } = await twoUsers()
    await alice.client.post('/api/v1/donations', validDonation())
    expect((await alice.client.get('/api/v1/donations?limit=1')).body.donations).toHaveLength(1)
    expect((await alice.client.get('/api/v1/donations?limit=0')).status).toBe(400)
  })

  it('lets owners open their donation', async () => {
    const { alice, aId } = await twoUsers()
    const res = await alice.client.get(`/api/v1/donations/${aId}`)
    expect(res.status).toBe(200)
    expect(res.body.donation.id).toBe(aId)
  })

  it('hides other users’ donations behind the same 404 as a missing donation', async () => {
    const { alice, bId } = await twoUsers()
    const foreign = await alice.client.get(`/api/v1/donations/${bId}`)
    const missing = await alice.client.get('/api/v1/donations/DON-9999')
    expect(foreign.status).toBe(404)
    expect(foreign.body).toEqual(missing.body)
    expect(JSON.stringify(foreign.body)).not.toContain('Bob')
  })

  it.each(['DON-abc', '1001', 'don-1001', 'DON-', 'DON-1001%20OR%201=1', 'DON-99999999999', 'DON--1'])(
    'treats the malformed id %j as not found',
    async (id) => {
      const { alice } = await twoUsers()
      expect((await alice.client.get(`/api/v1/donations/${id}`)).status).toBe(404)
    },
  )

  it('requires a session to list or open donations', async () => {
    await twoUsers()
    expect((await browser(app).get('/api/v1/donations')).status).toBe(401)
    expect((await browser(app).get('/api/v1/donations/DON-1001')).status).toBe(401)
  })

  it('lets staff and admins open any donation, but not recipient organisations or other donors', async () => {
    const { aId } = await twoUsers()
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const org = await userWithRole(app, 'org@example.com', 'RECIPIENT_ORG')
    expect((await staff.client.get(`/api/v1/donations/${aId}`)).status).toBe(200)
    expect((await admin.client.get(`/api/v1/donations/${aId}`)).status).toBe(200)
    expect((await org.client.get(`/api/v1/donations/${aId}`)).status).toBe(404)
    // Staff still only *list* their own donations; a staff worklist is a later feature.
    expect((await staff.client.get('/api/v1/donations')).body.donations).toEqual([])
  })
})

describe('public ids', () => {
  it('numbers donations globally from DON-1001 with no duplicates across users', async () => {
    const users = await Promise.all(['u1', 'u2', 'u3'].map((n) => userWithRole(app, `${n}@example.com`)))
    const ids: string[] = []
    for (const { client } of users) {
      for (let i = 0; i < 2; i++) ids.push((await client.post('/api/v1/donations', validDonation())).body.donation.id)
    }
    expect(ids).toEqual(['DON-1001', 'DON-1002', 'DON-1003', 'DON-1004', 'DON-1005', 'DON-1006'])
  })

  it('stays unique under concurrent creation', async () => {
    const users = await Promise.all(['c1', 'c2', 'c3'].map((n) => userWithRole(app, `${n}@example.com`)))
    const results = await Promise.all(
      Array.from({ length: 15 }, (_, i) => users[i % 3]!.client.post('/api/v1/donations', validDonation())),
    )
    expect(results.every((r) => r.status === 201)).toBe(true)
    const ids = results.map((r) => r.body.donation.id as string)
    expect(new Set(ids).size).toBe(15)
    const numbers = ids.map((id) => Number(id.slice(4))).sort((a, b) => a - b)
    expect(numbers[0]).toBe(1001)
    expect(numbers.at(-1)).toBe(1015)
  })

  it('enforces uniqueness in the database itself', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    await client.post('/api/v1/donations', validDonation())
    const original = await prisma.donation.findFirstOrThrow()
    const { id: _id, ...rest } = original
    await expect(prisma.donation.create({ data: rest })).rejects.toThrow()
  })
})

describe('pickup address snapshot', () => {
  it('keeps the address captured at submission when the profile changes later', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    await client.patch('/api/v1/users/me', {
      fullName: 'User a',
      email: 'a@example.com',
      phone: '9876543210',
      defaultAddress: validAddress,
    })
    const created = await client.post('/api/v1/donations', validDonation())

    const moved = { ...validAddress, house: '99, New Home', city: 'Mysuru', pincode: '570001' }
    await client.patch('/api/v1/users/me', {
      fullName: 'User a',
      email: 'a@example.com',
      phone: '9876543210',
      defaultAddress: moved,
    })

    const fetched = await client.get(`/api/v1/donations/${created.body.donation.id}`)
    expect(fetched.body.donation.pickup.address).toEqual(validAddress)
    expect((await client.get('/api/v1/auth/me')).body.user.defaultAddress).toEqual(moved)
  })

  it('uses the address in the request, independent of the profile address', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const other = { ...validAddress, house: '7, Friend’s Place', pincode: '560001' }
    const body = validDonation()
    body.pickup.address = other
    const res = await client.post('/api/v1/donations', body)
    expect(res.body.donation.pickup.address).toEqual(other)
    expect((await client.get('/api/v1/auth/me')).body.user.defaultAddress).toBeNull()
  })

  it('has no foreign key from the donation to the profile address', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    await client.post('/api/v1/donations', validDonation())
    await client.patch('/api/v1/users/me', {
      fullName: 'User a',
      email: 'a@example.com',
      phone: '9876543210',
      defaultAddress: null,
    })
    const row = await prisma.donation.findFirstOrThrow()
    expect(row.pickupHouse).toBe(validAddress.house)
  })
})

describe('rate limiting', () => {
  it('limits donation creation per user', async () => {
    const limited = buildApp({
      rateLimits: { ...relaxedLimits, donationCreate: { windowMs: 60_000, max: 2 } },
    })
    const a = await userWithRole(limited, 'a@example.com')
    const b = await userWithRole(limited, 'b@example.com')
    expect((await a.client.post('/api/v1/donations', validDonation())).status).toBe(201)
    expect((await a.client.post('/api/v1/donations', validDonation())).status).toBe(201)
    const blocked = await a.client.post('/api/v1/donations', validDonation())
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
    expect((await b.client.post('/api/v1/donations', validDonation())).status).toBe(201)
  })
})
