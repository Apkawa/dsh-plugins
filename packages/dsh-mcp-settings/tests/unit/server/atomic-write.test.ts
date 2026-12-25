import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { writeFileAtomic } from '../../../src/atomic-write.ts'

/** Per-test scratch root under the repo `.tmp/`; every case gets its own dir. */
const SCRATCH_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../../.tmp', 'mcp-settings-unit')

const scratchDirs: string[] = []

afterEach(async () => {
  await Promise.all(scratchDirs.splice(0).map(dir => rm(dir, { force: true, recursive: true })))
})

async function scratch(): Promise<string> {
  await mkdir(SCRATCH_ROOT, { recursive: true })
  const dir = await mkdtemp(join(SCRATCH_ROOT, 'case-'))
  scratchDirs.push(dir)
  return dir
}

/**
 * An injected rename failing with `code` for the first `failures` attempts
 * (`Infinity` for never succeeding), then delegating to the real rename.
 * `attempts()` reports how many times it was called.
 */
function failingRename(failures: number, code: string) {
  let attempts = 0
  const injected = async (from: string, to: string) => {
    attempts += 1
    if (attempts <= failures) throw Object.assign(new Error(`${code}: injected rename failure`), { code })
    await rename(from, to)
  }
  return { injected, attempts: () => attempts }
}

describe('writeFileAtomic', () => {
  it('writes content atomically and leaves no temp files behind', async () => {
    const dir = await scratch()
    const target = join(dir, 'settings.json')
    await writeFileAtomic(target, '{"effort":"high"}')
    expect(await readFile(target, 'utf8')).toBe('{"effort":"high"}')
    expect(await readdir(dir)).toEqual(['settings.json'])
  })

  it('stamps the target with the requested mode', async () => {
    // Windows does not carry POSIX permission bits through the rename.
    if (process.platform === 'win32') return
    const dir = await scratch()
    const target = join(dir, 'patch.json')
    await writeFileAtomic(target, 'x', { mode: 0o600 })
    expect((await stat(target)).mode & 0o777).toBe(0o600)
  })

  it('retries transient rename failures and commits the target', async () => {
    const dir = await scratch()
    const target = join(dir, 'settings.json')
    const fake = failingRename(2, 'EPERM')
    await writeFileAtomic(target, 'ok', { rename: fake.injected, delay: async () => {}, platform: 'win32' })
    expect(fake.attempts()).toBe(3)
    expect(await readFile(target, 'utf8')).toBe('ok')
    expect(await readdir(dir)).toEqual(['settings.json'])
  })

  it('throws after bounded retries when transient rename failures persist', async () => {
    const dir = await scratch()
    const fake = failingRename(Number.POSITIVE_INFINITY, 'EPERM')
    await expect(writeFileAtomic(join(dir, 'settings.json'), 'x', { rename: fake.injected, delay: async () => {}, platform: 'win32' })).rejects.toThrow('EPERM')
    // At most 1 initial attempt plus 8 retries; retries actually happened.
    expect(fake.attempts()).toBeGreaterThan(1)
    expect(fake.attempts()).toBeLessThanOrEqual(9)
    // The temp file is removed and no target was committed.
    expect(await readdir(dir)).toEqual([])
  })

  it('rethrows non-transient rename errors without retrying', async () => {
    const dir = await scratch()
    const fake = failingRename(Number.POSITIVE_INFINITY, 'ENOENT')
    await expect(writeFileAtomic(join(dir, 'settings.json'), 'x', { rename: fake.injected, delay: async () => {}, platform: 'win32' })).rejects.toThrow('ENOENT')
    expect(fake.attempts()).toBe(1)
    expect(await readdir(dir)).toEqual([])
  })

  it('creates missing parent directories', async () => {
    const dir = await scratch()
    const target = join(dir, 'nested', 'deep', 'settings.json')
    await writeFileAtomic(target, 'x')
    expect(await readFile(target, 'utf8')).toBe('x')
  })
})