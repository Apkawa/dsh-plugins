# dsh-compaction-fix

Host-only Cordis plugin: fixes dsh's automatic compaction threshold by
restating the profile's `preset-standard` row with the compaction config
overrides (hard-coded fix constants; the `Config` schema stays empty until a
future stage parameterizes them). Configuration and caveats:
[README.md](./README.md).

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

## Project structure

Host half only (`src/*.ts`; composition root, unit-tested):

* `index.ts` — composition root: plugin `name` (`compaction-fix`), `inject`
  (empty; the fix reads the live patch list through the loader service without
  declaring an inject), the empty `Config` schema, `apply` (defers to a
  macrotask, then reconciles the restated patch list via
  `reconcileProfilePatches` — the no-save path; never `loader.update()`), and
  the exported `buildCompactionPatchList` (the unit-tested pure builder). The
  reconcile call passes the app root through a version-tolerant `rootContext`
  helper: cordis ≤4.0 (dsh 0.2.x) exposes it as the plain `ctx.root` property,
  cordis ≥4.2 (dsh 0.3.x) keys it behind the `Context.root` symbol and rejects
  the string `root` without an inject.

**Tests**: `tests/unit/server/<module>.test.ts` — vitest node env, in-process
seam doubles, no network (`pnpm test`, 15 tests). `sanity.test.ts` asserts the
plugin identity (`name`, `inject`, `apply`); `compaction-patch-list.test.ts`
pins the builder contract (full preset restatement, nested overrides,
untouched sibling rows, idempotence, non-mutation, defensive no-ops);
`compaction-threshold-arithmetic.test.ts` verifies the injected values against
the upstream threshold formula transcribed verbatim.

**E2E**: `tests/e2e/server/boot.test.ts` — live boot smoke via the vitest
wrapper `tests-helpers/e2e/dsh-fixture.ts` over the shared core; the version
matrix via `describe.each(E2E_DSH_VERSIONS)` (`0.2.1-rc.5` + `0.3.0-rc.4`):
the plugin is listed in the fresh `web` profile, the
app answers HTTP 200, the startup activation audit reports no inactive entry,
the plugin's boot-output observable proves the override landed live, and the
boot stays clean. The observable is a direct `process.stderr.write` — the
post-reconcile line `compaction-fix: compaction overrides live: compaction-basic
{…} tool-result-pruner {…}` is read back from the live loader (cordis logger
output does NOT reach the process streams in `dsh web`, and the reconcile is
no-save, so nothing on disk or over the broken host RPC channel can prove it);
the reconcile failure path writes `compaction-fix: reconcile failed: …` to
stderr the same way, so the lane's negative assertions (no `patch: entry`
warnings, no `TargetPressureConfigError`, no fail-loud labels) are meaningful.
The lane polls the output buffer with a 30 s deadline (250 ms interval) against
the macrotask deferral.

## Manifest notes

- `peerDependencies` declares `@deepseek-ai/dsh-app-boot` with the concrete
  range `>=0.2.0-rc.2 <0.4.0-0` (the reconcile seam; the umbrella
  `@deepseek-ai/dsh` peer was replaced by it): the dsh compatibility gate
  checks every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer against the
  running version with `semver.satisfies(runtime, range,
  { includePrerelease: true })`, and `catalog:` is not a valid range there
  (root AGENTS.md → Plugin manifests). Any further `@deepseek-ai/dsh-*` peers
  must follow the same concrete-range rule.
- Tooling devDependencies keep `catalog:` (cordis, schemastery, typescript,
  vitest, @types/node) — the gate never checks them.