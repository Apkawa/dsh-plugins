/**
 * The compaction-fix plugin, host face. Fixes dsh's automatic compaction
 * threshold by restating the active profile's `preset-standard` row with the
 * nested compaction config overrides (full restatement in place, applied
 * through the dsh-app-boot reconcile seam — the same no-save path the web
 * config editor uses).
 */

import { isDeepStrictEqual } from 'node:util'
import { Context } from '@deepseek-ai/cordis'
// The reconcile seam relies on dsh-app-boot's bootstrapIncludes WeakMap, so
// this plugin and the host must share one dsh-app-boot module instance; dsh
// profiles guarantee that by resolving plugin peers through the profile's
// node_modules farm (a single dsh installation).
import { reconcileProfilePatches } from '@deepseek-ai/dsh-app-boot'
import z from '@deepseek-ai/schemastery'

export const name = 'compaction-fix'

/** The fix reads the live patch list through the loader service without declaring an inject (sanity.test.ts pins `inject` to `[]`). */
export const inject: string[] = []

export interface Config {}

export const Config: z<Config> = z.object({})

// Fix constants are intentionally hard-coded: the Config schema stays empty in
// this stage, and a future revision would parameterize them as Config tunables.
const PRESET_ROW_ID = 'preset-standard'
const PRESET_PLUGIN_NAME = '@deepseek-ai/dsh-agent-preset'
const COMPACT_GROUP_ID = 'compaction'
const COMPACT_BASIC_ID = 'compaction-basic'
const PRUNER_ID = 'tool-result-pruner'
const COMPACT_BASIC_CONFIG = { headroomTokens: 8192, maxTokens: 16384 }
const PRUNER_CONFIG = { thresholdChars: 8192, headChars: 4096, tailChars: 1024 }

/** Top-level profile patch row; `config` stays opaque and other row keys (group, isolate, ...) pass through untouched at runtime. */
export interface PatchRow {
  id: string
  name: string
  config?: unknown
}

/**
 * Structural view of the loader entry surface this plugin reads. The full
 * types live in cordis-plugin-loader, which is not a direct dependency.
 */
interface LiveEntry {
  options: PatchRow
  parent: {
    tree: {
      ctx: {
        fiber?: {
          entry?: { id?: string }
        }
      }
    }
  }
}

interface LiveLoader {
  entries(): Iterable<LiveEntry>
}

/**
 * Builds the complete top-level patch list with the compaction overrides
 * restated in place. Profile patches are key-level wholesale replacements and
 * id-targeted patches cannot see rows nested inside the preset config, so the
 * `preset-standard` row is restated with its FULL config; every other row is
 * carried through untouched and in order. Returns the input unchanged when the
 * preset row is missing or its name is not the agent-preset plugin.
 */
export function buildCompactionPatchList(rows: PatchRow[]): PatchRow[] {
  const preset = rows.find((row) => row.id === PRESET_ROW_ID)
  if (!preset || preset.name !== PRESET_PLUGIN_NAME) return rows
  const config = structuredClone(preset.config)
  if (typeof config !== 'object' || config === null) return rows
  restateCompactionConfigs(config as Record<string, unknown>)
  return rows.map((row) => (row === preset ? { id: row.id, name: row.name, config } : row))
}

/** Rewrites the nested compaction rows of a cloned preset config in place; nested configs are full replacements, not merges. */
function restateCompactionConfigs(config: Record<string, unknown>): void {
  const group = findConfigRow(config.plugins, COMPACT_GROUP_ID)
  if (!group) return
  const basic = findConfigRow(group.config, COMPACT_BASIC_ID)
  if (basic) basic.config = { ...COMPACT_BASIC_CONFIG }
  const pruner = findConfigRow(group.config, PRUNER_ID)
  if (pruner) pruner.config = { ...PRUNER_CONFIG }
}

/** Finds the row with `id` in an opaque config list (patch configs are untyped data). */
function findConfigRow(list: unknown, id: string): Record<string, unknown> | undefined {
  if (!Array.isArray(list)) return undefined
  return list.find((item): item is Record<string, unknown> =>
    typeof item === 'object' && item !== null && (item as { id?: unknown }).id === id,
  )
}

export function apply(ctx: Context, config: Config): void {
  // The reconcile re-enters the loader's tree-update machinery, so it must not
  // run synchronously inside the in-flight initial mount. Deferring to a
  // macrotask is safe because top-level rows are inserted into the tree store
  // synchronously (before any await) during the initial update, and the root
  // Include is registered before child plugins apply — so by the next
  // macrotask every row is present and the WeakMap seam is populated.
  setTimeout(() => {
    const log = ctx.logger('compaction-fix')
    reconcileCompactionFix(ctx).catch((error: unknown) => {
      // Direct stderr write so reconcile failures (activation diagnostics,
      // e.g. a TargetPressureConfigError from a bad restatement) reach the boot
      // output the e2e lane asserts; cordis logger output does not reach the
      // process streams in `dsh web` (verified empirically on 0.2.1-rc.5).
      process.stderr.write(`compaction-fix: reconcile failed: ${error instanceof Error ? error.message : String(error)}\n`)
      log.error(error)
    })
  }, 0)
}

/**
 * Reads the current complete top-level patch list from the live boot context
 * and hands the restated list to the reconcile seam. Never persists: calling
 * loader.update()/Include.write() directly would write the tree to cordis.yml;
 * reconcileProfilePatches is the no-save path.
 */
async function reconcileCompactionFix(ctx: Context): Promise<void> {
  const log = ctx.logger('compaction-fix')
  const loader: LiveLoader | undefined = ctx.get('loader')
  if (!loader) {
    log.warn('loader service unavailable; skipping compaction threshold fix')
    return
  }
  const rows: PatchRow[] = [...loader.entries()]
    .filter((entry) => entry.parent.tree.ctx.fiber?.entry?.id === 'include')
    .map((entry) => entry.options)
  const preset = rows.find((row) => row.id === PRESET_ROW_ID)
  if (!preset) {
    log.warn('no preset-standard row in the active profile; skipping compaction threshold fix')
    return
  }
  if (preset.name !== PRESET_PLUGIN_NAME) {
    log.warn(`preset-standard runs "${preset.name}" instead of ${PRESET_PLUGIN_NAME}; skipping compaction threshold fix`)
    return
  }
  const patches = buildCompactionPatchList(rows)
  if (!isDeepStrictEqual(patches, rows)) {
    const warnings = await reconcileProfilePatches(rootContext(ctx), [{ insert: patches }], 'dsh')
    warnings.forEach((warning) => log.warn(warning))
  }
  // Boot-output observable: the LIVE nested compaction state read back from the
  // loader after reconcile (or after the no-op early return, when the restated
  // list already equals the rows). Written straight to stderr because cordis
  // logger output does not reach the process streams in `dsh web`; the e2e boot
  // lane asserts the line to prove the overrides landed.
  process.stderr.write(`compaction-fix: ${describeLiveCompactionState(ctx)}\n`)
}

/**
 * The application's root context across cordis versions: cordis ≤4.0 exposes it
 * as the plain `root` property (no `Context.root` static), cordis ≥4.2 keys it
 * behind the `Context.root` symbol and rejects a string `root` read without an
 * inject (`cannot get property "root" without inject` — the 0.3.x failure this
 * helper absorbs). The seam's bootstrapIncludes WeakMap is keyed by the exact
 * root context the host registered, so this must resolve to that object.
 */
function rootContext(ctx: Context): Context {
  const rootKey: symbol | undefined = Reflect.get(Context, 'root')
  return rootKey === undefined ? ctx.root : Reflect.get(ctx, rootKey) as Context
}

/** Re-reads the live preset-standard row and renders its nested compaction state for the boot-output observable. */
function describeLiveCompactionState(ctx: Context): string {
  const loader: LiveLoader | undefined = ctx.get('loader')
  const preset = loader === undefined ? undefined : [...loader.entries()]
    .filter((entry) => entry.parent.tree.ctx.fiber?.entry?.id === 'include')
    .map((entry) => entry.options)
    .find((row) => row.id === PRESET_ROW_ID)
  const config = preset?.config
  const plugins = typeof config === 'object' && config !== null ? (config as { plugins?: unknown }).plugins : undefined
  const group = findConfigRow(plugins, COMPACT_GROUP_ID)
  const basic = findConfigRow(group?.config, COMPACT_BASIC_ID)
  const pruner = findConfigRow(group?.config, PRUNER_ID)
  return `compaction overrides live: compaction-basic ${JSON.stringify(basic?.config ?? null)} tool-result-pruner ${JSON.stringify(pruner?.config ?? null)}`
}