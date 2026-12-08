import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hashResetToken, hashToken } from '../src/lib/tokens.js'
import type { PrismaClient } from '../src/generated/prisma/client.js'
import { createConsoleMailer, createUnconfiguredMailer, type Mailer } from '../src/modules/recovery/mailer.js'
import { createRecoveryService } from '../src/modules/recovery/service.js'
import {
  browser, buildApp, cookieValue, mailbox, memoryMailer, nameFromEmail, prisma, relaxedLimits, resetAuthData, sessionCookie, signUp, tokenOf, validSignup,
} from './helpers.js'

const app = buildApp()
const NEW_PASSWORD = 'Br4ndNewPass'
const EMAIL = validSignup.email

const forgot = (email: unknown, application = app) => browser(application).post('/api/v1/auth/password/forgot', { email })
const reset = (token: unknown, newPassword: unknown = NEW_PASSWORD, application = app) =>
  browser(application).post('/api/v1/auth/password/reset', { token, newPassword })
const login = (password: string, email = EMAIL) => browser(app).post('/api/v1/auth/login', { email, password })

/** Registers the standard test user and returns a fresh reset token for them. */
async function accountWithToken(email = EMAIL) {
  await signUp(app, { email, fullName: nameFromEmail(email) })
  mailbox.clear()
  expect((await forgot(email)).status).toBe(202)
  return tokenOf(mailbox.sent.at(-1)!)
}

beforeEach(resetAuthData)
afterEach(() => vi.restoreAllMocks())

describe('requesting a reset', () => {
  it('accepts a request for an existing account and delivers one link', async () => {
    await signUp(app)
    mailbox.clear()
    const res = await forgot(EMAIL)
    expect(res.status).toBe(202)
    expect(res.body).toEqual({ accepted: true, delivery: 'none' })
    expect(mailbox.sent).toHaveLength(1)
    expect(mailbox.sent[0]!.to).toBe(EMAIL)
    expect(mailbox.sent[0]!.resetUrl).toMatch(/^http:\/\/localhost:5173\/reset-password\?token=[A-Za-z0-9_-]{43}$/)
  })

  it('gives the same answer for an address with no account, and sends nothing', async () => {
    const res = await forgot('nobody@example.com')
    expect(res.status).toBe(202)
    expect(res.body).toEqual({ accepted: true, delivery: 'none' })
    expect(mailbox.sent).toHaveLength(0)
    expect(await prisma.passwordResetToken.count()).toBe(0)
  })

  it('is indistinguishable from outside: same status, body and headers for known and unknown addresses', async () => {
    await signUp(app)
    const known = await forgot(EMAIL)
    const unknown = await forgot('nobody@example.com')
    expect(known.status).toBe(unknown.status)
    expect(known.body).toEqual(unknown.body)
    expect(known.text).toBe(unknown.text)
    const stable = (headers: Record<string, unknown>) =>
      Object.fromEntries(Object.entries(headers).filter(([key]) => !['date', 'ratelimit', 'ratelimit-policy', 'etag'].includes(key)))
    expect(stable(known.headers)).toEqual(stable(unknown.headers))
    expect(known.headers['set-cookie']).toBeUndefined()
  })

  it('says how this server delivers links (a server setting), identically for known and unknown addresses', async () => {
    await signUp(app)
    for (const delivery of ['email', 'console', 'none'] as const) {
      const configured = buildApp({ mailDelivery: delivery })
      const known = await forgot(EMAIL, configured)
      const unknown = await forgot('ghost@example.com', configured)
      expect(known.body).toEqual({ accepted: true, delivery })
      expect(unknown.body).toEqual(known.body)
    }
  })

  it('finds the account regardless of letter case or surrounding spaces', async () => {
    await signUp(app)
    mailbox.clear()
    expect((await forgot('  MEERA@Example.COM ')).status).toBe(202)
    expect(mailbox.sent).toHaveLength(1)
    expect(mailbox.sent[0]!.to).toBe(EMAIL)
  })

  it.each([['not-an-email'], [''], [null], [42], [['a@b.co']], [{}], [undefined]])('rejects a malformed address: %j', async (email) => {
    const res = await forgot(email)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(mailbox.sent).toHaveLength(0)
  })

  it('rejects unexpected properties', async () => {
    await signUp(app)
    const res = await browser(app).post('/api/v1/auth/password/forgot', { email: EMAIL, token: 'x', userId: 'y' })
    expect(res.status).toBe(400)
    expect(mailbox.sent).toHaveLength(0)
  })

  it('never puts the token, its hash or the reset link in the response', async () => {
    await signUp(app)
    mailbox.clear()
    const res = await forgot(EMAIL)
    const token = tokenOf(mailbox.sent[0]!)
    const row = await prisma.passwordResetToken.findFirstOrThrow()
    const everything = JSON.stringify({ body: res.body, headers: res.headers, text: res.text })
    for (const secret of [token, row.tokenHash, mailbox.sent[0]!.resetUrl, 'reset-password']) {
      expect(everything).not.toContain(secret)
    }
  })

  it('leaves other accounts untouched', async () => {
    await signUp(app, { email: 'other@example.com', fullName: 'Other Person' })
    await signUp(app)
    mailbox.clear()
    await forgot(EMAIL)
    expect(await prisma.passwordResetToken.count({ where: { user: { email: 'other@example.com' } } })).toBe(0)
    expect(mailbox.sent.every((mail) => mail.to === EMAIL)).toBe(true)
  })
})

describe('token generation and storage', () => {
  it('uses 256-bit random tokens: 43 URL-safe characters, never repeated', async () => {
    await signUp(app)
    const tokens: string[] = []
    for (let i = 0; i < 25; i++) {
      await forgot(EMAIL)
      tokens.push(tokenOf(mailbox.sent.at(-1)!))
    }
    expect(new Set(tokens).size).toBe(25)
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('stores only a keyed hash, never the token', async () => {
    const token = await accountWithToken()
    const rows = await prisma.passwordResetToken.findMany()
    expect(rows).toHaveLength(1)
    const [row] = rows
    expect(row!.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(row!.tokenHash).not.toBe(token)
    expect(row!.tokenHash).toBe(hashResetToken(token))
    expect(row!.tokenHash).not.toBe(createHash('sha256').update(token).digest('hex')) // keyed, not a bare hash
    expect(JSON.stringify(row)).not.toContain(token)
    expect(row!.usedAt).toBeNull()
  })

  it('keeps reset tokens and session tokens in separate hash spaces', async () => {
    const token = await accountWithToken()
    expect(hashResetToken(token)).not.toBe(hashToken(token))
    // A reset token is not a login cookie...
    expect((await browser(app).agent.get('/api/v1/auth/me').set('Cookie', `cr_sid=${token}`)).status).toBe(401)
    // ...and a session cookie is not a reset token.
    const { res } = await signUp(app, { email: 'second@example.com', fullName: 'Second User' })
    const sessionToken = cookieValue(sessionCookie(res)!)
    const attempt = await reset(sessionToken)
    expect(attempt.status).toBe(400)
    expect(attempt.body.code).toBe('invalid_token')
  })

  it('expires after an hour by default', async () => {
    await accountWithToken()
    const row = await prisma.passwordResetToken.findFirstOrThrow()
    const lifetime = row.expiresAt.getTime() - row.createdAt.getTime()
    expect(Math.abs(lifetime - 60 * 60 * 1000)).toBeLessThan(5000)
    expect(mailbox.sent[0]!.expiresAt.getTime()).toBeCloseTo(row.expiresAt.getTime(), -3)
  })

  it('keeps one live link per account: a new request retires the previous one', async () => {
    await signUp(app)
    await forgot(EMAIL)
    const first = tokenOf(mailbox.sent.at(-1)!)
    await forgot(EMAIL)
    const second = tokenOf(mailbox.sent.at(-1)!)
    expect(await prisma.passwordResetToken.count()).toBe(1)

    const stale = await reset(first)
    expect(stale.status).toBe(400)
    expect(stale.body.code).toBe('invalid_token')
    expect((await reset(second)).status).toBe(204)
  })

  it('removes long-expired rows as a side effect of new requests', async () => {
    const old = await accountWithToken('old@example.com')
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) } })
    await signUp(app, { email: 'new@example.com', fullName: 'New Person' })
    await forgot('new@example.com')
    expect(await prisma.passwordResetToken.count({ where: { tokenHash: hashResetToken(old) } })).toBe(0)
    expect(await prisma.passwordResetToken.count()).toBe(1)
  })
})

describe('completing a reset', () => {
  it('changes the password; the old one stops working and the new one works', async () => {
    const token = await accountWithToken()
    const res = await reset(token)
    expect(res.status).toBe(204)
    expect(res.text).toBe('')
    expect((await login(validSignup.password)).status).toBe(401)
    expect((await login(NEW_PASSWORD)).status).toBe(200)
    const user = await prisma.user.findFirstOrThrow()
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    expect(user.passwordHash).not.toContain(NEW_PASSWORD)
  })

  it('does not sign anyone in', async () => {
    const token = await accountWithToken()
    const res = await reset(token)
    expect(sessionCookie(res)).toBeUndefined()
    expect(res.headers['set-cookie']).toBeUndefined()
    expect(await prisma.session.count()).toBe(0)
  })

  it('marks the token as used', async () => {
    const token = await accountWithToken()
    await reset(token)
    const row = await prisma.passwordResetToken.findFirstOrThrow()
    expect(row.usedAt).not.toBeNull()
  })

  it('cannot be completed twice with the same link, and the second attempt changes nothing', async () => {
    const token = await accountWithToken()
    expect((await reset(token, NEW_PASSWORD)).status).toBe(204)
    const again = await reset(token, 'Different9Pass')
    expect(again.status).toBe(400)
    expect(again.body.code).toBe('invalid_token')
    expect((await login(NEW_PASSWORD)).status).toBe(200)
    expect((await login('Different9Pass')).status).toBe(401)
  })

  it('refuses an expired link and leaves the password alone', async () => {
    const token = await accountWithToken()
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
    const res = await reset(token)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('invalid_token')
    expect((await login(validSignup.password)).status).toBe(200)
  })

  it('still accepts a link in its last seconds', async () => {
    const token = await accountWithToken()
    await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() + 30_000) } })
    expect((await reset(token)).status).toBe(204)
  })

  it('gives one identical answer for unknown, expired, used and malformed tokens', async () => {
    const live = await accountWithToken()
    const expired = await accountWithToken('expired@example.com')
    await prisma.passwordResetToken.updateMany({ where: { user: { email: 'expired@example.com' } }, data: { expiresAt: new Date(Date.now() - 1000) } })
    const used = await accountWithToken('used@example.com')
    await reset(used)

    const bodies = []
    for (const token of ['A'.repeat(43), expired, used, 'short', 'x'.repeat(200), '!'.repeat(43), '', `${live}x`, live.slice(0, -1), "' OR 1=1 --"]) {
      const res = await reset(token)
      expect(res.status).toBe(400)
      bodies.push(res.body)
    }
    for (const body of bodies) expect(body).toEqual(bodies[0])
    expect(bodies[0]).toEqual({ code: 'invalid_token', message: 'This link is invalid or has expired. Please request a new one.' })
    expect((await reset(live)).status).toBe(204) // none of that burned the real link
  })

  it('treats a missing or non-string token as a validation error', async () => {
    for (const body of [{ newPassword: NEW_PASSWORD }, { token: null, newPassword: NEW_PASSWORD }, { token: 5, newPassword: NEW_PASSWORD }, { token: 'x'.repeat(300), newPassword: NEW_PASSWORD }]) {
      const res = await browser(app).post('/api/v1/auth/password/reset', body)
      expect(res.status).toBe(400)
      expect(res.body.code).toBe('validation')
    }
  })

  it('rejects unexpected properties (the account is decided by the token alone)', async () => {
    const token = await accountWithToken()
    for (const extra of [{ email: EMAIL }, { userId: 'x' }, { confirm: NEW_PASSWORD }]) {
      const res = await browser(app).post('/api/v1/auth/password/reset', { token, newPassword: NEW_PASSWORD, ...extra })
      expect(res.status).toBe(400)
    }
    expect((await login(validSignup.password)).status).toBe(200)
  })

  it('only the account that owns the link is affected', async () => {
    const tokenA = await accountWithToken('a@example.com')
    await signUp(app, { email: 'b@example.com', fullName: 'Bee Person' })
    await reset(tokenA)
    expect((await login(NEW_PASSWORD, 'a@example.com')).status).toBe(200)
    expect((await login(validSignup.password, 'b@example.com')).status).toBe(200)
  })

  it('lets exactly one of two simultaneous attempts win', async () => {
    const token = await accountWithToken()
    const [one, two] = await Promise.all([reset(token, 'FirstWinner1'), reset(token, 'SecondWinner2')])
    expect([one.status, two.status].sort()).toEqual([204, 400])
    const winner = one.status === 204 ? 'FirstWinner1' : 'SecondWinner2'
    const loser = one.status === 204 ? 'SecondWinner2' : 'FirstWinner1'
    expect((await login(winner)).status).toBe(200)
    expect((await login(loser)).status).toBe(401)
  })
})

/**
 * The service checks a token twice: a lookup, then an atomic claim inside the transaction. These
 * tests pause between the two steps to prove the claim itself holds when the world changes in
 * between (token used elsewhere, token expiring, two attempts racing).
 */
describe('claiming a token atomically', () => {
  /** A client whose token lookup runs `afterLookup` before returning, so a test can interleave. */
  function pausedAfterLookup(afterLookup: () => Promise<void>): PrismaClient {
    return new Proxy(prisma, {
      get(target, property) {
        if (property === 'passwordResetToken') {
          const model = target.passwordResetToken
          return new Proxy(model, {
            get(delegate, name) {
              if (name === 'findFirst') {
                return async (...args: Parameters<typeof delegate.findFirst>) => {
                  const found = await delegate.findFirst(...args)
                  await afterLookup()
                  return found
                }
              }
              const value = Reflect.get(delegate, name)
              return typeof value === 'function' ? value.bind(delegate) : value
            },
          })
        }
        const value = Reflect.get(target, property)
        return typeof value === 'function' ? value.bind(target) : value
      },
    }) as PrismaClient
  }

  const serviceWith = (client: PrismaClient) =>
    createRecoveryService({ prisma: client, mailer: memoryMailer, resetPageUrl: 'http://localhost:5173/reset-password', ttlMs: 3_600_000 })

  it('refuses a token that was used by someone else after the lookup but before the claim', async () => {
    const token = await accountWithToken()
    const service = serviceWith(
      pausedAfterLookup(async () => {
        await prisma.passwordResetToken.updateMany({ data: { usedAt: new Date() } })
      }),
    )
    await expect(service.completeReset(token, NEW_PASSWORD)).rejects.toMatchObject({ code: 'invalid_token' })
    expect((await login(validSignup.password)).status).toBe(200) // password untouched
  })

  it('refuses a token that expired after the lookup but before the claim', async () => {
    const token = await accountWithToken()
    const service = serviceWith(
      pausedAfterLookup(async () => {
        await prisma.passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })
      }),
    )
    await expect(service.completeReset(token, NEW_PASSWORD)).rejects.toMatchObject({ code: 'invalid_token' })
    expect((await login(validSignup.password)).status).toBe(200)
  })

  it('when two attempts both pass the lookup, exactly one claim succeeds', async () => {
    const token = await accountWithToken()
    let arrived = 0
    let open!: () => void
    const gate = new Promise<void>((resolve) => (open = resolve))
    const service = serviceWith(
      pausedAfterLookup(async () => {
        arrived += 1
        if (arrived === 2) open() // release both only once both have finished their lookup
        await gate
      }),
    )
    const results = await Promise.allSettled([service.completeReset(token, 'FirstWinner1'), service.completeReset(token, 'SecondWinner2')])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect(rejected.reason).toMatchObject({ code: 'invalid_token' })
    const winner = results[0]!.status === 'fulfilled' ? 'FirstWinner1' : 'SecondWinner2'
    expect((await login(winner)).status).toBe(200)
  })

  it('does not end sessions or retire links when the claim fails', async () => {
    const token = await accountWithToken()
    const { client } = await signUp(app, { email: 'bystander@example.com', fullName: 'By Stander' })
    const service = serviceWith(
      pausedAfterLookup(async () => {
        await prisma.passwordResetToken.updateMany({ data: { usedAt: new Date() } })
      }),
    )
    await expect(service.completeReset(token, NEW_PASSWORD)).rejects.toThrow()
    expect((await client.get('/api/v1/auth/me')).status).toBe(200)
  })
})

describe('password policy', () => {
  it.each([
    ['too short', 'Ab1'],
    ['no number', 'onlyletters'],
    ['no letter', '12345678'],
    ['too long', 'Aa1' + 'x'.repeat(130)],
    ['empty', ''],
  ])('rejects a password that is %s', async (_name, password) => {
    const token = await accountWithToken()
    const res = await reset(token, password)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(res.body.fieldErrors.newPassword).toBeDefined()
    expect((await login(validSignup.password)).status).toBe(200)
  })

  it('does not use up the link when the new password is rejected, so the user can try again', async () => {
    const token = await accountWithToken()
    expect((await reset(token, 'weak')).status).toBe(400)
    expect((await prisma.passwordResetToken.findFirstOrThrow()).usedAt).toBeNull()
    expect((await reset(token, NEW_PASSWORD)).status).toBe(204)
  })

  it('rejects non-string passwords', async () => {
    const token = await accountWithToken()
    for (const password of [null, 12345678, ['Abcdefg1'], {}]) {
      expect((await reset(token, password)).status).toBe(400)
    }
  })
})

describe('session invalidation', () => {
  it('ends every session of the account, on every device', async () => {
    const { client: phone } = await signUp(app)
    const laptop = browser(app)
    await laptop.post('/api/v1/auth/login', { email: EMAIL, password: validSignup.password, remember: true })
    expect((await phone.get('/api/v1/auth/me')).status).toBe(200)
    expect((await laptop.get('/api/v1/auth/me')).status).toBe(200)

    mailbox.clear()
    await forgot(EMAIL)
    await reset(tokenOf(mailbox.sent[0]!))

    expect((await phone.get('/api/v1/auth/me')).status).toBe(401)
    expect((await laptop.get('/api/v1/auth/me')).status).toBe(401)
    expect(await prisma.session.count()).toBe(0)
  })

  it('leaves every other user’s sessions and reset links alone', async () => {
    const bystander = await signUp(app, { email: 'bystander@example.com', fullName: 'By Stander' })
    await signUp(app)
    mailbox.clear()
    await forgot('bystander@example.com')
    const bystanderToken = tokenOf(mailbox.sent[0]!)
    await forgot(EMAIL)
    const mine = tokenOf(mailbox.sent[1]!)

    const sessionsBefore = await prisma.session.count({ where: { user: { email: 'bystander@example.com' } } })
    expect((await reset(mine)).status).toBe(204)

    expect((await bystander.client.get('/api/v1/auth/me')).status).toBe(200)
    expect(await prisma.session.count({ where: { user: { email: 'bystander@example.com' } } })).toBe(sessionsBefore)
    expect((await prisma.passwordResetToken.findFirstOrThrow({ where: { user: { email: 'bystander@example.com' } } })).usedAt).toBeNull()
    expect((await reset(bystanderToken, 'BystanderNew1')).status).toBe(204)
  })

  it('retires any other outstanding links for the same account', async () => {
    const token = await accountWithToken()
    const user = await prisma.user.findFirstOrThrow()
    const stray = 'S'.repeat(43)
    await prisma.passwordResetToken.create({ data: { tokenHash: hashResetToken(stray), userId: user.id, expiresAt: new Date(Date.now() + 3_600_000) } })
    await reset(token)
    expect((await reset(stray, 'AnotherNew123')).status).toBe(400)
    expect((await login(NEW_PASSWORD)).status).toBe(200)
  })

  it('does not touch sessions when a reset fails', async () => {
    const { client } = await signUp(app)
    expect((await reset('A'.repeat(43))).status).toBe(400)
    expect((await client.get('/api/v1/auth/me')).status).toBe(200)
  })
})

describe('rate limits', () => {
  it('limits reset requests per IP, with the standard error shape', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, forgotPerIp: { windowMs: 60_000, max: 2 } } })
    expect((await forgot('a@example.com', limited)).status).toBe(202)
    expect((await forgot('b@example.com', limited)).status).toBe(202)
    const blocked = await forgot('c@example.com', limited)
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
    expect(blocked.headers['retry-after']).toBeDefined()
  })

  it('limits requests per address, so one inbox cannot be flooded, without affecting others', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, forgotPerEmail: { windowMs: 60_000, max: 2 } } })
    await signUp(limited)
    mailbox.clear()
    expect((await forgot(EMAIL, limited)).status).toBe(202)
    expect((await forgot(EMAIL, limited)).status).toBe(202)
    expect((await forgot(EMAIL, limited)).status).toBe(429)
    expect(mailbox.sent).toHaveLength(2)
    expect((await forgot('someone-else@example.com', limited)).status).toBe(202)
  })

  it('applies limits identically to existing and non-existent addresses', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, forgotPerEmail: { windowMs: 60_000, max: 1 } } })
    await signUp(limited)
    const outcomes = []
    for (const email of [EMAIL, 'ghost@example.com']) {
      const first = await forgot(email, limited)
      const second = await forgot(email, limited)
      outcomes.push([first.status, second.status, second.body])
    }
    expect(outcomes[0]).toEqual(outcomes[1])
    expect(outcomes[0]![1]).toBe(429)
  })

  it('limits completion attempts per IP', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, resetPerIp: { windowMs: 60_000, max: 2 } } })
    expect((await reset('A'.repeat(43), NEW_PASSWORD, limited)).status).toBe(400)
    expect((await reset('B'.repeat(43), NEW_PASSWORD, limited)).status).toBe(400)
    const blocked = await reset('C'.repeat(43), NEW_PASSWORD, limited)
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
  })

  it('rejects requests from a foreign origin', async () => {
    await signUp(app)
    mailbox.clear()
    const res = await browser(app).agent.post('/api/v1/auth/password/forgot').set('Origin', 'https://evil.example').send({ email: EMAIL })
    expect(res.status).toBe(403)
    expect(mailbox.sent).toHaveLength(0)
  })
})

describe('delivery and logging', () => {
  /** Captures everything written to the console while `run` executes. */
  async function captureConsole(run: () => Promise<void>): Promise<string> {
    const lines: string[] = []
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
      })
    }
    await run()
    vi.restoreAllMocks()
    return lines.join('\n')
  }

  it('writes nothing containing the token, its hash or the address to the console during a full reset', async () => {
    await signUp(app)
    let token = ''
    let hash = ''
    const output = await captureConsole(async () => {
      mailbox.clear()
      await forgot(EMAIL)
      token = tokenOf(mailbox.sent[0]!)
      hash = (await prisma.passwordResetToken.findFirstOrThrow()).tokenHash
      await reset(token)
      await reset(token) // reuse
      await reset('Z'.repeat(43)) // unknown
    })
    expect(output).not.toContain(token)
    expect(output).not.toContain(hash)
    expect(output).not.toContain(EMAIL)
  })

  it('development console delivery prints the link, but the API response still has no token', async () => {
    await signUp(app)
    const printed: string[] = []
    const dev = buildApp({ mailer: createConsoleMailer((line) => printed.push(line)) })
    const res = await forgot(EMAIL, dev)
    expect(res.status).toBe(202)
    expect(printed).toHaveLength(1)
    const link = /Link:\s+(\S+)/.exec(printed[0]!)![1]!
    const token = new URL(link).searchParams.get('token')!
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(printed[0]).toContain(EMAIL)
    expect(JSON.stringify({ body: res.body, headers: res.headers })).not.toContain(token)
    // The printed link really works.
    expect((await reset(token, NEW_PASSWORD, dev)).status).toBe(204)
  })

  it('without an email provider nothing is sent and nothing sensitive is logged', async () => {
    await signUp(app)
    const warnings: string[] = []
    const unconfigured = buildApp({ mailer: createUnconfiguredMailer((line) => warnings.push(line)) })
    const output = await captureConsole(async () => {
      expect((await forgot(EMAIL, unconfigured)).status).toBe(202)
    })
    expect(warnings).toHaveLength(1)
    const everything = warnings.join('\n') + output
    expect(everything).not.toContain(EMAIL)
    expect(everything).not.toMatch(/token=|[A-Za-z0-9_-]{43}/)
    expect(mailbox.sent).toHaveLength(0)
  })

  it('a failing mailer does not change the answer, and never leaks the link or address in the log', async () => {
    await signUp(app)
    const failing: Mailer = {
      async sendPasswordReset({ resetUrl, to }) {
        throw new Error(`SMTP down while sending ${resetUrl} to ${to}`)
      },
      async sendEmailVerification() {},
      async sendEmailChangedNotice() {},
    }
    const broken = buildApp({ mailer: failing })
    const known = await forgot(EMAIL, broken)
    const unknown = await forgot('ghost@example.com', broken)
    const output = await captureConsole(async () => {
      await forgot(EMAIL, broken)
    })
    expect(known.status).toBe(202)
    expect(known.body).toEqual(unknown.body)
    expect(output).toContain('could not be delivered')
    expect(output).not.toMatch(/SMTP|token=|reset-password|@example\.com/)
  })
})

describe('error-response consistency', () => {
  it('every failure on both endpoints uses the { code, message } shape', async () => {
    const responses = [
      await forgot('nope'),
      await forgot(null),
      await reset('A'.repeat(43)),
      await reset(undefined),
      await reset('A'.repeat(43), 'weak'),
      await browser(app).agent.post('/api/v1/auth/password/reset').set('Origin', 'https://evil.example').send({}),
    ]
    for (const res of responses) {
      expect(res.status).toBeGreaterThanOrEqual(400)
      expect(typeof res.body.code).toBe('string')
      expect(typeof res.body.message).toBe('string')
      expect(Object.keys(res.body).every((key) => ['code', 'message', 'fieldErrors'].includes(key))).toBe(true)
      expect(JSON.stringify(res.body)).not.toMatch(/prisma|sql|stack|node_modules|\/Users\//i)
    }
  })
})
