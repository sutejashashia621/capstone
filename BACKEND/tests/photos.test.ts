import sharp from 'sharp'
import { beforeEach, describe, expect, it } from 'vitest'
import { PHOTO_MIME_TYPE } from '../src/modules/photos/limits.js'
import type { PhotoStorage } from '../src/modules/photos/storage.js'
import {
  GIF_BYTES, HEIC_LIKE_BYTES, PDF_BYTES, PHOTO_DIR, SECRET_MARKER, SVG_BYTES,
  browser, buildApp, makeJpeg, makeJpegWithExif, makePng, makeTransparentPng, makeWebp,
  prisma, relaxedLimits, resetAuthData, storage, storedFiles, userWithRole, validDonation,
} from './helpers.js'

const app = buildApp()
const OVERSIZE = 10 * 1024 * 1024 + 1

beforeEach(resetAuthData)

type Client = Awaited<ReturnType<typeof userWithRole>>['client']

async function uploadOne(client: Client, buffer?: Buffer) {
  const res = await client.upload([{ buffer: buffer ?? (await makeJpeg()) }])
  expect(res.status).toBe(201)
  return res.body.photos[0] as { id: string; url: string; bytes: number }
}

describe('valid uploads', () => {
  it.each([
    ['JPEG', makeJpeg, 'photo.jpg', 'image/jpeg'],
    ['PNG', makePng, 'photo.png', 'image/png'],
    ['WebP', makeWebp, 'photo.webp', 'image/webp'],
  ])('accepts a %s and stores it privately as JPEG', async (_name, make, filename, contentType) => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    const res = await client.upload([{ buffer: await make(), filename, contentType }])
    expect(res.status).toBe(201)
    const [photo] = res.body.photos
    expect(photo).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      url: `/api/v1/photos/${photo.id}`,
      bytes: expect.any(Number),
      createdAt: expect.any(String),
    })

    const row = await prisma.donationPhoto.findUniqueOrThrow({ where: { id: photo.id } })
    expect(row).toMatchObject({ ownerId: user.id, donationId: null, mimeType: PHOTO_MIME_TYPE, storageKey: `${photo.id}.jpg` })
    expect(row.bytes).toBe(photo.bytes)
    expect(storedFiles()).toEqual([`${photo.id}.jpg`])

    const fetched = await client.get(photo.url).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = []
      r.on('data', (c: Buffer) => chunks.push(c))
      r.on('end', () => cb(null, Buffer.concat(chunks)))
    })
    expect(fetched.status).toBe(200)
    expect(fetched.headers['content-type']).toBe('image/jpeg')
    expect(fetched.headers['cache-control']).toBe('private, no-store')
    expect(fetched.headers['x-content-type-options']).toBe('nosniff')
    expect(fetched.headers['content-disposition']).toBe('inline')
    expect((fetched.body as Buffer).length).toBe(photo.bytes)
    expect((await sharp(fetched.body as Buffer).metadata()).format).toBe('jpeg')
  })

  it('accepts several photos in one request, keeping their order', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.upload([
      { buffer: await makeJpeg(30, 20) },
      { buffer: await makePng(40, 20), filename: 'b.png', contentType: 'image/png' },
      { buffer: await makeWebp(50, 20), filename: 'c.webp', contentType: 'image/webp' },
    ])
    expect(res.status).toBe(201)
    expect(res.body.photos).toHaveLength(3)
    const widths = []
    for (const photo of res.body.photos) {
      const body = (await client.get(photo.url).buffer(true).parse((r, cb) => {
        const c: Buffer[] = []
        r.on('data', (d: Buffer) => c.push(d))
        r.on('end', () => cb(null, Buffer.concat(c)))
      })).body as Buffer
      widths.push((await sharp(body).metadata()).width)
    }
    expect(widths).toEqual([30, 40, 50])
  })

  it('judges by content, not by file name or declared type', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.upload([{ buffer: await makePng(), filename: 'notes.txt', contentType: 'text/plain' }])
    expect(res.status).toBe(201)
  })

  it('shrinks large images and flattens transparency', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const big = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#999' } }).jpeg().toBuffer()
    await client.upload([{ buffer: big }])
    await client.upload([{ buffer: await makeTransparentPng(), filename: 'a.png', contentType: 'image/png' }])
    for (const row of await prisma.donationPhoto.findMany()) {
      const meta = await sharp(await readStored(row.storageKey)).metadata()
      expect(Math.max(meta.width!, meta.height!)).toBeLessThanOrEqual(2048)
      expect(meta.hasAlpha).toBe(false)
    }
  })
})

async function readStored(key: string): Promise<Buffer> {
  const opened = await storage.open(key)
  const chunks: Buffer[] = []
  for await (const chunk of opened!.stream) chunks.push(Buffer.from(chunk as Buffer))
  return Buffer.concat(chunks)
}

describe('metadata removal', () => {
  it('strips EXIF, GPS and camera details from the stored file and applies the rotation', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const original = await makeJpegWithExif(60, 30)
    expect(original.includes(SECRET_MARKER)).toBe(true)
    expect((await sharp(original).metadata()).exif).toBeDefined()

    const photo = await uploadOne(client, original)
    const stored = await readStored(`${photo.id}.jpg`)
    const meta = await sharp(stored).metadata()
    expect(meta.exif).toBeUndefined()
    expect(meta.orientation).toBeUndefined()
    expect(stored.includes(SECRET_MARKER)).toBe(false)
    expect(stored.includes('Exif')).toBe(false)
    expect([meta.width, meta.height]).toEqual([30, 60])

    // And what the API serves back is the stripped file as well.
    const served = (await client.get(photo.url).buffer(true).parse((r, cb) => {
      const c: Buffer[] = []
      r.on('data', (d: Buffer) => c.push(d))
      r.on('end', () => cb(null, Buffer.concat(c)))
    })).body as Buffer
    expect(served.includes(SECRET_MARKER)).toBe(false)
  })
})

describe('rejected files', () => {
  async function expectRejected(buffer: Buffer, meta: { filename?: string; contentType?: string } = {}) {
    const { client } = await userWithRole(app, `r${Math.random().toString(36).slice(2, 8)}@example.com`)
    const res = await client.upload([{ buffer, ...meta }])
    expect(res.status).toBe(400)
    expect(res.body.code).toBe('validation')
    expect(Object.keys(res.body.fieldErrors)).toEqual(['photos.0'])
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
    return res
  }

  it.each([
    ['GIF', GIF_BYTES, 'a.gif', 'image/gif'],
    ['SVG with a script', SVG_BYTES, 'a.svg', 'image/svg+xml'],
    ['PDF', PDF_BYTES, 'a.pdf', 'application/pdf'],
    ['HEIC', HEIC_LIKE_BYTES, 'a.heic', 'image/heic'],
    ['plain text', Buffer.from('just some text'), 'a.txt', 'text/plain'],
    ['an empty file', Buffer.alloc(0), 'a.jpg', 'image/jpeg'],
  ])('rejects %s', async (_name, buffer, filename, contentType) => {
    await expectRejected(buffer, { filename, contentType })
  })

  it.each([
    ['an SVG sent as image/jpeg named photo.jpg', SVG_BYTES],
    ['a PDF sent as image/png named photo.png', PDF_BYTES],
    ['HTML sent as image/webp', Buffer.from('<html><script>alert(1)</script></html>')],
    ['a GIF sent as image/jpeg', GIF_BYTES],
  ])('rejects forged declarations: %s', async (name, buffer) => {
    const type = /image\/(\w+)/.exec(name)![0]
    await expectRejected(buffer, { filename: `photo.${type.split('/')[1]}`, contentType: type })
  })

  it('rejects a truncated or corrupt image even though its header looks right', async () => {
    const jpeg = await makeJpeg()
    await expectRejected(jpeg.subarray(0, 40))
    await expectRejected(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 9)]))
  })

  it('rejects a file whose header and body disagree', async () => {
    await expectRejected(Buffer.concat([(await makePng()).subarray(0, 8), await makeJpeg()]))
  })

  it('rejects decompression bombs', async () => {
    const bomb = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: '#000' } }).png().toBuffer()
    await expectRejected(bomb, { filename: 'a.png', contentType: 'image/png' })
  })

  it('is all-or-nothing: one bad file means none are stored, and the bad one is named by position only', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.upload([{ buffer: await makeJpeg() }, { buffer: GIF_BYTES, filename: 'secret-name.gif', contentType: 'image/gif' }, { buffer: await makeJpeg() }])
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.fieldErrors)).toEqual(['photos.1'])
    expect(JSON.stringify(res.body)).not.toContain('secret-name')
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
  })
})

describe('size and count limits', () => {
  it('rejects a file over 10 MB with 413 and stores nothing', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const big = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(OVERSIZE)])
    const res = await client.upload([{ buffer: big }])
    expect(res.status).toBe(413)
    expect(res.body).toEqual({ code: 'validation', message: 'Each photo must be 10 MB or smaller.' })
    expect(storedFiles()).toEqual([])
  })

  it('accepts exactly six files in a request and rejects a seventh', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const jpeg = await makeJpeg()
    expect((await client.upload(Array.from({ length: 6 }, () => ({ buffer: jpeg })))).status).toBe(201)
    const seven = await client.upload(Array.from({ length: 7 }, () => ({ buffer: jpeg })))
    expect(seven.status).toBe(400)
    expect(seven.body.message).toMatch(/up to 6/)
    expect(await prisma.donationPhoto.count()).toBe(6)
    expect(storedFiles()).toHaveLength(6)
  })

  it('rejects a request with no files, the wrong field name, or text fields', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const jpeg = await makeJpeg()
    expect((await client.post('/api/v1/photos', {})).status).toBe(400)
    expect((await client.upload([{ buffer: jpeg }], 'file')).status).toBe(400)
    const withField = await client.agent.post('/api/v1/photos').set('Origin', 'http://localhost:5173').field('note', 'hi').attach('photos', jpeg, 'a.jpg')
    expect(withField.status).toBe(400)
    expect(storedFiles()).toEqual([])
  })

  it('caps how many unattached photos one user can hold (12), and frees room when one is removed', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const jpeg = await makeJpeg()
    const six = Array.from({ length: 6 }, () => ({ buffer: jpeg }))
    expect((await client.upload(six)).status).toBe(201)
    const second = await client.upload(six)
    expect(second.status).toBe(201)
    const over = await client.upload([{ buffer: jpeg }])
    expect(over.status).toBe(409)
    expect(over.body.code).toBe('conflict')
    expect(storedFiles()).toHaveLength(12)

    const first = second.body.photos[0]
    expect((await client.delete(first.url)).status).toBe(204)
    expect((await client.upload([{ buffer: jpeg }])).status).toBe(201)
  })

  it('holds the cap under concurrent uploads and leaves no stray files', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const jpeg = await makeJpeg()
    const batch = Array.from({ length: 4 }, () => ({ buffer: jpeg }))
    const results = await Promise.all(Array.from({ length: 5 }, () => client.upload(batch)))
    const ok = results.filter((r) => r.status === 201).length
    expect(ok).toBe(3) // 3 x 4 = 12 fits, the rest are refused
    expect(results.filter((r) => r.status === 409)).toHaveLength(2)
    expect(await prisma.donationPhoto.count()).toBe(12)
    expect(storedFiles()).toHaveLength(12)
  })

  it('limits upload requests per user', async () => {
    const limited = buildApp({ rateLimits: { ...relaxedLimits, photoUpload: { windowMs: 60_000, max: 2 } } })
    const a = await userWithRole(limited, 'a@example.com')
    const b = await userWithRole(limited, 'b@example.com')
    const jpeg = await makeJpeg()
    expect((await a.client.upload([{ buffer: jpeg }])).status).toBe(201)
    expect((await a.client.upload([{ buffer: jpeg }])).status).toBe(201)
    const blocked = await a.client.upload([{ buffer: jpeg }])
    expect(blocked.status).toBe(429)
    expect(blocked.body.code).toBe('rate_limited')
    expect((await b.client.upload([{ buffer: jpeg }])).status).toBe(201)
  })
})

describe('authentication and request origin', () => {
  it('requires a session for every photo route', async () => {
    const anon = browser(app)
    const id = '11111111-1111-4111-8111-111111111111'
    expect((await anon.upload([{ buffer: await makeJpeg() }])).status).toBe(401)
    expect((await anon.get(`/api/v1/photos/${id}`)).status).toBe(401)
    expect((await anon.delete(`/api/v1/photos/${id}`)).status).toBe(401)
  })

  it('rejects uploads from a foreign origin', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.agent.post('/api/v1/photos').set('Origin', 'https://evil.example').attach('photos', await makeJpeg(), 'a.jpg')
    expect(res.status).toBe(403)
    expect(storedFiles()).toEqual([])
  })
})

describe('access control on stored photos', () => {
  it('lets the owner read a not-yet-attached photo; nobody else can, staff included', async () => {
    const owner = await userWithRole(app, 'owner@example.com')
    const other = await userWithRole(app, 'other@example.com')
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const photo = await uploadOne(owner.client)

    expect((await owner.client.get(photo.url)).status).toBe(200)
    const missing = await other.client.get('/api/v1/photos/11111111-1111-4111-8111-111111111111')
    for (const who of [other, staff, admin]) {
      const res = await who.client.get(photo.url)
      expect(res.status).toBe(404)
      expect(res.body).toEqual(missing.body)
    }
  })

  it('follows the donation rules once attached: owner, pickup staff and admin yes; other donors and recipient orgs no', async () => {
    const owner = await userWithRole(app, 'owner@example.com')
    const other = await userWithRole(app, 'other@example.com')
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    const admin = await userWithRole(app, 'admin@example.com', 'ADMIN')
    const org = await userWithRole(app, 'org@example.com', 'RECIPIENT_ORG')
    const photo = await uploadOne(owner.client)
    expect((await owner.client.post('/api/v1/donations', validDonation({ photoIds: [photo.id] }))).status).toBe(201)

    for (const who of [owner, staff, admin]) expect((await who.client.get(photo.url)).status).toBe(200)
    for (const who of [other, org]) expect((await who.client.get(photo.url)).status).toBe(404)
  })

  it.each([
    'not-a-uuid',
    '..',
    '..%2F..%2F.env',
    '%2e%2e%2f%2e%2e%2fetc%2fpasswd',
    '11111111-1111-4111-8111-111111111111.jpg',
    '11111111-1111-4111-8111-11111111111G',
    '11111111111141118111111111111111',
  ])('answers the malformed photo id %j with 404', async (id) => {
    const { client } = await userWithRole(app, 'a@example.com')
    expect((await client.get(`/api/v1/photos/${id}`)).status).toBe(404)
    expect((await client.delete(`/api/v1/photos/${id}`)).status).toBe(404)
  })

  it('does not serve stored files from any other URL', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadOne(client)
    for (const url of [`/${photo.id}.jpg`, `/uploads/${photo.id}.jpg`, `/api/v1/uploads/${photo.id}.jpg`, `/api/v1/photos/${photo.id}.jpg`, '/api/v1/photos/', '/static/' + photo.id]) {
      expect((await client.get(url)).status).toBe(404)
    }
  })

  it('returns 404 (not 500) if a row exists but its file has vanished', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadOne(client)
    await storage.delete(`${photo.id}.jpg`)
    const res = await client.get(photo.url)
    expect(res.status).toBe(404)
    expect(JSON.stringify(res.body)).not.toContain(PHOTO_DIR)
  })

  it('never exposes storage keys, paths or internals in any response', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.upload([{ buffer: await makeJpeg() }])
    const text = JSON.stringify(res.body)
    expect(text).not.toContain(PHOTO_DIR)
    expect(text).not.toMatch(/storageKey|ownerId|\.jpg|tmp/i)
  })
})

describe('removing unattached photos', () => {
  it('lets the owner remove one; the file and row are gone', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadOne(client)
    expect((await client.delete(photo.url)).status).toBe(204)
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
    expect((await client.get(photo.url)).status).toBe(404)
    expect((await client.delete(photo.url)).status).toBe(404)
  })

  it('refuses to remove someone else’s photo, and leaves it untouched', async () => {
    const owner = await userWithRole(app, 'owner@example.com')
    const other = await userWithRole(app, 'other@example.com')
    const photo = await uploadOne(owner.client)
    expect((await other.client.delete(photo.url)).status).toBe(404)
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect(storedFiles()).toHaveLength(1)
  })

  it('refuses to remove a photo that is part of a donation', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadOne(client)
    await client.post('/api/v1/donations', validDonation({ photoIds: [photo.id] }))
    const res = await client.delete(photo.url)
    expect(res.status).toBe(409)
    expect(res.body.code).toBe('conflict')
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect((await client.get(photo.url)).status).toBe(200)
  })
})

describe('attaching photos to a donation', () => {
  async function three(client: Client) {
    const res = await client.upload([{ buffer: await makeJpeg(30, 20) }, { buffer: await makeJpeg(40, 20) }, { buffer: await makeJpeg(50, 20) }])
    return res.body.photos as { id: string; url: string }[]
  }

  it('attaches photos in the order given and returns their URLs as `images`', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photos = await three(client)
    const order = [photos[2]!, photos[0]!, photos[1]!]
    const res = await client.post('/api/v1/donations', validDonation({ photoIds: order.map((p) => p.id) }))
    expect(res.status).toBe(201)
    expect(res.body.donation.images).toEqual(order.map((p) => p.url))

    const rows = await prisma.donationPhoto.findMany({ orderBy: { position: 'asc' } })
    expect(rows.map((r) => r.id)).toEqual(order.map((p) => p.id))
    expect(rows.every((r) => r.donationId !== null)).toBe(true)

    const again = await client.get(`/api/v1/donations/${res.body.donation.id}`)
    expect(again.body.donation.images).toEqual(order.map((p) => p.url))
    const list = await client.get('/api/v1/donations')
    expect(list.body.donations[0].images).toEqual(order.map((p) => p.url))
  })

  it('shows staff the same images, and each URL works for them', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const staff = await userWithRole(app, 'staff@example.com', 'PICKUP_STAFF')
    const [photo] = await three(client)
    const created = await client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] }))
    const seen = await staff.client.get(`/api/v1/donations/${created.body.donation.id}`)
    expect(seen.body.donation.images).toEqual([photo!.url])
    expect((await staff.client.get(seen.body.donation.images[0])).status).toBe(200)
  })

  it('still creates donations without photos', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const res = await client.post('/api/v1/donations', validDonation())
    expect(res.status).toBe(201)
    expect(res.body.donation.images).toEqual([])
  })

  it('rejects another user’s photo, with the same answer as an unknown one, and creates nothing', async () => {
    const owner = await userWithRole(app, 'owner@example.com')
    const thief = await userWithRole(app, 'thief@example.com')
    const [photo] = await three(owner.client)
    const stolen = await thief.client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] }))
    const unknown = await thief.client.post('/api/v1/donations', validDonation({ photoIds: ['11111111-1111-4111-8111-111111111111'] }))
    expect(stolen.status).toBe(400)
    expect(stolen.body).toEqual(unknown.body)
    expect(stolen.body.fieldErrors.photoIds).toBeDefined()
    expect(await prisma.donation.count()).toBe(0)
    expect((await prisma.donationPhoto.findUniqueOrThrow({ where: { id: photo!.id } })).donationId).toBeNull()
    // A failed attempt does not burn a public donation number.
    const next = await owner.client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] }))
    expect(next.body.donation.id).toBe('DON-1001')
  })

  it('does not let a photo be reused by a second donation', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const [photo] = await three(client)
    const first = await client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] }))
    expect(first.status).toBe(201)
    const second = await client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] }))
    expect(second.status).toBe(400)
    expect(await prisma.donation.count()).toBe(1)
    expect((await prisma.donationPhoto.findUniqueOrThrow({ where: { id: photo!.id } })).donationId).not.toBeNull()
  })

  it('lets exactly one of two simultaneous donations claim the same photo', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const [photo] = await three(client)
    const results = await Promise.all([
      client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] })),
      client.post('/api/v1/donations', validDonation({ photoIds: [photo!.id] })),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([201, 400])
    expect(await prisma.donation.count()).toBe(1)
    expect(await prisma.donationPhoto.count({ where: { donationId: { not: null } } })).toBe(1)
  })

  it('validates photoIds: format, duplicates and the six-photo limit', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const [a] = await three(client)
    for (const photoIds of [['nope'], [a!.id, a!.id], Array.from({ length: 7 }, () => '11111111-1111-4111-8111-111111111111'), 'x', [1]]) {
      const res = await client.post('/api/v1/donations', validDonation({ photoIds }))
      expect(res.status).toBe(400)
      expect(Object.keys(res.body.fieldErrors).some((k) => k.startsWith('photoIds'))).toBe(true)
    }
    expect(await prisma.donation.count()).toBe(0)
  })

  it('still refuses raw image data or URLs in `images`', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    expect((await client.post('/api/v1/donations', validDonation({ images: ['data:image/png;base64,AAAA'] }))).status).toBe(400)
  })

  it('attaches six photos and leaves the user’s other pending photos alone', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const files = await Promise.all(Array.from({ length: 6 }, async () => ({ buffer: await makeJpeg() })))
    const six = (await client.upload(files)).body.photos as { id: string }[]
    const extra = await uploadOne(client)
    const res = await client.post('/api/v1/donations', validDonation({ photoIds: six.map((p) => p.id) }))
    expect(res.status).toBe(201)
    expect(res.body.donation.images).toHaveLength(6)
    expect((await prisma.donationPhoto.findUniqueOrThrow({ where: { id: extra.id } })).donationId).toBeNull()
  })
})

describe('partial failures', () => {
  function flakyStorage(failOnPut: number): PhotoStorage {
    let puts = 0
    return {
      ...storage,
      async put(key, data) {
        puts += 1
        if (puts === failOnPut) throw new Error(`disk exploded at ${PHOTO_DIR}/secret`)
        return storage.put(key, data)
      },
    }
  }

  it('removes files already written and records nothing when a later write fails', async () => {
    const broken = buildApp({ photoStorage: flakyStorage(3) })
    const { client } = await userWithRole(broken, 'a@example.com')
    const jpeg = await makeJpeg()
    const res = await client.upload([{ buffer: jpeg }, { buffer: jpeg }, { buffer: jpeg }, { buffer: jpeg }])
    expect(res.status).toBe(500)
    expect(res.body).toEqual({ code: 'internal', message: 'Something went wrong.' })
    expect(JSON.stringify(res.body)).not.toMatch(/disk exploded|secret/)
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
  })

  it('removes its files when the quota check inside the transaction fails after the files were written', async () => {
    // Two simultaneous uploads each pass the early quota check (0 pending), both write their
    // file, and then the database serialises them: the loser must delete the file it wrote.
    const { defaultPhotoLimits } = await import('../src/modules/photos/limits.js')
    const tight = buildApp({ photoLimits: { ...defaultPhotoLimits, maxPendingPerUser: 1 } })
    const { client } = await userWithRole(tight, 'a@example.com')
    const jpeg = await makeJpeg()
    const results = await Promise.all([client.upload([{ buffer: jpeg }]), client.upload([{ buffer: jpeg }])])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect(storedFiles()).toHaveLength(1)
    const winner = results.find((r) => r.status === 201)!.body.photos[0]
    expect(storedFiles()).toEqual([`${winner.id}.jpg`])
  })

  it('treats a failing file delete as non-fatal for removal; the row is gone and cleanup can retry', async () => {
    const failingDelete: PhotoStorage = { ...storage, async delete() { throw new Error('cannot unlink') } }
    const flaky = buildApp({ photoStorage: failingDelete })
    const { client } = await userWithRole(flaky, 'a@example.com')
    const photo = await uploadOne(client)
    expect((await client.delete(photo.url)).status).toBe(204)
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toHaveLength(1) // orphan left for the cleanup job, never exposed
    expect((await client.get(photo.url)).status).toBe(404)
  })
})
