# 2026-12-23_dsh-0.3.0-rc4-plugins: implementation plan (dsh 0.3.0-rc.4 support)

Spec — [spec.md](./spec.md); research — [research.md](./research.md).

**Format:** each stage = TDD (red test → green implementation → refactor) + a commit at the end.
This file is a **living progress journal** — update statuses as work proceeds.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done.

Decisions on record (spec Changes 2026-12-23): matrix `['0.2.1-rc.5', '0.3.0-rc.4']` (drop `0.2.0-rc.2`); target `0.3.0-rc.4`; widen peers + `dsh-home-paths` dep + catalog with one range; user upgraded node to v24.24.0 (needs `nvm alias default 24` + pnpm install under the new node before e2e stages).

---

## Stage 0 — Research + spec + plan
- [x] Capture request in `draft.md`; task branch `2026-12-23_dsh-0.3.0-rc4-plugins` created from `master`
- [x] Initial spec skeleton; refinement gate passed
- [x] Research: dsh 0.3.0-rc.4 changes, plugin manifests, e2e matrix infra → `research.md` (+ full evidence `.tmp/dsh-0.3.0-research.md`)
- [x] Spec v1; user decisions recorded (matrix policy, target, range widening, node)
- [x] Write `plan.md` and commit the task files

**Criterion:** task dir holds draft/research/spec/plan, all committed on the task branch.
**Commit:** `docs(dumbspec): add task 2026-12-23_dsh-0.3.0-rc4-plugins`

## Stage 1 — Widen dsh dependency ranges
- [x] Red: confirm with the repo's semver that `^0.2.0-rc.2` does not satisfy `0.3.0-rc.4` and the new range `>=0.2.0-rc.2 <0.4.0-0` satisfies both `0.2.1-rc.5` and `0.3.0-rc.4` under gate semantics (`semver.satisfies(runtime, range, { includePrerelease: true })`) — confirmed 2026-12-23 via `.tmp/semver-range-check.mjs` (repo semver 7.8.5, all 6 expectations matched; gate verified at `plugin-compatibility.ts:52`)
- [x] Widen every dsh range location to `>=0.2.0-rc.2 <0.4.0-0` (one logical change): the 4 `@deepseek-ai/dsh-*` peerDependencies in `packages/dsh-model-settings/package.json` + `packages/dsh-ghl/package.json`; the `@deepseek-ai/dsh-home-paths` dependency in `packages/dsh-global-queue/package.json` + `packages/dsh-attach-editor/package.json`; the four `@deepseek-ai/dsh-*` catalog entries in `pnpm-workspace.yaml` — done 2026-12-23: 15 declarations across 6 files; also widened the unplanned-but-consistent `@deepseek-ai/dsh-web` devDependency in `packages/dsh-web-search-ddgs/package.json` (devDeps are not gate-checked; kept for 0.3-line type consistency)
- [x] `pnpm install` (lockfile refresh), then `pnpm build` + `pnpm typecheck` in every affected package dir — done 2026-12-23: lockfile specifier-only refresh (7 lines; resolutions stay at `0.2.0-rc.2` — pnpm does not re-resolve upward while the locked version satisfies the widened range, so the earlier "resolves to 0.3.0-rc.5" expectation was wrong and is dropped); `pnpm install --frozen-lockfile` green (CI-safe); build + typecheck green in image-editor + all 5 affected packages. Note: pnpm 11.22.0 has an active ~24h `minimumReleaseAge` supply-chain gate (policy 1440 min, pnpm-level default, not repo config) — `0.3.0-rc.4` (6.3d) passes clean, so stage-2 provisioning is unaffected; `0.3.0-rc.5` (~10h) would be held back.

**Criterion:** typecheck + build green in all packages; lockfile updated; semver check proves both matrix versions satisfy every widened range.
**Commit:** `feat(deps): widen dsh ranges to cover 0.3.0`

## Stage 2 — Version matrix + boot smoke on 0.3.0-rc.4
- [x] Set `E2E_DSH_VERSIONS` in `tests-helpers/e2e/dsh.ts` to `['0.2.1-rc.5', '0.3.0-rc.4'] as const` (drop `0.2.0-rc.2`) — done 2026-12-23: single-line swap; all 13 consumer files iterate the tuple (`describe.each` / for-of), none hardcodes the old set; `0.2.0-rc.2` remnant inventory (57 non-lockfile + 128 lockfile occurrences) saved to `.tmp/stage2-0.2.0-rc.2-inventory.txt` for Stage 5; baseline defaults (`launchDsh` / `resolveDshBinary` / `e2e-live.ts --version`) intentionally untouched (Stage 5)
- [x] Provision `0.3.0-rc.4` via `ensureDshVersion` (`.tmp/dsh-versions/0.3.0-rc.4`) — done 2026-12-23: provisioned in 37.4s via scratch script `.tmp/provision-dsh-version.mts` (node 24 type-stripping imports the helper directly); `dsh --version` → `0.3.0-rc.4`, baseline `0.2.1-rc.5` intact; clean install, no `minimumReleaseAgeExclude` appended (rc.4 passes the ~24h gate)
- [x] Run the boot smoke suites (5 packages × matrix, `pnpm test:e2e` boot lane) — first live contact with 0.3.0-rc.4 — done 2026-12-23: 10/10 lanes green (5 packages × `0.2.1-rc.5` / `0.3.0-rc.4`); the gate accepted all 5 plugins on rc.4 (widened ranges validated live, no unmet-peer warnings); ready-URL format + token exchange unchanged; no CUA notice, no new console noise (manual observation pass under `.tmp/boot-smoke/`); teardown clean on both versions. Observation (pre-existing, out of scope): only dsh-attach-editor's boot spec asserts the startup audit via `readOutput()`; the other 4 assert plugin linkage + HTTP 200
- [x] Fix whatever surfaces on 0.3.0-rc.4 (gate acceptance, CUA first-use notice noise, boot/console drift) — N/A 2026-12-23: nothing surfaced (no gate rejections, no CUA first-use notice, no boot/console drift); no fixes needed

**Criterion:** all boot suites pass on both matrix versions.
**Commit:** `feat(e2e): add dsh 0.3.0-rc.4 to the version matrix`

## Stage 3 — RPC + server lanes on the full matrix
- [x] Run the RPC suites (dsh-ghl, dsh-global-queue), the dsh-model-settings server lane, and the global-queue preset suite across the matrix — done 2026-12-23: 32/32 tests green across the 4 matrix lanes (model-settings 4×2, ghl rpc 4×2, global-queue rpc 6×2 + preset 2×2), zero drift on 0.3.0-rc.4; drift-critical assertions identical (unknown endpoint → plugin-local `internal` fallback; prefix routes `/model-settings`, `/global-queue`, `/ghl`). Extra scope beyond the plan's list: web-search-ddgs `backends.test.ts` + `live-search.test.ts` (dsh-independent live-network specs) fail on the disabled PyPI mirror `https://pypi-mirror.gitverse.ru` (curl probe: connect timeout; user confirmed the mirror is disabled) — environmental, not dsh-version-related; logs under `.tmp/stage3-logs/`. Follow-up candidate (out of scope): these specs could self-skip when the configured index is unreachable
- [x] Fix drift found (host admission 503 statuses, rpc-host prefix-route workaround behavior, `internal` fallback assumptions) — N/A 2026-12-23: no drift found; no fixes needed

**Criterion:** all server/RPC/preset lanes pass on both matrix versions.
**Commit:** `fix(e2e): stabilize server lanes on dsh 0.3.0-rc.4`

## Stage 4 — Playwright acceptance lanes
- [x] Run acceptance lanes for model-settings, dsh-ghl, dsh-global-queue, dsh-attach-editor across the matrix — done 2026-12-23: model-settings (2/2), global-queue (44/44), ghl (2/2) green on both versions, zero flakes; attach-editor 3/3 on 0.2.1-rc.5 but 2/3 flaky on 0.3.0-rc.4 first attempt (retry passed) — late-appearing "Get started" onboarding dialog on the session-less empty-state surface masks the `New session` click (spec :344, openRightbar newSession branch lacks the dismiss-retry absorption the chooser branch has); NOT rail-markup drift, NOT CUA notice (absent on rc.4); artifacts under `.tmp/playwright/attach-editor/`
- [x] Assess and fix the attachment-rail drift for dsh-attach-editor (+303/−100 in dsh `ui-attachment`) — assessed 2026-12-23: no rail-drift impact — the rail thumbnail/Edit-button assertions pass on 0.3.0-rc.4; the only rc.4 issue is dialog timing (checkbox below); no plugin/product code change indicated
- [x] Handle 0.3.0 UI surfaces in the lanes (CUA first-use in-composer notice; onboarding shape re-verification) — done 2026-12-23: CUA first-use notice absent on rc.4 (no lane hit it); onboarding shape unchanged from rc.5 ("Get started" / `Close`) but rc.4 re-triggers it late on the session-less empty-state surface — fixed spec-side in `packages/dsh-attach-editor/tests/e2e/ui/acceptance.spec.ts` (+13/−1): `openRightbar` newSession branch now mirrors the chooser-branch dismiss-retry absorption; verified `--retries=0` ×2 consecutive runs, 6/6 first-attempt green on both versions; typecheck PASS

**Criterion:** all acceptance lanes pass on both matrix versions.
**Commit:** `fix(e2e): stabilize acceptance lanes on dsh 0.3.0-rc.4`

## Stage 5 — Baseline migration + 0.2.0-rc.2 remnant cleanup
- [x] Move the baseline defaults (`launchDsh` / `resolveDshBinary` in `tests-helpers/e2e/dsh.ts`, `--version` default in `scripts/e2e-live.ts`) to `0.3.0-rc.4` — done 2026-12-23: 4 lines across 2 files (dsh.ts L47 docblock + L55 + L82, e2e-live.ts L88); parse probe on dsh.ts OK; matrix tuple, floors, lockfile, docs untouched. Docs candidates for stage 6 (now factually stale): AGENTS.md:28, CONTRIBUTING.md:26/28/37/45, packages/dsh-model-settings/AGENTS.md:82, packages/dsh-ghl/AGENTS.md:65
- [x] Remove dead `0.2.0-rc.2`-only branches (e.g. the rc.2 onboarding shape in the dsh-ghl acceptance spec, stale comments in `tests-helpers/e2e/live.ts`) — done 2026-12-23: 9 files (3× `tsconfig.client.json` paths repointed 0.2.0-rc.2 → 0.3.0-rc.4 primitives tree, typecheck PASS ×3, no client API drift; `live.ts` + spec comments refreshed; rc.2 "Add an API key to get started" dismissals removed from all 4 acceptance specs + dead `apiKey` locator/race entry in attach-editor; ghl `vitest.config.ts` comment). Preview Notice/"Continue" investigated against read-only dsh 0.3.0-rc.4 source (`ui-settings-models` WelcomeNotice, `welcomeAcknowledged`-gated) → CURRENT, dismissals kept. Final scan: zero rc.2-dialog hits; surviving `0.2.0-rc.2` refs are documented non-targets (range floors, tsdown history comments, rpc-bug origin comments, docs → stage 6)
- [x] Re-run the touched lanes to confirm no regression — done 2026-12-24: all 4 touched acceptance lanes pass first-attempt (`--retries=0`) on both matrix versions: model-settings 2/2, ghl 2/2, global-queue 44/44, attach-editor 6/6 (54/54, zero failures, zero retries consumed); artifacts contained under `.tmp/playwright/`, logs under `.tmp/stage5-lane-reruns/`

**Criterion:** defaults point at `0.3.0-rc.4`; no `0.2.0-rc.2`-specific code remains; touched lanes green.
**Commit:** `refactor(e2e): migrate baseline to 0.3.0-rc.4 and drop 0.2.0-rc.2 remnants`

## Stage 6 — Docs
- [x] Update the root `AGENTS.md` E2E section (matrix = `0.2.1-rc.5` + `0.3.0-rc.4`, new baseline, 0.3.0 notes: rpc-host bug still unfixed, CUA default-on, node engines) — done 2026-12-24: E2E section rewritten (matrix tuple, baseline `0.3.0-rc.4`, rc.4 late-retrigger note, rpc-host re-verified unfixed, CUA default-on from rc.3 per research.md:15 + `cua/src/index.ts:637`, engines `^24.22.3 || >=26.13.1`); manifests paragraph range `^0.2.0-rc.2` → `>=0.2.0-rc.2 <0.4.0-0`; pnpm `minimumReleaseAge` bullet added. Every claim source-backed (research.md / spec.md / dsh checkout / session findings); uncommitted
- [x] Refresh source comments referencing 0.2.0-rc.2-era workarounds where stale — done 2026-12-24: tracked-file sweep, 8 hunks / 4 files (CONTRIBUTING.md:26/28/37/43/45 — matrix tuple, CLI default, token-URL versions, range `>=0.2.0-rc.2 <0.4.0-0`, baseline swap; `packages/dsh-attach-editor/AGENTS.md:82` + `packages/dsh-ghl/AGENTS.md:65` tuple swap; ddgs README:102 boot-test versions). Map correction: model-settings AGENTS.md already clean. Kept+classified: 6 rpc-origin comments (no rc.2-only implication; persistence documented in root AGENTS.md), openSettings rationale, rc.5-qualified dialog comments (under-inclusive, not stale), ddgs README:47-48 historical type-identity claim (seam diverged on 0.3.0 — optional `title?`/`description?` added; plugin still satisfies current seam, boot lane green), 10 bare 0.2.0/0.1.2 seam refs. Non-targets untouched (floors, lockfile, tsdown history, `.dumbspec`). Root AGENTS.md + docs/ai confirmed clean. Zero behavior changes

**Criterion:** AGENTS.md matches the real matrix/baseline; no stale version references.
**Commit:** `docs(e2e): update matrix documentation for 0.3.0-rc.4`