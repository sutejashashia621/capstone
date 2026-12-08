import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../services/api'
import { createHttpApi } from '../services/httpApi'
import { mockApi } from '../services/mockApi'
import type { Donation, Role, StaffDonationFilter } from '../types'
import { LIST_SIZE, byPickup, computeDonorStats, dashboardKindFor, loadDashboard, type DashboardApi } from './dashboard'

// The data tests below use the in-browser MOCK API (mock-only); the "same through the HTTP adapter"
// tests run the real HTTP adapter against a fake server backed by that mock. Neither touches the real
// backend: the real dashboards are exercised by the real-backend end-to-end run (e2e-http.mjs).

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
  timers = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void) => { fn(); return 0 }) as never)
})
afterAll(() => timers.mockRestore())
beforeEach(() => {
  vi.stubGlobal('window', { localStorage: memoryStorage(), sessionStorage: memoryStorage() })
})

const ACCOUNTS = {
  donor: { email: 'meera.iyer@clothrelay.test', password: 'demo1234', remember: true },
  admin: { email: 'admin@clothrelay.test', password: 'admin1234', remember: true },
  pickup_staff: { email: 'staff@clothrelay.test', password: 'staff1234', remember: true },
} as const
const signIn = async (role: keyof typeof ACCOUNTS) => { await mockApi.login(ACCOUNTS[role]) }
const ids = (donations: Donation[]) => donations.map((d) => d.id)

describe('which dashboard each role gets', () => {
  it.each([
    ['donor', 'donor'],
    ['pickup_staff', 'staff'],
    ['admin', 'admin'],
    ['recipient_org', 'donor'],
    [undefined, 'donor'],
  ] as [Role | undefined, string][])('%s -> %s', (role, kind) => {
    expect(dashboardKindFor(role)).toBe(kind)
  })
})

describe('donor dashboard: their own donation overview', () => {
  it('summarises the donor’s own donations, newest first, with the figures the page already showed', async () => {
    await signIn('donor')
    const data = await loadDashboard('donor', mockApi)
    expect(ids(data.donations)).toEqual(['DON-1004', 'DON-1003', 'DON-1002', 'DON-1001'])
    expect(ids(data.recent)).toEqual(['DON-1004', 'DON-1003', 'DON-1002', 'DON-1001'])
    expect(data.stats).toEqual({ total: 4, pendingPickups: 3, completed: 1, itemsShared: 5 })
  })

  it('shows no donor-contact data and makes no staff request', async () => {
    await signIn('donor')
    const spy = vi.fn(mockApi.listStaffDonations)
    const data = await loadDashboard('donor', { getDonations: mockApi.getDonations, listStaffDonations: spy })
    expect(spy).not.toHaveBeenCalled()
    for (const donation of data.donations) expect(donation).not.toHaveProperty('donor')
  })

  it('counts only delivered items as shared, and nothing when there are no donations', () => {
    expect(computeDonorStats([])).toEqual({ total: 0, pendingPickups: 0, completed: 0, itemsShared: 0 })
  })
})

describe('pickup staff dashboard: pickups and deliveries', () => {
  it('shows what is waiting to be collected and delivered, with real counts', async () => {
    await signIn('pickup_staff')
    const data = await loadDashboard('staff', mockApi)
    expect(data.counts).toEqual({ Submitted: 1, Verified: 0, 'Pickup Assigned': 1, 'Picked Up': 1, Delivered: 1 })
    expect(ids(data.toCollect.rows)).toEqual(['DON-1003'])
    expect(data.toCollect.total).toBe(1)
    expect(ids(data.toDeliver.rows)).toEqual(['DON-1002'])
    expect(data.toDeliver.total).toBe(1)
  })

  it('includes the donor’s contact on each row, so a pickup can be arranged', async () => {
    await signIn('pickup_staff')
    const data = await loadDashboard('staff', mockApi)
    expect(data.toCollect.rows[0]!.donor).toEqual({ fullName: 'Meera Iyer', phone: '+91 98450 27193' })
  })

  it('lists pickups soonest first (date, then time slot), not in creation order', async () => {
    const make = (id: string, date: string, slot: Donation['pickup']['timeSlot']) =>
      ({ id, pickup: { preferredDate: date, timeSlot: slot } }) as Donation
    const late = make('DON-1', '2026-11-03', 'Morning (8:00 – 11:00)')
    const evening = make('DON-2', '2026-11-01', 'Evening (16:00 – 19:00)')
    const morning = make('DON-3', '2026-11-01', 'Morning (8:00 – 11:00)')
    const sameB = make('DON-5', '2026-11-01', 'Morning (8:00 – 11:00)')
    expect([late, evening, sameB, morning].sort(byPickup).map((d) => d.id)).toEqual(['DON-3', 'DON-5', 'DON-2', 'DON-1'])
  })

  it('puts the soonest pickup first on the dashboard itself, whatever order the server returns', async () => {
    const slot = 'Morning (8:00 \u2013 11:00)' as const
    const unsorted = [
      { id: 'DON-1', pickup: { preferredDate: '2026-11-09', timeSlot: slot } },
      { id: 'DON-2', pickup: { preferredDate: '2026-11-02', timeSlot: slot } },
      { id: 'DON-3', pickup: { preferredDate: '2026-11-05', timeSlot: slot } },
    ] as Donation[]
    const counts = { Submitted: 0, Verified: 0, 'Pickup Assigned': 3, 'Picked Up': 0, Delivered: 0 }
    const api: DashboardApi = {
      getDonations: async () => [],
      listStaffDonations: async () => ({ donations: unsorted, total: 3, counts }),
    }
    expect(ids((await loadDashboard('staff', api)).toCollect.rows)).toEqual(['DON-2', 'DON-3', 'DON-1'])
  })

  it('shows only the first few rows but reports the true total', async () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ id: `DON-${i}`, pickup: { preferredDate: `2026-11-0${i + 1}`, timeSlot: 'Morning (8:00 – 11:00)' } }) as Donation)
    const counts = { Submitted: 0, Verified: 0, 'Pickup Assigned': 8, 'Picked Up': 8, Delivered: 0 }
    const calls: StaffDonationFilter[] = []
    const api: DashboardApi = {
      getDonations: async () => [],
      listStaffDonations: async (filter = {}) => { calls.push(filter); return { donations: many, total: 8, counts } },
    }
    const data = await loadDashboard('staff', api)
    expect(data.toCollect.rows).toHaveLength(LIST_SIZE)
    expect(data.toCollect.total).toBe(8)
    expect(calls).toEqual([{ status: 'Pickup Assigned', limit: 100 }, { status: 'Picked Up', limit: 100 }])
  })
})

describe('admin dashboard: overall operational statistics', () => {
  it('reports totals per stage and what needs attention, from the server’s own counts', async () => {
    await signIn('admin')
    const data = await loadDashboard('admin', mockApi)
    expect(data.total).toBe(4)
    expect(data.counts).toEqual({ Submitted: 1, Verified: 0, 'Pickup Assigned': 1, 'Picked Up': 1, Delivered: 1 })
    expect(ids(data.toVerify.rows)).toEqual(['DON-1004'])
    expect(data.toVerify.total).toBe(1)
    expect(data.toAssign).toEqual({ rows: [], total: 0 })
  })

  it('defines the total as the sum of the stage counts, never an estimate', async () => {
    const counts = { Submitted: 3, Verified: 2, 'Pickup Assigned': 4, 'Picked Up': 1, Delivered: 10 }
    const api: DashboardApi = { getDonations: async () => [], listStaffDonations: async () => ({ donations: [], total: 0, counts }) }
    expect((await loadDashboard('admin', api)).total).toBe(20)
  })

  it('asks only for the few rows it will show', async () => {
    const calls: StaffDonationFilter[] = []
    const api: DashboardApi = {
      getDonations: async () => [],
      listStaffDonations: async (filter = {}) => { calls.push(filter); return { donations: [], total: 0, counts: { Submitted: 0, Verified: 0, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 } } },
    }
    await loadDashboard('admin', api)
    expect(calls).toEqual([{ status: 'Submitted', limit: LIST_SIZE }, { status: 'Verified', limit: LIST_SIZE }])
  })

  it('exposes no figures the API cannot answer exactly (no invented item or time metrics)', async () => {
    await signIn('admin')
    expect(Object.keys(await loadDashboard('admin', mockApi)).sort()).toEqual(['counts', 'kind', 'toAssign', 'toVerify', 'total'])
  })
})

describe('consistent behaviour in mock and HTTP modes', () => {
  /** A fake server for the real HTTP adapter, answering from the mock API signed in as `role`. */
  function httpApiBackedByMock(): DashboardApi {
    const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      try {
        if (url.pathname === '/api/v1/donations') return json({ donations: await mockApi.getDonations() })
        if (url.pathname === '/api/v1/staff/donations') {
          const status = url.searchParams.get('status') as StaffDonationFilter['status'] | null
          const limit = url.searchParams.get('limit')
          return json(await mockApi.listStaffDonations({ ...(status ? { status } : {}), ...(limit ? { limit: Number(limit) } : {}) }))
        }
        return new Response('{}', { status: 404 })
      } catch (error) {
        // A real server answers a refusal with an HTTP error response carrying the error code.
        if (error instanceof ApiError) {
          const status = error.code === 'forbidden' ? 403 : error.code === 'unauthenticated' ? 401 : 400
          return new Response(JSON.stringify({ code: error.code, message: error.message }), { status, headers: { 'Content-Type': 'application/json' } })
        }
        throw error
      }
    }) as typeof fetch
    return createHttpApi({ baseUrl: '', fetchImpl })
  }

  it.each(['donor', 'pickup_staff', 'admin'] as const)('the %s dashboard is identical through the mock and the HTTP adapter', async (role) => {
    await signIn(role)
    const kind = dashboardKindFor(role)
    const viaMock = await loadDashboard(kind, mockApi)
    const viaHttp = await loadDashboard(kind, httpApiBackedByMock())
    expect(viaHttp).toEqual(viaMock)
  })

  it('shows an error instead of fabricating numbers when the API fails', async () => {
    const failing: DashboardApi = {
      getDonations: async () => { throw new Error('boom') },
      listStaffDonations: async () => { throw new Error('boom') },
    }
    for (const kind of ['donor', 'staff', 'admin'] as const) await expect(loadDashboard(kind, failing)).rejects.toThrow('boom')
  })

  it('refuses staff data to a donor, in both adapters, rather than showing it', async () => {
    await signIn('donor')
    await expect(loadDashboard('admin', mockApi)).rejects.toMatchObject({ code: 'forbidden' })
    await expect(loadDashboard('staff', httpApiBackedByMock())).rejects.toMatchObject({ code: 'forbidden' })
  })
})
