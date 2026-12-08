import argon2, { type HashOptions } from 'argon2'
import { env } from '../config/env.js'

// OWASP-recommended Argon2id parameters (19 MiB, 2 passes, 1 lane). Tests use the
// library minimum so the suite stays fast; the hash format is identical.
const options: HashOptions =
  env.NODE_ENV === 'test'
    ? { type: argon2.argon2id, memoryCost: 8, timeCost: 1, parallelism: 1 }
    : { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 }

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, options)
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password)
  } catch {
    return false
  }
}

let dummyHash: Promise<string> | undefined

/**
 * Verifies against a throw-away hash so a login for an unknown email takes about as
 * long as one for a known email (no account-existence timing signal).
 */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword('clothrelay-timing-equaliser')
  await verifyPassword(await dummyHash, password)
}
