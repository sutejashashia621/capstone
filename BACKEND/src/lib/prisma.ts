import { PrismaPg } from '@prisma/adapter-pg'
import { env } from '../config/env.js'
import { PrismaClient } from '../generated/prisma/client.js'

/**
 * Every connection runs in UTC, whatever the PostgreSQL server's own timezone is.
 *
 * Without this, timestamps are written as UTC wall-clock values and then interpreted in the
 * server's timezone, so on a server set to e.g. Asia/Kolkata every stored instant was 5.5
 * hours early. Prisma read the values back "correctly", which hid the problem, but the real
 * instants in the database were wrong, and anything using the database's own clock (now(),
 * SQL defaults, reports, backups) disagreed with the application. See tests/timezone.test.ts.
 */
export const DB_SESSION_OPTIONS = '-c TimeZone=UTC'

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: env.DATABASE_URL, options: DB_SESSION_OPTIONS }),
})
