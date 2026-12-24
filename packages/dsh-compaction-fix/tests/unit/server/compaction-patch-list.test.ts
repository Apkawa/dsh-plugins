import { describe, expect, it } from 'vitest'
import { buildCompactionPatchList } from '../../../src/index.ts'

/**
 * Red-phase contract for the compaction-fix patch-list builder. The
 * implementation lands in the next stage: `src/index.ts` does not export
 * `buildCompactionPatchList` yet, so importing it fails and every test here
 * is red until the green phase.
 *
 * Seam facts the builder must respect (verified in research.md on both
 * 0.2.1-rc.5 and 0.3.0-rc.4):
 * - Profile patches are key-level replacements (`target[key] = value`), so
 *   the `preset-standard` restatement must carry the FULL config — a partial
 *   one silently drops the omitted keys.
 * - Rows nested inside the preset's object config are invisible to
 *   id-targeted patches: patches for `compaction-basic`,
 *   `tool-result-pruner`, or the nested `compaction` group are silent no-ops
 *   and must never be produced.
 * - The name-mismatch gate skips a patch whose `name` differs from the
 *   target row's name: the restatement must carry
 *   `name: '@deepseek-ai/dsh-agent-preset'` exactly.
 * - `EntryGroup.update` removes rows absent from the new list, so every
 *   other top-level row must be carried through untouched.
 *
 * The fixture mirrors the 0.3.0-rc.4 `presets/standard.patch.yml`
 * preset-standard shape (persona / agent-instructions / time-context / tool
 * rows, planning + delegation + compaction groups, skill-filesystem with a
 * `!!js` value). `!!js` tagged values are carried as opaque strings — the
 * builder must pass them through unchanged, never hand-maintain YAML. The
 * pruner's starting config is deliberately NOT the target values (pristine
 * 0.3.0-rc.4 already ships the target pruner config, which would prove
 * nothing), so the assertions prove the override actually lands.
 */

/** Top-level patch row shape used by the builder contract (config stays opaque). */
interface PatchRow {
  id: string
  name: string
  group?: boolean
  isolate?: Record<string, boolean>
  disabled?: unknown
  config?: unknown
}

/** Nested plugin row shape used to navigate the restated preset config. */
interface PresetPlugin {
  id: string
  name: string
  config?: unknown
}

/** Target config for the nested `compaction-basic` row (the fix values). */
const COMPACT_BASIC_CONFIG = { headroomTokens: 8192, maxTokens: 16384 }

/** Target config for the nested `tool-result-pruner` row (the fix values). */
const PRUNER_CONFIG = { thresholdChars: 8192, headChars: 4096, tailChars: 1024 }

/** `!!js` tagged YAML values stand in as opaque strings the builder must preserve. */
const JS_PLATFORM_MARKER = "!!js process.platform === 'win32'"
const JS_SKILL_DIR_MARKER =
  "!!js path.join(path.dirname(path.resolve('@deepseek-ai/dsh-agent-preset/package.json')), 'skills')"

/** Current top-level patch rows: a realistic profile patch list around the preset row. */
function makeCurrentRows(): PatchRow[] {
  return [
    {
      id: 'llm-pi-ai',
      name: '@deepseek-ai/dsh-llm-pi-ai',
      config: { providers: [{ id: 'local', baseUrl: 'http://127.0.0.1:8080/v1' }] },
    },
    { id: 'web', name: '@deepseek-ai/dsh-web', config: { port: 3080 } },
    {
      id: 'ui-extras',
      name: 'cordis:group',
      group: true,
      config: [{ id: 'ui-settings-general', name: '@deepseek-ai/dsh-ui-settings-general' }],
    },
    {
      id: 'preset-standard',
      name: '@deepseek-ai/dsh-agent-preset',
      config: {
        id: 'standard',
        order: 1,
        plugins: [
          {
            id: 'persona',
            name: '@deepseek-ai/dsh-persona',
            config: { prefix: 'You are a coding agent powered by the {{model}} model.' },
          },
          {
            id: 'agent-instructions',
            name: '@deepseek-ai/dsh-agent-instructions',
            config: { maxBytes: 65536 },
          },
          { id: 'time-context', name: '@deepseek-ai/dsh-time-context' },
          { id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash', disabled: JS_PLATFORM_MARKER },
          {
            id: 'planning',
            name: 'cordis:group',
            group: true,
            isolate: { planMode: true },
            config: [
              {
                id: 'plan-mode',
                name: '@deepseek-ai/dsh-plan-mode',
                config: { section: 'You are in plan mode.' },
              },
            ],
          },
          {
            id: 'compaction',
            name: 'cordis:group',
            group: true,
            isolate: { compaction: true, toolResultPruner: true },
            config: [
              { id: 'compaction-basic', name: '@deepseek-ai/dsh-compaction-basic' },
              { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
              {
                id: 'tool-result-pruner',
                name: '@deepseek-ai/dsh-compaction-tool-result-pruner',
                config: { thresholdChars: 4096, headChars: 1024, tailChars: 512 },
              },
            ],
          },
          {
            id: 'delegation',
            name: 'cordis:group',
            group: true,
            isolate: { workflowEngine: true },
            config: [
              {
                id: 'tool-subagent',
                name: '@deepseek-ai/dsh-tool-subagent',
                config: { provider: 'spawn', toolName: 'subagent' },
              },
            ],
          },
          {
            id: 'skill-filesystem',
            name: '@deepseek-ai/dsh-skill-filesystem',
            config: { customSkillDirs: [JS_SKILL_DIR_MARKER] },
          },
          {
            id: 'tool-todo',
            name: '@deepseek-ai/dsh-tool-todo',
            config: { allowParallelInProgress: true },
          },
        ],
      },
    },
    { id: 'agent-loop', name: '@deepseek-ai/dsh-agent-loop', config: { maxSteps: 200 } },
  ]
}

/** The expected FULL preset config after the builder restates it. */
function makeExpectedPresetConfig() {
  return {
    id: 'standard',
    order: 1,
    plugins: [
      {
        id: 'persona',
        name: '@deepseek-ai/dsh-persona',
        config: { prefix: 'You are a coding agent powered by the {{model}} model.' },
      },
      {
        id: 'agent-instructions',
        name: '@deepseek-ai/dsh-agent-instructions',
        config: { maxBytes: 65536 },
      },
      { id: 'time-context', name: '@deepseek-ai/dsh-time-context' },
      { id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash', disabled: JS_PLATFORM_MARKER },
      {
        id: 'planning',
        name: 'cordis:group',
        group: true,
        isolate: { planMode: true },
        config: [
          {
            id: 'plan-mode',
            name: '@deepseek-ai/dsh-plan-mode',
            config: { section: 'You are in plan mode.' },
          },
        ],
      },
      {
        id: 'compaction',
        name: 'cordis:group',
        group: true,
        isolate: { compaction: true, toolResultPruner: true },
        config: [
          {
            id: 'compaction-basic',
            name: '@deepseek-ai/dsh-compaction-basic',
            config: COMPACT_BASIC_CONFIG,
          },
          { id: 'command-compact', name: '@deepseek-ai/dsh-command-compact' },
          {
            id: 'tool-result-pruner',
            name: '@deepseek-ai/dsh-compaction-tool-result-pruner',
            config: PRUNER_CONFIG,
          },
        ],
      },
      {
        id: 'delegation',
        name: 'cordis:group',
        group: true,
        isolate: { workflowEngine: true },
        config: [
          {
            id: 'tool-subagent',
            name: '@deepseek-ai/dsh-tool-subagent',
            config: { provider: 'spawn', toolName: 'subagent' },
          },
        ],
      },
      {
        id: 'skill-filesystem',
        name: '@deepseek-ai/dsh-skill-filesystem',
        config: { customSkillDirs: [JS_SKILL_DIR_MARKER] },
      },
      {
        id: 'tool-todo',
        name: '@deepseek-ai/dsh-tool-todo',
        config: { allowParallelInProgress: true },
      },
    ],
  }
}

/** Navigates into the restated preset config's `compaction` group rows. */
function compactionNestedRows(result: PatchRow[]): PresetPlugin[] {
  const preset = result.find(row => row.id === 'preset-standard')
  const config = preset?.config as { plugins: PresetPlugin[] } | undefined
  const group = config?.plugins.find(plugin => plugin.id === 'compaction')
  return (group?.config as PresetPlugin[] | undefined) ?? []
}

describe('buildCompactionPatchList', () => {
  it('injects exactly one full preset-standard restatement patch', () => {
    const result = buildCompactionPatchList(makeCurrentRows())
    const patches = result.filter(row => row.id === 'preset-standard')
    expect(patches).toHaveLength(1)
    expect(patches[0]).toEqual({
      id: 'preset-standard',
      name: '@deepseek-ai/dsh-agent-preset',
      config: makeExpectedPresetConfig(),
    })
  })

  it('gives the nested compaction-basic row the fix config', () => {
    const nested = compactionNestedRows(buildCompactionPatchList(makeCurrentRows()))
    expect(nested.find(plugin => plugin.id === 'compaction-basic')?.config).toEqual(COMPACT_BASIC_CONFIG)
  })

  it('gives the nested tool-result-pruner row the fix config', () => {
    const nested = compactionNestedRows(buildCompactionPatchList(makeCurrentRows()))
    expect(nested.find(plugin => plugin.id === 'tool-result-pruner')?.config).toEqual(PRUNER_CONFIG)
  })

  it('preserves every other top-level row untouched, in order', () => {
    const current = makeCurrentRows()
    const result = buildCompactionPatchList(current)
    expect(result).toHaveLength(current.length)
    expect(result.filter(row => row.id !== 'preset-standard')).toEqual(
      current.filter(row => row.id !== 'preset-standard'),
    )
  })

  it('never emits a patch targeting a nested id', () => {
    const ids = buildCompactionPatchList(makeCurrentRows()).map(row => row.id)
    expect(ids).not.toContain('compaction-basic')
    expect(ids).not.toContain('tool-result-pruner')
    expect(ids).not.toContain('compaction')
  })

  it('is idempotent — rebuilding the built list changes nothing', () => {
    const once = buildCompactionPatchList(makeCurrentRows())
    expect(buildCompactionPatchList(once)).toEqual(once)
  })

  it('does not mutate the input rows', () => {
    const rows = makeCurrentRows()
    const pristine = structuredClone(rows)
    buildCompactionPatchList(rows)
    expect(rows).toEqual(pristine)
  })

  it('leaves the list unchanged when no preset-standard row is present', () => {
    const rows = makeCurrentRows().filter(row => row.id !== 'preset-standard')
    expect(buildCompactionPatchList(rows)).toEqual(rows)
  })

  it('leaves the list unchanged when the preset-standard name is not the agent-preset plugin', () => {
    const rows = makeCurrentRows().map(row =>
      row.id === 'preset-standard' ? { ...row, name: 'custom-preset-plugin' } : row
    )
    expect(buildCompactionPatchList(rows)).toEqual(rows)
  })
})