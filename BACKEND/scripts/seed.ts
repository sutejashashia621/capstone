/**
 * Development-only seed: the existing demo account and its four sample donations
 * (mirrors FRONTEND/src/services/seed.ts). Run with `npm run db:seed`.
 *
 * Safe by construction:
 *  - refuses NODE_ENV=production in the function itself, and the CLI additionally
 *    requires NODE_ENV=development and a database whose name ends in "_dev";
 *  - idempotent: existing rows are left untouched, so re-running creates nothing new;
 *  - never overwrites: a demo donation number held by another user aborts the run;
 *  - this file lives outside src/, so it is not part of the production build.
 */
import { pathToFileURL } from 'node:url'
import { env } from '../src/config/env.js'
import type { ClothingSize, ClothingType, Condition, DonationStatus, Gender, AgeGroup, PrismaClient, TimeSlot } from '../src/generated/prisma/client.js'
import { addDays, todayInIST } from '../src/lib/dates.js'
import { hashPassword } from '../src/lib/password.js'
import { prisma } from '../src/lib/prisma.js'

export const DEMO_EMAIL = 'meera.iyer@clothrelay.test'
export const DEMO_PASSWORD = 'demo1234'

/**
 * Development-only operations accounts, so the donation lifecycle can be demonstrated locally.
 * They exist ONLY because this seed refuses to run in production (see assertSeedAllowed), and are
 * never created by signup, which always makes donors.
 */
export const DEMO_ADMIN = {
  email: 'admin@clothrelay.test',
  password: 'admin1234',
  fullName: 'ClothRelay Admin',
  phone: '+91 98000 00001',
  role: 'ADMIN',
} as const
export const DEMO_STAFF = {
  email: 'staff@clothrelay.test',
  password: 'staff1234',
  fullName: 'ClothRelay Pickup Staff',
  phone: '+91 98000 00002',
  role: 'PICKUP_STAFF',
} as const
const PRIVILEGED_DEMO_ACCOUNTS = [DEMO_ADMIN, DEMO_STAFF]

const DEMO_ADDRESS = {
  house: '402, Sagar Residency',
  area: '12th Main, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
}

interface SampleItem {
  type: ClothingType
  gender: Gender
  ageGroup: AgeGroup
  size: ClothingSize
  condition: Condition
  quantity: number
  description: string
}

interface SampleDonation {
  publicNumber: number
  createdDaysAgo: number
  /** Pickup date relative to today (negative = past). */
  pickupDayOffset: number
  timeSlot: TimeSlot
  instructions: string
  notes?: string
  status: DonationStatus
  items: SampleItem[]
  /** [status, days ago, note] */
  timeline: [DonationStatus, number, string][]
}

const SAMPLES: SampleDonation[] = [
  {
    publicNumber: 1001,
    createdDaysAgo: 41,
    pickupDayOffset: -39,
    timeSlot: 'MORNING',
    instructions: 'Ring the bell twice. If there is no answer, leave with the security desk.',
    notes: 'Two shirts need a button replaced before distribution.',
    status: 'DELIVERED',
    items: [
      { type: 'SHIRT', gender: 'MALE', ageGroup: 'ADULT', size: 'L', condition: 'GOOD', quantity: 3, description: 'Cotton formal shirts, washed and folded. One has a missing cuff button.' },
      { type: 'TROUSERS', gender: 'MALE', ageGroup: 'ADULT', size: 'OTHER', condition: 'USABLE', quantity: 2, description: 'Office trousers with light wear at the hem.' },
    ],
    timeline: [
      ['SUBMITTED', 41, 'Donation recorded from the donor dashboard.'],
      ['VERIFIED', 40, 'Item list and photos reviewed.'],
      ['PICKUP_ASSIGNED', 39, 'Morning slot reserved for Indiranagar.'],
      ['PICKED_UP', 38, 'Collected and moved to the sorting centre.'],
      ['DELIVERED', 36, 'Sample record — handed to a recipient organisation.'],
    ],
  },
  {
    publicNumber: 1002,
    createdDaysAgo: 12,
    pickupDayOffset: -9,
    timeSlot: 'EVENING',
    instructions: 'Please call before arriving.',
    status: 'PICKED_UP',
    items: [
      { type: 'SAREE', gender: 'FEMALE', ageGroup: 'ADULT', size: 'OTHER', condition: 'LIKE_NEW', quantity: 4, description: 'Cotton and georgette sarees, worn once each.' },
    ],
    timeline: [
      ['SUBMITTED', 12, 'Donation recorded from the donor dashboard.'],
      ['VERIFIED', 11, 'Item list reviewed.'],
      ['PICKUP_ASSIGNED', 10, 'Evening slot reserved.'],
      ['PICKED_UP', 9, 'Collected and moved to the sorting centre.'],
    ],
  },
  {
    publicNumber: 1003,
    createdDaysAgo: 3,
    pickupDayOffset: 2,
    timeSlot: 'AFTERNOON',
    instructions: 'Leave with the apartment watchman if unavailable.',
    notes: 'Please keep the clothes in a labelled bag.',
    status: 'PICKUP_ASSIGNED',
    items: [
      { type: 'KURTA', gender: 'UNISEX', ageGroup: 'TEENAGER', size: 'M', condition: 'GOOD', quantity: 2, description: 'Handloom kurtas, gently worn.' },
      { type: 'SWEATER', gender: 'FEMALE', ageGroup: 'SENIOR', size: 'L', condition: 'USABLE', quantity: 1, description: 'Wool sweater with a small pull at the left sleeve.' },
    ],
    timeline: [
      ['SUBMITTED', 3, 'Donation recorded from the donor dashboard.'],
      ['VERIFIED', 2, 'Item list reviewed.'],
      ['PICKUP_ASSIGNED', 1, 'Afternoon slot reserved for your address.'],
    ],
  },
  {
    publicNumber: 1004,
    createdDaysAgo: 1,
    pickupDayOffset: 1,
    timeSlot: 'MORNING',
    instructions: '',
    status: 'SUBMITTED',
    items: [
      { type: 'T_SHIRT', gender: 'UNISEX', ageGroup: 'CHILD', size: 'S', condition: 'GOOD', quantity: 4, description: 'School and casual t-shirts, outgrown but clean.' },
    ],
    timeline: [['SUBMITTED', 1, 'Donation recorded from the donor dashboard.']],
  },
]

export interface SeedReport {
  userCreated: boolean
  /** Demo admin / pickup-staff accounts created this run (0 when they already exist). */
  privilegedAccountsCreated: number
  /** Demo staff e-mails already taken by someone else: left exactly as they are, never promoted. */
  privilegedAccountsSkipped: number
  donationsCreated: number
  donationsSkipped: number
}

/** Throws when seeding must not happen. Used by the function and by the CLI. */
export function assertSeedAllowed(nodeEnv: string): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to seed: NODE_ENV is "production". Demo data is for development only.')
  }
}

export async function seedDevelopment(
  db: PrismaClient,
  options: { now?: Date; nodeEnv?: string } = {},
): Promise<SeedReport> {
  assertSeedAllowed(options.nodeEnv ?? env.NODE_ENV)
  const now = options.now ?? new Date()
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
  const today = todayInIST(now)

  return db.$transaction(async (tx) => {
    let user = await tx.user.findUnique({ where: { email: DEMO_EMAIL } })
    const userCreated = !user
    user ??= await tx.user.create({
      data: {
        fullName: 'Meera Iyer',
        email: DEMO_EMAIL,
        phone: '+91 98450 27193',
        passwordHash: await hashPassword(DEMO_PASSWORD),
        role: 'DONOR',
        emailVerifiedAt: now,
        addressHouse: DEMO_ADDRESS.house,
        addressArea: DEMO_ADDRESS.area,
        addressCity: DEMO_ADDRESS.city,
        addressState: DEMO_ADDRESS.state,
        addressPincode: DEMO_ADDRESS.pincode,
        createdAt: daysAgo(64),
      },
    })

    let privilegedCreated = 0
    let privilegedSkipped = 0
    for (const account of PRIVILEGED_DEMO_ACCOUNTS) {
      const existing = await tx.user.findUnique({ where: { email: account.email } })
      if (existing) {
        // Never modify an existing account: if it is not already the demo staff account it is
        // someone else's, and silently promoting or demoting it would be a security hazard.
        if (existing.role !== account.role) privilegedSkipped++
        continue
      }
      await tx.user.create({
        data: {
          fullName: account.fullName,
          email: account.email,
          phone: account.phone,
          passwordHash: await hashPassword(account.password),
          role: account.role,
          emailVerifiedAt: now,
        },
      })
      privilegedCreated++
    }

    let created = 0
    let skipped = 0
    for (const sample of SAMPLES) {
      const existing = await tx.donation.findUnique({ where: { publicNumber: sample.publicNumber } })
      if (existing) {
        if (existing.userId !== user.id) {
          throw new Error(`Refusing to seed: DON-${sample.publicNumber} already belongs to another user.`)
        }
        skipped++
        continue
      }
      await tx.donation.create({
        data: {
          publicNumber: sample.publicNumber,
          userId: user.id,
          status: sample.status,
          notes: sample.notes ?? null,
          pickupHouse: DEMO_ADDRESS.house,
          pickupArea: DEMO_ADDRESS.area,
          pickupCity: DEMO_ADDRESS.city,
          pickupState: DEMO_ADDRESS.state,
          pickupPincode: DEMO_ADDRESS.pincode,
          pickupInstructions: sample.instructions,
          preferredDate: new Date(`${addDays(today, sample.pickupDayOffset)}T00:00:00Z`),
          timeSlot: sample.timeSlot,
          createdAt: daysAgo(sample.createdDaysAgo),
          items: { create: sample.items.map((item, position) => ({ ...item, position })) },
          events: {
            create: sample.timeline.map(([status, days, note]) => ({ status, note, at: daysAgo(days) })),
          },
        },
      })
      created++
    }

    // Explicit numbers bypass the sequence; move it past them so new donations
    // continue after the seeded ones instead of colliding.
    await tx.$executeRaw`
      SELECT setval(
        '"Donation_publicNumber_seq"',
        GREATEST(
          (SELECT COALESCE(MAX("publicNumber"), 1000) FROM "Donation"),
          (SELECT CASE WHEN is_called THEN last_value ELSE 1000 END FROM "Donation_publicNumber_seq")
        ),
        true
      )`

    return {
      userCreated,
      privilegedAccountsCreated: privilegedCreated,
      privilegedAccountsSkipped: privilegedSkipped,
      donationsCreated: created,
      donationsSkipped: skipped,
    }
  })
}

async function main(): Promise<void> {
  assertSeedAllowed(env.NODE_ENV)
  const database = decodeURIComponent(new URL(env.DATABASE_URL).pathname.slice(1))
  if (env.NODE_ENV !== 'development' || !database.endsWith('_dev')) {
    throw new Error(`Refusing to seed "${database}" with NODE_ENV=${env.NODE_ENV}: use NODE_ENV=development and a *_dev database.`)
  }
  const report = await seedDevelopment(prisma)
  console.log(
    `Seeded ${database}: demo user ${report.userCreated ? 'created' : 'already present'}, ` +
      `${report.privilegedAccountsCreated} admin/staff demo account(s) created, ` +
      `${report.donationsCreated} donation(s) created, ${report.donationsSkipped} already present.`,
  )
  if (report.privilegedAccountsSkipped > 0) {
    console.warn(`${report.privilegedAccountsSkipped} demo staff e-mail(s) already belong to other accounts and were left unchanged.`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error)
      process.exitCode = 1
    })
    .finally(() => prisma.$disconnect())
}
