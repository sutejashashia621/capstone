import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { assertPrivateRoot, createLocalDiskStorage } from '../src/modules/photos/localDiskStorage.js'
import { StorageKeyError } from '../src/modules/photos/storage.js'

const base = mkdtempSync(path.join(tmpdir(), 'clothrelay-storage-unit-'))
afterAll(() => rmSync(base, { recursive: true, force: true }))

let root: string
let outside: string
beforeEach(() => {
  root = path.join(base, `root-${randomUUID()}`)
  outside = path.join(base, `outside-${randomUUID()}`)
  mkdirSync(outside, { recursive: true })
})

const collect = async (iterable: AsyncIterable<{ key: string }>) => {
  const keys: string[] = []
  for await (const item of iterable) keys.push(item.key)
  return keys.sort()
}
const readAll = async (stream: NodeJS.ReadableStream) => {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer))
  return Buffer.concat(chunks)
}

describe('local disk storage', () => {
  it('stores, reads back and deletes an object', async () => {
    const storage = createLocalDiskStorage(root)
    const key = `${randomUUID()}.jpg`
    await storage.put(key, Buffer.from('hello'))
    const opened = await storage.open(key)
    expect(opened?.size).toBe(5)
    expect((await readAll(opened!.stream)).toString()).toBe('hello')
    await storage.delete(key)
    expect(await storage.open(key)).toBeNull()
  })

  it('does not touch the disk until something is stored', () => {
    createLocalDiskStorage(root)
    expect(existsSync(root)).toBe(false)
  })

  it('creates a private directory and owner-only files', async () => {
    const storage = createLocalDiskStorage(root)
    const key = `${randomUUID()}.jpg`
    await storage.put(key, Buffer.from('x'))
    expect(statSync(root).mode & 0o777).toBe(0o700)
    expect(statSync(path.join(root, key)).mode & 0o777).toBe(0o600)
  })

  it('leaves no temporary files after a successful write', async () => {
    const storage = createLocalDiskStorage(root)
    await storage.put(`${randomUUID()}.jpg`, Buffer.from('x'))
    expect(await collect(storage.list())).toHaveLength(1)
  })

  it('treats deleting or opening a missing object as normal', async () => {
    const storage = createLocalDiskStorage(root)
    const key = `${randomUUID()}.jpg`
    await expect(storage.delete(key)).resolves.toBeUndefined()
    expect(await storage.open(key)).toBeNull()
  })

  it.each([
    '../escape.jpg',
    '../../etc/passwd',
    '/etc/passwd',
    'sub/dir.jpg',
    '..',
    '.',
    '',
    'photo.jpg',
    `${randomUUID()}.png`,
    `${randomUUID()}.jpg/`,
    `${randomUUID()}.jpg\0.png`,
    `${randomUUID().toUpperCase()}.jpg`,
    `..%2f${randomUUID()}.jpg`,
    `..\\${randomUUID()}.jpg`,
  ])('rejects the unsafe or malformed key %j on every operation', async (key) => {
    const storage = createLocalDiskStorage(root)
    await expect(storage.put(key, Buffer.from('x'))).rejects.toBeInstanceOf(StorageKeyError)
    await expect(storage.open(key)).rejects.toBeInstanceOf(StorageKeyError)
    await expect(storage.delete(key)).rejects.toBeInstanceOf(StorageKeyError)
    expect(existsSync(root) ? await collect(storage.list()) : []).toEqual([])
  })

  it('accepts a temporary-file name only for deletion (so the sweep can clear leftovers)', async () => {
    const storage = createLocalDiskStorage(root)
    const temp = `${randomUUID()}.jpg.tmp-0123456789abcdef`
    await expect(storage.put(temp, Buffer.from('x'))).rejects.toBeInstanceOf(StorageKeyError)
    await expect(storage.open(temp)).rejects.toBeInstanceOf(StorageKeyError)
    await expect(storage.delete(temp)).resolves.toBeUndefined()
  })

  it('never writes outside its root, even for a traversal key', async () => {
    const storage = createLocalDiskStorage(root)
    await expect(storage.put(`../${path.basename(outside)}/${randomUUID()}.jpg`, Buffer.from('x'))).rejects.toThrow()
    expect(existsSync(outside) && (await collect(createLocalDiskStorage(outside).list()))).toEqual([])
  })

  it('refuses to follow a symlink planted under a valid name', async () => {
    const storage = createLocalDiskStorage(root)
    const key = `${randomUUID()}.jpg`
    await storage.put(`${randomUUID()}.jpg`, Buffer.from('seed')) // creates the directory
    const secret = path.join(outside, 'secret.txt')
    writeFileSync(secret, 'TOP SECRET')
    symlinkSync(secret, path.join(root, key))
    expect(await storage.open(key)).toBeNull()
  })

  it('deleting a planted symlink removes only the link, never its target', async () => {
    const storage = createLocalDiskStorage(root)
    await storage.put(`${randomUUID()}.jpg`, Buffer.from('seed'))
    const key = `${randomUUID()}.jpg`
    const secret = path.join(outside, 'secret.txt')
    writeFileSync(secret, 'TOP SECRET')
    symlinkSync(secret, path.join(root, key))
    await storage.delete(key)
    expect(readFileSync(secret, 'utf8')).toBe('TOP SECRET')
  })

  it('lists only well-formed objects, ignoring foreign files and directories', async () => {
    const storage = createLocalDiskStorage(root)
    const key = `${randomUUID()}.jpg`
    await storage.put(key, Buffer.from('x'))
    writeFileSync(path.join(root, 'notes.txt'), 'x')
    writeFileSync(path.join(root, '..hidden'), 'x')
    mkdirSync(path.join(root, `${randomUUID()}.jpg`))
    expect(await collect(storage.list())).toEqual([key])
  })

  it('lists nothing (without error) before the directory exists', async () => {
    expect(await collect(createLocalDiskStorage(root).list())).toEqual([])
  })
})

describe('private storage root', () => {
  const project = '/work/clothrelay/BACKEND'

  it.each([
    ['filesystem root', '/'],
    ['the project directory itself', project],
    ['a parent of the project', '/work/clothrelay'],
    ['src', `${project}/src`],
    ['inside dist', `${project}/dist/uploads`],
    ['public', `${project}/public`],
    ['node_modules', `${project}/node_modules/x`],
    ['prisma', `${project}/prisma/files`],
  ])('rejects %s', (_name, candidate) => {
    expect(() => assertPrivateRoot(candidate, project)).toThrow()
  })

  it.each([`${project}/uploads`, '/var/lib/clothrelay/photos', path.join(tmpdir(), 'photos')])('accepts %s', (candidate) => {
    expect(() => assertPrivateRoot(candidate, project)).not.toThrow()
  })

  it('is enforced when a driver is constructed', () => {
    expect(() => createLocalDiskStorage(path.join(process.cwd(), 'src', 'uploads'))).toThrow(/must not be inside/)
    expect(() => createLocalDiskStorage('/')).toThrow()
  })
})
