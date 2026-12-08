import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { INDIAN_STATES } from '../src/constants/options.js'
import { addressSchema } from '../src/modules/auth/schemas.js'
import { validAddress } from './helpers.js'

// The address "state" must accept every Indian state and union territory, and the backend list must match
// the dropdown in FRONTEND/src/lib/options.ts so that nothing a donor can pick is refused by the API.

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]
const UNION_TERRITORIES = [
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
]

function frontendStates(): string[] {
  const path = fileURLToPath(new URL('../../FRONTEND/src/lib/options.ts', import.meta.url))
  const source = readFileSync(path, 'utf8')
  const block = /export const INDIAN_STATES[^=]*=\s*\[([\s\S]*?)\]/.exec(source)
  if (!block?.[1]) throw new Error('INDIAN_STATES not found in the frontend options file')
  return [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1] ?? '')
}

describe('Indian states and union territories', () => {
  it('lists all 28 states and 8 union territories, plus Other, with no duplicates', () => {
    expect(STATES).toHaveLength(28)
    expect(UNION_TERRITORIES).toHaveLength(8)
    expect([...INDIAN_STATES].sort()).toEqual([...STATES, ...UNION_TERRITORIES, 'Other'].sort())
    expect(new Set(INDIAN_STATES).size).toBe(INDIAN_STATES.length)
  })

  it('is identical to the frontend dropdown list, in the same order', () => {
    expect(frontendStates()).toEqual([...INDIAN_STATES])
  })

  it.each([...STATES, ...UNION_TERRITORIES, 'Other'])('the address schema accepts %s', (state) => {
    expect(addressSchema.safeParse({ ...validAddress, state }).success).toBe(true)
  })

  it('still refuses a value that is not on the list', () => {
    expect(addressSchema.safeParse({ ...validAddress, state: 'Atlantis' }).success).toBe(false)
  })
})
