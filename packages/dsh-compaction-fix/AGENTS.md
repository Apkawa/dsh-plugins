# dsh-compaction-fix

Host-only Cordis plugin: fixes dsh's automatic compaction threshold by shipping
a boot patch that restates the standard preset's `preset-standard` row with the
compaction config overrides (fix constants declared in the plugin's own
`cordis.patch.yml` config — see "The fix itself" below), plus a read-only
store-scan observable that reports the mounted compaction service's effective
config on boot. Configuration and caveats: [README.md](./README.md).

Repo-wide rules (style, commits, TDD, sandbox): [../../AGENTS.md](../../AGENTS.md).

## Build

`pnpm build` = `tsc -p tsconfig.json` → `lib/` (no bundler). Host-only plugin:
host changes need a full `dsh web` restart.
`pnpm typecheck` is strict tsc over `src/`; `pnpm test` (unit),
`pnpm test:e2e` (vitest boot lane), and `pnpm e2e:live` (manual throwaway
instance) are separate runs.

**`lib/` is tracked in git** (repo-wide rule — see [root AGENTS.md](../../AGENTS.md)):
GitHub-dep installs (`github:…#path:/packages/dsh-compaction-fix`) pack the
repo tarball as-is and never build (no `prepare` script; `typescript` is a
devDep and is not installed for git deps), so an install without a tracked
`lib/` produced a package whose `import` failed at boot — the bundle was
skipped silently (diagnostics ride on stderr, invisible on the desktop).
**Rebuild (`pnpm build`) before committing any `src/` change**, and commit
`lib/` together with it.

## Mechanism

**Boot patch** — `patches/preset-standard.patch.yml`, declared via
`dsh.bundle.patch` in `package.json` (array: `./cordis.patch.yml` first, then
the preset restatement). `dsh-app-boot` reads bundle patches at profile load and
applies them to the entry data BEFORE any entity mounts, so the overrides reach
the preset's `register()` and the compaction service comes up with the fixed
config from the start. The patch file must stay in `files` (GitHub-dep installs
pack the repo tarball as-is).

The patch is one operation — `- id: preset-standard` with a full `config`
restatement (id `standard`, name `@deepseek-ai/dsh-agent-preset`) — for two
reasons:

- Patch semantics are id-targeted whole-key replacement (`target[key] = value`,
  no deep merge), and nested roster rows (`- id: compaction-basic`) are not
  patch-addressable at all (`mount()` indexes only top-level ids) — so the
  restatement has to carry the entire preset config.
- The previous runtime-reconcile design (updating the live loader row after
  boot) was a semantic no-op: `Fiber.update` does not rebind a running
  instance's config, and the preset registers and mounts once at boot.

**Roster strategy: intersection** — the 0.3.0-rc.4 standard roster minus the
`tool-document` row, the only rc.4-roster package absent on 0.2.1-rc.5 (a roster
row referencing a missing package breaks the WHOLE preset on 0.2.1-rc.5: boot
stays READY but sessions fail with `agent-preset/invalid`). 23 top-level + 9
nested rows; the 4 `!!js` nodes are copied verbatim. Accepted cost: the
tool-document tool is lost on 0.3.x hosts. The row id `preset-standard` is
stable across the matrix versions. Maintenance note: the restatement is static —
an upstream roster change means sessions keep the restated roster until the
patch file is updated.

**The fix itself**:

- `compaction-basic` gains an explicit `config: {headroomTokens: 8192,
  maxTokens: 32768}` — the native rc.4 row carries NO config block, so a
  verbatim copy would keep the pristine 65536 headroom (which collapses the
  threshold on a 100K window).
- The fix constants are declared in the plugin's own config (`cordis.patch.yml`
  inserts the row with `headroomTokens: 8192` / `maxTokens: 32768`); the
  preset restatement mirrors them statically — bundle patches do not
  interpolate each other, so the two files must be edited together (a unit test
  pins the sync). `Config` validates the pair (integer, headroom ≥ 0,
  maxTokens ≥ 1); `apply` resolves omitted fields to the same defaults
  (`DEFAULT_HEADROOM_TOKENS` / `DEFAULT_MAX_TOKENS`) and, once the mounted
  engine is found, writes a `compaction-fix: config drift: …` line when the
  mounted values differ from the resolved plugin config.
- `tool-result-pruner` sizes restated explicitly:
  `{thresholdChars: 8192, headChars: 4096, tailChars: 1024}` (already the
  native values).

**Store-scan observable** — `apply()` starts a scan immediately: every 250 ms
(30 s deadline) it looks through the realm-global `ctx.reflect.store` for the
first impl with `name === 'compaction'` and reads `impl.value.config`
(`thresholdRatio` / `headroomTokens` / `maxTokens`). `thresholdTokens` itself
lives on `ResolvedCompactSpec` and is computed per routed target at trigger
time, so the observable derives the reference threshold
`floor(min(100000 × thresholdRatio, 100000 − headroomTokens))` against a fixed
reference window W = 100000 — the only deterministic boot-time source; on the
user's real 100K window it yields the same figure. It writes ONE stderr line
echoing the MOUNTED values (not fix constants — a patch that failed to land
reads back as a different line and fails the e2e assertion):

```
compaction-fix: mounted compaction config: headroom=8192 max=32768 threshold=80000
```

Past the deadline it writes `compaction-fix: mounted compaction service NOT
FOUND in store`. The write is a direct `process.stderr.write` (cordis logger
output does not reach the process streams in `dsh web`); `apply` returns a
disposer that clears the scan if the plugin row is disposed first.

## Project structure

Host half only (`src/*.ts`; composition root, unit-tested):

* `index.ts` — composition root: plugin `name` (`compaction-fix`), `inject`
  (empty — the observable reads `ctx.reflect`, which is mixed onto every
   context, so no inject is needed; `sanity.test.ts` pins it), the `Config`
   schema (`headroomTokens` / `maxTokens`, optional), and `apply` (starts the
   store-scan observable). The exported pure helpers are unit-tested:
   `referenceThresholdTokens` (the reference-threshold computation),
   `mountedCompactionConfigLine` (the stderr-line format), `resolveFixConfig`
   (plugin config → effective fix constants) and `configDriftLine` (mounted
   vs resolved mismatch). The store-scan details
   (`findMountedCompactionConfig`, `isMountedCompactionConfig`) stay
   module-private.

**Tests**: `tests/unit/server/<module>.test.ts` — vitest node env, no network
(`pnpm test`, 18 tests). `sanity.test.ts` asserts the plugin identity
(`name`, `inject`, `apply`);
`compaction-threshold-arithmetic.test.ts` verifies the injected fixture values
against the upstream threshold formula transcribed verbatim (including the
pristine-default hazard and the 0.3.x reserved-tokens guard);
`compaction-observable.test.ts` pins the observable math and line format
(fixed vs pristine read-back); `compaction-config.test.ts` pins the `Config`
schema, `resolveFixConfig` defaults, the drift line, and the sync between
`cordis.patch.yml` and `patches/preset-standard.patch.yml`.

**E2E**: `tests/e2e/server/boot.test.ts` — live boot smoke via the vitest
wrapper `tests-helpers/e2e/dsh-fixture.ts` over the shared core; the version
matrix via `describe.each(E2E_DSH_VERSIONS)` (`0.2.1-rc.5` + `0.3.0-rc.4`),
5 tests per version (10 total): the plugin is listed in the fresh `web`
profile, the app answers HTTP 200, the startup activation audit reports no
inactive entry, the mounted-config observable line is present in the child's
captured stdout+stderr (polled with a 30 s deadline at a 250 ms interval —
child rows can stay PENDING until the services they inject resolve), and the
boot stays clean (no `patch: entry` warnings, no `TargetPressureConfigError`,
no fail-loud labels).

## Manifest notes

- `dsh.bundle.patch` (package.json): the boot-patch delivery seam —
  `["./cordis.patch.yml", "./patches/preset-standard.patch.yml"]`, applied at
  profile load before entries mount; both files are listed in `files`.
- `peerDependencies` declares `@deepseek-ai/dsh-app-boot` with the concrete
  range `>=0.2.0-rc.2 <0.4.0-0` (the bundle-patch mechanism seam; the umbrella
  `@deepseek-ai/dsh` peer was replaced by it): the dsh compatibility gate
  checks every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer against the
  running version with `semver.satisfies(runtime, range,
  { includePrerelease: true })`, and `catalog:` is not a valid range there
  (root AGENTS.md → Plugin manifests). Any further `@deepseek-ai/dsh-*` peers
  must follow the same concrete-range rule.
- Tooling devDependencies keep `catalog:` (cordis, schemastery, typescript,
  vitest, @types/node) — the gate never checks them.
