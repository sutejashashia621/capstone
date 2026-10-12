import type { ClothingType, Donation } from '../types'

/** One local garment photo per clothing type (cropped from the category reference sheet). */
export const TYPE_PHOTO: Record<ClothingType, string> = {
  Shirt: '/assets/category-shirt.jpg',
  'T-shirt': '/assets/category-tshirt.jpg',
  Trousers: '/assets/category-trousers.jpg',
  Jeans: '/assets/category-jeans.jpg',
  Jacket: '/assets/category-jacket.jpg',
  Sweater: '/assets/category-sweater.jpg',
  Dress: '/assets/category-dress.jpg',
  Saree: '/assets/category-saree.jpg',
  Kurta: '/assets/category-kurta.jpg',
  Other: '/assets/category-other.jpg',
}

/** Distinct clothing categories in a donation, in the order they were listed. */
export function typesOf(donation: Donation): ClothingType[] {
  return [...new Set(donation.items.map((item) => item.type))]
}
