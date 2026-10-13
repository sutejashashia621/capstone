import { describe, expect, it } from 'vitest'
import { DONATION_STATUSES, type Role } from '../types'
import {
  OPERATIONS_ROLES, RECIPIENT_MAX, STATUS_FILTERS, canUseOperations, cleanRecipientOrganisation,
  filterToQuery, isNavItemVisible, reversalSummary, validateRecipientOrganisation,
} from './operations'

const ROLES: Role[] = ['donor', 'pickup_staff', 'recipient_org', 'admin']

describe('role-aware navigation', () => {
  it('shows the Operations item to pickup staff and admins only', () => {
    const visible = ROLES.filter((role) => isNavItemVisible(OPERATIONS_ROLES, role))
    expect(visible).toEqual(['pickup_staff', 'admin'])
  })

  it('never shows it to donors, recipient organisations or signed-out visitors', () => {
    expect(isNavItemVisible(OPERATIONS_ROLES, 'donor')).toBe(false)
    expect(isNavItemVisible(OPERATIONS_ROLES, 'recipient_org')).toBe(false)
    expect(isNavItemVisible(OPERATIONS_ROLES, undefined)).toBe(false)
  })

  it('shows items without a role list to everyone', () => {
    for (const role of [...ROLES, undefined]) expect(isNavItemVisible(undefined, role)).toBe(true)
  })

  it('the route guard and the menu use the same rule', () => {
    for (const role of [...ROLES, undefined]) expect(canUseOperations(role)).toBe(isNavItemVisible(OPERATIONS_ROLES, role))
  })
})

describe('status filters', () => {
  it('offers "All" followed by every stage in lifecycle order', () => {
    expect(STATUS_FILTERS).toEqual(['All', 'Submitted', 'Verified', 'Pickup Assigned', 'Picked Up', 'Delivered'])
    expect(STATUS_FILTERS.slice(1)).toEqual([...DONATION_STATUSES])
  })

  it('"All" sends no filter; a stage sends exactly that stage for the server to apply', () => {
    expect(filterToQuery('All')).toEqual({})
    for (const status of DONATION_STATUSES) expect(filterToQuery(status)).toEqual({ status })
  })
})

describe('recipient organisation validation', () => {
  it.each([[''], ['   '], ['A'], [' A '], ['\t\n']])('rejects %j', (value) => {
    expect(validateRecipientOrganisation(value)).toBe('Enter the recipient organisation.')
  })

  it.each([['Asha Foundation'], ['  Asha   Foundation  '], ['Ab'], ["St. Mary's Home for Children"], ['x'.repeat(RECIPIENT_MAX)]])('accepts %j', (value) => {
    expect(validateRecipientOrganisation(value)).toBeUndefined()
  })

  it('rejects names over the limit (counted after tidying spaces)', () => {
    expect(validateRecipientOrganisation('x'.repeat(RECIPIENT_MAX + 1))).toMatch(/under 120 characters/)
    expect(validateRecipientOrganisation(`${'x'.repeat(RECIPIENT_MAX)}    `)).toBeUndefined()
  })

  it('tidies whitespace the way the server does', () => {
    expect(cleanRecipientOrganisation('  Asha \t  Foundation \n')).toBe('Asha Foundation')
  })
})

describe('the "Return to previous stage" confirmation', () => {
  it('shows an administrator the current stage and the previous one it would return to', () => {
    expect(reversalSummary({ status: 'Picked Up', previousAction: { status: 'Pickup Assigned', permitted: true } })).toEqual({ from: 'Picked Up', to: 'Pickup Assigned' })
    expect(reversalSummary({ status: 'Delivered', previousAction: { status: 'Picked Up', permitted: true } })).toEqual({ from: 'Delivered', to: 'Picked Up' })
  })

  it('offers nothing to pickup staff (the server says not permitted)', () => {
    expect(reversalSummary({ status: 'Picked Up', previousAction: { status: 'Pickup Assigned', permitted: false } })).toBeNull()
  })

  it('offers nothing to donors (the server sends no previousAction)', () => {
    expect(reversalSummary({ status: 'Verified' })).toBeNull()
  })

  it('offers nothing at the first stage (the server sends null)', () => {
    expect(reversalSummary({ status: 'Submitted', previousAction: null })).toBeNull()
  })
})
