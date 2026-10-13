import { randomUUID } from 'node:crypto'
import type { Readable } from 'node:stream'
import type { DonationPhoto, PrismaClient, User } from '../../generated/prisma/client.js'
import { AppError, errors, type FieldErrors } from '../../lib/errors.js'
import { STAFF_ROLES } from '../donations/transitions.js'
import { ImageRejectedError, processImage } from './imageProcessing.js'
import { PHOTO_MIME_TYPE, type PhotoLimits } from './limits.js'
import { photoKeyFor, type PhotoStorage } from './storage.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const photoUrl = (id: string): string => `/api/v1/photos/${id}`

export interface PublicPhoto {
  id: string
  url: string
  bytes: number
  createdAt: string
}

export const toPublicPhoto = (photo: DonationPhoto): PublicPhoto => ({
  id: photo.id,
  url: photoUrl(photo.id),
  bytes: photo.bytes,
  createdAt: photo.createdAt.toISOString(),
})

const notFound = () => errors.notFound('This photo could not be found.')

export function createPhotoService(deps: { prisma: PrismaClient; storage: PhotoStorage; limits: PhotoLimits; now?: () => Date }) {
  const { prisma, storage, limits } = deps
  const now = deps.now ?? (() => new Date())

  const pendingCount = (ownerId: string) => prisma.donationPhoto.count({ where: { ownerId, donationId: null } })

  /** Deletes the file behind a row that has just been removed. A failure leaves an orphan for the sweep. */
  async function dropFile(key: string): Promise<void> {
    try {
      await storage.delete(key)
    } catch (error) {
      console.error('Photo file could not be removed; the cleanup job will retry.', error)
    }
  }

  return {
    /**
     * All-or-nothing: every file is validated and processed first, then written, then
     * recorded. If any step fails, files written so far are removed and no rows exist.
     */
    async upload(user: User, files: Buffer[]): Promise<DonationPhoto[]> {
      if (files.length === 0) throw new AppError(400, 'validation', 'Choose at least one photo.')

      // Stale unattached photos of this user make room before the quota is checked.
      await this.removeStalePending(user.id)
      if ((await pendingCount(user.id)) + files.length > limits.maxPendingPerUser) {
        throw errors.conflict(
          `You already have ${limits.maxPendingPerUser} photos waiting to be attached. Attach or remove some first.`,
        )
      }

      const results = await Promise.allSettled(files.map((file) => processImage(file, limits)))
      const fieldErrors: FieldErrors = {}
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') return
        const reason = result.reason
        if (!(reason instanceof ImageRejectedError)) throw reason
        fieldErrors[`photos.${index}`] =
          reason.reason === 'unsupported'
            ? 'Unsupported file. Use a JPEG, PNG or WebP photo.'
            : 'This image could not be read. Try a different photo.'
      })
      if (Object.keys(fieldErrors).length > 0) {
        throw new AppError(400, 'validation', 'One or more photos could not be used. Nothing was uploaded.', fieldErrors)
      }

      const prepared = results.map((result) => {
        const id = randomUUID()
        return { id, key: photoKeyFor(id), data: (result as PromiseFulfilledResult<{ data: Buffer }>).value.data }
      })

      const written: string[] = []
      try {
        for (const item of prepared) {
          await storage.put(item.key, item.data)
          written.push(item.key)
        }
        return await prisma.$transaction(async (tx) => {
          // Serialise this user's uploads so concurrent requests cannot exceed the quota together.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${user.id}))`
          const pending = await tx.donationPhoto.count({ where: { ownerId: user.id, donationId: null } })
          if (pending + prepared.length > limits.maxPendingPerUser) {
            throw errors.conflict(
              `You already have ${limits.maxPendingPerUser} photos waiting to be attached. Attach or remove some first.`,
            )
          }
          return tx.donationPhoto.createManyAndReturn({
            data: prepared.map((item) => ({
              id: item.id,
              ownerId: user.id,
              storageKey: item.key,
              mimeType: PHOTO_MIME_TYPE,
              bytes: item.data.length,
            })),
          })
        })
      } catch (error) {
        await Promise.allSettled(written.map((key) => storage.delete(key)))
        throw error
      }
    },

    /** Owner: any of their photos. Staff: photos attached to a donation. Everyone else: 404. */
    async open(viewer: User, photoId: string): Promise<{ photo: DonationPhoto; stream: Readable; size: number }> {
      if (!UUID_PATTERN.test(photoId)) throw notFound()
      const photo = await prisma.donationPhoto.findUnique({ where: { id: photoId } })
      const allowed = photo && (photo.ownerId === viewer.id || (photo.donationId !== null && STAFF_ROLES.includes(viewer.role)))
      if (!photo || !allowed) throw notFound()

      const object = await storage.open(photo.storageKey)
      if (!object) {
        console.error(`Photo ${photo.id} has a database row but no stored file.`)
        throw notFound()
      }
      return { photo, ...object }
    },

    /** Only the owner, and only before the photo is attached to a donation. */
    async remove(user: User, photoId: string): Promise<void> {
      if (!UUID_PATTERN.test(photoId)) throw notFound()
      const photo = await prisma.donationPhoto.findUnique({ where: { id: photoId } })
      if (!photo || photo.ownerId !== user.id) throw notFound()
      if (photo.donationId !== null) throw errors.conflict('This photo is already part of a donation and cannot be removed.')

      // Conditional on still being unattached, so a racing attach wins and nothing is lost.
      const removed = await prisma.donationPhoto.deleteMany({ where: { id: photo.id, donationId: null } })
      if (removed.count !== 1) throw errors.conflict('This photo is already part of a donation and cannot be removed.')
      await dropFile(photo.storageKey)
    },

    /** Opportunistic cleanup of one user's abandoned uploads; the global job does the rest. */
    async removeStalePending(ownerId: string): Promise<void> {
      const stale = await prisma.donationPhoto.findMany({
        where: { ownerId, donationId: null, createdAt: { lt: new Date(now().getTime() - limits.pendingTtlMs) } },
        select: { id: true, storageKey: true },
      })
      for (const photo of stale) {
        const removed = await prisma.donationPhoto.deleteMany({ where: { id: photo.id, donationId: null } })
        if (removed.count === 1) await dropFile(photo.storageKey)
      }
    },
  }
}

export type PhotoService = ReturnType<typeof createPhotoService>
