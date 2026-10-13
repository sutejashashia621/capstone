import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// "Trojan source" guard: invisible or direction-changing characters can make code read
// differently from how it runs. None may appear in project sources. (This file itself uses
// numeric code points only, so it contains none either.)

const ROOT = path.resolve(import.meta.dirname, '..')
const DIRS = ['src', 'tests', 'scripts', 'prisma']
const EXTENSIONS = new Set(['.ts', '.mjs', '.sql', '.prisma', '.json'])
const SKIP = new Set(['generated', 'node_modules', 'migrations_lock'])

function* files(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) yield* files(full)
    else if (EXTENSIONS.has(path.extname(name))) yield full
  }
}

const isSuspicious = (code: number): boolean =>
  (code >= 0x202a && code <= 0x202e) || // bidi embeddings and overrides
  (code >= 0x2066 && code <= 0x2069) || // bidi isolates
  (code >= 0x200b && code <= 0x200f) || // zero-width characters and direction marks
  code === 0x2028 ||
  code === 0x2029 ||
  code === 0xfeff || // byte-order mark / zero-width no-break space
  (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) ||
  (code >= 0x7f && code <= 0x9f)

describe('source hygiene', () => {
  it('finds the source files it is meant to check', () => {
    const all = DIRS.flatMap((dir) => [...files(path.join(ROOT, dir))])
    expect(all.length).toBeGreaterThan(40)
  })

  it('contains no hidden control, zero-width or bidirectional characters', () => {
    const offenders: string[] = []
    for (const dir of DIRS) {
      for (const file of files(path.join(ROOT, dir))) {
        const text = readFileSync(file, 'utf8')
        for (let i = 0; i < text.length; i++) {
          if (isSuspicious(text.charCodeAt(i))) {
            offenders.push(`${path.relative(ROOT, file)} (U+${text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')} at offset ${i})`)
            break
          }
        }
      }
    }
    expect(offenders).toEqual([])
  })
})
