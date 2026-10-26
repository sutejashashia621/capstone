import 'dotenv/config'
import { z } from 'zod'

const databaseUrl = z
  .string()
  .url()
  .refine((value) => /^postgres(ql)?:\/\//.test(value), 'must be a postgresql:// URL')

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: databaseUrl,
  SESSION_SECRET: z.string().min(32, 'must be at least 32 characters'),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean))
    .pipe(z.array(z.string().url()).min(1)),
  /** Where photo bytes live. Only "local" (private disk) exists today. */
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  UPLOAD_DIR: z.string().min(1).default('./uploads'),
  /** Number of reverse-proxy hops to trust for client IPs (rate limiting). 0 = none. */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  /** Lifetime of a "remember me" session (persistent cookie). */
  SESSION_REMEMBER_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /** Lifetime of a normal session (browser-session cookie). */
  SESSION_SHORT_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  /** How password-reset instructions are delivered. See modules/recovery/mailer.ts. */
  MAIL_DRIVER: z.enum(['console', 'none', 'resend']).optional(),
  /** Resend (https://resend.com) credentials. Required when MAIL_DRIVER=resend. Server-side only; never expose to the frontend. */
  RESEND_API_KEY: z.string().min(1).optional(),
  /** The "from" address, e.g. "ClothRelay <onboarding@resend.dev>" (testing) or an address on a domain verified in Resend. */
  MAIL_FROM: z.string().min(3).optional(),
  /** Page the reset link points to (the frontend adds it later). Defaults to the first CORS origin. */
  PASSWORD_RESET_URL: z.string().url().optional(),
  /** Page the email-verification link points to. Defaults to the first CORS origin. */
  EMAIL_VERIFICATION_URL: z.string().url().optional(),
  /** How long a reset link stays valid. */
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
})

export type MailDriver = 'console' | 'none' | 'resend'
export type Env = Omit<z.infer<typeof schema>, 'MAIL_DRIVER' | 'PASSWORD_RESET_URL' | 'EMAIL_VERIFICATION_URL'> & {
  /** Always resolved: "console" in development, otherwise "none" unless set. */
  MAIL_DRIVER: MailDriver
  PASSWORD_RESET_URL: string
  EMAIL_VERIFICATION_URL: string
}

function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''))
}

/** Validates an environment source. Throws one readable error listing every problem. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source)
  if (!result.success) {
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`)
  }
  const parsed = result.data
  const env: Env = {
    ...parsed,
    MAIL_DRIVER: parsed.MAIL_DRIVER ?? (parsed.NODE_ENV === 'development' ? 'console' : 'none'),
    PASSWORD_RESET_URL: parsed.PASSWORD_RESET_URL ?? `${parsed.CORS_ORIGIN[0]}/reset-password`,
    EMAIL_VERIFICATION_URL: parsed.EMAIL_VERIFICATION_URL ?? `${parsed.CORS_ORIGIN[0]}/verify-email`,
  }
  const name = databaseName(env.DATABASE_URL)

  // The console driver prints reset links, so it exists for local development only.
  if (env.MAIL_DRIVER === 'console' && env.NODE_ENV !== 'development') {
    throw new Error('MAIL_DRIVER=console prints password-reset links and is only allowed with NODE_ENV=development.')
  }

  if (env.MAIL_DRIVER === 'resend' && (!env.RESEND_API_KEY || !env.MAIL_FROM)) {
    throw new Error('MAIL_DRIVER=resend needs RESEND_API_KEY and MAIL_FROM.')
  }

  // Guard rails so a test run can never touch the development database.
  if (env.NODE_ENV === 'test' && !name.endsWith('_test')) {
    throw new Error(`Refusing to run tests against database "${name}": its name must end with "_test".`)
  }
  if (env.NODE_ENV !== 'test' && name.endsWith('_test')) {
    throw new Error(`Refusing to run NODE_ENV=${env.NODE_ENV} against test database "${name}".`)
  }
  return env
}

export const env: Env = parseEnv(process.env)
