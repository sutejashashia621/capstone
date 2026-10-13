import { randomUUID } from 'node:crypto'
import { utimesSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { cleanupAbandonedPhotos } from '../src/modules/photos/cleanup.js'
import { defaultPhotoLimits, ORPHAN_GRACE_MS } from '../src/modules/photos/limits.js'
import type { PhotoStorage } from '../src/modules/photos/storage.js'
import { PHOTO_DIR, buildApp, makeJpeg, prisma, resetAuthData, storage, storedFiles, userWithRole, validDonation } from './helpers.js'

const app = buildApp()
const HOUR = 60 * 60 * 1000
const TTL = defaultPhotoLimits.pendingTtlMs

beforeEach(resetAuthData)

async function uploadFor(client: Awaited<ReturnType<typeof userWithRole>>['client']) {
  const res = await client.upload([{ buffer: await makeJpeg() }])
  return res.body.photos[0] as { id: string }
}

/** Pretends a photo was uploaded `hoursAgo` hours ago. */
const age = (id: string, hoursAgo: number) =>
  prisma.donationPhoto.update({ where: { id }, data: { createdAt: new Date(Date.now() - hoursAgo * HOUR) } })

const ageFile = (name: string, hoursAgo: number) => {
  const when = new Date(Date.now() - hoursAgo * HOUR)
  utimesSync(path.join(PHOTO_DIR, name), when, when)
}

const run = (overrides: Parameters<typeof cleanupAbandonedPhotos>[0] extends infer T ? Partial<T> : never = {}) =>
  cleanupAbandonedPhotos({ prisma, storage, ...overrides })

describe('abandoned uploads', () => {
  it('removes unattached photos older than the TTL, row and file', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const old = await uploadFor(client)
    await age(old.id, 25)
    const report = await run()
    expect(report).toEqual({ abandonedPhotos: 1, orphanFiles: 0, failures: 0 })
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
  })

  it('keeps recent unattached photos', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const fresh = await uploadFor(client)
    await age(fresh.id, 23)
    expect(await run()).toMatchObject({ abandonedPhotos: 0 })
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect(storedFiles()).toEqual([`${fresh.id}.jpg`])
  })

  it('never touches photos attached to a donation, however old', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadFor(client)
    await client.post('/api/v1/donations', validDonation({ photoIds: [photo.id] }))
    await age(photo.id, 24 * 365)
    ageFile(`${photo.id}.jpg`, 24 * 365)
    expect(await run({ now: new Date(Date.now() + 1000 * TTL) })).toEqual({ abandonedPhotos: 0, orphanFiles: 0, failures: 0 })
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect(storedFiles()).toHaveLength(1)
  })

  it('is not blocked by a full batch of old attached photos ahead of the abandoned one', async () => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    const first = await uploadFor(client)
    const donation = await client.post('/api/v1/donations', validDonation({ photoIds: [first.id] }))
    const donationId = (await prisma.donation.findFirstOrThrow({ where: { publicNumber: Number(donation.body.donation.id.slice(4)) } })).id
    // 120 attached photos, all older than the one abandoned upload that must still be found.
    const attached = Array.from({ length: 120 }, (_, i) => {
      const id = randomUUID()
      return { id, ownerId: user.id, donationId, position: i + 1, storageKey: `${id}.jpg`, mimeType: 'image/jpeg', bytes: 1, createdAt: new Date(Date.now() - 400 * HOUR) }
    })
    await prisma.donationPhoto.createMany({ data: attached })
    const abandoned = await uploadFor(client)
    await age(abandoned.id, 48)

    const report = await run()
    expect(report.abandonedPhotos).toBe(1)
    expect(await prisma.donationPhoto.count({ where: { id: abandoned.id } })).toBe(0)
    expect(await prisma.donationPhoto.count({ where: { donationId } })).toBe(121)
  })

  it('handles more rows than one batch', async () => {
    const { user } = await userWithRole(app, 'a@example.com')
    const rows = Array.from({ length: 250 }, () => {
      const id = randomUUID()
      return { id, ownerId: user.id, storageKey: `${id}.jpg`, mimeType: 'image/jpeg', bytes: 1, createdAt: new Date(Date.now() - 48 * HOUR) }
    })
    await prisma.donationPhoto.createMany({ data: rows })
    for (const row of rows) await storage.put(row.storageKey, Buffer.from('x'))
    const report = await run()
    expect(report.abandonedPhotos).toBe(250)
    expect(await prisma.donationPhoto.count()).toBe(0)
    expect(storedFiles()).toEqual([])
  })

  it('is safe to run repeatedly', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    await age((await uploadFor(client)).id, 30)
    await run()
    expect(await run()).toEqual({ abandonedPhotos: 0, orphanFiles: 0, failures: 0 })
  })
})

describe('orphaned files', () => {
  const orphan = async (hoursAgo: number) => {
    const key = `${randomUUID()}.jpg`
    await storage.put(key, Buffer.from('x'))
    ageFile(key, hoursAgo)
    return key
  }

  it('removes stored files that no row refers to once past the grace period', async () => {
    const key = await orphan(2)
    expect(await run()).toEqual({ abandonedPhotos: 0, orphanFiles: 1, failures: 0 })
    expect(storedFiles()).not.toContain(key)
  })

  it('leaves recent files alone (an upload may still be mid-flight)', async () => {
    const key = await orphan(ORPHAN_GRACE_MS / HOUR / 2)
    expect(await run()).toMatchObject({ orphanFiles: 0 })
    expect(storedFiles()).toContain(key)
  })

  it('keeps files that do have a row', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadFor(client)
    ageFile(`${photo.id}.jpg`, 5)
    expect(await run()).toMatchObject({ orphanFiles: 0 })
    expect(storedFiles()).toEqual([`${photo.id}.jpg`])
  })

  it('clears stale temporary files left by an interrupted write', async () => {
    const temp = `${randomUUID()}.jpg.tmp-0123456789abcdef`
    writeFileSync(path.join(PHOTO_DIR, temp), 'partial')
    ageFile(temp, 3)
    expect(await run()).toMatchObject({ orphanFiles: 1 })
    expect(storedFiles()).toEqual([])
  })

  it('ignores files that are not ours', async () => {
    writeFileSync(path.join(PHOTO_DIR, 'README.txt'), 'not a photo')
    ageFile('README.txt', 100)
    expect(await run()).toEqual({ abandonedPhotos: 0, orphanFiles: 0, failures: 0 })
    expect(storedFiles()).toEqual(['README.txt'])
  })

  it('also removes the file left behind when a deletion failed earlier', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const photo = await uploadFor(client)
    await prisma.donationPhoto.delete({ where: { id: photo.id } }) // row gone, file remains
    ageFile(`${photo.id}.jpg`, 2)
    expect(await run()).toMatchObject({ orphanFiles: 1 })
    expect(storedFiles()).toEqual([])
  })
})

describe('failure handling', () => {
  it('reports a failed deletion, keeps going, and retries on the next run', async () => {
    const { client } = await userWithRole(app, 'a@example.com')
    const stuck = await uploadFor(client)
    const fine = await uploadFor(client)
    await age(stuck.id, 30)
    await age(fine.id, 30)

    const flaky: PhotoStorage = {
      ...storage,
      async delete(key) {
        if (key === `${stuck.id}.jpg`) throw new Error('permission denied /secret/path')
        return storage.delete(key)
      },
    }
    const first = await cleanupAbandonedPhotos({ prisma, storage: flaky })
    expect(first.abandonedPhotos).toBe(2)
    expect(first.failures).toBeGreaterThanOrEqual(1)
    expect(storedFiles()).toEqual([`${stuck.id}.jpg`]) // only the stuck file remains

    ageFile(`${stuck.id}.jpg`, 3)
    const second = await run()
    expect(second).toMatchObject({ orphanFiles: 1, failures: 0 })
    expect(storedFiles()).toEqual([])
  })
})

describe('opportunistic cleanup at upload time', () => {
  it('frees quota held by a user’s own expired photos', async () => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    const rows = Array.from({ length: 12 }, () => {
      const id = randomUUID()
      return { id, ownerId: user.id, storageKey: `${id}.jpg`, mimeType: 'image/jpeg', bytes: 1, createdAt: new Date(Date.now() - 48 * HOUR) }
    })
    await prisma.donationPhoto.createMany({ data: rows })
    for (const row of rows) await storage.put(row.storageKey, Buffer.from('x'))

    const res = await client.upload([{ buffer: await makeJpeg() }])
    expect(res.status).toBe(201)
    expect(await prisma.donationPhoto.count()).toBe(1)
    expect(storedFiles()).toEqual([`${res.body.photos[0].id}.jpg`])
  })

  it('does not touch another user’s expired photos', async () => {
    const mine = await userWithRole(app, 'mine@example.com')
    const theirs = await userWithRole(app, 'theirs@example.com')
    const stale = await uploadFor(theirs.client)
    await age(stale.id, 48)
    await mine.client.upload([{ buffer: await makeJpeg() }])
    expect(await prisma.donationPhoto.count({ where: { id: stale.id } })).toBe(1)
  })
})

describe('account cleanup', () => {
  it('deleting a user removes their photo rows (files are then swept as orphans)', async () => {
    const { client, user } = await userWithRole(app, 'a@example.com')
    const photo = await uploadFor(client)
    await prisma.user.delete({ where: { id: user.id } })
    expect(await prisma.donationPhoto.count()).toBe(0)
    ageFile(`${photo.id}.jpg`, 2)
    expect(await run()).toMatchObject({ orphanFiles: 1 })
    expect(storedFiles()).toEqual([])
  })
})
