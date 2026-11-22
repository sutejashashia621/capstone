import { beforeEach, describe, expect, it } from 'vitest'
import { browser, buildApp, prisma, resetAuthData, userWithRole } from './helpers.js'

// GET /api/v1/admin/messages: the read-only inbox of Contact Us submissions, for administrators and the owner.

const app = buildApp()
const inbox = '/api/v1/admin/messages'

beforeEach(resetAuthData)

const send = (n: number, application = app) =>
  browser(application).post('/api/v1/contact', {
    name: 'Anita Rao',
    email: `anita${'abcdefghij'[n]}@example.com`,
    subject: `Question number ${'abcdefghij'[n]}`,
    message: `Hello, this is message number ${'abcdefghij'[n]} about how pickups work.`,
  })

describe('who may read the inbox', () => {
  it('refuses a signed-out caller with 401', async () => {
    expect((await browser(app).get(inbox)).status).toBe(401)
  })

  it.each([
    ['donor', undefined],
    ['pickup staff', 'PICKUP_STAFF'],
    ['recipient organisation', 'RECIPIENT_ORG'],
  ] as const)('refuses a %s with 403', async (_label, role) => {
    const { client } = await userWithRole(app, 'someone@example.com', role)
    expect((await client.get(inbox)).status).toBe(403)
  })

  it.each([['administrator', 'ADMIN'], ['owner', 'OWNER']] as const)('lets the %s read it', async (_label, role) => {
    const { client } = await userWithRole(app, 'boss@example.com', role)
    expect((await client.get(inbox)).status).toBe(200)
  })
})

describe('what it returns', () => {
  it('lists submitted messages, newest first, with only the fields the screen needs', async () => {
    for (const n of [0, 1, 2]) {
      expect((await send(n)).status).toBe(201)
      await new Promise((resolve) => setTimeout(resolve, 5))
    }
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const res = await client.get(inbox)
    expect(res.body.messages).toHaveLength(3)
    expect(res.body.messages.map((m: { subject: string }) => m.subject)).toEqual([
      'Question number c',
      'Question number b',
      'Question number a',
    ])
    for (const message of res.body.messages) {
      expect(Object.keys(message).sort()).toEqual(['createdAt', 'email', 'message', 'name', 'reference', 'subject'])
      expect(message.reference).toMatch(/^MSG-\d{6}$/)
    }
  })

  it('is empty when nobody has written', async () => {
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    expect((await client.get(inbox)).body.messages).toEqual([])
  })

  it('finds one message by its reference, case- and space-insensitively', async () => {
    const { body } = await send(0)
    await send(1)
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const found = await client.get(`${inbox}?reference=${encodeURIComponent(` ${body.reference.toLowerCase()} `)}`)
    expect(found.status).toBe(200)
    expect(found.body.messages).toHaveLength(1)
    expect(found.body.messages[0].reference).toBe(body.reference)
  })

  it('answers 404 for a well-formed reference that does not exist', async () => {
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    expect((await client.get(`${inbox}?reference=MSG-000000`)).status).toBe(404)
  })

  it.each(['abc', 'MSG-12', 'MSG-1234567', "MSG-123456'; DROP TABLE x"])('rejects the malformed reference %j with 400', async (reference) => {
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    expect((await client.get(`${inbox}?reference=${encodeURIComponent(reference)}`)).status).toBe(400)
    expect(await prisma.contactMessage.count()).toBe(0)
  })

  it('bounds the page size and rejects unknown parameters', async () => {
    for (const n of [0, 1, 2]) await send(n)
    const { client } = await userWithRole(app, 'admin@example.com', 'ADMIN')
    expect((await client.get(`${inbox}?limit=2`)).body.messages).toHaveLength(2)
    expect((await client.get(`${inbox}?limit=0`)).status).toBe(400)
    expect((await client.get(`${inbox}?limit=101`)).status).toBe(400)
    expect((await client.get(`${inbox}?bogus=1`)).status).toBe(400)
  })
})
