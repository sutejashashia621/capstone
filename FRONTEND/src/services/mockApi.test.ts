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

const DONOR = { email: 'meera.iyer@rewoven.demo', password: 'demo1234', remember: true }
const ADMIN = { email: 'admin@rewoven.demo', password: 'admin1234', remember: true }
const STAFF = { email: 'staff@rewoven.demo', password: 'staff1234', remember: true }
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
    const stored = JSON.parse(window.localStorage.getItem('rewoven.users.v1')!) as { email: string }[]
    window.localStorage.setItem('rewoven.users.v1', JSON.stringify(stored.filter((u) => u.email === DONOR.email)))
    window.localStorage.removeItem('rewoven.session.v1')
    const before = window.localStorage.getItem('rewoven.donations.v1')
    expect((await mockApi.login(ADMIN)).role).toBe('admin')
    expect(window.localStorage.getItem('rewoven.donations.v1')).toBe(before)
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
