import { DONATION_STATUSES, type Donation, type DonationStatus, type Role, type StaffDonationFilter } from '../types'

/**
 * Small, pure helpers for the operations (staff) screens. They contain no authorisation rules:
 * what a person may DO with a donation always comes from the server (`Donation.nextAction`).
 * The role list below only decides who is shown the Operations menu item and page. The server
 * enforces access regardless of what is shown.
 */

export const OPERATIONS_ROLES: readonly Role[] = ['pickup_staff', 'admin', 'owner']

export function canUseOperations(role: Role | undefined): boolean {
  return role !== undefined && OPERATIONS_ROLES.includes(role)
}

/** A navigation item with no `roles` list is shown to everyone; otherwise only to those roles. */
export function isNavItemVisible(roles: readonly Role[] | undefined, role: Role | undefined): boolean {
  if (!roles) return true
  return role !== undefined && roles.includes(role)
}

export type StatusFilter = DonationStatus | 'All'

export const STATUS_FILTERS: readonly StatusFilter[] = ['All', ...DONATION_STATUSES]

export function filterToQuery(filter: StatusFilter): StaffDonationFilter {
  return filter === 'All' ? {} : { status: filter }
}

/** Collapses whitespace the same way the server does before storing the name. */
export function cleanRecipientOrganisation(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export const RECIPIENT_MIN = 2
export const RECIPIENT_MAX = 120

/** Returns an error message, or undefined when the recipient organisation name is acceptable. */
export function validateRecipientOrganisation(value: string): string | undefined {
  const name = cleanRecipientOrganisation(value)
  if (name.length < RECIPIENT_MIN) return 'Enter the recipient organisation.'
  if (name.length > RECIPIENT_MAX) return `Keep the organisation name under ${RECIPIENT_MAX} characters.`
  return undefined
}

export interface ReversalSummary {
  /** The stage the donation is at now (and which the confirmation is based on). */
  from: DonationStatus
  /** The immediately previous stage it would be returned to. */
  to: DonationStatus
}

/**
 * What the "Return to previous stage" confirmation shows, or `null` when the person may not (or
 * cannot) return this donation. Both facts come from the server's `previousAction`: it is absent for
 * donors, not permitted for pickup staff, and null at "Submitted".
 */
export function reversalSummary(donation: Pick<Donation, 'status' | 'previousAction'>): ReversalSummary | null {
  const action = donation.previousAction
  return action && action.permitted ? { from: donation.status, to: action.status } : null
}
