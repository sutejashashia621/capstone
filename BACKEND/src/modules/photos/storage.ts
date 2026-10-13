import type { Readable } from 'node:stream'

/**
 * Where processed photo bytes live. The database stores only an opaque key; the donation
 * and photo APIs talk to this interface, so a production provider (S3-compatible, etc.)
 * can be added by implementing it, with no change to either API.
 *
 * Contract every driver must honour:
 *  - keys are server-generated ("<uuid>.jpg"); drivers reject anything else;
 *  - `put` is atomic: readers never see a partially written object;
 *  - `delete` is idempotent (deleting a missing key is not an error);
 *  - `open` returns null for a missing object instead of throwing;
 *  - objects are private: nothing here is ever served directly to a browser.
 */
export interface StoredObjectInfo {
  key: string
  modifiedAt: Date
  size: number
}

export interface PhotoStorage {
  put(key: string, data: Buffer): Promise<void>
  open(key: string): Promise<{ stream: Readable; size: number } | null>
  delete(key: string): Promise<void>
  /** Every object (including stale temporary uploads) for the orphan sweep. */
  list(): AsyncIterable<StoredObjectInfo>
}

export class StorageKeyError extends Error {
  constructor() {
    super('Invalid storage key.')
    this.name = 'StorageKeyError'
  }
}

export const photoKeyFor = (photoId: string): string => `${photoId}.jpg`
