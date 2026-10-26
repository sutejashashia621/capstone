import { createApp } from './app.js'
import { env } from './config/env.js'
import { prisma } from './lib/prisma.js'
import { createMailer } from './modules/recovery/mailer.js'
import { createPhotoStorage } from './modules/photos/storageFactory.js'

const app = createApp({
  prisma,
  photoStorage: createPhotoStorage(env),
  mailer: createMailer(env),
  checkDatabase: async () => {
    await prisma.$queryRaw`SELECT 1`
  },
})

const server = app.listen(env.PORT, () => {
  console.log(`ClothRelay API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`)
})

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down.`)
  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
}
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
