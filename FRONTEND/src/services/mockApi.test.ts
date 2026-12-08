import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { mockApi } from './mockApi'

// MOCK-ONLY tests. They exercise the in-browser mock API (never the real backend) and check that it
// follows the same role rules as the backend, so mock mode stays a faithful demo. The real
// backend's rules are tested in BACKEND/tests and by the real-backend end-to-end run.

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  }
}

let timers: ReturnType<typeof vi.spyOn>
beforeAll(() => {
  // The mock simulates network delay with setTimeout; make it instant for the tests.
  timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0 }) as never)
})
afterAll(() => timers.mockRestore())

beforeEach(() => {
  vi.stubGlobal('window', { localStorage: memoryStorage(), sessionStorage: memoryStorage() })
})

const DONOR = { email: 'meera.iyer@clothrelay.test', password: 'demo1234', remember: true }
const ADMIN = { email: 'admin@clothrelay.test', password: 'admin1234', remember: true }
const STAFF = { email: 'staff@clothrelay.test', password: 'staff1234', remember: true }
const as = async (account: typeof DONOR) => { await mockApi.login(account) }
const code = async (promise: Promise<unknown>) => (await promise.then(() => null, (error: unknown) => error)) as ApiError | null

describe('mock mode: demo accounts', () => {
  it('has a donor, an administrator and a pickup-staff account', async () => {
    expect((await mockApi.login(DONOR)).role).toBe('donor')
    expect((await mockApi.login(ADMIN)).role).toBe('admin')
    expect((await mockApi.login(STAFF)).role).toBe('pickup_staff')
  })

  it('adds the operations accounts to a browser that was seeded before they existed, without touching other data', async () => {
    await mockApi.login(DONOR) // seeds
    const stored = JSON.parse(window.localStorage.getItem('clothrelay.users.v1')!) as { email: string }[]
    window.localStorage.setItem('clothrelay.users.v1', JSON.stringify(stored.filter((u) => u.email === DONOR.email)))
    window.localStorage.removeItem('clothrelay.session.v1')
    const before = window.localStorage.getItem('clothrelay.donations.v1')
    expect((await mockApi.login(ADMIN)).role).toBe('admin')
    expect(window.localStorage.getItem('clothrelay.donations.v1')).toBe(before)
  })
})

describe('mock mode: donors', () => {
  it('see no donor contact and no next action, on their own donations', async () => {
    await as(DONOR)
    const own = await mockApi.getDonation('DON-1004')
    expect(own).not.toHaveProperty('donor')
    expect(own).not.toHaveProperty('nextAction')
    for (const d of await mockApi.getDonations()) expect(d).not.toHaveProperty('donor')
  })

  it('cannot advance a donation, even their own', async () => {
    await as(DONOR)
    expect((await code(mockApi.advanceDonationStatus('DON-1004')))?.code).toBe('forbidden')
    expect((await mockApi.getDonation('DON-1004'))?.status).toBe('Submitted')
  })

  it('is refused before the donation is even looked at (like the real API): delivered and unknown ids both answer forbidden', async () => {
    await as(DONOR)
    expect((await code(mockApi.advanceDonationStatus('DON-1001')))?.code).toBe('forbidden')
    expect((await code(mockApi.advanceDonationStatus('DON-9999')))?.code).toBe('forbidden')
  })

  it('cannot use the operations list', async () => {
    await as(DONOR)
    expect((await code(mockApi.listStaffDonations()))?.code).toBe('forbidden')
  })

  it('cannot see another donor’s donation', async () => {
    await mockApi.signup({ fullName: 'Other Person', email: 'other@example.com', phone: '9876543210', password: 'Sup3rSecret' })
    expect(await mockApi.getDonation('DON-1004')).toBeNull()
  })
})

describe('mock mode: the operations list', () => {
  it('shows staff and admins every donor’s donations, oldest first, with donor name and phone', async () => {
    await as(ADMIN)
    const { donations, total } = await mockApi.listStaffDonations()
    expect(donations.map((d) => d.id)).toEqual(['DON-1001', 'DON-1002', 'DON-1003', 'DON-1004'])
    expect(total).toBe(4)
    expect(donations[0]!.donor).toEqual({ fullName: 'Meera Iyer', phone: '+91 98450 27193' })
    await as(STAFF)
    expect((await mockApi.listStaffDonations()).donations).toHaveLength(4)
  })

  it('filters by stage and reports totals for every stage', async () => {
    await as(ADMIN)
    const result = await mockApi.listStaffDonations({ status: 'Pickup Assigned' })
    expect(result.donations.map((d) => d.id)).toEqual(['DON-1003'])
    expect(result.total).toBe(1)
    expect(result.counts).toEqual({ Submitted: 1, Verified: 0, 'Pickup Assigned': 1, 'Picked Up': 1, Delivered: 1 })
  })

  it('bounds the limit', async () => {
    await as(ADMIN)
    expect((await mockApi.listStaffDonations({ limit: 2 })).donations.map((d) => d.id)).toEqual(['DON-1001', 'DON-1002'])
    expect((await mockApi.listStaffDonations({ limit: 0 })).donations).toHaveLength(1)
    expect((await mockApi.listStaffDonations({ limit: 5000 })).donations).toHaveLength(4)
  })
})

describe('mock mode: the role split matches the real backend', () => {
  it('says what each role may do next', async () => {
    await as(ADMIN)
    expect((await mockApi.getDonation('DON-1004'))?.nextAction).toEqual({ status: 'Verified', permitted: true })
    await as(STAFF)
    expect((await mockApi.getDonation('DON-1004'))?.nextAction).toEqual({ status: 'Verified', permitted: false })
    expect((await mockApi.getDonation('DON-1003'))?.nextAction).toEqual({ status: 'Picked Up', permitted: true })
    expect((await mockApi.getDonation('DON-1001'))?.nextAction).toBeNull()
  })

  it('lets admins verify and assign, but not pickup staff', async () => {
    await as(STAFF)
    expect((await code(mockApi.advanceDonationStatus('DON-1004')))?.code).toBe('forbidden')
    await as(ADMIN)
    expect((await mockApi.advanceDonationStatus('DON-1004')).status).toBe('Verified')
    await as(STAFF)
    expect((await code(mockApi.advanceDonationStatus('DON-1004')))?.code).toBe('forbidden')
    await as(ADMIN)
    expect((await mockApi.advanceDonationStatus('DON-1004')).status).toBe('Pickup Assigned')
  })

  it('lets pickup staff collect and deliver, requiring a recipient organisation', async () => {
    await as(STAFF)
    expect((await mockApi.advanceDonationStatus('DON-1003')).status).toBe('Picked Up')
    const missing = await code(mockApi.advanceDonationStatus('DON-1003'))
    expect(missing?.code).toBe('validation')
    expect(missing?.fieldErrors).toEqual({ recipientOrganisation: 'Enter the recipient organisation.' })
    expect((await mockApi.getDonation('DON-1003'))?.status).toBe('Picked Up')
    const delivered = await mockApi.advanceDonationStatus('DON-1003', { recipientOrganisation: '  Asha   Foundation ' })
    expect(delivered.status).toBe('Delivered')
    expect(delivered.timeline.at(-1)).toMatchObject({ status: 'Delivered', note: 'Delivered to Asha Foundation' })
    expect(delivered.nextAction).toBeNull()
  })

  it('shows the donor the Delivered status and the recipient in their timeline afterwards', async () => {
    await as(STAFF)
    await mockApi.advanceDonationStatus('DON-1003')
    await mockApi.advanceDonationStatus('DON-1003', { recipientOrganisation: 'Asha Foundation' })
    await as(DONOR)
    const mine = await mockApi.getDonation('DON-1003')
    expect(mine?.status).toBe('Delivered')
    expect(mine?.timeline.at(-1)?.note).toBe('Delivered to Asha Foundation')
    expect(mine).not.toHaveProperty('donor')
  })

  it('does nothing for an already delivered donation', async () => {
    await as(ADMIN)
    expect((await mockApi.advanceDonationStatus('DON-1001')).status).toBe('Delivered')
  })

  it('reports an unknown donation to staff as not found', async () => {
    await as(ADMIN)
    expect((await code(mockApi.advanceDonationStatus('DON-9999')))?.code).toBe('not_found')
  })

  it('requires a session', async () => {
    expect(await code(mockApi.listStaffDonations())).toBeInstanceOf(ApiError)
    expect(await code(mockApi.advanceDonationStatus('DON-1004'))).toBeInstanceOf(ApiError)
  })
})

describe('mock mode: returning a donation to its previous stage (mock-only)', () => {
  /** DON-1004 is Submitted; as admin, walk it to `stage`. */
  async function advanceDon1004To(stage: 'Verified' | 'Pickup Assigned') {
    await as(ADMIN)
    await mockApi.advanceDonationStatus('DON-1004')
    if (stage === 'Pickup Assigned') await mockApi.advanceDonationStatus('DON-1004')
  }

  it('lets an administrator return a donation to the immediately previous stage', async () => {
    await advanceDon1004To('Pickup Assigned')
    const updated = await mockApi.revertDonationStatus('DON-1004', { expectedStatus: 'Pickup Assigned' })
    expect(updated.status).toBe('Verified')
    expect(updated.nextAction).toEqual({ status: 'Pickup Assigned', permitted: true })
    expect(updated.previousAction).toEqual({ status: 'Submitted', permitted: true })
  })

  it('works from every stage the donation can be returned from', async () => {
    await as(ADMIN)
    expect((await mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })).status).toBe('Verified')
    expect((await mockApi.revertDonationStatus('DON-1002', { expectedStatus: 'Picked Up' })).status).toBe('Pickup Assigned')
    expect((await mockApi.revertDonationStatus('DON-1001', { expectedStatus: 'Delivered' })).status).toBe('Picked Up')
  })

  it('refuses to go back from Submitted', async () => {
    await as(ADMIN)
    expect((await code(mockApi.revertDonationStatus('DON-1004', { expectedStatus: 'Submitted' })))?.code).toBe('invalid_transition')
    expect((await mockApi.getDonation('DON-1004'))?.status).toBe('Submitted')
  })

  it('refuses a stale request, and changes nothing', async () => {
    await advanceDon1004To('Verified')
    const stale = await code(mockApi.revertDonationStatus('DON-1004', { expectedStatus: 'Submitted' }))
    expect(stale?.code).toBe('invalid_transition')
    expect(stale?.message).toMatch(/Refresh the page/)
    expect((await mockApi.getDonation('DON-1004'))?.status).toBe('Verified')
  })

  it('is for administrators only: pickup staff and donors are refused, at any stage', async () => {
    await as(STAFF)
    expect((await code(mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })))?.code).toBe('forbidden')
    await as(DONOR)
    expect((await code(mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })))?.code).toBe('forbidden')
    expect((await code(mockApi.revertDonationStatus('DON-9999', { expectedStatus: 'Verified' })))?.code).toBe('forbidden') // role first
    expect((await mockApi.getDonation('DON-1003'))?.status).toBe('Pickup Assigned')
  })

  it('reports an unknown donation to an administrator as not found', async () => {
    await as(ADMIN)
    expect((await code(mockApi.revertDonationStatus('DON-9999', { expectedStatus: 'Verified' })))?.code).toBe('not_found')
  })

  it('appends a correction and leaves every earlier timeline entry untouched', async () => {
    await as(ADMIN)
    const before = (await mockApi.getDonation('DON-1003'))!.timeline
    const updated = await mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned', reason: '  Wrong   pickup slot ' })
    expect(updated.timeline.slice(0, before.length)).toEqual(before)
    expect(updated.timeline).toHaveLength(before.length + 1)
    expect(updated.timeline.at(-1)).toMatchObject({
      status: 'Verified',
      revertedFrom: 'Pickup Assigned',
      note: 'Returned to Verified from Pickup Assigned by an administrator. Reason: Wrong pickup slot',
    })
  })

  it('lets the donation move forward again, extending the same history', async () => {
    await as(ADMIN)
    await mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })
    const again = await mockApi.advanceDonationStatus('DON-1003')
    expect(again.status).toBe('Pickup Assigned')
    expect(again.timeline.map((e) => e.status)).toEqual(['Submitted', 'Verified', 'Pickup Assigned', 'Verified', 'Pickup Assigned'])
  })

  it('updates the stage counts and queues', async () => {
    await as(ADMIN)
    await mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })
    const list = await mockApi.listStaffDonations()
    expect(list.counts).toEqual({ Submitted: 1, Verified: 1, 'Pickup Assigned': 0, 'Picked Up': 1, Delivered: 1 })
    expect((await mockApi.listStaffDonations({ status: 'Verified' })).donations.map((d) => d.id)).toEqual(['DON-1003'])
  })

  it('tells each viewer whether they may do it: admins yes, pickup staff no, donors nothing', async () => {
    await as(ADMIN)
    expect((await mockApi.getDonation('DON-1003'))?.previousAction).toEqual({ status: 'Verified', permitted: true })
    expect((await mockApi.getDonation('DON-1004'))?.previousAction).toBeNull()
    await as(STAFF)
    expect((await mockApi.getDonation('DON-1003'))?.previousAction).toEqual({ status: 'Verified', permitted: false })
    await as(DONOR)
    expect(await mockApi.getDonation('DON-1003')).not.toHaveProperty('previousAction')
  })

  it('shows the donor the earlier stage again, with the correction in their timeline', async () => {
    await as(ADMIN)
    await mockApi.revertDonationStatus('DON-1003', { expectedStatus: 'Pickup Assigned' })
    await as(DONOR)
    const mine = await mockApi.getDonation('DON-1003')
    expect(mine?.status).toBe('Verified')
    expect(mine?.timeline.at(-1)?.revertedFrom).toBe('Pickup Assigned')
  })
})

describe('mock mode: changing the email needs the current password (same rule as the server)', () => {
  const profile = (email: string, currentPassword?: string) => ({
    fullName: 'Meera Iyer',
    email,
    phone: '+91 98450 27193',
    defaultAddress: null,
    ...(currentPassword !== undefined ? { currentPassword } : {}),
  })

  it('refuses a new email without the password, or with a wrong one, and keeps the old address', async () => {
    await as(DONOR)
    const missing = await code(mockApi.updateProfile(profile('new@clothrelay.test')))
    expect(missing?.code).toBe('validation')
    expect(missing?.fieldErrors?.currentPassword).toBeDefined()
    expect((await code(mockApi.updateProfile(profile('new@clothrelay.test', 'wrong1234'))))?.code).toBe('invalid_credentials')
    expect((await mockApi.getCurrentUser())?.email).toBe(DONOR.email)
  })

  it('accepts the correct password, and needs none when the email is unchanged', async () => {
    await as(DONOR)
    expect((await mockApi.updateProfile(profile(DONOR.email))).email).toBe(DONOR.email)
    expect((await mockApi.updateProfile(profile('new@clothrelay.test', DONOR.password))).email).toBe('new@clothrelay.test')
  })
})
