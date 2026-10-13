import { beforeEach, describe, expect, it } from 'vitest'
import { browser, buildApp, prisma, resetAuthData, userWithRole, validDonation } from './helpers.js'

const app = buildApp()
const CHAIN = ['Verified', 'Pickup Assigned', 'Picked Up', 'Delivered'] as const

beforeEach(resetAuthData)

async function setup() {
  const donor = await userWithRole(app, 'donor@example.com')
  const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
  const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
  const org = await userWithRole(app, 'org@example.com', 'RECIPIENT_ORG')
  const other = await userWithRole(app, 'other@example.com')
  const created = await donor.client.post('/api/v1/donations', validDonation())
  return { donor, staff, admin, org, other, id: created.body.donation.id as string }
}

// Marking a donation Delivered needs the recipient organisation; these tests supply one unless a
// test passes its own `recipientOrganisation` key (including `undefined`, to test its absence).
const move = (client: { post: (u: string, b?: object) => Promise<{ status: number; body: any }> }, id: string, status: string, extra: object = {}) =>
  client.post(`/api/v1/donations/${id}/status`, {
    status,
    ...(status === 'Delivered' && !('recipientOrganisation' in extra) ? { recipientOrganisation: 'Asha Foundation' } : {}),
    ...extra,
  })

const statusInDb = async () => (await prisma.donation.findFirstOrThrow()).status

describe('valid transitions', () => {
  it('lets an admin walk the full chain, recording an event with actor for each step', async () => {
    const { admin, donor, id } = await setup()
    for (const status of CHAIN) {
      const res = await move(admin.client, id, status)
      expect(res.status).toBe(200)
      expect(res.body.donation.status).toBe(status)
    }
    const timeline = (await donor.client.get(`/api/v1/donations/${id}`)).body.donation.timeline
    expect(timeline.map((e: { status: string }) => e.status)).toEqual(['Submitted', ...CHAIN])
    const times = timeline.map((e: { at: string }) => Date.parse(e.at))
    expect([...times].sort((a, b) => a - b)).toEqual(times)
    expect(timeline.every((e: { note?: string }) => typeof e.note === 'string' && e.note.length > 0)).toBe(true)

    const events = await prisma.statusEvent.findMany({ orderBy: { at: 'asc' } })
    expect(events[0]!.actorId).toBe(donor.user.id)
    for (const event of events.slice(1)) expect(event.actorId).toBe(admin.user.id)
  })

  it('lets pickup staff perform the physical hand-offs once an admin has assigned the pickup', async () => {
    const { admin, staff, id } = await setup()
    await move(admin.client, id, 'Verified')
    await move(admin.client, id, 'Pickup Assigned')
    expect((await move(staff.client, id, 'Picked Up')).status).toBe(200)
    expect((await move(staff.client, id, 'Delivered')).status).toBe(200)
    expect(await statusInDb()).toBe('DELIVERED')
  })

  it('stores an optional note and falls back to a default', async () => {
    const { admin, id } = await setup()
    const res = await move(admin.client, id, 'Verified', { note: 'Checked against photos.' })
    expect(res.body.donation.timeline.at(-1)).toMatchObject({ status: 'Verified', note: 'Checked against photos.' })
    const next = await move(admin.client, id, 'Pickup Assigned')
    expect(next.body.donation.timeline.at(-1).note).toBe('Pickup slot reserved for your address.')
  })

  it('shows the donor the new status on their own donation and list', async () => {
    const { admin, donor, id } = await setup()
    await move(admin.client, id, 'Verified')
    expect((await donor.client.get(`/api/v1/donations/${id}`)).body.donation.status).toBe('Verified')
    expect((await donor.client.get('/api/v1/donations')).body.donations[0].status).toBe('Verified')
  })
})

describe('role restrictions', () => {
  it('never lets a donor change status, even on their own donation', async () => {
    const { donor, id } = await setup()
    const res = await move(donor.client, id, 'Verified')
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await statusInDb()).toBe('SUBMITTED')
    expect(await prisma.statusEvent.count()).toBe(1)
  })

  it('never lets a donor reach staff-only states by any target', async () => {
    const { donor, id } = await setup()
    for (const status of [...CHAIN, 'Submitted']) expect((await move(donor.client, id, status)).status).toBe(403)
    expect(await statusInDb()).toBe('SUBMITTED')
  })

  it('does not let another donor change or even see someone else’s donation', async () => {
    const { other, id } = await setup()
    expect((await move(other.client, id, 'Verified')).status).toBe(403)
    expect((await other.client.get(`/api/v1/donations/${id}`)).status).toBe(404)
  })

  it('gives recipient organisations no transitions', async () => {
    const { org, id } = await setup()
    expect((await move(org.client, id, 'Verified')).status).toBe(403)
  })

  it('stops pickup staff from the admin-only steps', async () => {
    const { staff, admin, id } = await setup()
    const verify = await move(staff.client, id, 'Verified')
    expect(verify.status).toBe(403)
    expect(await statusInDb()).toBe('SUBMITTED')
    await move(admin.client, id, 'Verified')
    expect((await move(staff.client, id, 'Pickup Assigned')).status).toBe(403)
    expect(await statusInDb()).toBe('VERIFIED')
  })

  it('requires a session', async () => {
    const { id } = await setup()
    const res = await move(browser(app), id, 'Verified')
    expect(res.status).toBe(401)
    expect(res.body.code).toBe('unauthenticated')
  })

  it('is not bypassable by promoting oneself through the profile or signup endpoints', async () => {
    const { donor, id } = await setup()
    expect((await donor.client.patch('/api/v1/users/me', { fullName: 'User donor', email: 'donor@example.com', phone: '9876543210', defaultAddress: null, role: 'ADMIN' })).status).toBe(400)
    expect((await move(donor.client, id, 'Verified')).status).toBe(403)
  })

  it('applies a role change to existing sessions immediately', async () => {
    const { donor, id } = await setup()
    expect((await move(donor.client, id, 'Verified')).status).toBe(403)
    await prisma.user.update({ where: { email: 'donor@example.com' }, data: { role: 'ADMIN' } })
    expect((await move(donor.client, id, 'Verified')).status).toBe(200)
  })
})

describe('invalid transitions', () => {
  it.each([
    ['skipping ahead', 'Picked Up'],
    ['skipping to the end', 'Delivered'],
    ['repeating the current status', 'Submitted'],
  ])('rejects %s', async (_name, target) => {
    const { admin, id } = await setup()
    const res = await move(admin.client, id, target)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('invalid_transition')
    expect(await statusInDb()).toBe('SUBMITTED')
    expect(await prisma.statusEvent.count()).toBe(1)
  })

  it('rejects moving backwards', async () => {
    const { admin, id } = await setup()
    await move(admin.client, id, 'Verified')
    await move(admin.client, id, 'Pickup Assigned')
    const res = await move(admin.client, id, 'Verified')
    expect(res.status).toBe(409)
    expect(await statusInDb()).toBe('PICKUP_ASSIGNED')
  })

  it('rejects any change once Delivered', async () => {
    const { admin, id } = await setup()
    for (const status of CHAIN) await move(admin.client, id, status)
    for (const status of [...CHAIN, 'Submitted']) {
      expect((await move(admin.client, id, status)).status).toBe(409)
    }
    expect(await prisma.statusEvent.count()).toBe(5)
  })

  it('validates the request body', async () => {
    const { admin, id } = await setup()
    for (const body of [{}, { status: 'Teleported' }, { status: 'VERIFIED' }, { status: 'Verified', actorId: 'x' }, { status: 'Verified', note: 'x'.repeat(501) }]) {
      const res = await admin.client.post(`/api/v1/donations/${id}/status`, body)
      expect(res.status).toBe(400)
      expect(res.body.code).toBe('validation')
    }
    expect(await statusInDb()).toBe('SUBMITTED')
  })

  it('returns 404 for an unknown or malformed donation id', async () => {
    const { admin } = await setup()
    expect((await move(admin.client, 'DON-9999', 'Verified')).status).toBe(404)
    expect((await move(admin.client, 'nope', 'Verified')).status).toBe(404)
  })

  it('lets exactly one of two simultaneous identical requests win', async () => {
    const { admin, id } = await setup()
    const results = await Promise.all(Array.from({ length: 6 }, () => move(admin.client, id, 'Verified')))
    const codes = results.map((r) => r.status).sort()
    expect(codes.filter((c) => c === 200)).toHaveLength(1)
    expect(codes.filter((c) => c === 409)).toHaveLength(5)
    expect(await statusInDb()).toBe('VERIFIED')
    expect(await prisma.statusEvent.count({ where: { status: 'VERIFIED' } })).toBe(1)
  })
})

describe('recording the recipient organisation on delivery', () => {
  async function atPickedUp() {
    const ctx = await setup()
    for (const status of ['Verified', 'Pickup Assigned']) await move(ctx.admin.client, ctx.id, status)
    await move(ctx.staff.client, ctx.id, 'Picked Up')
    return ctx
  }

  it('stores the organisation in the Delivered event note', async () => {
    const { staff, donor, id } = await atPickedUp()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: 'Asha Foundation' })
    expect(res.status).toBe(200)
    expect(res.body.donation.timeline.at(-1)).toMatchObject({ status: 'Delivered', note: 'Delivered to Asha Foundation' })
    expect((await donor.client.get(`/api/v1/donations/${id}`)).body.donation.timeline.at(-1).note).toBe('Delivered to Asha Foundation')
    expect((await prisma.statusEvent.findFirstOrThrow({ where: { status: 'DELIVERED' } })).note).toBe('Delivered to Asha Foundation')
  })

  it('keeps an optional extra note alongside it', async () => {
    const { staff, id } = await atPickedUp()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: 'Asha Foundation', note: 'Left with the front desk.' })
    expect(res.body.donation.timeline.at(-1).note).toBe('Delivered to Asha Foundation. Left with the front desk.')
  })

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['only spaces', '   '],
    ['a single character', 'A'],
    ['only control characters', String.fromCharCode(0, 1, 2)],
    ['over 120 characters', 'x'.repeat(121)],
    ['not text', 42],
  ])('refuses delivery when the recipient organisation is %s, and changes nothing', async (_name, value) => {
    const { staff, id } = await atPickedUp()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: value })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(Object.keys(res.body.fieldErrors)).toContain('recipientOrganisation')
    expect(await statusInDb()).toBe('PICKED_UP')
    expect(await prisma.statusEvent.count({ where: { status: 'DELIVERED' } })).toBe(0)
  })

  it('cleans the name (control characters, extra spaces) before storing it', async () => {
    const { staff, id } = await atPickedUp()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: `  Asha${String.fromCharCode(0)}   Foundation${String.fromCharCode(7)} ` })
    expect(res.body.donation.timeline.at(-1).note).toBe('Delivered to Asha Foundation')
  })

  it('stores markup as plain text (the UI must escape it when displaying)', async () => {
    const { staff, id } = await atPickedUp()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: '<b>Asha</b>' })
    expect(res.body.donation.timeline.at(-1).note).toBe('Delivered to <b>Asha</b>')
  })

  it('is rejected for every other status', async () => {
    const { admin, id } = await setup()
    const res = await move(admin.client, id, 'Verified', { recipientOrganisation: 'Asha Foundation' })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fieldErrors)).toContain('recipientOrganisation')
    expect(await statusInDb()).toBe('SUBMITTED')
  })

  it('does not weaken authorisation: donors are still refused, even with a recipient', async () => {
    const { donor, id } = await atPickedUp()
    expect((await move(donor.client, id, 'Delivered', { recipientOrganisation: 'Asha Foundation' })).status).toBe(403)
    expect(await statusInDb()).toBe('PICKED_UP')
  })

  it('does not skip the step order: a recipient does not make an early Delivered valid', async () => {
    const { staff, id } = await setup()
    const res = await move(staff.client, id, 'Delivered', { recipientOrganisation: 'Asha Foundation' })
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('invalid_transition')
  })

  it('still lets the other statuses carry an optional note, as before', async () => {
    const { admin, id } = await setup()
    const res = await move(admin.client, id, 'Verified', { note: 'Checked against the photos.' })
    expect(res.body.donation.timeline.at(-1).note).toBe('Checked against the photos.')
  })
})
