/**
 * Local-only image handling. Files never leave the browser in this prototype:
 * they are resized and compressed into data URLs so localStorage stays small.
 */

const MAX_DIMENSION = 1280
const QUALITY = 0.72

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
    if (!ctx) return raw
    ctx.drawImage(img, 0, 0, width, height)

    const hasAlpha = file.type === 'image/png' || file.type === 'image/webp'
    return canvas.toDataURL(hasAlpha ? 'image/png' : 'image/jpeg', QUALITY)
  } catch {
    return raw
  }
}
