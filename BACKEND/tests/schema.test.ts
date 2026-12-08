import { afterAll, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.js'

afterAll(async () => {
  await prisma.$disconnect()
})

describe('database schema (migrations applied to clothrelay_test)', () => {
  it('connects to the dedicated test database', async () => {
    const rows = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`
    expect(rows[0]?.current_database).toBe('clothrelay_test')
  })

  it('has every expected table', async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    const names = rows.map((row) => row.table_name)
    for (const table of [
      'User',
      'Session',
      'Donation',
      'DonationItem',
      'DonationPhoto',
      'StatusEvent',
      'ContactMessage',
      'PasswordResetToken',
    ]) {
      expect(names).toContain(table)
    }
  })

  it('numbers public donations from 1001', async () => {
    const rows = await prisma.$queryRaw<{ start_value: bigint }[]>`
      SELECT start_value FROM pg_sequences WHERE sequencename = 'Donation_publicNumber_seq'`
    expect(Number(rows[0]?.start_value)).toBe(1001)
  })

  it('keeps items in a stable order per donation', async () => {
    const rows = await prisma.$queryRaw<{ indexname: string }[]>`
      SELECT indexname FROM pg_indexes WHERE tablename = 'DonationItem'`
    expect(rows.map((row) => row.indexname)).toContain('DonationItem_donationId_position_key')
  })
})
