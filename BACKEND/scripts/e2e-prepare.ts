/**
 * Puts the TEST database into a known state for the frontend's end-to-end run
 * (FRONTEND/e2e-http.mjs): clears every table, restarts donation numbering at DON-1001, and
 * seeds the demo account with its four sample donations.
 *
 * Refuses to run unless NODE_ENV=test and the database name ends in "_test", so it cannot touch
 * clothrelay_dev. Run: NODE_ENV=test DATABASE_URL=<test url> npx tsx scripts/e2e-prepare.ts
 */
import { env } from '../src/config/env.js'
import { prisma } from '../src/lib/prisma.js'
import { seedDevelopment } from './seed.js'

const rows = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`
const database = rows[0]?.db ?? ''
if (env.NODE_ENV !== 'test' || !database.endsWith('_test')) {
  console.error(`Refusing: needs NODE_ENV=test and a *_test database (got NODE_ENV=${env.NODE_ENV}, database "${database}").`)
  process.exit(1)
}

await prisma.passwordResetToken.deleteMany()
await prisma.session.deleteMany()
await prisma.donationPhoto.deleteMany()
await prisma.contactMessage.deleteMany()
await prisma.donation.deleteMany()
await prisma.user.deleteMany()
await prisma.$executeRaw`ALTER SEQUENCE "Donation_publicNumber_seq" RESTART`
const report = await seedDevelopment(prisma)
console.log(`Prepared ${database}: ${JSON.stringify(report)}`)
await prisma.$disconnect()
