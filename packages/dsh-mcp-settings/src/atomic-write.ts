/**
 * Atomic file replacement mirroring dsh's @deepseek-ai/dsh-atomic-write:
 * content lands in a random-suffix sibling opened with exclusive create
 * (`wx`), then renames over the target, so readers observe either the old or
 * the new complete content. Windows renames retry transient interference for
 * a bounded interval; any remaining failure removes the temp file and
 * rethrows. Crash durability (fsync) is out of scope.
 */

import { randomBytes } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { setTimeout } from 'node:timers/promises'

const TRANSIENT_RENAME_CODES: ReadonlySet<string> = new Set(['EACCES', 'EBUSY', 'EPERM'])
const RETRY_INITIAL_MS = 20
const RETRY_MAX_MS = 200
const RETRY_LIMIT = 8

export interface WriteFileAtomicOptions {
  /** Permission bits stamped on the fresh temp inode and carried through the rename. */
  mode?: number
  /** Permission bits for parent directories this call creates; omission uses the mkdir default. */
  dirMode?: number
  /** Rename seam (tests inject failing renames). */
  rename?: (from: string, to: string) => Promise<void>
  /** Backoff seam (tests inject a no-op delay). */
  delay?: (ms: number) => Promise<void>
  /** Platform the transient-rename policy applies to; defaults to process.platform. */
  platform?: NodeJS.Platform
}

/** Replace `filename` with `content` in one atomic step, creating parent directories. */
export async function writeFileAtomic(filename: string, content: string, options: WriteFileAtomicOptions = {}): Promise<void> {
  await mkdir(dirname(filename), { recursive: true, ...options.dirMode === undefined ? {} : { mode: options.dirMode } })
  const temp = `${filename}.${randomBytes(6).toString('hex')}.tmp`
  try {
    await writeFile(temp, content, { flag: 'wx', ...options.mode === undefined ? {} : { mode: options.mode } })
    await commitRename(temp, filename, options)
  } catch (error) {
    await rm(temp, { force: true })
    throw error
  }
}

/** Rename the temp over the target, retrying transient Windows interference up to RETRY_LIMIT times. */
async function commitRename(temp: string, filename: string, options: WriteFileAtomicOptions): Promise<void> {
  const platform = options.platform ?? process.platform
  const delay = options.delay ?? setTimeout
  const perform = options.rename ?? rename
  let backoff = RETRY_INITIAL_MS
  for (let retries = 0;; retries += 1) {
    try {
      await perform(temp, filename)
      return
    } catch (error) {
      if (platform !== 'win32' || !TRANSIENT_RENAME_CODES.has((error as NodeJS.ErrnoException | null)?.code ?? '')) throw error
      if (retries >= RETRY_LIMIT) throw error
      await delay(backoff)
      backoff = Math.min(backoff * 2, RETRY_MAX_MS)
    }
  }
}