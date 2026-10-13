import sharp from 'sharp'
import type { PhotoLimits } from './limits.js'

/** Why an upload was refused. Messages never echo file names or parser output. */
export class ImageRejectedError extends Error {
  readonly reason: 'unsupported' | 'unreadable' | 'mismatch'

  constructor(reason: 'unsupported' | 'unreadable' | 'mismatch') {
    super(`Image rejected: ${reason}`)
    this.name = 'ImageRejectedError'
    this.reason = reason
  }
}

type Format = 'jpeg' | 'png' | 'webp'

/** Identifies the format from the file's own first bytes, ignoring name and client MIME type. */
export function sniffFormat(bytes: Buffer): Format | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'png'
  }
  if (bytes.length >= 12 && bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp'
  }
  return null
}

export interface ProcessedImage {
  data: Buffer
  width: number
  height: number
}

/**
 * Validates and re-encodes an upload:
 *  1. magic bytes must say JPEG, PNG or WebP (SVG, GIF, HEIC, PDF, scripts... are refused);
 *  2. the decoder must agree with the magic bytes and be able to decode the pixels;
 *  3. the image is rotated upright using its EXIF orientation, then re-encoded as JPEG.
 * Re-encoding without `withMetadata` drops everything else: EXIF (including GPS), XMP,
 * IPTC, comments and embedded profiles. Transparency is flattened onto white.
 */
export async function processImage(input: Buffer, limits: PhotoLimits): Promise<ProcessedImage> {
  const sniffed = sniffFormat(input)
  if (!sniffed) throw new ImageRejectedError('unsupported')

  try {
    const image = sharp(input, { limitInputPixels: limits.maxInputPixels, failOn: 'error' })
    const meta = await image.metadata()
    if (meta.format !== sniffed) throw new ImageRejectedError('mismatch')

    const { data, info } = await image
      .rotate()
      .resize({ width: limits.maxEdgePx, height: limits.maxEdgePx, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .toColourspace('srgb')
      .jpeg({ quality: 82, progressive: true })
      .toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height }
  } catch (error) {
    if (error instanceof ImageRejectedError) throw error
    throw new ImageRejectedError('unreadable')
  }
}
