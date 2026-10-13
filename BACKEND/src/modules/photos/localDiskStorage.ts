import { randomBytes } from 'node:crypto'
import { constants as fsConstants } from 'node:fs'
import { mkdir, open, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { StorageKeyError, type PhotoStorage, type StoredObjectInfo } from './storage.js'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const KEY = new RegExp(`^${UUID}\\.jpg$`)
/** Leftover of an interrupted write: "<key>.tmp-<16 hex>". Only the sweep ever sees these. */
const TEMP = new RegExp(`^${UUID}\\.jpg\\.tmp-[0-9a-f]{16}$`)

export const isTemporaryKey = (key: string): boolean => TEMP.test(key)

/** Directories that hold code or served assets; photos must never live in them. */
const FORBIDDEN_ROOTS = ['src', 'dist', 'public', 'node_modules', 'prisma', 'tests', 'scripts']

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(parent, child)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

/** Throws if `root` is the filesystem root, the project itself, or inside a code/served directory. */
export function assertPrivateRoot(root: string, projectDir: string = process.cwd()): void {
  const project = path.resolve(projectDir)
  if (root === path.parse(root).root || root === project || isInside(project, root)) {
    throw new Error('Photo storage root must be a dedicated directory.')
  }
  for (const name of FORBIDDEN_ROOTS) {
    if (isInside(root, path.join(project, name))) {
      throw new Error(`Photo storage root must not be inside "${name}".`)
    }
  }
}

/**
 * Private local-disk driver for development. Files sit in one flat directory created with
 * owner-only permissions. Names can only be UUID keys, so there is no path to traverse.
 */
export function createLocalDiskStorage(rootDir: string): PhotoStorage {
  const root = path.resolve(rootDir)
  assertPrivateRoot(root)

  let ready: Promise<unknown> | undefined
  const ensureRoot = () => (ready ??= mkdir(root, { recursive: true, mode: 0o700 }))

  function pathFor(key: string, allowTemporary = false): string {
    if (typeof key !== 'string' || !(KEY.test(key) || (allowTemporary && TEMP.test(key)))) {
      throw new StorageKeyError()
    }
    const full = path.join(root, key)
    if (path.dirname(full) !== root) throw new StorageKeyError() // defence in depth
    return full
  }

  return {
    async put(key, data) {
      const target = pathFor(key)
      await ensureRoot()
      const temp = `${target}.tmp-${randomBytes(8).toString('hex')}`
      try {
        // "wx": never write through an existing file or symlink. Rename makes it atomic.
        await writeFile(temp, data, { flag: 'wx', mode: 0o600 })
        await rename(temp, target)
      } catch (error) {
        await unlink(temp).catch(() => undefined)
        throw error
      }
    },

    async open(key) {
      const target = pathFor(key)
      let handle
      try {
        // O_NOFOLLOW: a symlink planted under a valid name is refused, not followed.
        handle = await open(target, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW)
        const info = await handle.stat()
        if (!info.isFile()) {
          await handle.close()
          return null
        }
        return { stream: handle.createReadStream(), size: info.size }
      } catch (error) {
        await handle?.close().catch(() => undefined)
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'ENOENT' || code === 'ELOOP' || code === 'EMLINK') return null
        throw error
      }
    },

    async delete(key) {
      try {
        await unlink(pathFor(key, true))
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    },

    async *list() {
      let names: string[]
      try {
        names = await readdir(root)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
        throw error
      }
      for (const name of names) {
        if (!KEY.test(name) && !TEMP.test(name)) continue
        try {
          const info = await stat(path.join(root, name))
          if (info.isFile()) yield { key: name, modifiedAt: info.mtime, size: info.size } satisfies StoredObjectInfo
        } catch {
          // Vanished between readdir and stat: nothing to report.
        }
      }
    },
  }
}
