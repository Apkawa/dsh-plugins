/**
 * The compaction-fix plugin, host face. The compaction overrides ship as a
 * boot patch (`patches/preset-standard.patch.yml`, declared via
 * `dsh.bundle.patch`) that restates the standard preset's roster with the
 * compaction config overrides before any entity mounts, so the preset comes
 * up with the fixed config from the start. The runtime half is a read-only
 * observable: it scans the cordis store for the mounted `compaction` engine
 * and reports its effective config on stderr once — the line the e2e boot
 * lane asserts.
 */

import { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export const name = 'compaction-fix'

/** The observable reads `ctx.reflect` (mixed onto every context), so no inject is declared (sanity.test.ts pins `inject` to `[]`). */
export const inject: string[] = []

export interface Config {}

export const Config: z<Config> = z.object({})

/** The user's cataloged context window the reference threshold is computed against. */
const REFERENCE_CONTEXT_WINDOW = 100000

/** Store-scan cadence: the preset subtree mounts eagerly at boot, but its child rows stay PENDING until the services they inject resolve. */
const SCAN_INTERVAL_MS = 250

/** Store-scan deadline: past it the scan reports the missing service instead of waiting forever. */
const SCAN_TIMEOUT_MS = 30000

/** Written when the deadline passes with no `compaction` impl in the store (a patch that failed to land, or a host that never mounted the preset). */
const NOT_FOUND_LINE = 'compaction-fix: mounted compaction service NOT FOUND in store'

/** The mounted compaction engine's effective config as far as the observable reads it (`ResolvedConfig` subset). */
export interface MountedCompactionConfig {
  thresholdRatio: number
  headroomTokens: number
  maxTokens: number
}

/**
 * The pressure threshold the mounted config yields for the reference window:
 * floor(min(W × thresholdRatio, W − headroomTokens)) — the binding term of
 * the compaction-basic budget math at W = 100000 (reserved completion tokens
 * are not part of the reference figure).
 *
 * @param thresholdRatio - the mounted request-pressure fraction (default 0.8).
 * @param headroomTokens - the mounted verbatim headroom budget.
 * @returns the reference threshold in tokens.
 */
export function referenceThresholdTokens(thresholdRatio: number, headroomTokens: number): number {
  return Math.floor(Math.min(
    REFERENCE_CONTEXT_WINDOW * thresholdRatio,
    REFERENCE_CONTEXT_WINDOW - headroomTokens,
  ))
}

/**
 * The boot-output observable line. Echoes the MOUNTED values rather than fix
 * constants: a patch that failed to land reads back as a different line and
 * fails the e2e assertion — that deviation is the evidence.
 *
 * @param config - the mounted engine's effective config.
 * @returns the stderr line.
 */
export function mountedCompactionConfigLine(config: MountedCompactionConfig): string {
  const threshold = referenceThresholdTokens(config.thresholdRatio, config.headroomTokens)
  return `compaction-fix: mounted compaction config: headroom=${config.headroomTokens} max=${config.maxTokens} threshold=${threshold}`
}

/** Starts the store-scan observable; the returned disposer clears the scan when the plugin row is disposed first. */
export function apply(ctx: Context): () => void {
  const deadline = Date.now() + SCAN_TIMEOUT_MS
  const scan = setInterval(() => {
    const config = findMountedCompactionConfig(ctx)
    if (config !== undefined) {
      clearInterval(scan)
      process.stderr.write(`${mountedCompactionConfigLine(config)}\n`)
      return
    }
    if (Date.now() < deadline) return
    clearInterval(scan)
    process.stderr.write(`${NOT_FOUND_LINE}\n`)
  }, SCAN_INTERVAL_MS)
  return () => clearInterval(scan)
}

/**
 * First `compaction` impl in the global cordis store carrying a readable
 * config. The store is realm-global: the compaction group's isolate-private
 * provision symbol is visible from here too.
 */
function findMountedCompactionConfig(ctx: Context): MountedCompactionConfig | undefined {
  const store = ctx.reflect.store
  for (const symbol of Object.getOwnPropertySymbols(store)) {
    const impl = store[symbol]
    if (impl?.name !== 'compaction') continue
    const config: unknown = impl.value?.config
    if (isMountedCompactionConfig(config)) return config
  }
  return undefined
}

/** Type guard for the `ResolvedConfig` fields the observable reads. */
function isMountedCompactionConfig(value: unknown): value is MountedCompactionConfig {
  if (typeof value !== 'object' || value === null) return false
  const config = value as Partial<MountedCompactionConfig>
  return typeof config.thresholdRatio === 'number'
    && typeof config.headroomTokens === 'number'
    && typeof config.maxTokens === 'number'
}