import { beforeEach, describe, expect, it } from 'vitest'
import { DUPLICATE_WINDOW_MS } from '../src/modules/contact/service.js'
import { browser, buildApp, prisma, relaxedLimits, resetAuthData, signUp } from './helpers.js'

const app = buildApp()
const char = (code: number) => String.fromCharCode(code)

const valid = {
  name: 'Anita Rao',
  email: 'anita@example.com',
  subject: 'Pickup question',
  message: 'Hello! I would like to know how pickups work for large batches.',
}
const send = (body: unknown, application = app) => browser(application).post('/api/v1/contact', body as object)
const stored = () => prisma.contactMessage.findMany({ orderBy: { createdAt: 'asc' } })

beforeEach(resetAuthData)

describe('valid submissions', () => {
  it('stores the message and returns a reference', async () => {
    const res = await send(valid)
    expect(res.status).toBe(201)
    expect(res.body).toEqual({ reference: expect.stringMatching(/^MSG-\d{6}$/) })
    const rows = await stored()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ reference: res.body.reference, ...valid })
  })

  it('works without an account, and also when signed in', async () => {
    expect((await send(valid)).status).toBe(201)
    const { client } = await signUp(app)
    expect((await client.post('/api/v1/contact', { ...valid, subject: 'Another subject' })).status).toBe(201)
  })

  it('normalises the email and tidies whitespace in single-line fields', async () => {
    await send({ ...valid, name: '  Anita   \t Rao ', email: '  ANITA@Example.COM ', subject: '  Pickup\n\r\nquestion  ' })
    expect(await stored()).toMatchObject([{ name: 'Anita Rao', email: 'anita@example.com', subject: 'Pickup question' }])
  })

  it('keeps line breaks and unicode in the message', async () => {
    const message = 'Namaste नमस्ते — can you collect from two addresses?\n\nSecond line: café \u{1F44B}'
    expect((await send({ ...valid, message })).status).toBe(201)
    expect((await stored())[0]!.message).toBe(message)
  })

  it('normalises Windows line endings in the message', async () => {
    await send({ ...valid, message: 'First line of the message\r\nSecond line of the message' })
    expect((await stored())[0]!.message).toBe('First line of the message\nSecond line of the message')
  })

  it('accepts values exactly at the limits', async () => {
    const res = await send({ name: 'x'.repeat(100), email: valid.email, subject: 'y'.repeat(150), message: 'm'.repeat(5000) })
    expect(res.status).toBe(201)
    const minimum = await send({ name: 'Al', email: valid.email, subject: 'Hey', message: 'x'.repeat(15) })
    expect(minimum.status).toBe(201)
  })
})

describe('validation', () => {
  it.each([
    ['name too short', { name: 'A' }, 'name'],
    ['name only spaces', { name: '     ' }, 'name'],
    ['name too long', { name: 'x'.repeat(101) }, 'name'],
    ['invalid email', { email: 'not-an-email' }, 'email'],
    ['email too long', { email: `${'a'.repeat(250)}@x.io` }, 'email'],
    ['subject too short', { subject: 'Hi' }, 'subject'],
    ['subject too long', { subject: 'x'.repeat(151) }, 'subject'],
    ['message too short', { message: 'too short' }, 'message'],
    ['message only whitespace', { message: ' '.repeat(40) }, 'message'],
    ['message too long', { message: 'x'.repeat(5001) }, 'message'],
  ])('rejects %s', async (_name, patch, field) => {
    const res = await send({ ...valid, ...patch })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(Object.keys(res.body.fieldErrors)).toEqual([field])
    expect(await stored()).toEqual([])
  })

  it('reports every bad field at once', async () => {
    const res = await send({ name: 'A', email: 'x', subject: 'h', message: 'short' })
    expect(Object.keys(res.body.fieldErrors).sort()).toEqual(['email', 'message', 'name', 'subject'])
  })

  it.each([
    ['missing fields', {}],
    ['null values', { name: null, email: null, subject: null, message: null }],
    ['numbers', { name: 12, email: 34, subject: 56, message: 78 }],
    ['arrays', { name: ['a'], email: ['b'], subject: ['c'], message: ['d'] }],
    ['objects', { name: {}, email: {}, subject: {}, message: {} }],
    ['an array body', [valid]],
    ['a string body', 'hello'],
  ])('rejects wrong types: %s', async (_name, body) => {
    const res = await send(body)
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(await stored()).toEqual([])
  })

  it.each([
    ['reference', { reference: 'MSG-000001' }],
    ['id', { id: 'x' }],
    ['createdAt', { createdAt: '2020-01-01' }],
    ['role', { role: 'ADMIN' }],
    ['userId', { userId: 'someone' }],
    ['a honeypot-style field', { website: 'http://spam.example' }],
    ['__proto__', JSON.parse('{"__proto__": {"polluted": true}}')],
  ])('rejects the unexpected property: %s', async (_name, extra) => {
    const res = await send({ ...valid, ...extra })
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(await stored()).toEqual([])
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('does not trust a client-chosen reference', async () => {
    const res = await send({ ...valid, reference: 'MSG-000001' })
    expect(res.status).toBe(400)
  })

  it('rejects malformed JSON and non-JSON bodies with the standard shape', async () => {
    const malformed = await browser(app).agent.post('/api/v1/contact').set('Origin', 'http://localhost:5173').set('Content-Type', 'application/json').send('{"name": ')
    expect(malformed.status).toBe(400)
    expect(malformed.body).toEqual({ code: 'validation', message: 'The request body is not valid JSON.' })
    const form = await browser(app).agent.post('/api/v1/contact').set('Origin', 'http://localhost:5173').type('form').send(valid)
    expect(form.status).toBe(400)
    expect(await stored()).toEqual([])
  })

  it('rejects an oversized body before storing anything', async () => {
    const res = await send({ ...valid, message: 'x'.repeat(200 * 1024) })
    expect(res.status).toBe(413)
    expect(res.body.code).toBe('validation')
    expect(await stored()).toEqual([])
  })
})

describe('unsafe characters', () => {
  it('removes NUL and other control characters instead of failing (PostgreSQL cannot store NUL)', async () => {
    const res = await send({
      name: `Anita${char(0)} Rao${char(7)}`,
      email: valid.email,
      subject: `Hello${char(0)} there${char(27)}`,
      message: `Line one is here${char(0)}${char(8)}\nLine two is here${char(127)}${char(0x85)}`,
    })
    expect(res.status).toBe(201)
    const [row] = await stored()
    expect(row).toMatchObject({ name: 'Anita Rao', subject: 'Hello there', message: 'Line one is here\nLine two is here' })
  })

  it('removes bidirectional-override characters so stored text cannot be visually reordered', async () => {
    const trick = `${char(0x202e)}gnp.exe${char(0x202c)}`
    await send({ ...valid, name: `Anita ${trick}`, subject: `Pickup${char(0x2066)} question${char(0x2069)}`, message: `${valid.message}${char(0x202e)} reversed` })
    const [row] = await stored()
    const codes = [...(row!.name + row!.subject + row!.message)].map((c) => c.charCodeAt(0))
    expect(codes.some((c) => (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069))).toBe(false)
  })

  it('rejects a field that is nothing but control characters', async () => {
    const res = await send({ ...valid, name: `${char(0)}${char(1)}${char(2)}` })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fieldErrors)).toEqual(['name'])
  })

  it('stores markup as inert text, unchanged (it must be escaped wherever it is displayed)', async () => {
    const message = 'Please call me <script>alert(1)</script> about the pickup, thanks!'
    await send({ ...valid, message })
    expect((await stored())[0]!.message).toBe(message)
  })

  it('counts length after cleaning, so hidden characters cannot be used to pad past a limit', async () => {
    const padded = `${char(0)}`.repeat(40) + 'short'
    expect((await send({ ...valid, message: padded })).status).toBe(400)
  })
})

describe('abuse protection', () => {
  it('limits submissions per IP with the standard error shape, storing nothing extra', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, contactPerIp: { windowMs: 60_000, max: 3 } } })
    for (let i = 0; i < 3; i++) expect((await send({ ...valid, subject: `Subject ${i}` }, limited)).status).toBe(201)
    const blocked = await send({ ...valid, subject: 'Subject 4' }, limited)
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
    expect(blocked.headers['retry-after']).toBeDefined()
    expect(await prisma.contactMessage.count()).toBe(3)
  })

  it('has a global ceiling that applies across senders', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, contactGlobal: { windowMs: 60_000, max: 2 } } })
    expect((await send({ ...valid, email: 'a@example.com' }, limited)).status).toBe(201)
    expect((await send({ ...valid, email: 'b@example.com' }, limited)).status).toBe(201)
    expect((await send({ ...valid, email: 'c@example.com' }, limited)).status).toBe(429)
  })

  it('counts invalid submissions too, so probing cannot be done for free', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, contactPerIp: { windowMs: 60_000, max: 2 } } })
    await send({}, limited)
    await send({}, limited)
    expect((await send(valid, limited)).status).toBe(429)
  })

  it('treats an immediate identical resubmission as a double-click: same reference, one row', async () => {
    const first = await send(valid)
    const second = await send(valid)
    expect(second.status).toBe(201)
    expect(second.body).toEqual(first.body)
    expect(await prisma.contactMessage.count()).toBe(1)
  })

  it('still stores genuinely different messages, from the same sender or another', async () => {
    await send(valid)
    await send({ ...valid, message: `${valid.message} And one more thing.` })
    await send({ ...valid, email: 'other@example.com' })
    expect(await prisma.contactMessage.count()).toBe(3)
  })

  it('stores an identical message again once the duplicate window has passed', async () => {
    const first = await send(valid)
    await prisma.contactMessage.updateMany({ data: { createdAt: new Date(Date.now() - DUPLICATE_WINDOW_MS - 1000) } })
    const second = await send(valid)
    expect(second.body.reference).not.toBe(first.body.reference)
    expect(await prisma.contactMessage.count()).toBe(2)
  })

  it('detects duplicates after normalisation (case, whitespace)', async () => {
    const first = await send(valid)
    const second = await send({ ...valid, email: valid.email.toUpperCase(), name: '  Anita  Rao ', subject: ` ${valid.subject}  ` })
    expect(second.body).toEqual(first.body)
    expect(await prisma.contactMessage.count()).toBe(1)
  })

  it('retries with a new reference if one is already taken', async () => {
    const queue = ['MSG-111111', 'MSG-111111', 'MSG-222222']
    const forced = buildApp({ newContactReference: () => queue.shift()! })
    const first = await send(valid, forced)
    expect(first.body.reference).toBe('MSG-111111')
    const second = await send({ ...valid, subject: 'A different subject' }, forced)
    expect(second.status).toBe(201)
    expect(second.body.reference).toBe('MSG-222222')
    expect(await prisma.contactMessage.count()).toBe(2)
  })

  it('gives up cleanly (generic 500) if references keep colliding', async () => {
    const stuck = buildApp({ newContactReference: () => 'MSG-999999' })
    await send(valid, stuck)
    const res = await send({ ...valid, subject: 'Different again' }, stuck)
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ code: 'internal', message: 'Something went wrong.' })
    expect(JSON.stringify(res.body)).not.toMatch(/prisma|unique|constraint|MSG-999999/i)
  })

  it('rejects submissions from a foreign origin', async () => {
    const res = await browser(app).agent.post('/api/v1/contact').set('Origin', 'https://evil.example').send(valid)
    expect(res.status).toBe(403)
    expect(await stored()).toEqual([])
  })
})

describe('responses', () => {
  it('returns only the reference on success, nothing about the stored record', async () => {
    const res = await send(valid)
    expect(Object.keys(res.body)).toEqual(['reference'])
    expect(JSON.stringify(res.body)).not.toMatch(/id|email|createdAt|prisma/i)
  })

  it('uses the same error shape for every failure', async () => {
    const failures = [await send({}), await send({ ...valid, extra: 1 }), await send('x')]
    for (const res of failures) {
      expect(Object.keys(res.body).sort()).toEqual(['code', 'fieldErrors', 'message'].filter((k) => k in res.body).sort())
      expect(res.body.code).toBe('validation')
      expect(typeof res.body.message).toBe('string')
    }
  })
})
