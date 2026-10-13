import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { defaultPhotoLimits } from '../src/modules/photos/limits.js'
import { ImageRejectedError, processImage, sniffFormat } from '../src/modules/photos/imageProcessing.js'
import { GIF_BYTES, HEIC_LIKE_BYTES, PDF_BYTES, SECRET_MARKER, SVG_BYTES, makeJpeg, makeJpegWithExif, makePng, makeTransparentPng, makeWebp } from './helpers.js'

const limits = defaultPhotoLimits
const reject = async (input: Buffer) => processImage(input, limits).then(() => null, (error: unknown) => error)

describe('format detection by content', () => {
  it('recognises JPEG, PNG and WebP from their first bytes', async () => {
    expect(sniffFormat(await makeJpeg())).toBe('jpeg')
    expect(sniffFormat(await makePng())).toBe('png')
    expect(sniffFormat(await makeWebp())).toBe('webp')
  })

  it.each([
    ['GIF', GIF_BYTES],
    ['SVG', SVG_BYTES],
    ['PDF', PDF_BYTES],
    ['HEIC', HEIC_LIKE_BYTES],
    ['HTML', Buffer.from('<html><script>alert(1)</script></html>')],
    ['empty', Buffer.alloc(0)],
    ['two bytes', Buffer.from([0xff, 0xd8])],
  ])('does not recognise %s', (_name, bytes) => {
    expect(sniffFormat(bytes)).toBeNull()
  })
})

describe('processImage', () => {
  it('re-encodes every supported format as JPEG', async () => {
    for (const make of [makeJpeg, makePng, makeWebp]) {
      const out = await processImage(await make(), limits)
      expect((await sharp(out.data).metadata()).format).toBe('jpeg')
      expect(sniffFormat(out.data)).toBe('jpeg')
    }
  })

  it('removes EXIF, GPS and camera details', async () => {
    const input = await makeJpegWithExif()
    expect(input.includes(SECRET_MARKER)).toBe(true) // the fixture really contains it
    const before = await sharp(input).metadata()
    expect(before.exif).toBeDefined()

    const out = await processImage(input, limits)
    const after = await sharp(out.data).metadata()
    expect(after.exif).toBeUndefined()
    expect(after.xmp).toBeUndefined()
    expect(after.icc).toBeUndefined()
    expect(out.data.includes(SECRET_MARKER)).toBe(false)
    expect(out.data.includes('Exif')).toBe(false)
  })

  it('applies the EXIF orientation to the pixels before discarding it', async () => {
    const out = await processImage(await makeJpegWithExif(60, 30), limits) // orientation 6 = rotate 90°
    expect([out.width, out.height]).toEqual([30, 60])
    expect((await sharp(out.data).metadata()).orientation).toBeUndefined()
  })

  it('shrinks large images to the maximum edge and never enlarges small ones', async () => {
    const big = await sharp({ create: { width: 4000, height: 3000, channels: 3, background: '#888' } }).jpeg().toBuffer()
    const out = await processImage(big, limits)
    expect(Math.max(out.width, out.height)).toBe(limits.maxEdgePx)
    expect(out.width / out.height).toBeCloseTo(4 / 3, 1)
    const small = await processImage(await makeJpeg(50, 40), limits)
    expect([small.width, small.height]).toEqual([50, 40])
  })

  it('flattens transparency onto white', async () => {
    const out = await processImage(await makeTransparentPng(), limits)
    expect((await sharp(out.data).metadata()).hasAlpha).toBe(false)
  })

  it.each([
    ['GIF', GIF_BYTES],
    ['SVG with a script', SVG_BYTES],
    ['PDF', PDF_BYTES],
    ['HEIC-like', HEIC_LIKE_BYTES],
    ['empty', Buffer.alloc(0)],
  ])('rejects %s as unsupported', async (_name, bytes) => {
    const error = await reject(bytes)
    expect(error).toBeInstanceOf(ImageRejectedError)
    expect((error as ImageRejectedError).reason).toBe('unsupported')
  })

  it('rejects a file whose bytes claim to be an image but are not decodable', async () => {
    const jpeg = await makeJpeg()
    for (const broken of [jpeg.subarray(0, 40), Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)])]) {
      expect(((await reject(broken)) as ImageRejectedError).reason).toBe('unreadable')
    }
  })

  it('rejects a mislabelled file whose header and body disagree', async () => {
    const png = await makePng()
    const jpeg = await makeJpeg()
    const spliced = Buffer.concat([png.subarray(0, 8), jpeg])
    expect(await reject(spliced)).toBeInstanceOf(ImageRejectedError)
  })

  it('rejects images whose decoded size exceeds the pixel limit (decompression bomb)', async () => {
    const huge = await sharp({ create: { width: 7000, height: 7000, channels: 3, background: '#000' } }).png().toBuffer()
    expect(huge.length).toBeLessThan(limits.maxFileBytes) // small on disk, enormous in memory
    expect(await reject(huge)).toBeInstanceOf(ImageRejectedError)
  })

  it('never echoes parser details in the rejection message', async () => {
    const error = (await reject(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('/etc/passwd secret path')]))) as Error
    expect(error.message).toBe('Image rejected: unreadable')
  })
})
