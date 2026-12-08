import type {
  AgeGroup,
  ClothingSize,
  ClothingType,
  Condition,
  DonationStatus,
  Gender,
  TimeSlot,
} from '../types'

export const CLOTHING_TYPES: ClothingType[] = [
  'Shirt',
  'T-shirt',
  'Trousers',
  'Jeans',
  'Jacket',
  'Sweater',
  'Dress',
  'Saree',
  'Kurta',
  'Other',
]

export const GENDERS: Gender[] = ['Male', 'Female', 'Unisex']

export const AGE_GROUPS: AgeGroup[] = ['Infant', 'Child', 'Teenager', 'Adult', 'Senior']

export const SIZES: ClothingSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Other']

export const CONDITIONS: Condition[] = [
  'Like New',
  'Good',
  'Usable',
  'Needs Minor Repair',
]

export const TIME_SLOTS: TimeSlot[] = [
  'Morning (8:00 – 11:00)',
  'Afternoon (11:00 – 14:00)',
  'Evening (16:00 – 19:00)',
  'Night (19:00 – 21:00)',
]

export const CONDITION_NOTES: Record<Condition, string> = {
  'Like New': 'Worn once or never, no visible marks',
  Good: 'Clean, no stains or tears',
  Usable: 'Minor wear, still comfortable to wear',
  'Needs Minor Repair': 'Missing button, loose seam or small tear',
}

export const STATUS_ORDER: DonationStatus[] = [
  'Submitted',
  'Verified',
  'Pickup Assigned',
  'Picked Up',
  'Delivered',
]

export const STATUS_DESCRIPTIONS: Record<DonationStatus, string> = {
  Submitted: 'Your donation has been recorded. We review the details next.',
  Verified: 'Details checked. The item list is confirmed for collection.',
  'Pickup Assigned': 'A pickup slot is reserved for your address.',
  'Picked Up': 'Clothes collected and sent to the sorting centre.',
  Delivered: 'Sorted clothes handed to a recipient organisation.',
}

export const INDIAN_STATES: string[] = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Other',
]

/** Clear min date for the pickup picker (today, in local time). */
export function todayIso(): string {
  const d = new Date()
  const month = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}
