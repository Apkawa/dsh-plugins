/**
 * The compaction-fix plugin, host face. The compaction overrides ship as a
 * boot patch (`patches/preset-standard.patch.yml`, declared via
 * `dsh.bundle.patch`) that restates the standard preset's roster with the
 * compaction config overrides before any entity mounts, so the preset comes
 * up with the fixed config from the start. The runtime half is a read-only
 * observable: it scans the cordis store for the mounted `compaction` engine
 * and reports its effective config on stderr once — the line the e2e boot
 * lane asserts.
 *
 * The fix constants live in the plugin's own config (inserted by
 * `cordis.patch.yml`): `apply` resolves them with the defaults below and, once
 * the mounted engine is found, reports a drift line when the mounted values
 * differ — the preset restatement is a static mirror of this config (bundle
 * patches do not interpolate each other), so editing one file without the
 * other shows up here instead of silently.
 */

import { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

export const name = 'compaction-fix'

/** The observable reads `ctx.reflect` (mixed onto every context), so no inject is declared (sanity.test.ts pins `inject` to `[]`). */
export const inject: string[] = []

export interface Config {
  /** Headroom budget restated into `compaction-basic` (default 8192). */
  headroomTokens?: number
  /** Summarization output cap restated into `compaction-basic` (default 32768). */
  maxTokens?: number
}

export const Config: z<Config> = z.object({
  /** Headroom budget for the compaction-basic budget math (default: 8192). */
  headroomTokens: z.number().step(1).min(0),
  /** Summarization token cap for compaction-basic (default: 32768). */
  maxTokens: z.number().step(1).min(1),
})

/** Default headroom budget when the plugin config omits `headroomTokens`. */
export const DEFAULT_HEADROOM_TOKENS = 8192

/** Default summarization cap when the plugin config omits `maxTokens`. */
export const DEFAULT_MAX_TOKENS = 32768

/** The fix constants resolved from the plugin config (defaults applied). */
export interface ResolvedFixConfig {
  headroomTokens: number
  maxTokens: number
}

/**
 * Resolve the plugin's fix constants from its config, filling omitted fields
 * with the shipped defaults (the values `cordis.patch.yml` inserts).
 *
 * @param config - the plugin config as delivered by the loader (may be empty).
 * @returns the effective headroom/maxTokens pair.
 */
export function resolveFixConfig(config: Config = {}): ResolvedFixConfig {
  return {
    headroomTokens: config.headroomTokens ?? DEFAULT_HEADROOM_TOKENS,
    maxTokens: config.maxTokens ?? DEFAULT_MAX_TOKENS,
  }
}

/**
 * The drift line when the mounted engine reads back different fix constants
 * than the plugin config resolved — the preset restatement was edited without
 * the plugin config (or vice versa). Absent when both agree.
 *
 * @param expected - the fix constants resolved from the plugin config.
 * @param mounted - the mounted engine's effective config.
 * @returns the stderr line, or `undefined` when there is no drift.
 */
export function configDriftLine(expected: ResolvedFixConfig, mounted: MountedCompactionConfig): string | undefined {
  if (expected.headroomTokens === mounted.headroomTokens && expected.maxTokens === mounted.maxTokens) return undefined
  return `compaction-fix: config drift: plugin config headroom=${expected.headroomTokens} max=${expected.maxTokens} but mounted headroom=${mounted.headroomTokens} max=${mounted.maxTokens}`
}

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

/**
 * Starts the store-scan observable; the returned disposer clears the scan
 * when the plugin row is disposed first. Once the mounted engine is found it
 * writes the mounted-config line, plus a drift line when the mounted fix
 * constants differ from the ones resolved from this plugin's config.
 */
export function apply(ctx: Context, config: Config = {}): () => void {
  const expected = resolveFixConfig(config)
  const deadline = Date.now() + SCAN_TIMEOUT_MS
  const scan = setInterval(() => {
    const mounted = findMountedCompactionConfig(ctx)
    if (mounted !== undefined) {
      clearInterval(scan)
      process.stderr.write(`${mountedCompactionConfigLine(mounted)}\n`)
      const drift = configDriftLine(expected, mounted)
      if (drift !== undefined) process.stderr.write(`${drift}\n`)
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
