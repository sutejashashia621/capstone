import type { Env } from '../../config/env.js'
import { createLocalDiskStorage } from './localDiskStorage.js'
import type { PhotoStorage } from './storage.js'

/** The one place a storage driver is chosen. Add a production provider here later. */
export function createPhotoStorage(env: Pick<Env, 'STORAGE_DRIVER' | 'UPLOAD_DIR'>): PhotoStorage {
  switch (env.STORAGE_DRIVER) {
    case 'local':
      return createLocalDiskStorage(env.UPLOAD_DIR)
  }
}
