import express from 'express'
import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppError } from '../src/lib/errors.js'
import { requireRole } from '../src/middleware/requireAuth.js'
import { cookieConfig, setSessionCookie } from '../src/modules/auth/cookies.js'
import { COOKIE_NAME, ORIGIN, browser, buildApp, cookieValue, prisma, relaxedLimits, resetAuthData, sessionCookie, signUp, validSignup } from './helpers.js'

beforeEach(resetAuthData)

describe('CSRF / origin checks', () => {
  const app = buildApp()

  it('rejects state-changing requests from a foreign origin', async () => {
    const res = await request(app).post('/api/v1/auth/signup').set('Origin', 'https://evil.example').send(validSignup)
    expect(res.status).toBe(403)
    expect(res.body.code).toBe('forbidden')
    expect(await prisma.user.count()).toBe(0)
  })

  it('rejects cookie-carrying requests with no Origin header', async () => {
    const { res } = await signUp(app)
    const cookie = sessionCookie(res)!.split(';')[0]!
    const forged = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie)
    expect(forged.status).toBe(403)
    expect(await prisma.session.count()).toBe(1)
  })

  it('still accepts non-browser requests without a cookie or Origin', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'x@example.com', password: 'whatever1' })
    expect(res.status).toBe(401)
  })

  it('does not apply to safe methods', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example')
    expect(res.status).toBe(200)
  })
})

describe('CORS and headers', () => {
  const app = buildApp()

  it('allows credentials for the configured origin only', async () => {
    const ok = await request(app).get('/api/v1/health').set('Origin', ORIGIN)
    expect(ok.headers['access-control-allow-origin']).toBe(ORIGIN)
    expect(ok.headers['access-control-allow-credentials']).toBe('true')
    const bad = await request(app).get('/api/v1/health').set('Origin', 'https://evil.example')
    expect(bad.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('sends security headers and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health')
    expect(res.headers['x-powered-by']).toBeUndefined()
    expect(res.headers['x-content-type-options']).toBe('nosniff')
  })
})

describe('rate limiting', () => {
  it('blocks repeated failed logins for one account with the standard error shape', async () => {
    const app = buildApp({ rateLimits: { ...relaxedLimits, loginFailures: { windowMs: 60_000, max: 3 } } })
    await signUp(app)
    const client = browser(app)
    const attempt = () => client.post('/api/v1/auth/login', { email: validSignup.email, password: 'Wrong12345' })
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401)
    const blocked = await attempt()
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
    expect(blocked.headers['retry-after']).toBeDefined()
    // Even the right password is refused while blocked, but another account is unaffected.
    expect((await client.post('/api/v1/auth/login', { email: validSignup.email, password: validSignup.password })).status).toBe(429)
    expect((await client.post('/api/v1/auth/login', { email: 'other@example.com', password: 'Wrong12345' })).status).toBe(401)
  })

  it('does not count successful logins against the failure limit', async () => {
    const app = buildApp({ rateLimits: { ...relaxedLimits, loginFailures: { windowMs: 60_000, max: 2 } } })
    await signUp(app)
    const client = browser(app)
    for (let i = 0; i < 5; i++) {
      expect((await client.post('/api/v1/auth/login', { email: validSignup.email, password: validSignup.password })).status).toBe(200)
    }
  })

  it('limits signups per IP', async () => {
    const app = buildApp({ rateLimits: { ...relaxedLimits, signup: { windowMs: 60_000, max: 2 } } })
    await signUp(app, { email: 'a@example.com' })
    await signUp(app, { email: 'b@example.com' })
    const { res } = await signUp(app, { email: 'c@example.com' })
    expect(res.status).toBe(429)
    expect(await prisma.user.count()).toBe(2)
  })

  it('limits password-change attempts per user', async () => {
    const app = buildApp({ rateLimits: { ...relaxedLimits, passwordChange: { windowMs: 60_000, max: 2 } } })
    const { client } = await signUp(app)
    const bad = { currentPassword: 'Wrong12345', newPassword: 'N3wPassword!' }
    expect((await client.post('/api/v1/auth/password/change', bad)).status).toBe(400)
    expect((await client.post('/api/v1/auth/password/change', bad)).status).toBe(400)
    expect((await client.post('/api/v1/auth/password/change', bad)).status).toBe(429)
  })
})

describe('authorization and error hygiene', () => {
  const app = buildApp({
    extraRoutes: (api, { requireAuth }) => {
      api.get('/_test/staff-only', requireAuth, requireRole('PICKUP_STAFF', 'ADMIN'), (_req, res) => {
        res.json({ ok: true })
      })
      api.get('/_test/boom', () => {
        throw new Error('database password is hunter2')
      })
      api.get('/_test/app-error', () => {
        throw new AppError(409, 'validation', 'Safe message.')
      })
    },
  })

  it('role guard: 401 when signed out, 403 for donors, 200 for allowed roles', async () => {
    expect((await browser(app).get('/api/v1/_test/staff-only')).status).toBe(401)
    const { client } = await signUp(app)
    const donor = await client.get('/api/v1/_test/staff-only')
    expect(donor.status).toBe(403)
    expect(donor.body.code).toBe('forbidden')

    await prisma.user.updateMany({ data: { role: 'PICKUP_STAFF' } })
    expect((await client.get('/api/v1/_test/staff-only')).status).toBe(200)
  })

  it('hides internal error details behind a generic 500', async () => {
    const res = await request(app).get('/api/v1/_test/boom')
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ code: 'internal', message: 'Something went wrong.' })
    expect(JSON.stringify(res.body)).not.toContain('hunter2')
  })

  it('passes through AppError messages unchanged', async () => {
    const res = await request(app).get('/api/v1/_test/app-error')
    expect(res.status).toBe(409)
    expect(res.body).toEqual({ code: 'validation', message: 'Safe message.' })
  })

  it('answers unknown routes with the API error shape', async () => {
    const res = await request(app).get('/api/v1/auth/nope')
    expect(res.status).toBe(404)
    expect(res.body.code).toBe('not_found')
  })

  it('never reflects a session cookie value in a response body', async () => {
    const { res } = await signUp(app)
    const token = cookieValue(sessionCookie(res)!)
    expect(JSON.stringify(res.body)).not.toContain(token)
  })
})

describe('production cookie settings', () => {
  it('uses the __Host- prefix with Secure, HttpOnly, SameSite=Lax and Path=/', async () => {
    const config = cookieConfig(true)
    expect(config.name).toBe('__Host-cr_sid')
    const tiny = express()
    tiny.get('/', (_req, res) => {
      setSessionCookie(res, config, 'token', { persistent: true, expiresAt: new Date(Date.now() + 1000) })
      res.end()
    })
    const header = (await request(tiny).get('/')).headers['set-cookie']![0]!
    expect(header).toMatch(/^__Host-cr_sid=token/)
    for (const attribute of [/Secure/i, /HttpOnly/i, /SameSite=Lax/i, /Path=\//i]) expect(header).toMatch(attribute)
    expect(header).not.toMatch(/Domain=/i)
  })

  it('uses a plain cookie name in development', () => {
    expect(cookieConfig(false)).toEqual({ name: COOKIE_NAME, secure: false })
  })
})
