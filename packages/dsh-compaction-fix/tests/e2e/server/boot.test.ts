import { describe, expect, it, beforeAll, afterAll } from 'vitest'
import { startDsh, stopDsh, pluginListed, type DshHandle } from '@root/tests-helpers/e2e/dsh-fixture.ts'
import { E2E_DSH_VERSIONS } from '@root/tests-helpers/e2e/dsh.ts'

/**
 * Live e2e boot lane, one iteration per dsh version: an independent `dsh web`
 * boots with this plugin linked into the fresh `web` profile, and the child's
 * captured stdout+stderr (`handle.readOutput()`) proves three things:
 *
 * 1. the plugin row activates cleanly — the startup activation audit reports no
 *    inactive entry (`app-boot` writes "warning: N entries did not activate" to
 *    the child's stderr when a row fails to activate),
 * 2. the compaction config override visibly lands — the plugin's deferred
 *    reconcile restates the `preset-standard` row through the no-save
 *    `reconcileProfilePatches` seam and writes the LIVE nested compaction state
 *    (read back from the loader afterwards) to stderr as
 *    `compaction-fix: compaction overrides live: …`; cordis logger output does
 *    not reach the process streams in `dsh web`, hence the direct write,
 * 3. the boot stays clean — no patch warnings (`patch: entry … not found`), no
 *    `TargetPressureConfigError` from a bad restatement, no reconcile failure,
 *    and no unhandled rejection/crash (`installFailLoud` labels them
 *    "fatal load failure" / "fatal uncaught exception"; a crash also fails the
 *    `stopDsh` exit-code assertion below).
 *
 * The reconcile is deferred to a macrotask after plugin apply, so the presence
 * assertion polls the output buffer with a deadline instead of reading it once.
 *
 * Version parameterization: the repo matrix — `E2E_DSH_VERSIONS`
 * (`0.2.1-rc.5` + `0.3.0-rc.4`) from `@root/tests-helpers/e2e/dsh.ts`. On the
 * pristine 0.3.0-rc.4 preset the tool-result-pruner targets ship already and
 * compaction-basic has no config (defaults), so the override still has to
 * land; the observable line is identical on both versions.
 */

/** The exact observable line the plugin writes once the override is live (values read back from the loader, not restated here). */
const LIVE_OVERRIDE_LINE = 'compaction-fix: compaction overrides live: compaction-basic {"headroomTokens":8192,"maxTokens":16384} tool-result-pruner {"thresholdChars":8192,"headChars":4096,"tailChars":1024}'

describe.each(E2E_DSH_VERSIONS)('compaction-fix e2e (live dsh web, %s)', (version) => {
  let handle: DshHandle | undefined

  beforeAll(async () => {
    handle = await startDsh({ packageName: 'dsh-compaction-fix', version })
  }, 180_000)

  afterAll(async () => {
    if (handle === undefined) return
    const result = await stopDsh(handle)
    expect(result.code).toBe(0)
    expect(result.rootRemoved).toBe(true)
  }, 60_000)

  it('links the plugin into the fresh web profile', async () => {
    expect(pluginListed(handle!)).toBe(true)
  })

  it('serves the web app over HTTP 200', async () => {
    const response = await fetch(handle!.url, handle!.cookie === null ? undefined : { headers: { cookie: handle!.cookie } })
    expect(response.status).toBe(200)
  })

  it('activates the plugin row: the boot reports no inactive entry', async () => {
    const output = handle!.readOutput()
    expect(output).not.toContain('did not activate')
    expect(output).not.toContain('startup failed')
  })

  it('lands the compaction override: the live nested config is restated', async () => {
    let output = handle!.readOutput()
    const deadline = Date.now() + 30_000
    while (!output.includes(LIVE_OVERRIDE_LINE) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      output = handle!.readOutput()
    }
    expect(output).toContain(LIVE_OVERRIDE_LINE)
  })

  it('boots clean: no patch warnings, no TargetPressureConfigError, no crash', async () => {
    const output = handle!.readOutput()
    expect(output).not.toContain('patch: entry')
    expect(output).not.toContain('TargetPressureConfigError')
    expect(output).not.toContain('reconcile failed')
    expect(output).not.toContain('fatal load failure')
    expect(output).not.toContain('fatal uncaught exception')
  })
})