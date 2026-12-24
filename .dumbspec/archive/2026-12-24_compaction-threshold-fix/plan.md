# 2026-12-24_compaction-threshold-fix: implementation plan (compaction threshold fix)

Spec — [spec.md](./spec.md); research — [research.md](./research.md).

**Format:** each stage = TDD (red test → green implementation → refactor) + a commit at the end.
This file is a **living progress journal** — update statuses as work proceeds.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done.

---

## Stage 0 — Research + spec + plan
- [x] Capture draft.md, write initial spec skeleton, confirm with user
- [x] Research dsh 0.2.1 threshold computation & config plumbing (subagent)
- [x] Research dsh 0.3.0-rc.4 comparison (subagent)
- [x] Research upstream discussions 8088 / 8079 (subagent)
- [x] Write spec v1, resolve open questions with user (mechanism A, values 8192/16384, pruner included, package name `dsh-compaction-fix`)
- [x] Write plan.md

**Criterion:** research.md, spec.md (v1, decisions recorded), plan.md committed.
**Commit:** `docs(dumbspec): add compaction-threshold-fix task spec and plan`

## Stage 1 — Deep-dive the preset-override seam
- [x] Map exactly how the web config editor restates `preset-standard` config at runtime (editRow/insert path, `agent-preset-registry`, config-editor rows) on 0.2.1-rc.5
- [x] Verify the same seam on 0.3.0-rc.4 (provisioned under `.tmp/dsh-versions/` or note absence)
- [x] Prove the plugin-side mechanism with a minimal proof-of-concept (script or throwaway plugin) that a host cordis plugin can restates/patch the `preset-standard` config so the nested `compaction-basic` / `tool-result-pruner` rows receive config; record result in research.md

**Criterion:** research.md contains a verified seam description (file/line refs + PoC evidence) naming the exact API a plugin must call on both versions.
**Commit:** `docs(compaction-fix): record preset-override seam research for 0.2.1 and 0.3.0-rc.4`

## Stage 2 — Scaffold packages/dsh-compaction-fix
- [x] Create package layout per repo conventions (package.json with peer range `>=0.2.0-rc.2 <0.4.0-0`, tsconfig, vitest config, tests/ dir, AGENTS.md)
- [x] Add first red unit test for the plugin entry (config restate produces expected compaction-basic + tool-result-pruner config)
- [x] `pnpm typecheck` passes in the package dir

**Criterion:** package installs under the frozen workspace, typecheck green, red test present.
**Commit:** `feat(compaction-fix): scaffold plugin package`

## Stage 3 — Implement the preset override (TDD)
- [x] Implement host-side plugin logic: on boot, restate `preset-standard` config injecting `compaction-basic: { headroomTokens: 8192, maxTokens: 16384 }` and `tool-result-pruner: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 }`, preserving all other preset rows
- [x] Green the unit tests; add fixture-based tests for the threshold arithmetic (100K window + these values → threshold ≈ 59K, no `TargetPressureConfigError`)
- [x] Handle idempotency / absence of the preset row gracefully (no crash, warn + skip)

**Criterion:** `pnpm test` and `pnpm typecheck` green in the package; unit tests cover the override and the threshold arithmetic against fixtures.
**Commit:** `feat(compaction-fix): restate preset-standard compaction config on boot`

## Stage 4 — E2E on the version matrix
- [x] Boot lane on 0.2.1-rc.5 with isolated DSH_HOME: plugin enabled (activation audit clean), compaction config visibly applied
- [x] Boot lane on 0.3.0-rc.4 with the same assertions
- [x] Assert no `patch: entry not found` / `TargetPressureConfigError` in boot output

**Criterion:** `pnpm test:e2e` green on both matrix versions.
**Commit:** `test(compaction-fix): e2e lanes on 0.2.1 and 0.3.0`

## Stage 5 — Docs and wrap-up
- [x] Write package AGENTS.md (structure, build, test) and add the package to the root AGENTS.md project list
- [x] Note in docs: manual `standard.patch.yml` edit is superseded and should be removed by the user

**Criterion:** docs committed; root AGENTS.md lists the package.
**Commit:** `docs(compaction-fix): document package and migration note`