/**
 * Domain types for the Rewoven frontend.
 * These mirror the shapes the backend will expose later, so swapping the
 * mock service for a real API should not require UI changes.
 */

export type Role = 'donor' | 'pickup_staff' | 'recipient_org' | 'admin'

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

export interface StatusEvent {
  status: DonationStatus
  at: string
  note?: string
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
