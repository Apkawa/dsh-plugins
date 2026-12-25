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
 * 2. the MOUNTED compaction service received the fixed config — the plugin
 *    scans `ctx.reflect.store` for the `compaction` impl, reads the mounted
 *    resolved config (`headroomTokens` / `maxTokens` plus the mounted
 *    `thresholdRatio`), derives the pressure threshold the fix yields for the
 *    reference 100K window — floor(min(100000 × 0.8, 100000 − 8192)) = 80000,
 *    per the compaction-basic threshold math — and writes the line
 *    `compaction-fix: mounted compaction config: headroom=8192 max=16384
 *    threshold=80000` to stderr. The fix itself arrives earlier, as a boot
 *    patch (`dsh.bundle.patch` → `patches/preset-standard.patch.yml`) that
 *    restates the `preset-standard` row's whole config at profile load, before
 *    any entity mounts — so this line proves the config the engine actually
 *    mounts with, and a patch that failed to land reads back as a different
 *    line (the deviation is the evidence). Cordis logger output does not reach
 *    the process streams in `dsh web`, hence the direct stderr write.
 * 3. the boot stays clean — no patch warnings (`patch: entry … not found`), no
 *    `TargetPressureConfigError` from a bad restatement, and no unhandled
 *    rejection/crash (`installFailLoud` labels them
 *    "fatal load failure" / "fatal uncaught exception"; a crash also fails the
 *    `stopDsh` exit-code assertion below).
 *
 * Polling rationale: the preset subtree mounts eagerly at boot, but child rows
 * stay PENDING until the host services they inject resolve, so a store scan can
 * miss the `compaction` impl momentarily; the presence assertion polls the
 * output buffer with a 30 s deadline at a 250 ms interval instead of reading it
 * once.
 *
 * Version parameterization: the repo matrix — `E2E_DSH_VERSIONS`
 * (`0.2.1-rc.5` + `0.3.0-rc.4`) from `@root/tests-helpers/e2e/dsh.ts`. The
 * observable line is identical on both versions: the boot patch restates the
 * `preset-standard` row with the fixed compaction group on either host, and the
 * mounted service reports the same fixed values.
 */

/**
 * The exact observable line the plugin writes once the MOUNTED compaction
 * service carries the fixed config (headroom/max read back from the mounted
 * impl; threshold derived from the mounted thresholdRatio and the reference
 * 100K window: floor(min(100000 × 0.8, 100000 − 8192)) = 80000).
 */
const MOUNTED_CONFIG_LINE = 'compaction-fix: mounted compaction config: headroom=8192 max=16384 threshold=80000'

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

  it('lands the compaction override: the mounted compaction service reports the fixed config', async () => {
    let output = handle!.readOutput()
    const deadline = Date.now() + 30_000
    while (!output.includes(MOUNTED_CONFIG_LINE) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250))
      output = handle!.readOutput()
    }
    expect(output).toContain(MOUNTED_CONFIG_LINE)
  })

  it('boots clean: no patch warnings, no TargetPressureConfigError, no crash', async () => {
    const output = handle!.readOutput()
    expect(output).not.toContain('patch: entry')
    expect(output).not.toContain('TargetPressureConfigError')
    expect(output).not.toContain('fatal load failure')
    expect(output).not.toContain('fatal uncaught exception')
  })
})