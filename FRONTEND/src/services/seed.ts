import { STORAGE_KEYS, writeJson } from '../lib/storage'
import type { Address, Donation, User } from '../types'

export const DEMO_CREDENTIALS = {
  email: 'meera.iyer@clothrelay.test',
  password: 'demo1234',
}

/** Mock-mode operations accounts; the real backend's dev seed has the same two (BACKEND/scripts/seed.ts). */
export const DEMO_OPERATIONS_ACCOUNTS = [
  { email: 'admin@clothrelay.test', password: 'admin1234', fullName: 'ClothRelay Admin', phone: '+91 98000 00001', role: 'admin' },
  { email: 'staff@clothrelay.test', password: 'staff1234', fullName: 'ClothRelay Pickup Staff', phone: '+91 98000 00002', role: 'pickup_staff' },
] as const

export interface SeedUser extends User {
  password: string
}

const DEMO_ADDRESS: Address = {
  house: '402, Sagar Residency',
  area: '12th Main, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560038',
}

function daysAgo(days: number): string {
  const d = new Date()       
  d.setDate(d.getDate() - days)
  return d.toISOString()
}

function daysAhead(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const month = `${d.getMonth() + 1}`.padStart(2, '0')
  const day = `${d.getDate()}`.padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export const DEMO_USER_ID = 'usr_demo_01'

export function buildSeedData(): { users: SeedUser[]; donations: Donation[] } {
  const demoUser: SeedUser = {
    id: DEMO_USER_ID,
    fullName: 'Meera Iyer',
    email: DEMO_CREDENTIALS.email,
    phone: '+91 98450 27193',
    role: 'donor',
    defaultAddress: DEMO_ADDRESS,
    createdAt: daysAgo(64),
    password: DEMO_CREDENTIALS.password,
  }

  const donations: Donation[] = [
    {
      id: 'DON-1001',
      userId: DEMO_USER_ID,
      createdAt: daysAgo(41),
      items: [
        {
          type: 'Shirt',
          gender: 'Male',
          ageGroup: 'Adult',
          size: 'L',
          condition: 'Good',
          quantity: 3,
          description: 'Cotton formal shirts, washed and folded. One has a missing cuff button.',
        },
        {
          type: 'Trousers',
          gender: 'Male',
          ageGroup: 'Adult',
          size: 'Other',
          condition: 'Usable',
          quantity: 2,
          description: 'Office trousers with light wear at the hem.',
        },
      ],
      images: ['/assets/garment-shirts.jpg', '/assets/garment-trousers.jpg'],
      pickup: {
        address: DEMO_ADDRESS,
        instructions: 'Ring the bell twice. If there is no answer, leave with the security desk.',
        preferredDate: daysAgo(39),
        timeSlot: 'Morning (8:00 – 11:00)',
      },
      status: 'Delivered',
      timeline: [
        { status: 'Submitted', at: daysAgo(41), note: 'Donation recorded from the donor dashboard.' },
        { status: 'Verified', at: daysAgo(40), note: 'Item list and photos reviewed.' },
        { status: 'Pickup Assigned', at: daysAgo(39), note: 'Morning slot reserved for Indiranagar.' },
        { status: 'Picked Up', at: daysAgo(38), note: 'Collected and moved to the sorting centre.' },
        { status: 'Delivered', at: daysAgo(36), note: 'Sample record — handed to a recipient organisation.' },
      ],
      notes: 'Two shirts need a button replaced before distribution.',
    },
    {
      id: 'DON-1002',
      userId: DEMO_USER_ID,
      createdAt: daysAgo(12),
      items: [
        {
          type: 'Saree',
          gender: 'Female',
          ageGroup: 'Adult',
          size: 'Other',
          condition: 'Like New',
          quantity: 4,
          description: 'Cotton and georgette sarees, worn once each.',
        },
      ],
      images: ['/assets/garment-dresses.jpg'],
      pickup: {
        address: DEMO_ADDRESS,
        instructions: 'Please call before arriving.',
        preferredDate: daysAgo(9),
        timeSlot: 'Evening (16:00 – 19:00)',
      },
      status: 'Picked Up',
      timeline: [
        { status: 'Submitted', at: daysAgo(12), note: 'Donation recorded from the donor dashboard.' },
        { status: 'Verified', at: daysAgo(11), note: 'Item list reviewed.' },
        { status: 'Pickup Assigned', at: daysAgo(10), note: 'Evening slot reserved.' },
        { status: 'Picked Up', at: daysAgo(9), note: 'Collected and moved to the sorting centre.' },
      ],
    },
    {
      id: 'DON-1003',
      userId: DEMO_USER_ID,
      createdAt: daysAgo(3),
      items: [
        {
          type: 'Kurta',
          gender: 'Unisex',
          ageGroup: 'Teenager',
          size: 'M',
          condition: 'Good',
          quantity: 2,
          description: 'Handloom kurtas, gently worn.',
        },
        {
          type: 'Sweater',
          gender: 'Female',
          ageGroup: 'Senior',
          size: 'L',
          condition: 'Usable',
          quantity: 1,
          description: 'Wool sweater with a small pull at the left sleeve.',
        },
      ],
      images: ['/assets/garment-dresses.jpg', '/assets/garment-sweaters.jpg'],
      pickup: {
        address: DEMO_ADDRESS,
        instructions: 'Leave with the apartment watchman if unavailable.',
        preferredDate: daysAhead(2),
        timeSlot: 'Afternoon (11:00 – 14:00)',
      },
      status: 'Pickup Assigned',
      timeline: [
        { status: 'Submitted', at: daysAgo(3), note: 'Donation recorded from the donor dashboard.' },
        { status: 'Verified', at: daysAgo(2), note: 'Item list reviewed.' },
        { status: 'Pickup Assigned', at: daysAgo(1), note: 'Afternoon slot reserved for your address.' },
      ],
      notes: 'Please keep the clothes in a labelled bag.',
    },
    {
      id: 'DON-1004',
      userId: DEMO_USER_ID,
      createdAt: daysAgo(1),
      items: [
        {
          type: 'T-shirt',
          gender: 'Unisex',
          ageGroup: 'Child',
          size: 'S',
          condition: 'Good',
          quantity: 4,
          description: 'School and casual t-shirts, outgrown but clean.',
        },
      ],
      images: ['/assets/detail-shirt.jpg', '/assets/garment-shirts.jpg'],
      pickup: {
        address: DEMO_ADDRESS,
        instructions: '',
        preferredDate: daysAhead(1),
        timeSlot: 'Morning (8:00 – 11:00)',
      },
      status: 'Submitted',
      timeline: [
        { status: 'Submitted', at: daysAgo(1), note: 'Donation recorded from the donor dashboard.' },
      ],
    },
  ]

  const operations: SeedUser[] = DEMO_OPERATIONS_ACCOUNTS.map((account, index) => ({
    id: `usr_demo_ops_${index + 1}`,
    fullName: account.fullName,
    email: account.email,
    phone: account.phone,
    role: account.role,
    defaultAddress: null,
    createdAt: daysAgo(70),
    password: account.password,
  }))

  return { users: [demoUser, ...operations], donations }
}

/** Called once per browser so the demo account always has history to show. */
export function seedIfNeeded(): void {
  if (window.localStorage.getItem(STORAGE_KEYS.seeded)) return
  const { users, donations } = buildSeedData()
  writeJson(STORAGE_KEYS.users, users)
  writeJson(STORAGE_KEYS.donations, donations)
  writeJson(STORAGE_KEYS.counter, { [DEMO_USER_ID]: 1004 })
  window.localStorage.setItem(STORAGE_KEYS.seeded, '1')
}
