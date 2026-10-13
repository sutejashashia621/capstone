import { Images, Plus, Spinner, Trash, UploadSimple } from '@phosphor-icons/react'
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { fileToDataUrl, isImageFile } from '../../lib/image'
import { cn } from '../../lib/format'
import { isMockApi } from '../../services'

const MAX_IMAGES = 6

interface PhotoUploaderProps {
  images: string[]
  onAdd: (urls: string[]) => void
  onRemove: (index: number) => void
  error?: string
}

export function PhotoUploader({ images, onAdd, onRemove, error }: PhotoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  const processFiles = async (files: FileList | File[]) => {
    const list = Array.from(files)
    const imageFiles = list.filter(isImageFile)

    if (imageFiles.length === 0) {
      setLocalError('That file is not an image. JPG, PNG or WebP work best.')
      return
    }
    if (images.length + imageFiles.length > MAX_IMAGES) {
      setLocalError(`You can attach up to ${MAX_IMAGES} photos per donation.`)
      return
    }

    setLocalError(null)
    setBusy(true)
    try {
      const urls = await Promise.all(imageFiles.map((file) => fileToDataUrl(file)))
      onAdd(urls)
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : 'Could not read those images.')
    } finally {
      setBusy(false)
    }
  }

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) void processFiles(event.target.files)
    event.target.value = ''
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files) void processFiles(event.dataTransfer.files)
  }

  const message = localError ?? error

  return (
    <div className="flex flex-col gap-4">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-200',
          dragging ? 'border-brand-500 bg-brand-50' : 'border-sand bg-cream hover:border-brand-300',
        )}
      >
        <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-sand bg-paper text-brand-700">
          <UploadSimple className="size-6" weight="regular" aria-hidden="true" />
        </span>
        <p className="mt-4 text-sm font-medium text-zinc-900">
          Drag photos here, or{' '}
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-brand-700 underline underline-offset-4 hover:text-brand-800"
          >
            browse your files
          </button>
        </p>
        <p className="mt-1.5 font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
          JPG, PNG or WebP · up to {MAX_IMAGES} photos{isMockApi ? ' · stays in this browser' : ''}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          onChange={onInputChange}
          aria-label="Upload clothing photos"
        />
        {busy ? (
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-zinc-500">
            <Spinner className="size-4 animate-spin" weight="regular" aria-hidden="true" />
            Reading photos…
          </p>
        ) : null}
      </div>

      {message ? (
        <p role="alert" className="text-[0.8125rem] text-red-600">
          {message}
        </p>
      ) : null}

      {images.length > 0 ? (
        <div>
          <div className="flex items-center justify-between gap-3">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.14em] text-zinc-400">
              {images.length} of {MAX_IMAGES} attached
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 underline-offset-4 hover:underline"
            >
              <Plus className="size-4" weight="regular" aria-hidden="true" />
              Add more
            </button>
          </div>

          <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {images.map((src, index) => (
              <li key={`${src.slice(-24)}-${index}`} className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-sand/70 bg-parchment">
                <img
                  src={src}
                  alt={`Photo ${index + 1} of the clothes you are donating`}
                  className="size-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-full bg-white/95 text-zinc-700 shadow-sm transition hover:bg-white hover:text-red-600"
                  aria-label={`Remove photo ${index + 1}`}
                >
                  <Trash className="size-4" weight="regular" aria-hidden="true" />
                </button>
                <span className="absolute bottom-2 left-2 rounded-md bg-zinc-950/70 px-1.5 py-0.5 font-mono text-[0.625rem] text-white">
                  IMG-{String(index + 1).padStart(2, '0')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-sand/70 bg-paper px-4 py-3.5">
          <Images className="size-5 shrink-0 text-zinc-400" weight="regular" aria-hidden="true" />
          <p className="text-sm text-zinc-500">
            No photos attached yet. Photos are optional, but they help verify the batch before a
            pickup is scheduled.
          </p>
        </div>
      )}
    </div>
  )
}
