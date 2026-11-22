import { beforeEach, describe, expect, it } from 'vitest'
import { NEXT_STATUS, PREVIOUS_STATUS } from '../src/modules/donations/transitions.js'
import { browser, buildApp, prisma, resetAuthData, userWithRole, validDonation } from './helpers.js'

const app = buildApp()
const STAGES = ['Submitted', 'Verified', 'Pickup Assigned', 'Picked Up', 'Delivered'] as const
type Stage = (typeof STAGES)[number]

beforeEach(resetAuthData)

async function world() {
  const donor = await userWithRole(app, 'donor@example.com')
  const other = await userWithRole(app, 'other@example.com')
  const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
  const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
  const org = await userWithRole(app, 'org@example.com', 'RECIPIENT_ORG')
  const id = (await donor.client.post('/api/v1/donations', validDonation())).body.donation.id as string
  return { donor, other, admin, staff, org, id }
}

type Client = Awaited<ReturnType<typeof world>>['admin']['client']

const forward = (client: Client, id: string, status: string, extra: object = {}) =>
  client.post(`/api/v1/donations/${id}/status`, { status, ...(status === 'Delivered' ? { recipientOrganisation: 'Asha Foundation' } : {}), ...extra })
const revert = (client: Client, id: string, expectedStatus: unknown, extra: object = {}) =>
  client.post(`/api/v1/donations/${id}/revert`, { expectedStatus, ...extra })
const detail = async (client: Client, id: string) => (await client.get(`/api/v1/donations/${id}`)).body.donation
const statusInDb = async () => (await prisma.donation.findFirstOrThrow()).status
const eventCount = () => prisma.statusEvent.count()

/** Advances (as admin) until the donation is at `stage`. */
async function advanceTo(client: Client, id: string, stage: Stage) {
  for (const next of STAGES.slice(1, STAGES.indexOf(stage) + 1)) expect((await forward(client, id, next)).status).toBe(200)
}

describe('the reverse order is the exact inverse of the forward order', () => {
  it('every previous stage leads forward again, and nothing else', () => {
    for (const [status, previous] of Object.entries(PREVIOUS_STATUS)) {
      if (previous) expect(NEXT_STATUS[previous as keyof typeof NEXT_STATUS]).toBe(status)
      else expect(Object.values(NEXT_STATUS)).not.toContain(status)
    }
  })
})

describe('an administrator returns a donation to its previous stage', () => {
  it.each(STAGES.slice(1).map((stage, index) => [stage, STAGES[index]!] as const))('%s -> %s', async (from, to) => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, from)
    const res = await revert(admin.client, id, from)
    expect(res.status).toBe(200)
    expect(res.body.donation.status).toBe(to)
    expect(await statusInDb()).toBe(to.replace(' ', '_').toUpperCase())
  })

  it('tells the admin the new situation: what comes next, and what could be undone now', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Pickup Assigned')
    const res = await revert(admin.client, id, 'Pickup Assigned')
    expect(res.body.donation.nextAction).toEqual({ status: 'Pickup Assigned', permitted: true })
    expect(res.body.donation.previousAction).toEqual({ status: 'Submitted', permitted: true })
  })

  it('records an optional reason, tidied, in the timeline', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    const res = await revert(admin.client, id, 'Verified', { reason: `  Pressed  the wrong${String.fromCharCode(0)} button  ` })
    expect(res.body.donation.timeline.at(-1).note).toBe('Returned to Submitted from Verified by an administrator. Reason: Pressed the wrong button')
  })

  it('works without a reason', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    expect((await revert(admin.client, id, 'Verified')).body.donation.timeline.at(-1).note).toBe('Returned to Submitted from Verified by an administrator')
  })
})

describe('timeline and audit history stay intact', () => {
  it('appends a correction event and leaves every earlier event untouched', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Picked Up')
    const before = await prisma.statusEvent.findMany({ orderBy: { at: 'asc' } })
    await revert(admin.client, id, 'Picked Up')
    const after = await prisma.statusEvent.findMany({ orderBy: { at: 'asc' } })

    expect(after).toHaveLength(before.length + 1)
    expect(after.slice(0, before.length)).toEqual(before) // identical rows: ids, times, notes, actors
    const added = after.at(-1)!
    expect(added).toMatchObject({ status: 'PICKUP_ASSIGNED', revertedFrom: 'PICKED_UP', note: expect.stringContaining('Returned to Pickup Assigned from Picked Up') })
    expect(added.at.getTime()).toBeGreaterThanOrEqual(before.at(-1)!.at.getTime())
    expect(before.every((event) => event.revertedFrom === null)).toBe(true)
  })

  it('records who made the correction', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    await revert(admin.client, id, 'Verified')
    const event = await prisma.statusEvent.findFirstOrThrow({ where: { revertedFrom: { not: null } }, include: { actor: true } })
    expect(event.actor?.email).toBe('admin@example.com')
    expect(event.actor?.role).toBe('ADMIN')
  })

  it('marks the correction in the API timeline, and only the correction', async () => {
    const { admin, donor, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    await revert(admin.client, id, 'Verified')
    for (const who of [admin, donor]) {
      const timeline = (await detail(who.client, id)).timeline
      expect(timeline.map((e: { status: string }) => e.status)).toEqual(['Submitted', 'Verified', 'Submitted'])
      expect(timeline.map((e: { revertedFrom?: string }) => e.revertedFrom)).toEqual([undefined, undefined, 'Verified'])
    }
  })

  it('never exposes who made the correction to the donor: only the actor\'s role label, never a name, email or id', async () => {
    const { admin, donor, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    await revert(admin.client, id, 'Verified')
    const donation = await detail(donor.client, id)
    const text = JSON.stringify(donation)
    // Identity of the administrator must not appear anywhere in the donor's response.
    expect(text).not.toMatch(/admin@example/i)
    expect(text).not.toContain(admin.user.id)
    expect(text).not.toContain('User admin')
    // Since the actor-attributed timeline, each event carries { role } (and the donor's own name on their own events).
    type Actor = { role: string; name?: string }
    const corrections = donation.timeline.filter((event: { revertedFrom?: string }) => event.revertedFrom)
    expect(corrections).toHaveLength(1)
    expect(corrections[0].actor).toEqual({ role: 'admin' })
    for (const event of donation.timeline as { actor?: Actor }[]) {
      if (event.actor && event.actor.role !== 'donor') expect(Object.keys(event.actor)).toEqual(['role'])
    }
  })

  it('keeps the original delivery record when a delivery is undone, and records the new one too', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Delivered')
    expect((await revert(admin.client, id, 'Delivered')).body.donation.status).toBe('Picked Up')
    expect((await forward(admin.client, id, 'Delivered', { recipientOrganisation: 'Second Home Trust' })).status).toBe(200)
    // Both deliveries are still on record; the correction itself is a separate event (status Picked Up, returned from Delivered).
    const deliveries = await prisma.statusEvent.findMany({ where: { status: 'DELIVERED' }, orderBy: { at: 'asc' } })
    expect(deliveries.map((e) => e.note)).toEqual(['Delivered to Asha Foundation', 'Delivered to Second Home Trust'])
    const correction = await prisma.statusEvent.findFirstOrThrow({ where: { revertedFrom: 'DELIVERED' } })
    expect(correction.status).toBe('PICKED_UP')
    expect((await detail(admin.client, id)).timeline.map((e: { note?: string }) => e.note)).toEqual(
      expect.arrayContaining(['Delivered to Asha Foundation', 'Delivered to Second Home Trust']),
    )
  })

  it('lets the donation move forward again afterwards, extending the same history', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    await revert(admin.client, id, 'Verified')
    expect((await forward(admin.client, id, 'Verified')).status).toBe(200)
    const events = await prisma.statusEvent.findMany({ orderBy: { at: 'asc' } })
    expect(events.map((e) => [e.status, e.revertedFrom])).toEqual([['SUBMITTED', null], ['VERIFIED', null], ['SUBMITTED', 'VERIFIED'], ['VERIFIED', null]])
    expect(await statusInDb()).toBe('VERIFIED')
  })

  it('can be undone more than one step, one stage at a time', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Pickup Assigned')
    expect((await revert(admin.client, id, 'Pickup Assigned')).body.donation.status).toBe('Verified')
    expect((await revert(admin.client, id, 'Verified')).body.donation.status).toBe('Submitted')
    expect(await eventCount()).toBe(5)
  })
})

describe('counts and queues follow the new stage', () => {
  it('moves the donation between the per-stage counts and the stage filters', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Pickup Assigned')
    const counts = async () => (await admin.client.get('/api/v1/staff/donations')).body.counts
    expect(await counts()).toMatchObject({ 'Pickup Assigned': 1, Verified: 0 })
    await revert(admin.client, id, 'Pickup Assigned')
    expect(await counts()).toEqual({ Submitted: 0, Verified: 1, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 })
    expect((await admin.client.get('/api/v1/staff/donations?status=Verified')).body.donations.map((d: { id: string }) => d.id)).toEqual([id])
    expect((await admin.client.get('/api/v1/staff/donations?status=Pickup%20Assigned')).body.donations).toEqual([])
  })

  it('shows the donor the stage it is at again', async () => {
    const { admin, donor, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    await revert(admin.client, id, 'Verified')
    expect((await detail(donor.client, id)).status).toBe('Submitted')
    expect((await donor.client.get('/api/v1/donations')).body.donations[0].status).toBe('Submitted')
  })
})

describe('invalid reversals', () => {
  it('refuses to go back from Submitted, and changes nothing', async () => {
    const { admin, id } = await world()
    const res = await revert(admin.client, id, 'Submitted')
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('invalid_transition')
    expect(await statusInDb()).toBe('SUBMITTED')
    expect(await eventCount()).toBe(1)
  })

  it('never offers a previous stage at Submitted', async () => {
    const { admin, id } = await world()
    expect((await detail(admin.client, id)).previousAction).toBeNull()
  })

  it.each(STAGES)('refuses a stale request that expected %s when the donation is at Verified', async (expected) => {
    if (expected === 'Verified') return
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    const res = await revert(admin.client, id, expected)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('invalid_transition')
    expect(res.body.message).toMatch(/Refresh the page/)
    expect(await statusInDb()).toBe('VERIFIED')
    expect(await eventCount()).toBe(2)
  })

  it('cannot be used to skip back several stages', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Picked Up')
    const res = await admin.client.post(`/api/v1/donations/${id}/revert`, { expectedStatus: 'Picked Up', status: 'Submitted' })
    expect(res.status).toBe(400)
    expect(await statusInDb()).toBe('PICKED_UP')
  })

  it.each([
    ['no expected status', {}],
    ['an unknown status', { expectedStatus: 'Teleported' }],
    ['a database enum key', { expectedStatus: 'VERIFIED' }],
    ['a non-string status', { expectedStatus: 3 }],
    ['an unexpected property', { expectedStatus: 'Verified', target: 'Submitted' }],
    ['a reason that is not text', { expectedStatus: 'Verified', reason: 5 }],
    ['a reason that is too long', { expectedStatus: 'Verified', reason: 'x'.repeat(501) }],
  ])('rejects %s', async (_name, body) => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified')
    const res = await admin.client.post(`/api/v1/donations/${id}/revert`, body)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(await statusInDb()).toBe('VERIFIED')
  })

  it('reports an unknown or malformed donation as not found (to an admin)', async () => {
    const { admin } = await world()
    expect((await revert(admin.client, 'DON-9999', 'Verified')).status).toBe(404)
    expect((await revert(admin.client, 'nope', 'Verified')).status).toBe(404)
  })
})

describe('only administrators may return a donation to a previous stage', () => {
  async function atVerified() {
    const ctx = await world()
    await advanceTo(ctx.admin.client, ctx.id, 'Verified')
    return ctx
  }

  it('refuses the donor, even on their own donation', async () => {
    const { donor, id } = await atVerified()
    const res = await revert(donor.client, id, 'Verified')
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await statusInDb()).toBe('VERIFIED')
    expect(await eventCount()).toBe(2)
  })

  it('refuses pickup staff, at every stage they can otherwise act on', async () => {
    const { admin, staff, id } = await world()
    for (const stage of STAGES.slice(1)) {
      await forward(admin.client, id, stage)
      const res = await revert(staff.client, id, stage)
      expect(res.status).toBe(403)
      expect(await statusInDb()).toBe(stage.replace(' ', '_').toUpperCase())
    }
    expect(await prisma.statusEvent.count({ where: { revertedFrom: { not: null } } })).toBe(0)
  })

  it('refuses recipient organisations and other donors, before looking at the donation', async () => {
    const { org, other, id } = await atVerified()
    for (const who of [org, other]) expect((await revert(who.client, id, 'Verified')).status).toBe(403)
    expect((await revert(other.client, 'DON-9999', 'Verified')).status).toBe(403) // role first, so no existence leak
    expect(await statusInDb()).toBe('VERIFIED')
  })

  it('refuses signed-out callers', async () => {
    const { id } = await atVerified()
    const res = await revert(browser(app), id, 'Verified')
    expect(res.status).toBe(401)
    expect(res.body.code).toBe('unauthenticated')
  })

  it('refuses requests from a foreign origin', async () => {
    const { admin, id } = await atVerified()
    const res = await admin.client.agent.post(`/api/v1/donations/${id}/revert`).set('Origin', 'https://evil.example').send({ expectedStatus: 'Verified' })
    expect(res.status).toBe(403)
    expect(await statusInDb()).toBe('VERIFIED')
  })

  it('applies the role on every request: a demoted administrator loses the ability immediately', async () => {
    const { admin, id } = await atVerified()
    await prisma.user.update({ where: { email: 'admin@example.com' }, data: { role: 'PICKUP_STAFF' } })
    expect((await revert(admin.client, id, 'Verified')).status).toBe(403)
  })

  it('tells each viewer whether they could do it: admins yes, pickup staff no, donors nothing', async () => {
    const { admin, staff, donor, id } = await atVerified()
    expect((await detail(admin.client, id)).previousAction).toEqual({ status: 'Submitted', permitted: true })
    expect((await detail(staff.client, id)).previousAction).toEqual({ status: 'Submitted', permitted: false })
    expect(await detail(donor.client, id)).not.toHaveProperty('previousAction')
  })

  it('leaves the forward workflow exactly as it was (roles still split the same way)', async () => {
    const { admin, staff, id } = await world()
    expect((await forward(staff.client, id, 'Verified')).status).toBe(403)
    expect((await forward(admin.client, id, 'Verified')).status).toBe(200)
    expect((await forward(admin.client, id, 'Pickup Assigned')).status).toBe(200)
    expect((await forward(staff.client, id, 'Picked Up')).status).toBe(200)
  })
})

describe('stale and concurrent updates never silently overwrite a newer status', () => {
  it('lets exactly one of several simultaneous identical reversals win', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Pickup Assigned')
    const results = await Promise.all(Array.from({ length: 6 }, () => revert(admin.client, id, 'Pickup Assigned')))
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409])
    expect(await statusInDb()).toBe('VERIFIED')
    expect(await prisma.statusEvent.count({ where: { revertedFrom: { not: null } } })).toBe(1)
  })

  it('has one winner when a reversal races an advance, and the history matches the winner', async () => {
    for (let round = 0; round < 4; round++) {
      await resetAuthData()
      const { admin, id } = await world()
      await advanceTo(admin.client, id, 'Verified')
      const [back, ahead] = await Promise.all([revert(admin.client, id, 'Verified'), forward(admin.client, id, 'Pickup Assigned')])
      expect([back.status, ahead.status].sort()).toEqual([200, 409])
      const final = await statusInDb()
      expect(final).toBe(back.status === 200 ? 'SUBMITTED' : 'PICKUP_ASSIGNED')
      expect(await eventCount()).toBe(3) // Submitted, Verified, and exactly one more
      expect((await prisma.statusEvent.findMany({ orderBy: { at: 'asc' } })).at(-1)!.status).toBe(final)
    }
  })

  it('refuses an advance based on a page that is out of date after someone returned the donation', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified') // admin A is looking at "Verified"
    await revert(admin.client, id, 'Verified') // admin B returns it to "Submitted"
    const stale = await forward(admin.client, id, 'Pickup Assigned') // A clicks "advance to Pickup Assigned"
    expect(stale.status).toBe(409)
    expect(stale.body.code).toBe('invalid_transition')
    expect(await statusInDb()).toBe('SUBMITTED')
  })

  it('refuses a reversal based on a page that is out of date after someone advanced the donation', async () => {
    const { admin, id } = await world()
    await advanceTo(admin.client, id, 'Verified') // admin A is looking at "Verified"
    await forward(admin.client, id, 'Pickup Assigned') // admin B advances it
    const stale = await revert(admin.client, id, 'Verified') // A confirms "return to Submitted"
    expect(stale.status).toBe(409)
    expect(await statusInDb()).toBe('PICKUP_ASSIGNED')
    expect(await prisma.statusEvent.count({ where: { revertedFrom: { not: null } } })).toBe(0)
  })
})
