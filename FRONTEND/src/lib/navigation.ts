import type { Role } from '../types'
import { OPERATIONS_ROLES, isNavItemVisible } from './operations'

/**
 * The sidebar, as data (icons are attached in AppShell). Donors see Dashboard, Donate, My Donations
 * and Profile; pickup staff and admins see Dashboard, Operations and Profile. Logout is always
 * shown by AppShell and is not part of this list. This only decides what is SHOWN: the backend
 * enforces access to every action itself.
 */
export const DONOR_ROLES: readonly Role[] = ['donor']
/** Administrators and the owner (who can do everything an administrator can). */
export const ADMIN_ROLES: readonly Role[] = ['admin', 'owner']
/** Only the owner assigns roles. */
export const OWNER_ROLES: readonly Role[] = ['owner']

export interface NavSpec {
  to: string
  label: string
  end?: boolean
  /** Roles that see the item; omitted means everyone. */
  roles?: readonly Role[]
}

export const NAV_SPEC: readonly NavSpec[] = [
  { to: '/app', label: 'Dashboard', end: true },
  { to: '/app/operations', label: 'Operations', roles: OPERATIONS_ROLES },
  { to: '/app/messages', label: 'Messages', roles: ADMIN_ROLES },
  { to: '/app/roles', label: 'Roles', roles: OWNER_ROLES },
  { to: '/app/donate', label: 'Donate', roles: DONOR_ROLES },
  { to: '/app/donations', label: 'My Donations', roles: DONOR_ROLES },
  { to: '/app/profile', label: 'Profile' },
]

export function navFor(role: Role | undefined): NavSpec[] {
  return NAV_SPEC.filter((item) => isNavItemVisible(item.roles, role))
}

/** Only donors donate. Admins, pickup staff and recipient organisations are never offered the donation flow. */
export function canDonate(role: Role | undefined): boolean {
  return role !== undefined && DONOR_ROLES.includes(role)
}

/** The small label under the sidebar. */
export function workspaceLabel(role: Role | undefined): string {
  switch (role) {
    case 'pickup_staff':
      return 'Pickup staff workspace'
    case 'admin':
      return 'Admin workspace'
    case 'owner':
      return 'Owner workspace'
    case 'recipient_org':
      return 'Recipient workspace'
    default:
      return 'Donor workspace'
  }
}

/** Profile page wording ("Donor account", ...). */
export function accountLabel(role: Role | undefined): string {
  switch (role) {
    case 'pickup_staff':
      return 'Pickup staff account'
    case 'admin':
      return 'Admin account'
    case 'owner':
      return 'Owner account'
    case 'recipient_org':
      return 'Recipient account'
    default:
      return 'Donor account'
  }
}

export interface LinkTarget {
  to: string
  label: string
}

/**
 * The public pages' "Donate Clothes" button. Signed-out visitors go to sign up; donors go to the
 * donation flow (both exactly as before); signed-in staff and admins are sent to their dashboard
 * instead, since they cannot donate.
 */
export function donateCta(role: Role | undefined, signedIn: boolean): LinkTarget {
  if (!signedIn) return { to: '/signup', label: 'Donate Clothes' }
  if (canDonate(role)) return { to: '/app/donate', label: 'Donate Clothes' }
  return { to: '/app', label: 'Go to dashboard' }
}

/** Where the bell icon in the app header leads: a donor's donations, or an operator's queue. */
export function updatesLink(role: Role | undefined): LinkTarget {
  return canDonate(role)
    ? { to: '/app/donations', label: 'Donation updates' }
    : { to: '/app/operations', label: 'Operations queue' }
}

/** The "list of donations" a person can return to from a donation page. */
export function donationListLink(role: Role | undefined): LinkTarget {
  return canDonate(role)
    ? { to: '/app/donations', label: 'All donations' }
    : { to: '/app/operations', label: 'Operations' }
}
