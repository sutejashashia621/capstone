import request from 'supertest'
import type { Express, Router, RequestHandler } from 'express'
import { env } from '../src/config/env.js'
import { createApp } from '../src/app.js'
import { createLocalDiskStorage } from '../src/modules/photos/localDiskStorage.js'
import { defaultPhotoLimits, type PhotoLimits } from '../src/modules/photos/limits.js'
import type { PhotoStorage } from '../src/modules/photos/storage.js'
import type { EmailChangedNotice, EmailVerificationMail, Mailer, PasswordResetMail } from '../src/modules/recovery/mailer.js'
import { readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { prisma } from '../src/lib/prisma.js'
import type { RateLimits } from '../src/middleware/rateLimit.js'

export { prisma }

export const PHOTO_DIR = process.env.TEST_PHOTO_DIR!
export const storage: PhotoStorage = createLocalDiskStorage(PHOTO_DIR)

/** In-memory stand-in for email: tests read reset links here instead of from a console or inbox. */
export const mailbox = {
  sent: [] as PasswordResetMail[],
  verifications: [] as EmailVerificationMail[],
  notices: [] as EmailChangedNotice[],
  clear() {
    this.sent.length = 0
    this.verifications.length = 0
    this.notices.length = 0
  },
}
export const memoryMailer: Mailer = {
  async sendPasswordReset(mail) {
    mailbox.sent.push(mail)
  },
  async sendEmailVerification(mail) {
    mailbox.verifications.push(mail)
  },
  async sendEmailChangedNotice(mail) {
    mailbox.notices.push(mail)
  },
}
/** The secret token inside a captured reset link. */
export const tokenOf = (mail: PasswordResetMail): string => new URL(mail.resetUrl).searchParams.get('token')!

/** Names of every file currently in the test photo directory. */
export const storedFiles = (): string[] => readdirSync(PHOTO_DIR)

export const ORIGIN = env.CORS_ORIGIN[0]!
export const COOKIE_NAME = 'cr_sid'

/** Generous limits so ordinary tests never trip them; the rate-limit tests pass tight ones. */
export const relaxedLimits: RateLimits = {
  loginFailures: { windowMs: 60_000, max: 1000 },
  loginPerIp: { windowMs: 60_000, max: 1000 },
  signup: { windowMs: 60_000, max: 1000 },
  passwordChange: { windowMs: 60_000, max: 1000 },
  donationCreate: { windowMs: 60_000, max: 1000 },
  photoUpload: { windowMs: 60_000, max: 1000 },
  contactPerIp: { windowMs: 60_000, max: 1000 },
  contactGlobal: { windowMs: 60_000, max: 1000 },
  forgotPerIp: { windowMs: 60_000, max: 1000 },
  forgotPerEmail: { windowMs: 60_000, max: 1000 },
  resetPerIp: { windowMs: 60_000, max: 1000 },
  verifyPerIp: { windowMs: 60_000, max: 1000 },
  verifyResendPerUser: { windowMs: 60_000, max: 1000 },
  emailChangeFailures: { windowMs: 60_000, max: 1000 },
}

export function buildApp(options: {
  rateLimits?: RateLimits
  now?: () => Date
  photoStorage?: PhotoStorage
  photoLimits?: PhotoLimits
  mailer?: Mailer
  mailDelivery?: 'email' | 'console' | 'none'
  newContactReference?: () => string
  extraRoutes?: (api: Router, guards: { requireAuth: RequestHandler }) => void
} = {}): Express {
  return createApp({
    prisma,
    checkDatabase: async () => {
      await prisma.$queryRaw`SELECT 1`
    },
    rateLimits: options.rateLimits ?? relaxedLimits,
    photoStorage: options.photoStorage ?? storage,
    photoLimits: options.photoLimits ?? defaultPhotoLimits,
    mailer: options.mailer ?? memoryMailer,
    ...(options.mailDelivery ? { mailDelivery: options.mailDelivery } : {}),
    ...(options.newContactReference ? { newContactReference: options.newContactReference } : {}),
    ...(options.now ? { now: options.now } : {}),
    ...(options.extraRoutes ? { extraRoutes: options.extraRoutes } : {}),
  })
}

/**
 * Deletes rows from the test database and restarts the donation numbering at its
 * start value (1001). Refuses to run anywhere else.
 */
export async function resetAuthData(): Promise<void> {
  const rows = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`
  const db = rows[0]?.db ?? ''
  if (!db.endsWith('_test')) throw new Error(`Refusing to delete data from "${db}": not a _test database.`)
  for (const name of readdirSync(PHOTO_DIR)) rmSync(join(PHOTO_DIR, name), { recursive: true, force: true })
  mailbox.clear()
  await prisma.contactMessage.deleteMany()
  await prisma.donationPhoto.deleteMany()
  await prisma.donation.deleteMany()
  await prisma.$executeRaw`ALTER SEQUENCE "Donation_publicNumber_seq" RESTART`
  await prisma.passwordResetToken.deleteMany()
  await prisma.session.deleteMany()
  await prisma.user.deleteMany()
}

export const validSignup = {
  fullName: 'Meera Iyer',
  email: 'meera@example.com',
  phone: '+91 98765 43210',
  password: 'Sup3rSecret',
}

export const validAddress = {
  house: '12, Lotus Apartments',
  area: 'Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
}

/** A browser-like client: keeps cookies and always sends an allowed Origin. */
export function browser(app: Express) {
  const agent = request.agent(app)
  const origin = { Origin: ORIGIN }
  return {
    agent,
    get: (url: string) => agent.get(url).set(origin),
    post: (url: string, body?: object) => agent.post(url).set(origin).send(body ?? {}),
    patch: (url: string, body?: object) => agent.patch(url).set(origin).send(body ?? {}),
    delete: (url: string) => agent.delete(url).set(origin),
    /** multipart upload of one or more files in the "photos" field */
    upload: (files: UploadFile[], field = 'photos', url = '/api/v1/photos') => {
      let req = agent.post(url).set(origin)
      for (const file of files) {
        req = req.attach(field, file.buffer, { filename: file.filename ?? 'photo.jpg', contentType: file.contentType ?? 'image/jpeg' })
      }
      return req
    },
  }
}

export function sessionCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as string[] | string | undefined
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  return list.find((cookie) => cookie.startsWith(`${COOKIE_NAME}=`))
}

export function cookieValue(setCookie: string): string {
  return setCookie.split(';')[0]!.slice(COOKIE_NAME.length + 1)
}

/**
 * A display name for a test account, built from the email's local part ("alice@x.com" -> "User alice").
 * Sign-up accepts names made of letters only (plus spaces, hyphens, apostrophes and dots), so digits are
 * transliterated to letters ("u1" -> "User ub") and any other character is dropped. Local parts that are
 * already letters keep their exact spelling, which several tests assert on ("User alice").
 */
export function nameFromEmail(email: string): string {
  const local = email.trim().split('@')[0] ?? ''
  const letters = local.replace(/\d/g, (digit) => String.fromCharCode(97 + Number(digit))).replace(/[^A-Za-z]/g, '')
  return `User ${letters || 'x'}`
}

/** Signs up and, by default, verifies the address, so tests of other features are not blocked by the unverified-account rules. */
export async function signUp(app: Express, overrides: Partial<typeof validSignup> = {}, verified = true) {
  const client = browser(app)
  const res = await client.post('/api/v1/auth/signup', { ...validSignup, ...overrides })
  if (verified && res.status === 201) {
    // The API trims and lower-cases the address before storing it (signup schema), so look it up the same way.
    const stored = (overrides.email ?? validSignup.email).trim().toLowerCase()
    await prisma.user.update({ where: { email: stored }, data: { emailVerifiedAt: new Date() } })
  }
  return { client, res }
}

import { addDays, todayInIST } from '../src/lib/dates.js'
import type { Role } from '../src/generated/prisma/client.js'

/** A pickup date `days` from today, in IST (what the server validates against). */
export const dateInDays = (days: number): string => addDays(todayInIST(), days)

export const validItem = {
  type: 'Shirt',
  gender: 'Male',
  ageGroup: 'Adult',
  size: 'L',
  condition: 'Good',
  quantity: 3,
  description: 'Cotton shirts, washed and folded.',
}

export function validDonation(overrides: Record<string, unknown> = {}) {
  return {
    items: [validItem],
    pickup: {
      address: validAddress,
      instructions: 'Ring twice.',
      preferredDate: dateInDays(2),
      timeSlot: 'Morning (8:00 – 11:00)',
    },
    notes: 'Please keep in a bag.',
    ...overrides,
  }
}

/** Signs up a user and (optionally) gives them a role, returning a logged-in client. */
export async function userWithRole(app: Express, email: string, role: Role = 'DONOR') {
  const { client, res } = await signUp(app, { email, fullName: nameFromEmail(email) })
  if (role !== 'DONOR') await prisma.user.update({ where: { email }, data: { role } })
  return { client, user: res.body.user as { id: string; email: string } }
}


export interface UploadFile {
  buffer: Buffer
  filename?: string
  contentType?: string
}

// ---- image fixtures -------------------------------------------------------------------

import sharp from 'sharp'

const blank = (width: number, height: number, background = '#4a7a5a') =>
  sharp({ create: { width, height, channels: 3, background } })

export const makeJpeg = (width = 80, height = 60) => blank(width, height).jpeg().toBuffer()
export const makePng = (width = 80, height = 60) => blank(width, height).png().toBuffer()
export const makeWebp = (width = 80, height = 60) => blank(width, height).webp().toBuffer()

/** A JPEG carrying a camera marker, GPS coordinates and an EXIF "rotate 90°" flag. */
export const SECRET_MARKER = 'SECRET-CAMERA-9000'
export const makeJpegWithExif = (width = 60, height = 30) =>
  blank(width, height)
    .jpeg()
    .withExif({
      IFD0: { Make: SECRET_MARKER, Copyright: 'owner-private' },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '12/1 58/1 3012/100',
        GPSLongitudeRef: 'E',
        GPSLongitude: '77/1 35/1 5000/100',
      },
    })
    .withMetadata({ orientation: 6 })
    .toBuffer()

export const makeTransparentPng = () =>
  sharp({ create: { width: 40, height: 40, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 0.3 } } })
    .png()
    .toBuffer()

/** A valid 1x1 GIF, written out by hand (GIF is deliberately unsupported). */
export const GIF_BYTES = Buffer.from(
  '47494638396101000100800000ffffff00000021f90401000000002c00000000010001000002024401003b',
  'hex',
)
export const SVG_BYTES = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>',
)
export const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF')
export const HEIC_LIKE_BYTES = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(64)])
