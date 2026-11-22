import { describe, expect, it } from 'vitest'
import type { Role } from '../types'
import appSource from '../App.tsx?raw'
import {
  DONOR_ROLES, NAV_SPEC, accountLabel, canDonate, donateCta, donationListLink, navFor, updatesLink, workspaceLabel,
} from './navigation'
import { OPERATIONS_ROLES, isNavItemVisible } from './operations'

const labels = (role: Role | undefined) => navFor(role).map((item) => item.label)

describe('role-sensitive navigation', () => {
  it('shows donors Dashboard, Donate, My Donations and Profile', () => {
    expect(labels('donor')).toEqual(['Dashboard', 'Donate', 'My Donations', 'Profile'])
  })

  it('shows pickup staff Dashboard, Operations and Profile', () => {
    expect(labels('pickup_staff')).toEqual(['Dashboard', 'Operations', 'Profile'])
  })

  it('shows admins Dashboard, Operations, Messages and Profile', () => {
    expect(labels('admin')).toEqual(['Dashboard', 'Operations', 'Messages', 'Profile'])
  })

  it('shows the owner everything an admin sees, plus Roles', () => {
    expect(labels('owner')).toEqual(['Dashboard', 'Operations', 'Messages', 'Roles', 'Profile'])
  })

  it('shows Messages only to admins and the owner, and Roles only to the owner', () => {
    for (const role of ['donor', 'pickup_staff', 'recipient_org'] as const) {
      expect(labels(role)).not.toContain('Messages')
      expect(labels(role)).not.toContain('Roles')
    }
    expect(labels('admin')).not.toContain('Roles')
  })

  it('never offers donor-only items to staff or admins, nor Operations to donors', () => {
    for (const role of ['pickup_staff', 'admin'] as const) {
      expect(labels(role)).not.toContain('Donate')
      expect(labels(role)).not.toContain('My Donations')
    }
    expect(labels('donor')).not.toContain('Operations')
  })

  it('gives roles with no screens of their own only the basics', () => {
    expect(labels('recipient_org')).toEqual(['Dashboard', 'Profile'])
    expect(labels(undefined)).toEqual(['Dashboard', 'Profile'])
  })

  it('points every item at an app route, with Dashboard first and matched exactly', () => {
    expect(NAV_SPEC.every((item) => item.to.startsWith('/app'))).toBe(true)
    expect(NAV_SPEC[0]).toMatchObject({ label: 'Dashboard', to: '/app', end: true })
  })

  it('does not include Logout in the list (the shell always renders it separately)', () => {
    expect(NAV_SPEC.some((item) => /log\s?out/i.test(item.label))).toBe(false)
  })
})

describe('only donors can start donations', () => {
  it.each([
    ['donor', true],
    ['pickup_staff', false],
    ['admin', false],
    ['recipient_org', false],
    [undefined, false],
  ] as [Role | undefined, boolean][])('%s -> canDonate=%s', (role, expected) => {
    expect(canDonate(role)).toBe(expected)
    expect(isNavItemVisible(DONOR_ROLES, role)).toBe(expected) // the route guard uses the same rule
  })
})

describe('role-sensitive workspace and account labels', () => {
  it('names each workspace after its role, leaving the donor wording exactly as it was', () => {
    expect(workspaceLabel('donor')).toBe('Donor workspace')
    expect(workspaceLabel('pickup_staff')).toBe('Pickup staff workspace')
    expect(workspaceLabel('admin')).toBe('Admin workspace')
  })

  it('has sensible labels for the other cases', () => {
    expect(workspaceLabel('recipient_org')).toBe('Recipient workspace')
    expect(workspaceLabel(undefined)).toBe('Donor workspace')
  })

  it('words the profile line by role, with the donor wording unchanged', () => {
    expect(accountLabel('donor')).toBe('Donor account')
    expect(accountLabel('pickup_staff')).toBe('Pickup staff account')
    expect(accountLabel('admin')).toBe('Admin account')
  })
})

describe('donor-only buttons and links', () => {
  it('signed-out visitors and donors keep the "Donate Clothes" button exactly as before', () => {
    expect(donateCta(undefined, false)).toEqual({ to: '/signup', label: 'Donate Clothes' })
    expect(donateCta('donor', true)).toEqual({ to: '/app/donate', label: 'Donate Clothes' })
  })

  it('pickup staff and admins are offered their dashboard instead, never the donation flow', () => {
    for (const role of ['pickup_staff', 'admin'] as const) {
      expect(donateCta(role, true)).toEqual({ to: '/app', label: 'Go to dashboard' })
    }
  })

  it('the app-header bell leads donors to their donations and operators to the queue', () => {
    expect(updatesLink('donor')).toEqual({ to: '/app/donations', label: 'Donation updates' })
    for (const role of ['pickup_staff', 'admin'] as const) {
      expect(updatesLink(role)).toEqual({ to: '/app/operations', label: 'Operations queue' })
    }
  })

  it('the donation page links back to the donor’s list, or to Operations for operators', () => {
    expect(donationListLink('donor')).toEqual({ to: '/app/donations', label: 'All donations' })
    for (const role of ['pickup_staff', 'admin'] as const) {
      expect(donationListLink(role)).toEqual({ to: '/app/operations', label: 'Operations' })
    }
  })

  it('no non-donor ever receives a link into a donor-only route from these helpers', () => {
    const donorOnly = ['/app/donate', '/app/donations']
    for (const role of ['pickup_staff', 'admin'] as const) {
      const targets = [donateCta(role, true).to, updatesLink(role).to, donationListLink(role).to]
      expect(targets.some((to) => donorOnly.includes(to))).toBe(false)
    }
  })
})

describe('direct URL access (route table in App.tsx)', () => {
  /** The element of the <Route path="..."> declaration, up to its closing. */
  const routeBlock = (path: string): string => {
    const start = appSource.indexOf(`path="${path}"`)
    expect(start, `route ${path} should exist`).toBeGreaterThan(-1)
    const end = appSource.indexOf('<Route', start + 1)
    return appSource.slice(start, end === -1 ? undefined : end)
  }

  it.each(['donate', 'donate/confirmation/:id', 'donations'])('/app/%s is guarded for donors only, so every other role is redirected', (path) => {
    expect(routeBlock(path)).toContain('<RequireRole roles={DONOR_ROLES}>')
  })

  it('/app/donations/:id stays open to operators (they need to review donations) and to donors', () => {
    expect(routeBlock('donations/:id')).not.toContain('RequireRole')
  })

  it('/app/operations is guarded for operators only', () => {
    expect(routeBlock('operations')).toContain('<RequireRole roles={OPERATIONS_ROLES}>')
  })

  it('the guard redirects to the dashboard, which renders each role’s own dashboard', async () => {
    const guard = (await import('../components/layout/RequireRole.tsx?raw')).default
    expect(guard).toContain('<Navigate to="/app" replace />')
  })

  it('the donor and operator role sets do not overlap, so no role passes both guards', () => {
    expect(DONOR_ROLES.filter((role) => OPERATIONS_ROLES.includes(role))).toEqual([])
  })
})
