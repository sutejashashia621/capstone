import { beforeEach, describe, expect, it } from 'vitest'
import { hashResetToken } from '../src/lib/tokens.js'
import { browser, buildApp, mailbox, prisma, resetAuthData, signUp, tokenOf, userWithRole, validDonation, validSignup } from './helpers.js'

// Regression suite for the timestamp bug found in Milestone 5: on a PostgreSQL server whose
// timezone is not UTC, every timestamp written by Prisma was stored shifted by the server's
// offset (5.5 hours on Asia/Kolkata). The app read the values back "correctly", so nothing
// noticed, but the absolute instants in the database were wrong.
//
// "Correct" is judged by the DATABASE'S OWN clock and epoch arithmetic, never by Prisma
// reading the value back, and everything is repeated under several process timezones, so no
// result can depend on where the machine happens to be.

const app = buildApp()

const PROCESS_TIMEZONES = [
  'UTC',
  'Asia/Kolkata', // +5:30, this machine's cluster setting
  'America/Los_Angeles', // negative offset with daylight saving
  'Asia/Kathmandu', // +5:45, an unusual quarter-hour offset
  'Pacific/Auckland', // +12/+13, crosses the date line
] as const

const KNOWN_INSTANTS = [
  '2026-01-15T10:00:00.000Z', // the value from the original probe
  '2026-03-08T10:00:00.123Z', // US daylight-saving change day, with milliseconds
  '2026-07-01T00:00:00.000Z', // exactly midnight UTC
  '2026-12-31T23:59:59.999Z', // end of year
  '2000-01-01T00:00:00.000Z',
]

/** The process's UTC offset in minutes according to the ICU data for `timezone` (not via Date). */
function expectedOffsetMinutes(timezone: string, at: Date): number {
  const label = new Intl.DateTimeFormat('en-US', { timeZone: timezone, timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((part) => part.type === 'timeZoneName')!.value // "GMT+05:30", or "GMT" for UTC
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(label)
  return match ? (match[1] === '+' ? 1 : -1) * (Number(match[2]) * 60 + Number(match[3])) : 0
}

/** Runs `run` with the Node process set to another timezone, proving the switch took effect. */
async function inProcessTimezone<T>(timezone: string, run: () => Promise<T>): Promise<T> {
  const previous = process.env.TZ
  process.env.TZ = timezone
  try {
    // Guard against a vacuous test: Date's local offset must really follow the requested zone.
    const probe = new Date('2026-01-15T12:00:00Z')
    // (`|| 0` turns the -0 that getTimezoneOffset() returns for UTC into 0, which toBe treats as distinct.)
    expect(-probe.getTimezoneOffset() || 0).toBe(expectedOffsetMinutes(timezone, probe))
    return await run()
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
}

/** Seconds from the database's own clock to a stored instant (positive = stored is in the future). */
async function secondsFromDbNow(table: string, column: string, where = 'true'): Promise<number> {
  const rows = await prisma.$queryRawUnsafe<{ s: string }[]>(
    `SELECT extract(epoch FROM ("${column}" - now()))::float8::text AS s FROM "${table}" WHERE ${where} LIMIT 1`,
  )
  expect(rows).toHaveLength(1)
  return Number(rows[0]!.s)
}

let counter = 0
const unique = () => `${Date.now().toString(36)}-${counter++}`

beforeEach(resetAuthData)

describe('the database connection', () => {
  it('runs in UTC no matter what the server default is', async () => {
    const rows = await prisma.$queryRaw<{ tz: string }[]>`SELECT current_setting('TimeZone') AS tz`
    expect(rows[0]!.tz).toBe('UTC')
  })
})

describe.each(PROCESS_TIMEZONES)('known timestamps keep their absolute value (process timezone %s)', (timezone) => {
  it.each(KNOWN_INSTANTS)('writes %s exactly and reads it back exactly', async (iso) => {
    await inProcessTimezone(timezone, async () => {
      const reference = `TZ-${unique()}`
      const instant = new Date(iso)
      await prisma.contactMessage.create({
        data: { reference, name: 'tz check', email: 'tz@example.com', subject: 'tz check', message: 'timezone regression check', createdAt: instant },
      })

      // 1. The database itself holds exactly this instant.
      const rows = await prisma.$queryRaw<{ epoch_ms: string; utc: string }[]>`
        SELECT (extract(epoch FROM "createdAt") * 1000)::bigint::text AS epoch_ms,
               to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS utc
        FROM "ContactMessage" WHERE reference = ${reference}`
      expect(Number(rows[0]!.epoch_ms)).toBe(instant.getTime())
      expect(rows[0]!.utc).toBe(iso)

      // 2. And Prisma returns the same instant.
      const back = await prisma.contactMessage.findUniqueOrThrow({ where: { reference } })
      expect(back.createdAt.toISOString()).toBe(iso)
    })
  })

  it('stamps engine-generated timestamps (createdAt default and @updatedAt) with the true current time', async () => {
    await inProcessTimezone(timezone, async () => {
      const { res } = await signUp(app, { email: `stamp-${unique()}@example.com` })
      const id = res.body.user.id as string
      expect(Math.abs(await secondsFromDbNow('User', 'createdAt', `id = '${id}'`))).toBeLessThan(10)
      expect(Math.abs(await secondsFromDbNow('User', 'updatedAt', `id = '${id}'`))).toBeLessThan(10)
      await prisma.user.update({ where: { id }, data: { fullName: 'Renamed Person' } })
      expect(Math.abs(await secondsFromDbNow('User', 'updatedAt', `id = '${id}'`))).toBeLessThan(10)
    })
  })
})

describe.each(PROCESS_TIMEZONES)('session expiry (process timezone %s)', (timezone) => {
  it('is 30 days ahead for a remembered session, by the database clock', async () => {
    await inProcessTimezone(timezone, async () => {
      await signUp(app) // signup sessions are remembered
      const ahead = await secondsFromDbNow('Session', 'expiresAt', 'persistent = true')
      expect(Math.abs(ahead - 30 * 24 * 3600)).toBeLessThan(60)
      expect(Math.abs(await secondsFromDbNow('Session', 'createdAt', 'persistent = true'))).toBeLessThan(10)
    })
  })

  it('is 24 hours ahead for a normal session, by the database clock', async () => {
    await inProcessTimezone(timezone, async () => {
      await signUp(app)
      await browser(app).post('/api/v1/auth/login', { email: validSignup.email, password: validSignup.password, remember: false })
      const ahead = await secondsFromDbNow('Session', 'expiresAt', 'persistent = false')
      expect(Math.abs(ahead - 24 * 3600)).toBeLessThan(60)
    })
  })

  it('accepts a session the database clock says is valid, and rejects one that has just expired', async () => {
    await inProcessTimezone(timezone, async () => {
      const { client } = await signUp(app)

      await prisma.$executeRaw`UPDATE "Session" SET "expiresAt" = now() + interval '30 seconds'`
      expect((await client.get('/api/v1/auth/me')).status).toBe(200)

      await prisma.$executeRaw`UPDATE "Session" SET "expiresAt" = now() - interval '1 second'`
      const res = await client.get('/api/v1/auth/me')
      expect(res.status).toBe(401)
      expect(res.body.code).toBe('unauthenticated')
      expect(await prisma.session.count()).toBe(0) // expired sessions are removed on sight
    })
  })
})

describe.each(PROCESS_TIMEZONES)('password-reset token expiry (process timezone %s)', (timezone) => {
  async function issueToken() {
    await signUp(app)
    mailbox.clear()
    expect((await browser(app).post('/api/v1/auth/password/forgot', { email: validSignup.email })).status).toBe(202)
    return tokenOf(mailbox.sent.at(-1)!)
  }
  const complete = (token: string) => browser(app).post('/api/v1/auth/password/reset', { token, newPassword: 'Br4ndNewPass' })

  it('expires one hour after issue, by the database clock', async () => {
    await inProcessTimezone(timezone, async () => {
      await issueToken()
      expect(Math.abs((await secondsFromDbNow('PasswordResetToken', 'expiresAt')) - 3600)).toBeLessThan(60)
      expect(Math.abs(await secondsFromDbNow('PasswordResetToken', 'createdAt'))).toBeLessThan(10)
    })
  })

  it('works while the database clock says it is valid, and fails the moment it has expired', async () => {
    await inProcessTimezone(timezone, async () => {
      const token = await issueToken()

      await prisma.$executeRaw`UPDATE "PasswordResetToken" SET "expiresAt" = now() - interval '1 second'`
      const expired = await complete(token)
      expect(expired.status).toBe(400)
      expect(expired.body.code).toBe('invalid_token')

      await prisma.$executeRaw`UPDATE "PasswordResetToken" SET "expiresAt" = now() + interval '30 seconds'`
      expect((await complete(token)).status).toBe(204)
    })
  })

  it('stamps the moment of use with the true current time', async () => {
    await inProcessTimezone(timezone, async () => {
      const token = await issueToken()
      expect((await complete(token)).status).toBe(204)
      const used = await secondsFromDbNow('PasswordResetToken', 'usedAt', `"tokenHash" = '${hashResetToken(token)}'`)
      expect(Math.abs(used)).toBeLessThan(10)
    })
  })
})

describe('what the API reports', () => {
  it('returns ISO timestamps matching the real current time, and the database agrees', async () => {
    const { client } = await userWithRole(app, 'api@example.com')
    const before = Date.now()
    const created = await client.post('/api/v1/donations', validDonation())
    const after = Date.now()
    for (const iso of [created.body.donation.createdAt, created.body.donation.timeline[0].at]) {
      const instant = Date.parse(iso)
      expect(instant).toBeGreaterThanOrEqual(before - 2000)
      expect(instant).toBeLessThanOrEqual(after + 2000)
    }
    expect(Math.abs(await secondsFromDbNow('Donation', 'createdAt'))).toBeLessThan(10)
    expect(Math.abs(await secondsFromDbNow('StatusEvent', 'at'))).toBeLessThan(10)
  })
})
