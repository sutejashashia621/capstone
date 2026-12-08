import { beforeEach, describe, expect, it } from 'vitest'
import { browser, buildApp, prisma, resetAuthData, sessionCookie, signUp, validAddress, validSignup } from './helpers.js'

const app = buildApp()

beforeEach(resetAuthData)

const profile = (overrides: object = {}) => ({
  fullName: 'Meera I.',
  email: 'meera@example.com',
  phone: '9876543210',
  defaultAddress: validAddress,
  ...overrides,
})

describe('GET /auth/me', () => {
  it('returns the signed-in user only', async () => {
    const { client } = await signUp(app)
    const res = await client.get('/api/v1/auth/me')
    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('meera@example.com')
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i)
  })
})

describe('PATCH /users/me', () => {
  it('updates the profile and default address', async () => {
    const { client } = await signUp(app)
    const res = await client.patch('/api/v1/users/me', profile())
    expect(res.status).toBe(200)
    expect(res.body.user).toMatchObject({ fullName: 'Meera I.', phone: '9876543210', defaultAddress: validAddress })
    expect((await client.get('/api/v1/auth/me')).body.user.defaultAddress).toEqual(validAddress)
  })

  it('clears the address with null', async () => {
    const { client } = await signUp(app)
    await client.patch('/api/v1/users/me', profile())
    const res = await client.patch('/api/v1/users/me', profile({ defaultAddress: null }))
    expect(res.body.user.defaultAddress).toBeNull()
    const row = await prisma.user.findFirstOrThrow()
    expect([row.addressHouse, row.addressPincode]).toEqual([null, null])
  })

  it('lets the user change their email and then sign in with it', async () => {
    const { client } = await signUp(app)
    await client.patch('/api/v1/users/me', profile({ email: 'New@Example.com', currentPassword: validSignup.password }))
    const login = await browser(app).post('/api/v1/auth/login', { email: 'new@example.com', password: validSignup.password })
    expect(login.status).toBe(200)
  })

  it('rejects an email that belongs to another account', async () => {
    await signUp(app, { email: 'other@example.com', fullName: 'Other Person' })
    const { client } = await signUp(app)
    const res = await client.patch('/api/v1/users/me', profile({ email: 'other@example.com', currentPassword: validSignup.password }))
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('email_taken')
    expect((await client.get('/api/v1/auth/me')).body.user.email).toBe('meera@example.com')
  })

  it('validates profile and address fields', async () => {
    const { client } = await signUp(app)
    const res = await client.patch(
      '/api/v1/users/me',
      profile({
        fullName: '',
        phone: 'abc',
        defaultAddress: { house: 'x', area: '', city: '', state: 'Atlantis', pincode: '12' },
      }),
    )
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fieldErrors).sort()).toEqual([
      'defaultAddress.area',
      'defaultAddress.city',
      'defaultAddress.house',
      'defaultAddress.pincode',
      'defaultAddress.state',
      'fullName',
      'phone',
    ])
  })

  it('refuses fields a user must not control (role, id, password hash)', async () => {
    const { client } = await signUp(app)
    for (const extra of [{ role: 'ADMIN' }, { id: 'someone-else' }, { passwordHash: 'x' }]) {
      const res = await client.patch('/api/v1/users/me', profile(extra))
      expect(res.status).toBe(400)
    }
    expect((await prisma.user.findFirstOrThrow()).role).toBe('DONOR')
  })

  it('only ever changes the caller’s own record', async () => {
    const a = await signUp(app, { email: 'a@example.com', fullName: 'Alice A' })
    const b = await signUp(app, { email: 'b@example.com', fullName: 'Bob B' })
    await a.client.patch('/api/v1/users/me', profile({ email: 'a@example.com', fullName: 'Alice Changed' }))
    const rows = await prisma.user.findMany({ orderBy: { email: 'asc' } })
    expect(rows.map((r) => r.fullName)).toEqual(['Alice Changed', 'Bob B'])
    expect((await b.client.get('/api/v1/auth/me')).body.user.fullName).toBe('Bob B')
  })
})

describe('POST /auth/password/change', () => {
  const change = { currentPassword: validSignup.password, newPassword: 'N3wPassword!' }

  it('changes the password; the old one stops working and the new one works', async () => {
    const { client } = await signUp(app)
    const res = await client.post('/api/v1/auth/password/change', change)
    expect(res.status).toBe(204)

    const fresh = browser(app)
    expect((await fresh.post('/api/v1/auth/login', { email: validSignup.email, password: validSignup.password })).status).toBe(401)
    expect((await fresh.post('/api/v1/auth/login', { email: validSignup.email, password: change.newPassword })).status).toBe(200)
  })

  it('rejects a wrong current password and leaves the password unchanged', async () => {
    const { client } = await signUp(app)
    const before = (await prisma.user.findFirstOrThrow()).passwordHash
    const res = await client.post('/api/v1/auth/password/change', { ...change, currentPassword: 'Nope12345' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ code: 'invalid_credentials', message: 'Your current password is incorrect.' })
    expect((await prisma.user.findFirstOrThrow()).passwordHash).toBe(before)
  })

  it('enforces the password policy on the new password', async () => {
    const { client } = await signUp(app)
    const res = await client.post('/api/v1/auth/password/change', { ...change, newPassword: 'weak' })
    expect(res.status).toBe(400)
    expect(res.body.fieldErrors.newPassword).toBeDefined()
  })

  it('signs out every other device but keeps the current one', async () => {
    const { client } = await signUp(app)
    const other = browser(app)
    await other.post('/api/v1/auth/login', { email: validSignup.email, password: validSignup.password })
    expect((await other.get('/api/v1/auth/me')).status).toBe(200)

    await client.post('/api/v1/auth/password/change', change)
    expect((await client.get('/api/v1/auth/me')).status).toBe(200)
    expect((await other.get('/api/v1/auth/me')).status).toBe(401)
  })

  it('does not affect other users’ sessions or passwords', async () => {
    const a = await signUp(app, { email: 'a@example.com', fullName: 'Alice A' })
    const b = await signUp(app, { email: 'b@example.com', fullName: 'Bob B' })
    await a.client.post('/api/v1/auth/password/change', change)
    expect((await b.client.get('/api/v1/auth/me')).status).toBe(200)
    const login = await browser(app).post('/api/v1/auth/login', { email: 'b@example.com', password: validSignup.password })
    expect(login.status).toBe(200)
    expect(sessionCookie(login)).toBeDefined()
  })
})
