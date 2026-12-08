import { describe, expect, it, vi } from 'vitest'
import type { CreateDonationInput, Donation } from '../types'
import { ApiError } from './api'
import { createHttpApi } from './httpApi'
import adapterSource from './httpApi.ts?raw'

// ---- helpers ------------------------------------------------------------------------------

interface Call {
  url: string
  method: string
  headers: Record<string, string>
  credentials: RequestCredentials | undefined
  body: BodyInit | null | undefined
  json: unknown
}

type Reply = Response | Error | ((call: Call) => Response | Error)

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** A scripted fetch: replies are consumed in order; every call is recorded. */
function scriptedFetch(...replies: Reply[]) {
  const calls: Call[] = []
  const queue = [...replies]
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers: Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>)),
      credentials: init?.credentials,
      body: init?.body,
      json: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    }
    calls.push(call)
    const next = queue.shift()
    if (next === undefined) throw new Error(`Unexpected request: ${call.method} ${call.url}`)
    const reply = typeof next === 'function' ? next(call) : next
    if (reply instanceof Error) throw reply
    return reply
  }) as typeof fetch
  return { fetchImpl, calls }
}

function build(replies: Reply[], extra: { baseUrl?: string; onSessionExpired?: () => void } = {}) {
  const scripted = scriptedFetch(...replies)
  const api = createHttpApi({ baseUrl: extra.baseUrl ?? '', fetchImpl: scripted.fetchImpl, ...(extra.onSessionExpired ? { onSessionExpired: extra.onSessionExpired } : {}) })
  return { api, ...scripted }
}

const user = {
  id: 'u1', fullName: 'Meera Iyer', email: 'meera@example.com', phone: '9876543210',
  role: 'donor', defaultAddress: null, createdAt: '2026-01-01T00:00:00.000Z',
}
const address = { house: '12 Lotus', area: 'Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' }
const donation = (overrides: Partial<Donation> = {}): Donation => ({
  id: 'DON-1005', userId: 'u1', createdAt: '2026-10-13T00:00:00.000Z',
  items: [{ type: 'Shirt', gender: 'Male', ageGroup: 'Adult', size: 'L', condition: 'Good', quantity: 2, description: '' }],
  images: [], pickup: { address, instructions: '', preferredDate: '2026-10-20', timeSlot: 'Morning (8:00 – 11:00)' },
  status: 'Submitted', timeline: [{ status: 'Submitted', at: '2026-10-13T00:00:00.000Z' }], ...overrides,
})
const input = (overrides: Partial<CreateDonationInput> = {}): CreateDonationInput => ({
  item: { type: 'Shirt', gender: 'Male', ageGroup: 'Adult', size: 'L', condition: 'Good', quantity: 2, description: 'x' },
  images: [], pickup: { address, instructions: 'ring', preferredDate: '2026-10-20', timeSlot: 'Morning (8:00 – 11:00)' }, notes: 'n', ...overrides,
})

/** A real (tiny) JPEG: its bytes, and helpers to make distinct data URLs from it. */
const decode = (base64: string): Uint8Array => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
const encode = (bytes: Uint8Array): string => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
const jpegBytes = decode('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAB//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==')
const withTag = (tag: string): Uint8Array => Uint8Array.from([...jpegBytes, ...new TextEncoder().encode(tag)])
const dataUrl = (tag = '') => `data:image/jpeg;base64,${encode(withTag(tag))}`

// ---- every request -------------------------------------------------------------------------

describe('how requests are made', () => {
  it('calls /api/v1 on the same origin by default, with cookies included and JSON headers', async () => {
    const { api, calls } = build([json(200, { user })])
    await api.login({ email: 'a@b.co', password: 'pw', remember: true })
    expect(calls[0]).toMatchObject({ url: '/api/v1/auth/login', method: 'POST', credentials: 'include' })
    expect(calls[0]!.headers).toMatchObject({ Accept: 'application/json', 'Content-Type': 'application/json' })
  })

  it('uses the configured backend origin', async () => {
    const { api, calls } = build([json(200, { user })], { baseUrl: 'https://api.example.com' })
    await api.getCurrentUser()
    expect(calls[0]!.url).toBe('https://api.example.com/api/v1/auth/me')
    expect(calls[0]!.credentials).toBe('include')
  })

  it('sends only the fields the backend accepts (it rejects unknown ones)', async () => {
    const { api, calls } = build([json(201, { user })])
    await api.signup({ fullName: 'M', email: 'a@b.co', phone: '123', password: 'pw', confirm: 'pw', terms: true } as never)
    expect(calls[0]!.json).toEqual({ fullName: 'M', email: 'a@b.co', phone: '123', password: 'pw' })
  })

  it('never stores anything in browser storage or logs credentials', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const { api } = build([json(401, { code: 'invalid_credentials', message: 'Incorrect email or password.' })])
    await expect(api.login({ email: 'a@b.co', password: 'SuperSecret1', remember: true })).rejects.toBeInstanceOf(ApiError)
    expect(spies.every((spy) => spy.mock.calls.length === 0)).toBe(true)
    spies.forEach((spy) => spy.mockRestore())
    expect(Object.keys(globalThis).some((key) => key === 'localStorage' || key === 'sessionStorage')).toBe(false)
  })
})

// ---- authentication ------------------------------------------------------------------------

describe('authentication', () => {
  it('login, signup and logout use the right routes; logout copes with an empty 204', async () => {
    const { api, calls } = build([json(200, { user }), json(201, { user }), new Response(null, { status: 204 })])
    expect((await api.login({ email: 'a@b.co', password: 'pw', remember: false })).email).toBe('meera@example.com')
    expect((await api.signup({ fullName: 'M', email: 'a@b.co', phone: '1', password: 'pw' })).id).toBe('u1')
    await expect(api.logout()).resolves.toBeUndefined()
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/v1/auth/login', 'POST /api/v1/auth/signup', 'POST /api/v1/auth/logout'])
    expect(calls[0]!.json).toEqual({ email: 'a@b.co', password: 'pw', remember: false })
  })

  it('restores the session on page load, and treats "signed out" as null rather than an error', async () => {
    const expired = vi.fn()
    const { api } = build([json(200, { user }), json(401, { code: 'unauthenticated', message: 'Please sign in to continue.' })], { onSessionExpired: expired })
    expect((await api.getCurrentUser())?.email).toBe('meera@example.com')
    expect(await api.getCurrentUser()).toBeNull()
    expect(expired).not.toHaveBeenCalled() // asking "who am I?" while signed out is not an expiry
  })

  it('does NOT report signed-out when the backend is unreachable or broken', async () => {
    const { api } = build([new TypeError('Failed to fetch'), json(500, { code: 'internal', message: 'Something went wrong.' })])
    await expect(api.getCurrentUser()).rejects.toMatchObject({ code: 'network' })
    await expect(api.getCurrentUser()).rejects.toMatchObject({ code: 'server' })
  })

  it('reports a failed login with the server’s message and does not signal an expired session', async () => {
    const expired = vi.fn()
    const { api } = build([json(401, { code: 'invalid_credentials', message: 'Incorrect email or password.' })], { onSessionExpired: expired })
    await expect(api.login({ email: 'a@b.co', password: 'bad', remember: false })).rejects.toMatchObject({ code: 'invalid_credentials', message: 'Incorrect email or password.' })
    expect(expired).not.toHaveBeenCalled()
  })

  it('signals an expired session when a signed-in call is answered 401, and still raises the error', async () => {
    const expired = vi.fn()
    const { api } = build([json(401, { code: 'unauthenticated', message: 'Please sign in to continue.' })], { onSessionExpired: expired })
    await expect(api.getDonations()).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('updates the profile with an explicit address (or null), and changes the password', async () => {
    const { api, calls } = build([json(200, { user }), json(200, { user }), new Response(null, { status: 204 })])
    await api.updateProfile({ fullName: 'M', email: 'a@b.co', phone: '1', defaultAddress: { ...address, extra: 'x' } as never })
    await api.updateProfile({ fullName: 'M', email: 'a@b.co', phone: '1', defaultAddress: null })
    await api.changePassword({ currentPassword: 'old', newPassword: 'new1pass' })
    expect(calls[0]).toMatchObject({ method: 'PATCH', url: '/api/v1/users/me' })
    expect((calls[0]!.json as { defaultAddress: object }).defaultAddress).toEqual(address)
    expect((calls[1]!.json as { defaultAddress: unknown }).defaultAddress).toBeNull()
    expect(calls[2]).toMatchObject({ method: 'POST', url: '/api/v1/auth/password/change' })
    expect(calls[2]!.json).toEqual({ currentPassword: 'old', newPassword: 'new1pass' })
  })

  it('surfaces a wrong current password and a taken email as their own codes', async () => {
    const { api } = build([
      json(400, { code: 'invalid_credentials', message: 'Your current password is incorrect.' }),
      json(409, { code: 'email_taken', message: 'That email is already used.' }),
    ])
    await expect(api.changePassword({ currentPassword: 'x', newPassword: 'y1234567' })).rejects.toMatchObject({ code: 'invalid_credentials', message: 'Your current password is incorrect.' })
    await expect(api.updateProfile({ fullName: 'M', email: 'a@b.co', phone: '1', defaultAddress: null })).rejects.toMatchObject({ code: 'email_taken' })
  })

  it('password recovery passes on how the server delivers links, and ignores an unknown value', async () => {
    const { api } = build([json(202, { accepted: true, delivery: 'none' }), json(202, { accepted: true, delivery: 'pigeon' })])
    expect(await api.requestPasswordReset('a@b.co')).toEqual({ accepted: true, delivery: 'none' })
    expect(await api.requestPasswordReset('a@b.co')).toEqual({ accepted: true })
  })

  it('password recovery request resolves { accepted: true } and passes rate limiting through', async () => {
    const { api, calls } = build([json(202, { accepted: true }), json(429, { code: 'rate_limited', message: 'Too many attempts.' })])
    expect(await api.requestPasswordReset('a@b.co')).toEqual({ accepted: true })
    expect(calls[0]).toMatchObject({ url: '/api/v1/auth/password/forgot', method: 'POST' })
    await expect(api.requestPasswordReset('a@b.co')).rejects.toMatchObject({ code: 'rate_limited' })
  })
})

// ---- donations -----------------------------------------------------------------------------

describe('reading donations', () => {
  it('lists donations and makes photo links point at the backend origin', async () => {
    const { api, calls } = build([json(200, { donations: [donation({ images: ['/api/v1/photos/p1'] })] })], { baseUrl: 'https://api.example.com' })
    const [first] = await api.getDonations()
    expect(calls[0]).toMatchObject({ method: 'GET', url: 'https://api.example.com/api/v1/donations' })
    expect(first!.id).toBe('DON-1005')
    expect(first!.images).toEqual(['https://api.example.com/api/v1/photos/p1'])
  })

  it('returns a single donation, and null (not an error) when the server says it does not exist', async () => {
    const { api, calls } = build([json(200, { donation: donation() }), json(404, { code: 'not_found', message: 'This donation could not be found.' })])
    expect((await api.getDonation('DON-1005'))?.status).toBe('Submitted')
    expect(await api.getDonation('DON-9999')).toBeNull()
    expect(calls[0]!.url).toBe('/api/v1/donations/DON-1005')
  })

  it('does not hide other failures behind null', async () => {
    const { api } = build([json(500, { code: 'internal', message: 'Something went wrong.' })])
    await expect(api.getDonation('DON-1')).rejects.toMatchObject({ code: 'server' })
  })

  it('escapes the id in the URL', async () => {
    const { api, calls } = build([json(404, { code: 'not_found', message: 'x' })])
    await api.getDonation('../auth/me')
    expect(calls[0]!.url).toBe('/api/v1/donations/..%2Fauth%2Fme')
  })
})

describe('creating a donation without photos', () => {
  it('posts one request in the backend’s shape, with no upload', async () => {
    const { api, calls } = build([json(201, { donation: donation() })])
    const created = await api.createDonation(input({ item: { ...input().item, extra: 'x' } as never }))
    expect(created.id).toBe('DON-1005')
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/donations' })
    expect(calls[0]!.json).toEqual({
      items: [{ type: 'Shirt', gender: 'Male', ageGroup: 'Adult', size: 'L', condition: 'Good', quantity: 2, description: 'x' }],
      pickup: { address, instructions: 'ring', preferredDate: '2026-10-20', timeSlot: 'Morning (8:00 – 11:00)' },
      notes: 'n',
      photoIds: [],
    })
  })
})

describe('creating a donation with photos', () => {
  const uploadReply = (...ids: string[]) => json(201, { photos: ids.map((id) => ({ id, url: `/api/v1/photos/${id}`, bytes: 1, createdAt: 'x' })) })

  it('uploads the photos as multipart first, then attaches them by id, in order', async () => {
    const { api, calls } = build([uploadReply('p1', 'p2'), json(201, { donation: donation({ images: ['/api/v1/photos/p1', '/api/v1/photos/p2'] }) })])
    const created = await api.createDonation(input({ images: [dataUrl('a'), dataUrl('b')] }))

    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/photos', credentials: 'include' })
    expect(calls[0]!.body).toBeInstanceOf(FormData)
    expect(calls[0]!.headers['Content-Type']).toBeUndefined() // the browser must set the multipart boundary
    const parts = (calls[0]!.body as FormData).getAll('photos') as File[]
    expect(parts).toHaveLength(2)
    expect(parts.map((p) => p.type)).toEqual(['image/jpeg', 'image/jpeg'])
    expect(parts.map((p) => p.name)).toEqual(['photo-1.jpg', 'photo-2.jpg'])
    expect(new Uint8Array(await parts[0]!.arrayBuffer())).toEqual(withTag('a'))

    expect((calls[1]!.json as { photoIds: string[] }).photoIds).toEqual(['p1', 'p2'])
    expect(created.images).toEqual(['/api/v1/photos/p1', '/api/v1/photos/p2'])
  })

  it('keeps photos optional: no upload request when there are none', async () => {
    const { api, calls } = build([json(201, { donation: donation() })])
    await api.createDonation(input({ images: [] }))
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/donations'])
  })

  it('refuses more than six photos before sending anything', async () => {
    const { api, calls } = build([])
    await expect(api.createDonation(input({ images: Array.from({ length: 7 }, (_, i) => dataUrl(String(i))) }))).rejects.toMatchObject({ code: 'validation', message: expect.stringMatching(/up to 6/) })
    expect(calls).toHaveLength(0)
  })

  it('refuses an unreadable photo before sending anything', async () => {
    const { api, calls } = build([])
    for (const bad of ['not a data url', 'data:image/png,plain', 'data:image/png;base64,!!!notbase64!!!']) {
      await expect(api.createDonation(input({ images: [bad] }))).rejects.toMatchObject({ code: 'validation' })
    }
    expect(calls).toHaveLength(0)
  })

  it('reports an upload the server rejects (and does not try to create the donation)', async () => {
    const { api, calls } = build([json(400, { code: 'validation', message: 'One or more photos could not be used.', fieldErrors: { 'photos.0': 'Unsupported file. Use a JPEG, PNG or WebP photo.' } })])
    await expect(api.createDonation(input({ images: [dataUrl()] }))).rejects.toMatchObject({ code: 'validation', message: 'Unsupported file. Use a JPEG, PNG or WebP photo.' })
    expect(calls).toHaveLength(1)
  })

  it('does not upload the same photos twice when the donation step is retried', async () => {
    const photos = [dataUrl('x')]
    const { api, calls } = build([uploadReply('p1'), json(500, { code: 'internal', message: 'Something went wrong.' }), json(201, { donation: donation() })])
    await expect(api.createDonation(input({ images: photos }))).rejects.toMatchObject({ code: 'server' })
    await api.createDonation(input({ images: photos }))
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/photos', '/api/v1/donations', '/api/v1/donations'])
    expect((calls[2]!.json as { photoIds: string[] }).photoIds).toEqual(['p1'])
  })

  it('uploads again, once, if the server says the earlier upload is no longer available', async () => {
    const photos = [dataUrl('y')]
    const { api, calls } = build([
      uploadReply('p1'),
      json(500, { code: 'internal', message: 'x' }),
      json(400, { code: 'validation', message: 'One or more photos are not available.', fieldErrors: { photoIds: 'One or more photos are not available. Upload them again.' } }),
      uploadReply('p2'),
      json(201, { donation: donation() }),
    ])
    await expect(api.createDonation(input({ images: photos }))).rejects.toBeInstanceOf(ApiError)
    await api.createDonation(input({ images: photos }))
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/photos', '/api/v1/donations', '/api/v1/donations', '/api/v1/photos', '/api/v1/donations'])
    expect((calls[4]!.json as { photoIds: string[] }).photoIds).toEqual(['p2'])
  })

  it('forgets uploaded photos once the donation exists, so they are never reused', async () => {
    const photos = [dataUrl('z')]
    const { api, calls } = build([uploadReply('p1'), json(201, { donation: donation() }), uploadReply('p9'), json(201, { donation: donation() })])
    await api.createDonation(input({ images: photos }))
    await api.createDonation(input({ images: photos }))
    expect(calls.map((c) => c.url)).toEqual(['/api/v1/photos', '/api/v1/donations', '/api/v1/photos', '/api/v1/donations'])
  })
})

describe('status changes are decided by the server', () => {
  it('reads the donation, then asks the server for the NEXT status', async () => {
    const { api, calls } = build([json(200, { donation: donation({ status: 'Verified' }) }), json(200, { donation: donation({ status: 'Pickup Assigned' }) })])
    const updated = await api.advanceDonationStatus('DON-1005')
    expect(calls[1]).toMatchObject({ method: 'POST', url: '/api/v1/donations/DON-1005/status' })
    expect(calls[1]!.json).toEqual({ status: 'Pickup Assigned' })
    expect(updated.status).toBe('Pickup Assigned')
  })

  it('shows the server’s refusal for a donor instead of pretending it worked', async () => {
    const { api } = build([json(200, { donation: donation() }), json(403, { code: 'forbidden', message: 'You do not have permission to do that.' })])
    await expect(api.advanceDonationStatus('DON-1005')).rejects.toMatchObject({ code: 'forbidden' })
  })

  it('does nothing for a completed donation, and says so for a missing one', async () => {
    const { api, calls } = build([json(200, { donation: donation({ status: 'Delivered' }) }), json(404, { code: 'not_found', message: 'x' })])
    expect((await api.advanceDonationStatus('DON-1001')).status).toBe('Delivered')
    expect(calls).toHaveLength(1)
    await expect(api.advanceDonationStatus('DON-404')).rejects.toMatchObject({ code: 'not_found' })
  })

  it('reports an invalid transition (e.g. a stale page) from the server', async () => {
    const { api } = build([json(200, { donation: donation({ status: 'Verified' }) }), json(409, { code: 'invalid_transition', message: 'That is not a valid next status for this donation.' })])
    await expect(api.advanceDonationStatus('DON-1005')).rejects.toMatchObject({ code: 'invalid_transition' })
  })
})

describe('staff operations (real HTTP adapter, scripted server)', () => {
  const staffDonation = (overrides: Partial<Donation> = {}) =>
    donation({ donor: { fullName: 'Meera Iyer', phone: '+91 98450 27193' }, nextAction: { status: 'Verified', permitted: true }, ...overrides })
  const list = { total: 1, counts: { Submitted: 1, Verified: 0, 'Pickup Assigned': 0, 'Picked Up': 0, Delivered: 0 } }

  it('lists the worklist from /staff/donations, with no query when unfiltered', async () => {
    const { api, calls } = build([json(200, { ...list, donations: [staffDonation()] })])
    const result = await api.listStaffDonations()
    expect(calls[0]).toMatchObject({ method: 'GET', url: '/api/v1/staff/donations', credentials: 'include' })
    expect(result.total).toBe(1)
    expect(result.counts.Submitted).toBe(1)
    expect(result.donations[0]!.donor).toEqual({ fullName: 'Meera Iyer', phone: '+91 98450 27193' })
  })

  it('sends the status filter and limit as query parameters, encoded', async () => {
    const { api, calls } = build([json(200, { ...list, donations: [] }), json(200, { ...list, donations: [] })])
    await api.listStaffDonations({ status: 'Pickup Assigned', limit: 25 })
    await api.listStaffDonations({ limit: 5 })
    expect(calls[0]!.url).toBe('/api/v1/staff/donations?status=Pickup+Assigned&limit=25')
    expect(calls[1]!.url).toBe('/api/v1/staff/donations?limit=5')
  })

  it('points photo links at the backend origin, like every other donation response', async () => {
    const { api } = build([json(200, { ...list, donations: [staffDonation({ images: ['/api/v1/photos/p1'] })] })], { baseUrl: 'https://api.example.com' })
    expect((await api.listStaffDonations()).donations[0]!.images).toEqual(['https://api.example.com/api/v1/photos/p1'])
  })

  it('shows the server’s refusal (403) to someone who is not staff, and does not signal an expired session', async () => {
    const expired = vi.fn()
    const { api } = build([json(403, { code: 'forbidden', message: 'You do not have permission to do that.' })], { onSessionExpired: expired })
    await expect(api.listStaffDonations()).rejects.toMatchObject({ code: 'forbidden' })
    expect(expired).not.toHaveBeenCalled()
  })

  it('treats an ended session on the worklist as an expired session', async () => {
    const expired = vi.fn()
    const { api } = build([json(401, { code: 'unauthenticated', message: 'Please sign in to continue.' })], { onSessionExpired: expired })
    await expect(api.listStaffDonations()).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('advances using the stage the SERVER names in nextAction', async () => {
    const { api, calls } = build([
      json(200, { donation: staffDonation({ status: 'Verified', nextAction: { status: 'Pickup Assigned', permitted: true } }) }),
      json(200, { donation: staffDonation({ status: 'Pickup Assigned', nextAction: { status: 'Picked Up', permitted: true } }) }),
    ])
    const updated = await api.advanceDonationStatus('DON-1005')
    expect(calls[1]!.json).toEqual({ status: 'Pickup Assigned' })
    expect(updated.nextAction).toEqual({ status: 'Picked Up', permitted: true })
  })

  it('follows the server even when its answer differs from the usual order', async () => {
    const { api, calls } = build([
      json(200, { donation: staffDonation({ status: 'Submitted', nextAction: { status: 'Pickup Assigned', permitted: true } }) }),
      json(200, { donation: staffDonation({ status: 'Pickup Assigned' }) }),
    ])
    await api.advanceDonationStatus('DON-1')
    expect(calls[1]!.json).toEqual({ status: 'Pickup Assigned' })
  })

  it('makes no request when the server says there is nothing further to do, whatever the status', async () => {
    const { api, calls } = build([json(200, { donation: staffDonation({ status: 'Submitted', nextAction: null }) })])
    expect((await api.advanceDonationStatus('DON-1')).status).toBe('Submitted')
    expect(calls).toHaveLength(1)
  })

  it('sends the recipient organisation only when the next stage is Delivered', async () => {
    const { api, calls } = build([
      json(200, { donation: staffDonation({ status: 'Picked Up', nextAction: { status: 'Delivered', permitted: true } }) }),
      json(200, { donation: staffDonation({ status: 'Delivered', nextAction: null }) }),
      json(200, { donation: staffDonation({ status: 'Submitted' }) }),
      json(200, { donation: staffDonation({ status: 'Verified', nextAction: { status: 'Pickup Assigned', permitted: true } }) }),
    ])
    await api.advanceDonationStatus('DON-1', { recipientOrganisation: 'Asha Foundation' })
    expect(calls[1]!.json).toEqual({ status: 'Delivered', recipientOrganisation: 'Asha Foundation' })
    await api.advanceDonationStatus('DON-2', { recipientOrganisation: 'Should not be sent' })
    expect(calls[3]!.json).toEqual({ status: 'Verified' })
  })

  it('passes a missing recipient to the server, which rejects it, and shows the server’s message', async () => {
    const { api, calls } = build([
      json(200, { donation: staffDonation({ status: 'Picked Up', nextAction: { status: 'Delivered', permitted: true } }) }),
      json(400, { code: 'validation', message: 'Please check the highlighted fields.', fieldErrors: { recipientOrganisation: 'Enter the recipient organisation.' } }),
    ])
    await expect(api.advanceDonationStatus('DON-1')).rejects.toMatchObject({ code: 'validation', message: 'Enter the recipient organisation.' })
    expect(calls[1]!.json).toEqual({ status: 'Delivered' })
  })

  it('makes no change request for a delivered donation (nextAction is null)', async () => {
    const { api, calls } = build([json(200, { donation: staffDonation({ status: 'Delivered', nextAction: null }) })])
    expect((await api.advanceDonationStatus('DON-1')).status).toBe('Delivered')
    expect(calls).toHaveLength(1)
  })

  it('still asks the server even when nextAction says the role is not permitted, so the server remains the authority', async () => {
    const { api, calls } = build([
      json(200, { donation: staffDonation({ nextAction: { status: 'Verified', permitted: false } }) }),
      json(403, { code: 'forbidden', message: 'You do not have permission to do that.' }),
    ])
    await expect(api.advanceDonationStatus('DON-1')).rejects.toMatchObject({ code: 'forbidden' })
    expect(calls).toHaveLength(2)
  })

  it('does not invent donor contact for donors: a donor response has none and none is added', async () => {
    const { api } = build([json(200, { donation: donation() })])
    const mine = await api.getDonation('DON-1005')
    expect(mine).not.toHaveProperty('donor')
    expect(mine).not.toHaveProperty('nextAction')
  })
})

describe('returning a donation to its previous stage (real HTTP adapter, scripted server)', () => {
  const reverted = (overrides: Partial<Donation> = {}) =>
    donation({ status: 'Verified', nextAction: { status: 'Pickup Assigned', permitted: true }, previousAction: { status: 'Submitted', permitted: true }, ...overrides })

  it('posts the confirmed stage to /revert, in a single request (it must not re-read the donation first)', async () => {
    const { api, calls } = build([json(200, { donation: reverted() })])
    const updated = await api.revertDonationStatus('DON-1005', { expectedStatus: 'Pickup Assigned', reason: '  Wrong donation  ' })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/donations/DON-1005/revert', credentials: 'include' })
    expect(calls[0]!.json).toEqual({ expectedStatus: 'Pickup Assigned', reason: 'Wrong donation' })
    expect(updated.status).toBe('Verified')
  })

  it('omits an empty reason, and sends nothing else', async () => {
    const { api, calls } = build([json(200, { donation: reverted() }), json(200, { donation: reverted() })])
    await api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })
    await api.revertDonationStatus('DON-1', { expectedStatus: 'Verified', reason: '   ' })
    expect(calls[0]!.json).toEqual({ expectedStatus: 'Verified' })
    expect(calls[1]!.json).toEqual({ expectedStatus: 'Verified' })
  })

  it('escapes the id and resolves photo links, like every other donation response', async () => {
    const { api, calls } = build([json(200, { donation: reverted({ images: ['/api/v1/photos/p1'] }) })], { baseUrl: 'https://api.example.com' })
    const updated = await api.revertDonationStatus('../x', { expectedStatus: 'Verified' })
    expect(calls[0]!.url).toBe('https://api.example.com/api/v1/donations/..%2Fx/revert')
    expect(updated.images).toEqual(['https://api.example.com/api/v1/photos/p1'])
  })

  it('keeps the correction on the timeline it returns', async () => {
    const timeline = [
      { status: 'Submitted' as const, at: '2026-10-01T00:00:00Z' },
      { status: 'Verified' as const, at: '2026-10-02T00:00:00Z' },
      { status: 'Submitted' as const, at: '2026-10-03T00:00:00Z', note: 'Returned to Submitted from Verified by an administrator', revertedFrom: 'Verified' as const },
    ]
    const { api } = build([json(200, { donation: reverted({ status: 'Submitted', timeline }) })])
    expect((await api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })).timeline).toEqual(timeline)
  })

  it('shows the server’s refusal for non-administrators (403) without treating it as an expired session', async () => {
    const expired = vi.fn()
    const { api } = build([json(403, { code: 'forbidden', message: 'You do not have permission to do that.' })], { onSessionExpired: expired })
    await expect(api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })).rejects.toMatchObject({ code: 'forbidden' })
    expect(expired).not.toHaveBeenCalled()
  })

  it('passes a stale-page refusal (409) through with the server’s explanation', async () => {
    const message = 'This donation is now "Pickup Assigned", not "Verified". Refresh the page and review it before returning it to a previous stage.'
    const { api } = build([json(409, { code: 'invalid_transition', message })])
    await expect(api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })).rejects.toMatchObject({ code: 'invalid_transition', message })
  })

  it('treats an ended session as expired', async () => {
    const expired = vi.fn()
    const { api } = build([json(401, { code: 'unauthenticated', message: 'Please sign in to continue.' })], { onSessionExpired: expired })
    await expect(api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })).rejects.toMatchObject({ code: 'unauthenticated' })
    expect(expired).toHaveBeenCalledTimes(1)
  })

  it('does not apply anything locally: a network failure is an error, not a pretend success', async () => {
    const { api } = build([new TypeError('Failed to fetch')])
    await expect(api.revertDonationStatus('DON-1', { expectedStatus: 'Verified' })).rejects.toMatchObject({ code: 'network' })
  })
})

// ---- contact -------------------------------------------------------------------------------

describe('contact', () => {
  it('posts the four fields and returns the reference', async () => {
    const { api, calls } = build([json(201, { reference: 'MSG-482913' })])
    expect(await api.submitContact({ name: 'A', email: 'a@b.co', subject: 'Hi there', message: 'A long enough message.', extra: 1 } as never)).toEqual({ reference: 'MSG-482913' })
    expect(calls[0]).toMatchObject({ method: 'POST', url: '/api/v1/contact' })
    expect(calls[0]!.json).toEqual({ name: 'A', email: 'a@b.co', subject: 'Hi there', message: 'A long enough message.' })
  })

  it('turns a validation failure into a readable message', async () => {
    const { api } = build([json(400, { code: 'validation', message: 'Please check the highlighted fields.', fieldErrors: { message: 'Tell us a little more (15+ characters).' } })])
    await expect(api.submitContact({ name: 'A', email: 'a@b.co', subject: 'Hi there', message: 'short' })).rejects.toMatchObject({
      code: 'validation', message: 'Tell us a little more (15+ characters).', fieldErrors: { message: 'Tell us a little more (15+ characters).' },
    })
  })
})

// ---- failures ------------------------------------------------------------------------------

describe('failures are reported, never hidden', () => {
  it('maps a network failure to a clear error', async () => {
    const { api } = build([new TypeError('Failed to fetch')])
    await expect(api.getDonations()).rejects.toMatchObject({ code: 'network', message: expect.stringMatching(/Could not reach the server/) })
  })

  it('maps a timeout to a clear error', async () => {
    const hang = ((_: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))) as typeof fetch
    const api = createHttpApi({ baseUrl: '', fetchImpl: hang, timeoutMs: 20 })
    await expect(api.getDonations()).rejects.toMatchObject({ code: 'network', message: expect.stringMatching(/too long/) })
  })

  it.each([
    [429, { code: 'rate_limited', message: 'Too many attempts. Please wait a few minutes and try again.' }, 'rate_limited'],
    [403, { code: 'forbidden', message: 'You do not have permission to do that.' }, 'forbidden'],
    [409, { code: 'conflict', message: 'x' }, 'conflict'],
    [500, { code: 'internal', message: 'Something went wrong.' }, 'server'],
  ])('maps HTTP %i with %j to %s', async (status, body, code) => {
    const { api } = build([json(status, body)])
    await expect(api.getDonations()).rejects.toMatchObject({ code })
  })

  it('copes with error responses that are not JSON (a proxy’s HTML 502) without echoing them', async () => {
    const { api } = build([new Response('<html><body>502 Bad Gateway at secret-host.internal</body></html>', { status: 502 })])
    const error = (await api.getDonations().catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.code).toBe('server')
    expect(error.message).not.toMatch(/secret-host|html|502/i)
  })

  it('copes with a success response that is not JSON', async () => {
    const { api } = build([new Response('<html></html>', { status: 200 })])
    await expect(api.getDonations()).rejects.toMatchObject({ code: 'server' })
  })

  it('falls back to a status-based error for unknown error codes', async () => {
    const { api } = build([json(418, { code: 'teapot', message: 'secret internals' })])
    const error = (await api.getDonations().catch((e: unknown) => e)) as ApiError
    expect(error.code).toBe('server')
    expect(error.message).not.toMatch(/secret internals/)
  })

  it('never serves mock data: the adapter does not import the mock API, seed data or browser storage', () => {
    const imports = adapterSource.split('\n').filter((line) => line.startsWith('import '))
    expect(imports.some((line) => /mockApi|\/seed|lib\/storage/.test(line))).toBe(false)
    expect(adapterSource).not.toMatch(/\b(localStorage|sessionStorage)\s*[.[]/)
  })
})
