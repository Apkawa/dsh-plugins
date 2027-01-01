# 2027-01-01_workspace-deps-in-lib: implementation plan (workspace packages into lib)

Spec — [spec.md](./spec.md); research — [research.md](./research.md).

**Format:** each stage = TDD (red test → green implementation → refactor) + a commit at the end.
This file is a **living progress journal** — update statuses as work proceeds.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done.

---

## Stage 0 — Research + spec + plan
- [x] Create branch `2027-01-01_workspace-deps-in-lib`, write `draft.md` verbatim
- [x] Write initial `spec.md` skeleton from draft; confirm refinement gate (scope: all plugins)
- [x] Research attach-editor + image-editor (subagent, appended to `research.md`)
- [x] Audit all `packages/*` for `workspace:*` (subagent, appended to `research.md`)
- [x] Refine spec to v1; review gate (utils mechanism → deep research in plan; patch bump)

**Criterion:** `draft.md`, `research.md`, `spec.md` (v1) and this `plan.md` exist and are committed; no blocking open questions except the utils mechanism, which Stage 1 resolves.
**Commit:** `docs(dumbspec): spec + plan for workspace deps into lib`

## Stage 1 — Deep research: inlining @apkawa/utils into host lib/
- [x] Compare option A (tsdown host entry, bundle only `@apkawa/utils`, rest external; multi-entry vs single bundle for host `lib/*.js`) against option B (vendor `src/log.ts` into each consumer) — evidence: existing `tsdown.config.ts` shape, `tsconfig.json` host include/exclude, how host `lib/index.js` imports sibling modules
- [x] Decide the mechanism; record decision + rationale in `research.md` and update `spec.md` (approach + `## Changes` entry)
- [x] Confirm the same mechanism fits all three consumers (ghl, model-settings, web-search-ddgs — note web-search-ddgs has no tsdown/client at all)

**Criterion:** One mechanism chosen with recorded evidence; `spec.md` no longer has the mechanism as an open question.
**Commit:** `docs(dumbspec): utils inlining mechanism decided`

## Stage 2 — dsh-attach-editor: drop redundant @apkawa/image-editor dependency
- [x] Write a failing test asserting `packages/dsh-attach-editor/package.json` has no `workspace:*` in `dependencies` and that built `lib/client/index.js` contains no `@apkawa/image-editor` specifier
- [x] Move `@apkawa/image-editor: workspace:*` from `dependencies` to `devDependencies`; patch-bump version 0.1.0 → 0.1.1
- [x] Rebuild (`pnpm build` in package), run `pnpm typecheck` + package tests; verify `lib/` diff is only what the manifest change implies
- [x] Verify install in an isolated profile-like workspace (`packages: ["."]`, no `packages/*`) succeeds without `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`

**Criterion:** Test green; `pnpm typecheck` passes; isolated-profile install succeeds and the plugin imports.
**Commit:** `fix(dsh-attach-editor): move image-editor to devDependencies, bump to 0.1.1`

## Stage 3 — dsh-model-settings: inline @apkawa/utils
- [x] Write a failing test asserting no `from '@apkawa/utils'` in built `lib/*.js` and no `workspace:*` in `dependencies`
- [x] Apply the Stage-1 mechanism (move/keep dependency accordingly); patch-bump version 0.1.1 → 0.1.2
- [x] Rebuild, `pnpm typecheck` + tests green; isolated-profile install verification

**Criterion:** Test green; `pnpm typecheck` passes; isolated-profile install succeeds.
**Commit:** `fix(dsh-model-settings): inline @apkawa/utils into lib, bump to 0.1.2`

## Stage 4 — dsh-ghl: inline @apkawa/utils
- [x] Write a failing test asserting no `from '@apkawa/utils'` in built `lib/*.js` and no `workspace:*` in `dependencies`
- [x] Apply the Stage-1 mechanism; patch-bump version 0.1.0 → 0.1.1
- [x] Rebuild, `pnpm typecheck` + tests green; isolated-profile install verification

**Criterion:** Test green; `pnpm typecheck` passes; isolated-profile install succeeds. (Note: 3 client suites fail to load with `Cannot find package 'clsx'` — verified pre-existing on HEAD via worktree, unrelated to vendoring; all 97 collected tests pass.)
**Commit:** `fix(dsh-ghl): inline @apkawa/utils into lib, bump to 0.1.1`

## Stage 5 — dsh-web-search-ddgs: inline @apkawa/utils
- [x] Write a failing test asserting no `from '@apkawa/utils'` in built `lib/*.js` and no `workspace:*` in `dependencies`
- [x] Apply the Stage-1 mechanism (adapted: no tsdown/client half — e.g. vendoring or a host-only tsdown entry); patch-bump version 0.1.0 → 0.1.1
- [x] Rebuild, `pnpm typecheck` + tests green; isolated-profile install verification

**Criterion:** Test green; `pnpm typecheck` passes; isolated-profile install succeeds.
**Commit:** `fix(dsh-web-search-ddgs): inline @apkawa/utils into lib, bump to 0.1.1`

## Stage 6 — Repo-wide verification
- [x] `pnpm -r build` + `pnpm -r typecheck` (or per-package equivalents) green; `git status` shows only intended `lib/` + manifest changes
- [x] `rg '"workspace:' packages/*/package.json` shows no `workspace:*` left in any `dependencies`
- [x] Independent acceptance subagent verifies: all 4 plugins install in an isolated profile workspace, `lib/` has no bare `@apkawa/*` specifiers, and `lib/` is committed

**Criterion:** All builds/typechecks green; no `workspace:*` in `dependencies` anywhere; acceptance report confirms the original `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND` is gone for all four plugins.
**Commit:** `chore: rebuild lib/ after workspace-deps inlining`
