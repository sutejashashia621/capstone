/**
 * Removes abandoned photo uploads. Run it on a schedule (e.g. hourly from cron):
 *   development:  npm run photos:cleanup
 *   production:   node dist/jobs/cleanupPhotos.js
 */
import { env } from '../config/env.js'
import { prisma } from '../lib/prisma.js'
import { cleanupAbandonedPhotos } from '../modules/photos/cleanup.js'
import { createPhotoStorage } from '../modules/photos/storageFactory.js'

try {
  const report = await cleanupAbandonedPhotos({ prisma, storage: createPhotoStorage(env) })
  console.log(
    `Photo cleanup: ${report.abandonedPhotos} abandoned upload(s) removed, ` +
      `${report.orphanFiles} orphan file(s) removed, ${report.failures} failure(s).`,
  )
  if (report.failures > 0) process.exitCode = 1
} catch (error) {
  console.error('Photo cleanup failed.', error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await prisma.$disconnect()
}
