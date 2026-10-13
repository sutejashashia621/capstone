/**
 * Upload limits. The per-donation cap matches the frontend (MAX_IMAGES = 6).
 * Everything else is a safety limit chosen here, not taken from the frontend.
 */
export interface PhotoLimits {
  /** Raw upload size per file, before processing. */
  maxFileBytes: number
  /** Files in a single upload request. */
  maxFilesPerRequest: number
  /** Photos attached to one donation. */
  maxPerDonation: number
  /** Uploaded-but-not-yet-attached photos a user may hold at once. */
  maxPendingPerUser: number
  /** Decoded size cap, guarding against decompression bombs. */
  maxInputPixels: number
  /** Longest edge of the stored image. */
  maxEdgePx: number
  /** How long an unattached photo is kept before cleanup removes it. */
  pendingTtlMs: number
}

export const defaultPhotoLimits: PhotoLimits = {
  maxFileBytes: 10 * 1024 * 1024,
  maxFilesPerRequest: 6,
  maxPerDonation: 6,
  maxPendingPerUser: 12,
  maxInputPixels: 40_000_000,
  maxEdgePx: 2048,
  pendingTtlMs: 24 * 60 * 60 * 1000,
}

/** Files not referenced by any row are only treated as orphans after this grace period. */
export const ORPHAN_GRACE_MS = 60 * 60 * 1000

export const PHOTO_MIME_TYPE = 'image/jpeg'
