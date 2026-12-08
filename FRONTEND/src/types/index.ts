/**
 * Domain types for the ClothRelay frontend.
 * These mirror the shapes the backend will expose later, so swapping the
 * mock service for a real API should not require UI changes.
 */

export type Role = 'donor' | 'pickup_staff' | 'recipient_org' | 'admin' | 'owner'

export type ClothingType =
  | 'Shirt'
  | 'T-shirt'
  | 'Trousers'
  | 'Jeans'
  | 'Jacket'
  | 'Sweater'
  | 'Dress'
  | 'Saree'
  | 'Kurta'
  | 'Other'

export type Gender = 'Male' | 'Female' | 'Unisex'

export type AgeGroup = 'Infant' | 'Child' | 'Teenager' | 'Adult' | 'Senior'

export type ClothingSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'Other'

export type Condition = 'Like New' | 'Good' | 'Usable' | 'Needs Minor Repair'

export type TimeSlot =
  | 'Morning (8:00 – 11:00)'
  | 'Afternoon (11:00 – 14:00)'
  | 'Evening (16:00 – 19:00)'
  | 'Night (19:00 – 21:00)'

export type DonationStatus =
  | 'Submitted'
  | 'Verified'
  | 'Pickup Assigned'
  | 'Picked Up'
  | 'Delivered'

export interface Address {
  house: string
  area: string
  city: string
  state: string
  pincode: string
}

export interface User {
  id: string
  fullName: string
  email: string
  phone: string
  role: Role
  /** False until the person verifies their email (they can sign in but not donate). Absent in mock mode and older servers: treated as verified. */
  emailVerified?: boolean
  defaultAddress: Address | null
  createdAt: string
}

export interface ClothingItem {
  type: ClothingType
  gender: Gender
  ageGroup: AgeGroup
  size: ClothingSize
  condition: Condition
  quantity: number
  description: string
}

export interface Pickup {
  address: Address
  instructions: string
  preferredDate: string
  timeSlot: TimeSlot
}

/** Who recorded a timeline event. `name` is present only when the viewer may see it (staff, or the person themself). */
export interface EventActor {
  name?: string
  role: Role
}

export interface StatusEvent {
  status: DonationStatus
  at: string
  note?: string
  /** Absent for older records whose actor was never stored. */
  actor?: EventActor
  /** Only on an administrator's correction: the stage the donation was returned FROM (`status` is where it went). */
  revertedFrom?: DonationStatus
}

/** A donor's contact details. Only ever present in responses to pickup staff and admins. */
export interface DonorContact {
  fullName: string
  phone: string
}

/**
 * What the signed-in staff member may do next with a donation, decided by the server.
 * `status` is the next stage; `permitted` says whether THIS user's role may perform it.
 * `null` once the donation is delivered. Absent for donors.
 */
export interface NextAction {
  status: DonationStatus
  permitted: boolean
}

export interface Donation {
  id: string
  userId: string
  createdAt: string
  /** The form currently captures one clothing group; kept as a list for growth. */
  items: ClothingItem[]
  /** Data URLs stored locally for this prototype. */
  images: string[]
  pickup: Pickup
  status: DonationStatus
  timeline: StatusEvent[]
  notes?: string
  /** Staff/admin responses only. */
  donor?: DonorContact
  /** Staff/admin responses only. */
  nextAction?: NextAction | null
  /**
   * Staff/admin responses only: the stage the donation could be returned to (`null` at "Submitted").
   * `permitted` is true for administrators only.
   */
  previousAction?: NextAction | null
}

export interface StaffDonationFilter {
  status?: DonationStatus
  /** 1-100; the server defaults to 50. */
  limit?: number
}

/** The operations worklist: matching donations (oldest first), the full match count, and per-status totals. */
export interface StaffDonationList {
  donations: Donation[]
  total: number
  counts: Record<DonationStatus, number>
}

export interface RevertDetails {
  /** The stage the administrator was looking at. The server refuses the request if the donation has moved since. */
  expectedStatus: DonationStatus
  reason?: string
}

export interface AdvanceDetails {
  /** Required when the next stage is "Delivered"; recorded in that event's note. */
  recipientOrganisation?: string
}

export interface DonationDraft {
  item: ClothingItem
  images: string[]
  pickup: Pickup
  notes: string
}

export interface SignupInput {
  fullName: string
  email: string
  phone: string
  password: string
}

export interface LoginInput {
  email: string
  password: string
  remember: boolean
}

export interface ProfileInput {
  fullName: string
  email: string
  phone: string
  defaultAddress: Address | null
  /** Required by the server only when the email address changes. */
  currentPassword?: string
}

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
}

export interface CreateDonationInput {
  item: ClothingItem
  images: string[]
  pickup: Pickup
  notes: string
}

export interface ContactInput {
  name: string
  email: string
  subject: string
  message: string
}

/** A person as the owner's Roles screen sees them. Never includes contact details or secrets. */
export interface ManagedUser {
  id: string
  fullName: string
  email: string
  role: Role
  createdAt: string
}

/** The roles the owner can hand out. "owner" is never assignable. */
export type AssignableRole = 'donor' | 'pickup_staff' | 'admin'

export interface RoleChangeInput {
  role: AssignableRole
  /** The owner's own password, required for every change. */
  password: string
}

/** One Contact Us submission, as shown in the administrator's inbox. */
export interface ContactMessageRecord {
  reference: string
  name: string
  email: string
  subject: string
  message: string
  createdAt: string
}

export interface ContactMessageFilter {
  /** Exact reference, e.g. "MSG-123456". */
  reference?: string
  /** 1-100; the server defaults to 50. */
  limit?: number
}

export interface DonationStats {
  total: number
  pendingPickups: number
  completed: number
  itemsShared: number
}

export const DONATION_STATUSES: DonationStatus[] = [
  'Submitted',
  'Verified',
  'Pickup Assigned',
  'Picked Up',
  'Delivered',
]
