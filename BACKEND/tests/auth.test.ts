import { beforeEach, describe, expect, it } from 'vitest'
import { COOKIE_NAME, browser, buildApp, cookieValue, prisma, resetAuthData, sessionCookie, signUp, validSignup } from './helpers.js'

const app = buildApp()
const DAY = 24 * 60 * 60 * 1000

beforeEach(resetAuthData)

describe('registration', () => {
  it('creates a donor account, signs the user in and never returns secrets', async () => {
    const { res } = await signUp(app)
    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({
      fullName: 'Meera Iyer',
      email: 'meera@example.com',
      phone: '+91 98765 43210',
      role: 'donor',
      defaultAddress: null,
    })
    expect(res.body.user.id).toEqual(expect.any(String))
    const text = JSON.stringify(res.body)
    expect(text).not.toMatch(/password|hash|argon/i)
    expect(sessionCookie(res)).toBeDefined()
  })

  it('stores an Argon2id hash, never the password, and normalises the email', async () => {
    await signUp(app, { email: '  Meera@Example.COM ' })
    const user = await prisma.user.findFirstOrThrow()
    expect(user.email).toBe('meera@example.com')
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    expect(user.passwordHash).not.toContain(validSignup.password)
    expect(user.role).toBe('DONOR')
  })

  it('rejects a duplicate email, case-insensitively, without creating a second account', async () => {
    await signUp(app)
    const { res } = await signUp(app, { email: 'MEERA@example.com', fullName: 'Someone Else' })
    expect(res.status).toBe(409)
    expect(res.body).toMatchObject({ code: 'email_taken' })
    expect(await prisma.user.count()).toBe(1)
  })

  // Sign-up names must be made of letters (any script) plus spaces, hyphens, apostrophes and full stops. This is the rule
  // that test helpers must respect when they invent names (see nameFromEmail in helpers.ts).
  it.each(['Meera Iyer', "Anne-Marie O'Neil", 'Zoë Müller', 'अनीता शर्मा', 'Dr. A. Rao'])('accepts the name %j', async (fullName) => {
    const { res } = await signUp(app, { fullName }, false)
    expect(res.status).toBe(201)
    expect(res.body.user.fullName).toBe(fullName)
  })

  it.each(['User u1', 'Meera 2', '1234', '_Meera', '-Meera', 'M3'])('rejects the name %j as not made of letters', async (fullName) => {
    const { res } = await signUp(app, { fullName }, false)
    expect(res.status).toBe(400)
    expect(res.body.fieldErrors.fullName).toMatch(/letters only/)
    expect(await prisma.user.count()).toBe(0)
  })

  it('validates every field with per-field messages', async () => {
    const res = await browser(app).post('/api/v1/auth/signup', {
      fullName: 'M',
      email: 'not-an-email',
      phone: '123',
      password: 'short',
    })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(Object.keys(res.body.fieldErrors).sort()).toEqual(['email', 'fullName', 'password', 'phone'])
    expect(await prisma.user.count()).toBe(0)
  })

  it('requires a letter and a number in the password', async () => {
    const res = await browser(app).post('/api/v1/auth/signup', { ...validSignup, password: 'onlyletters' })
    expect(res.status).toBe(400)
    expect(res.body.fieldErrors.password).toMatch(/letter and one number/)
  })

  it('refuses to let clients choose a role or any other field', async () => {
    const res = await browser(app).post('/api/v1/auth/signup', { ...validSignup, role: 'ADMIN' })
    expect(res.status).toBe(400)
    expect(await prisma.user.count()).toBe(0)
  })

  it('rejects malformed JSON without leaking parser details', async () => {
    const res = await browser(app).agent
      .post('/api/v1/auth/signup')
      .set('Origin', 'http://localhost:5173')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ code: 'validation', message: 'The request body is not valid JSON.' })
  })
})

describe('login', () => {
  async function registered() {
    await signUp(app)
    return browser(app)
  }

  it('signs in with correct credentials', async () => {
    const client = await registered()
    const res = await client.post('/api/v1/auth/login', { email: 'MEERA@example.com', password: validSignup.password })
    expect(res.status).toBe(200)
    expect(res.body.user.email).toBe('meera@example.com')
    expect(sessionCookie(res)).toBeDefined()
    expect((await client.get('/api/v1/auth/me')).status).toBe(200)
  })

  it('gives the same generic failure for a wrong password and an unknown email', async () => {
    const client = await registered()
    const wrong = await client.post('/api/v1/auth/login', { email: validSignup.email, password: 'Wrong1234' })
    const unknown = await client.post('/api/v1/auth/login', { email: 'nobody@example.com', password: 'Wrong1234' })
    expect(wrong.status).toBe(401)
    expect(unknown.status).toBe(401)
    expect(wrong.body).toEqual(unknown.body)
    expect(wrong.body.code).toBe('invalid_credentials')
    expect(sessionCookie(wrong)).toBeUndefined()
    expect((await client.get('/api/v1/auth/me')).status).toBe(401)
  })

  it('validates the login body', async () => {
    const res = await browser(app).post('/api/v1/auth/login', { email: 'bad', password: '' })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fieldErrors).sort()).toEqual(['email', 'password'])
  })
})

describe('session cookies and remember-me', () => {
  it('sets an HttpOnly, SameSite=Lax cookie holding an opaque token whose hash is stored', async () => {
    const { res } = await signUp(app)
    const cookie = sessionCookie(res)!
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
    expect(cookie).toMatch(/Path=\//i)

    const token = cookieValue(cookie)
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const session = await prisma.session.findFirstOrThrow()
    expect(session.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(session.tokenHash).not.toBe(token)
    expect(await prisma.session.count({ where: { tokenHash: token } })).toBe(0)
  })

  it('remember=true issues a persistent cookie and a long server-side expiry', async () => {
    await signUp(app)
    const client = browser(app)
    const res = await client.post('/api/v1/auth/login', { ...pick(validSignup), remember: true })
    const cookie = sessionCookie(res)!
    expect(cookie).toMatch(/Expires=/i)
    const session = await prisma.session.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })
    expect(session.persistent).toBe(true)
    expect(session.expiresAt.getTime() - Date.now()).toBeGreaterThan(29 * DAY)
    expect(session.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(30 * DAY)
  })

  it('remember=false issues a browser-session cookie and a short server-side expiry', async () => {
    await signUp(app)
    const client = browser(app)
    const res = await client.post('/api/v1/auth/login', { ...pick(validSignup), remember: false })
    const cookie = sessionCookie(res)!
    expect(cookie).not.toMatch(/Expires=/i)
    expect(cookie).not.toMatch(/Max-Age=/i)
    const session = await prisma.session.findFirstOrThrow({ orderBy: { createdAt: 'desc' } })
    expect(session.persistent).toBe(false)
    expect(session.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(DAY)
    expect(session.expiresAt.getTime() - Date.now()).toBeGreaterThan(23 * 60 * 60 * 1000)
  })

  it('replaces an existing session on login (no session fixation)', async () => {
    const { client } = await signUp(app)
    const before = await prisma.session.findFirstOrThrow()
    await client.post('/api/v1/auth/login', pick(validSignup))
    expect(await prisma.session.findUnique({ where: { id: before.id } })).toBeNull()
    expect(await prisma.session.count()).toBe(1)
  })
})

describe('logout, expiry and invalidation', () => {
  it('logout deletes the session, clears the cookie and blocks further access', async () => {
    const { client } = await signUp(app)
    const res = await client.post('/api/v1/auth/logout')
    expect(res.status).toBe(204)
    expect(res.headers['set-cookie']?.[0]).toMatch(new RegExp(`${COOKIE_NAME}=;`))
    expect(await prisma.session.count()).toBe(0)
    expect((await client.get('/api/v1/auth/me')).status).toBe(401)
  })

  it('logout is harmless without a session', async () => {
    expect((await browser(app).post('/api/v1/auth/logout')).status).toBe(204)
  })

  it('a replayed old cookie stops working after logout', async () => {
    const { client, res } = await signUp(app)
    const stolen = sessionCookie(res)!.split(';')[0]!
    await client.post('/api/v1/auth/logout')
    const replay = await browser(app).agent.get('/api/v1/auth/me').set('Cookie', stolen)
    expect(replay.status).toBe(401)
  })

  it('rejects an expired session and deletes it', async () => {
    const { client } = await signUp(app)
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    const res = await client.get('/api/v1/auth/me')
    expect(res.status).toBe(401)
    expect(res.body.code).toBe('unauthenticated')
    expect(await prisma.session.count()).toBe(0)
  })

  it('rejects a revoked session (row removed server-side)', async () => {
    const { client } = await signUp(app)
    await prisma.session.deleteMany()
    expect((await client.get('/api/v1/auth/me')).status).toBe(401)
  })

  it('rejects forged and tampered cookies', async () => {
    const { res } = await signUp(app)
    const real = cookieValue(sessionCookie(res)!)
    for (const value of ['forged', `${real}x`, real.slice(0, -2) + 'AA', '']) {
      const r = await browser(app).agent.get('/api/v1/auth/me').set('Cookie', `${COOKIE_NAME}=${value}`)
      expect(r.status).toBe(401)
    }
  })

  it('cleans up other expired sessions when someone logs in', async () => {
    await signUp(app)
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    await browser(app).post('/api/v1/auth/login', pick(validSignup))
    expect(await prisma.session.count()).toBe(1)
  })
})

describe('unauthenticated requests', () => {
  it.each([
    ['GET', '/api/v1/auth/me'],
    ['PATCH', '/api/v1/users/me'],
    ['POST', '/api/v1/auth/password/change'],
  ])('%s %s requires a session', async (method, url) => {
    const client = browser(app)
    const res = await (method === 'GET' ? client.get(url) : method === 'PATCH' ? client.patch(url) : client.post(url))
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ code: 'unauthenticated', message: 'Please sign in to continue.' })
  })
})

function pick(s: typeof validSignup) {
  return { email: s.email, password: s.password }
}
