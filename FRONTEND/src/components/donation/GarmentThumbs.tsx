import { TYPE_PHOTO } from '../../lib/garmentPhotos'
import type { ClothingType } from '../../types'

/** Garment thumbnails matching a donation's categories (up to three, overlapped). */
export function GarmentThumbs({ types }: { types: ClothingType[] }) {
  const shown = (types.length > 0 ? types : (['Other'] as ClothingType[])).slice(0, 3)
  return (
    <span aria-hidden="true" className="flex shrink-0 -space-x-5">
      {shown.map((type, index) => (
        <img
          key={type}
          src={TYPE_PHOTO[type]}
          alt=""
          loading="lazy"
          className="size-12 rounded-xl border border-sand/70 bg-paper object-cover object-center transition-colors group-hover:border-brand-300"
          style={{ zIndex: shown.length - index }}
        />
      ))}
    </span>
  )
}
