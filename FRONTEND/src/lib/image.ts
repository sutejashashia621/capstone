/**
 * Prepares a picked photo: it is decoded, resized and re-compressed in the browser into a data URL. In demo
 * mode the data URL is kept in browser storage; with the real backend it is uploaded on submit. A file the
 * browser cannot decode (for example HEIC in some browsers) is refused here, when it is picked, instead of
 * failing later at submit.
 */

const MAX_DIMENSION = 1280
const QUALITY = 0.72
const UNSUPPORTED = 'This photo could not be read here. Use a JPEG, PNG or WebP photo.'

export function isImageFile(file: File): boolean {
  return file.type.startsWith('image/')
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Could not read this image.'))
    img.src = src
  })
}

export async function fileToDataUrl(file: File): Promise<string> {
  if (!isImageFile(file)) {
    throw new Error('Only image files can be uploaded.')
  }

  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read this file.'))
    reader.readAsDataURL(file)
  })

  try {
    const img = await loadImage(raw)
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height))
    const width = Math.max(1, Math.round(img.width * scale))
    const height = Math.max(1, Math.round(img.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(UNSUPPORTED)
    ctx.drawImage(img, 0, 0, width, height)

    const hasAlpha = file.type === 'image/png' || file.type === 'image/webp'
    return canvas.toDataURL(hasAlpha ? 'image/png' : 'image/jpeg', QUALITY)
  } catch {
    throw new Error(UNSUPPORTED)
  }
}
