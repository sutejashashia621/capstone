import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../src/lib/password.js'
import { generateToken, hashToken } from '../src/lib/tokens.js'

describe('password hashing', () => {
  it('produces salted Argon2id hashes that verify only the right password', async () => {
    const a = await hashPassword('Sup3rSecret')
    const b = await hashPassword('Sup3rSecret')
    expect(a).toMatch(/^\$argon2id\$/)
    expect(a).not.toBe(b)
    expect(await verifyPassword(a, 'Sup3rSecret')).toBe(true)
    expect(await verifyPassword(a, 'sup3rsecret')).toBe(false)
  })

  it('treats a malformed hash as a failed check instead of throwing', async () => {
    expect(await verifyPassword('not-a-hash', 'anything')).toBe(false)
  })
})

describe('session tokens', () => {
  it('generates unique 256-bit tokens and a deterministic keyed hash', () => {
    const tokens = new Set(Array.from({ length: 50 }, generateToken))
    expect(tokens.size).toBe(50)
    const token = generateToken()
    expect(hashToken(token)).toBe(hashToken(token))
    expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/)
    expect(hashToken(token)).not.toBe(hashToken(generateToken()))
  })
})
