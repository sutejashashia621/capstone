import type { PrismaClient } from '../../generated/prisma/client.js'
import { ORPHAN_GRACE_MS, defaultPhotoLimits } from './limits.js'
import { isTemporaryKey } from './localDiskStorage.js'
import type { PhotoStorage } from './storage.js'

export interface CleanupReport {
  /** Unattached photos older than the TTL whose rows were removed. */
  abandonedPhotos: number
  /** Files that had no database row (or were leftover temp files) and were removed. */
  orphanFiles: number
  /** Deletions that failed; the next run retries them. */
  failures: number
}

const BATCH = 100

/**
 * Removes abandoned uploads, in two passes:
 *  1. unattached photo rows older than the TTL: the row goes first (conditional on still being
 *     unattached, so a racing attach wins), then its file;
 *  2. stored files with no row, older than a grace period: crash leftovers and failed deletes.
 * Safe to run at any time and as often as wanted.
 */
export async function cleanupAbandonedPhotos(options: {
  prisma: PrismaClient
  storage: PhotoStorage
  now?: Date
  pendingTtlMs?: number
  orphanGraceMs?: number
}): Promise<CleanupReport> {
  const { prisma, storage } = options
  const now = options.now ?? new Date()
  const ttl = options.pendingTtlMs ?? defaultPhotoLimits.pendingTtlMs
  const grace = options.orphanGraceMs ?? ORPHAN_GRACE_MS
  const report: CleanupReport = { abandonedPhotos: 0, orphanFiles: 0, failures: 0 }

  const removeFile = async (key: string) => {
    try {
      await storage.delete(key)
      return true
    } catch (error) {
      console.error('Cleanup could not remove a stored file.', error)
      report.failures++
      return false
    }
  }

  // Pass 1: expired unattached photos.
  const cutoff = new Date(now.getTime() - ttl)
  for (;;) {
    const stale = await prisma.donationPhoto.findMany({
      where: { donationId: null, createdAt: { lt: cutoff } },
      orderBy: { createdAt: 'asc' },
      take: BATCH,
      select: { id: true, storageKey: true },
    })
    let removedThisRound = 0
    for (const photo of stale) {
      const removed = await prisma.donationPhoto.deleteMany({ where: { id: photo.id, donationId: null } })
      if (removed.count !== 1) continue
      removedThisRound++
      report.abandonedPhotos++
      await removeFile(photo.storageKey)
    }
    if (stale.length < BATCH || removedThisRound === 0) break
  }

  // Pass 2: files nobody references.
  const orphanCutoff = now.getTime() - grace
  let chunk: string[] = []
  const flush = async () => {
    if (chunk.length === 0) return
    const known = new Set(
      (await prisma.donationPhoto.findMany({ where: { storageKey: { in: chunk } }, select: { storageKey: true } })).map(
        (row) => row.storageKey,
      ),
    )
    for (const key of chunk) {
      if (known.has(key)) continue
      if (await removeFile(key)) report.orphanFiles++
    }
    chunk = []
  }
  for await (const object of storage.list()) {
    if (object.modifiedAt.getTime() >= orphanCutoff) continue
    if (isTemporaryKey(object.key)) {
      if (await removeFile(object.key)) report.orphanFiles++
      continue
    }
    chunk.push(object.key)
    if (chunk.length >= BATCH) await flush()
  }
  await flush()

  return report
}
