import { Router, type RequestHandler } from 'express'
import multer from 'multer'
import { pipeline } from 'node:stream/promises'
import type { PrismaClient } from '../../generated/prisma/client.js'
import { AppError } from '../../lib/errors.js'
import type { buildLimiters } from '../../middleware/rateLimit.js'
import { requireRole, requireVerifiedEmail } from '../../middleware/requireAuth.js'
import type { PhotoLimits } from './limits.js'
import { DONOR_ROLES } from '../donations/transitions.js'
import { PHOTO_MIME_TYPE } from './limits.js'
import { createPhotoService, toPublicPhoto } from './service.js'
import type { PhotoStorage } from './storage.js'

interface PhotoRouterDeps {
  prisma: PrismaClient
  storage: PhotoStorage
  limits: PhotoLimits
  requireAuth: RequestHandler
  limiters: ReturnType<typeof buildLimiters>
  now: () => Date
}

export function photosRouter({ prisma, storage, limits, requireAuth, limiters, now }: PhotoRouterDeps): Router {
  const router = Router()
  const service = createPhotoService({ prisma, storage, limits, now })

  // Memory storage with hard limits: nothing from a client is ever written to disk
  // until it has been validated and re-encoded.
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: limits.maxFileBytes,
      files: limits.maxFilesPerRequest,
      parts: limits.maxFilesPerRequest,
      fields: 0,
      headerPairs: 50,
    },
  })

  /** Cheap early refusal of obviously oversized bodies, before any parsing starts. */
  const rejectHugeBodies: RequestHandler = (req, _res, next) => {
    const length = Number(req.get('content-length') ?? 0)
    const ceiling = limits.maxFilesPerRequest * limits.maxFileBytes + 1024 * 1024
    if (Number.isFinite(length) && length > ceiling) {
      throw new AppError(413, 'validation', 'This upload is too large.')
    }
    next()
  }

  router.use(requireAuth)

  // Field name: "photos" (repeat it for several files). Donors only: photos exist to be attached to a donation,
  // and only donors submit donations.
  router.post('/', requireRole(...DONOR_ROLES), requireVerifiedEmail, limiters.photoUpload, rejectHugeBodies, upload.array('photos', limits.maxFilesPerRequest), async (req, res) => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? []
    const photos = await service.upload(req.auth!.user, files.map((file) => file.buffer))
    res.status(201).json({ photos: photos.map(toPublicPhoto) })
  })

  router.get('/:photoId', async (req, res) => {
    const { stream, size } = await service.open(req.auth!.user, String(req.params.photoId))
    // Type comes from our own re-encoding, never from the client; the body is never cached.
    res.set({
      'Content-Type': PHOTO_MIME_TYPE,
      'Content-Length': String(size),
      'Content-Disposition': 'inline',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    try {
      await pipeline(stream, res)
    } catch {
      res.destroy()
    }
  })

  router.delete('/:photoId', async (req, res) => {
    await service.remove(req.auth!.user, String(req.params.photoId))
    res.status(204).end()
  })

  return router
}
