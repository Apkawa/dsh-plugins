import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  configDriftLine,
  resolveFixConfig,
  DEFAULT_HEADROOM_TOKENS,
  DEFAULT_MAX_TOKENS,
  Config,
} from '../../../src/index.ts'

/**
 * The plugin's local fix config: `cordis.patch.yml` inserts the
 * `compaction-fix` row with `headroomTokens` / `maxTokens`, the preset
 * restatement in `patches/preset-standard.patch.yml` mirrors them (bundle
 * patches are static — no interpolation between files), and `apply` resolves
 * the config against the shipped defaults and reports drift when the mounted
 * engine reads back different numbers.
 */

describe('resolveFixConfig', () => {
  it('falls back to the shipped defaults for an empty config', () => {
    expect(resolveFixConfig()).toEqual({ headroomTokens: 8192, maxTokens: 32768 })
    expect(resolveFixConfig({})).toEqual({ headroomTokens: 8192, maxTokens: 32768 })
    expect(DEFAULT_HEADROOM_TOKENS).toBe(8192)
    expect(DEFAULT_MAX_TOKENS).toBe(32768)
  })

  it('uses explicit values and fills only the omitted field', () => {
    expect(resolveFixConfig({ headroomTokens: 4096, maxTokens: 65536 }))
      .toEqual({ headroomTokens: 4096, maxTokens: 65536 })
    expect(resolveFixConfig({ maxTokens: 65536 }))
      .toEqual({ headroomTokens: 8192, maxTokens: 65536 })
    expect(resolveFixConfig({ headroomTokens: 0 }))
      .toEqual({ headroomTokens: 0, maxTokens: 32768 })
  })
})

describe('Config schema', () => {
  it('accepts the inserted config and rejects non-integer / out-of-range values', () => {
    // Schemastery schemas are callable: Config(data) validates and normalizes.
    expect(Config({ headroomTokens: 8192, maxTokens: 32768 })).toEqual({ headroomTokens: 8192, maxTokens: 32768 })
    expect(Config({})).toEqual({})
    expect(() => Config({ maxTokens: 0 })).toThrow()
    expect(() => Config({ headroomTokens: -1 })).toThrow()
    expect(() => Config({ headroomTokens: 1.5 })).toThrow()
  })
})

describe('configDriftLine', () => {
  const mounted = { thresholdRatio: 0.8, headroomTokens: 8192, maxTokens: 32768 }

  it('is absent when the mounted config matches the resolved plugin config', () => {
    expect(configDriftLine(resolveFixConfig(), mounted)).toBeUndefined()
    expect(configDriftLine({ headroomTokens: 8192, maxTokens: 32768 }, mounted)).toBeUndefined()
  })

  it('reports both pairs when the preset restatement was edited without the plugin config', () => {
    expect(configDriftLine(resolveFixConfig(), { ...mounted, maxTokens: 16384 }))
      .toBe('compaction-fix: config drift: plugin config headroom=8192 max=32768 but mounted headroom=8192 max=16384')
    expect(configDriftLine(resolveFixConfig({ headroomTokens: 4096 }), mounted))
      .toBe('compaction-fix: config drift: plugin config headroom=4096 max=32768 but mounted headroom=8192 max=32768')
  })
})

describe('bundle patch files stay in sync', () => {
  /** Extract `headroomTokens` / `maxTokens` from the first block after `marker`. */
  function extractAfterMarker(text: string, marker: string): { headroomTokens: number; maxTokens: number } {
    const section = text.slice(text.indexOf(marker))
    const headroom = /^\s*headroomTokens:\s*(\d+)$/m.exec(section)?.[1]
    const max = /^\s*maxTokens:\s*(\d+)$/m.exec(section)?.[1]
    if (headroom === undefined || max === undefined) throw new Error(`no headroom/maxTokens after ${marker}`)
    return { headroomTokens: Number(headroom), maxTokens: Number(max) }
  }

  it('the preset restatement mirrors the plugin config inserted by cordis.patch.yml', () => {
    const pluginConfig = extractAfterMarker(
      readFileSync(new URL('../../../cordis.patch.yml', import.meta.url), 'utf8'),
      'config:',
    )
    const presetRestatement = extractAfterMarker(
      readFileSync(new URL('../../../patches/preset-standard.patch.yml', import.meta.url), 'utf8'),
      '- id: compaction-basic',
    )
    expect(pluginConfig).toEqual({ headroomTokens: 8192, maxTokens: 32768 })
    expect(presetRestatement).toEqual(pluginConfig)
  })
})
