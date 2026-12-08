import type { Donation, DonationStats, DonationStatus, Role } from '../types'
import { TIME_SLOTS } from './options'
import type { ClothRelayApi } from '../services/api'

/**
 * What each role's dashboard shows, built ONLY from data the API already returns: the donor's own
 * donations, or the operations worklist and its per-stage counts. Nothing is estimated or invented,
 * so figures that the API cannot answer exactly (such as total items across all donors) are left out.
 * The same code runs in mock and real-backend mode, because it only uses the shared API interface.
 */

export type DashboardKind = 'donor' | 'staff' | 'admin'

/** Admins and pickup staff get operational dashboards; everyone else gets the donor view. */
export function dashboardKindFor(role: Role | undefined): DashboardKind {
  if (role === 'admin' || role === 'owner') return 'admin'
  if (role === 'pickup_staff') return 'staff'
  return 'donor'
}

export type StageCounts = Record<DonationStatus, number>

/** How many rows each dashboard list shows. */
export const LIST_SIZE = 5
/** How many donations are fetched when a list is re-sorted here (the server caps a page at 100). */
const FETCH_SIZE = 100

export interface DonorDashboardData {
  kind: 'donor'
  donations: Donation[]
  stats: DonationStats
  recent: Donation[]
}

export interface QueueList {
  /** The first rows to show. */
  rows: Donation[]
  /** How many donations are at this stage in total. */
  total: number
}

export interface StaffDashboardData {
  kind: 'staff'
  counts: StageCounts
  /** Pickup Assigned: waiting to be collected, soonest pickup first. */
  toCollect: QueueList
  /** Picked Up: collected and waiting to be delivered, oldest first. */
  toDeliver: QueueList
}

export interface AdminDashboardData {
  kind: 'admin'
  counts: StageCounts
  /** Every donation, whatever its stage (the sum of the per-stage counts). */
  total: number
  /** Submitted: waiting for an administrator to verify, oldest first. */
  toVerify: QueueList
  /** Verified: waiting for a pickup to be assigned, oldest first. */
  toAssign: QueueList
}

export type DashboardData = DonorDashboardData | StaffDashboardData | AdminDashboardData

export type DashboardApi = Pick<ClothRelayApi, 'getDonations' | 'listStaffDonations'>

/** The donor overview (unchanged logic, moved here so it can be tested). */
export function computeDonorStats(donations: Donation[]): DonationStats {
  const pending = donations.filter((d) => d.status !== 'Delivered').length
  const completed = donations.filter((d) => d.status === 'Delivered').length
  const itemsShared = donations
    .filter((d) => d.status === 'Delivered')
    .reduce((sum, d) => sum + d.items.reduce((n, item) => n + item.quantity, 0), 0)
  return { total: donations.length, pendingPickups: pending, completed, itemsShared }
}

/** Soonest pickup date first, then earlier time slot, then donation id (so the order never wobbles). */
export function byPickup(a: Donation, b: Donation): number {
  return (
    a.pickup.preferredDate.localeCompare(b.pickup.preferredDate) ||
    TIME_SLOTS.indexOf(a.pickup.timeSlot) - TIME_SLOTS.indexOf(b.pickup.timeSlot) ||
    a.id.localeCompare(b.id)
  )
}

const queue = (donations: Donation[], total: number): QueueList => ({ rows: donations.slice(0, LIST_SIZE), total })

export async function loadDashboard(kind: 'donor', api: DashboardApi): Promise<DonorDashboardData>
export async function loadDashboard(kind: 'staff', api: DashboardApi): Promise<StaffDashboardData>
export async function loadDashboard(kind: 'admin', api: DashboardApi): Promise<AdminDashboardData>
export async function loadDashboard(kind: DashboardKind, api: DashboardApi): Promise<DashboardData>
export async function loadDashboard(kind: DashboardKind, api: DashboardApi): Promise<DashboardData> {
  if (kind === 'donor') {
    const donations = await api.getDonations()
    return { kind, donations, stats: computeDonorStats(donations), recent: donations.slice(0, 4) }
  }

  if (kind === 'staff') {
    const [pickups, deliveries] = await Promise.all([
      api.listStaffDonations({ status: 'Pickup Assigned', limit: FETCH_SIZE }),
      api.listStaffDonations({ status: 'Picked Up', limit: FETCH_SIZE }),
    ])
    return {
      kind,
      counts: pickups.counts,
      toCollect: queue([...pickups.donations].sort(byPickup), pickups.total),
      toDeliver: queue(deliveries.donations, deliveries.total),
    }
  }

  const [submitted, verified] = await Promise.all([
    api.listStaffDonations({ status: 'Submitted', limit: LIST_SIZE }),
    api.listStaffDonations({ status: 'Verified', limit: LIST_SIZE }),
  ])
  const counts = submitted.counts
  return {
    kind,
    counts,
    total: Object.values(counts).reduce((sum, n) => sum + n, 0),
    toVerify: queue(submitted.donations, submitted.total),
    toAssign: queue(verified.donations, verified.total),
  }
}
