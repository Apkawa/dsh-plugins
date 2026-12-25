# 2026-12-25_mcp-settings: implementation plan (dsh-mcp-settings plugin)

Spec — [spec.md](./spec.md); research — [research.md](./research.md).

**Format:** each stage = TDD (red test → green implementation → refactor) + a commit at the end.
This file is a **living progress journal** — update statuses as work proceeds.

Legend: `[ ]` not started · `[~]` in progress · `[x]` done.

---

## Stage 0 — Research + spec + plan
- [x] Create task branch `2026-12-25_mcp-settings` and write `draft.md` (verbatim input + correction: `cordis.patch.yml`)
- [x] Write initial spec skeleton; confirm refinement gate with user
- [x] Research item 1: dsh-mcp-client schema, cordis.patch.yml mechanics, workspace scoping (subagent report → research.md)
- [x] Research item 2: repo plugin patterns (model-settings, sidebar tabs, widgets, scaffolding, row seams) (subagent report → research.md)
- [x] Write spec v1 (Created + Changes); review — no open questions remain
- [x] Write this plan; get user confirmation before execution

**Criterion:** all task files exist on the branch; user confirmed the plan.
**Commit:** `docs(spec): add dsh-mcp-settings task spec, research, and plan`

## Stage 1 — Package scaffolding
- [x] Create `packages/dsh-mcp-settings/` skeleton mirroring dsh-model-settings: `package.json` (name `@apkawa/dsh-mcp-settings`, `dsh.bundle.patch` + `dsh.client` inject list incl. ui-sidebar-right/ui-workspace, concrete peer ranges `>=0.2.0-rc.2 <0.4.0-0`), `cordis.patch.yml` (insert row `id: mcp-settings`), `tsconfig.json`, `tsconfig.client.json`, `tsdown.config.ts` (PLATFORM_MODULES + dsh-css-inline), `vitest.config.ts`, `vitest.e2e.config.ts`, `playwright.config.ts`
- [x] Register the workspace package (`pnpm install` with in-project store env; lockfile workspace diff only) and make `pnpm typecheck` pass

**Criterion:** `pnpm typecheck` clean in the package; package resolvable in the workspace.
**Commit:** `feat(mcp-settings): scaffold package skeleton and workspace registration`

## Stage 2 — Host half: servers store + RPC
- [x] Red: unit tests for the atomic-write helper — tmp + rename with Windows transient-error retries (EACCES/EBUSY/EPERM, bounded retries, backoff), mode 0o600, temp cleanup on failure
- [x] Red: unit tests for the servers store over a temp profile patch — version-dependent row name (`@deepseek-ai/dsh-mcp-manager/server` when mcpManager/configEditor row-ops available, else `@deepseek-ai/dsh-mcp-client`), add (stdio + streamable-http configs), remove, toggle `disabled` ↔ `enabled`, serverName validation (`/^[A-Za-z0-9_-]{1,32}$/`, uniqueness), whole-config replacement on edit
- [x] Green: implement the store — configEditor path on 0.3.x (`insert/editRow/remove/configuration().inserted`, feature-detected; written rows must become active), file-level atomic-write fallback on 0.2.1 (path via `configEditor.documentPath`); `enabled: false` → row `disabled: true`
- [x] Host RPC: prefix route `/mcp-settings` on webServer via nested `ctx.inject(['webServer'], …)` — endpoints list/add/update/remove/toggle, carrier format `{ok:true,value}|{ok:false,error:{code,message,details}}`
- [x] e2e server lane: matrix boot (`describe.each(E2E_DSH_VERSIONS)`) + RPC round-trip add/list/toggle/remove in an isolated DSH_HOME (0.2.1 → file-write path, 0.3.x → configEditor path; assert row in composition and `disabled` flip)

**Criterion:** unit tests green; e2e matrix lane passes on both versions (add → list shows server → toggle flips `disabled` in the patch file → remove).
**Commit:** `feat(mcp-settings): servers store, atomic write, /mcp-settings RPC with e2e matrix lane`

## Stage 3 — Client half: settings page + sidebar tab
- [x] Settings page `MCP Servers` (`settings.section` slot, order after model-settings): server list + add/edit form — transport select switches fields (stdio: command + args textarea one-per-line; streamable-http: url), enabled checkbox, remove; styled per repo canon (CSS Modules, `--dsw-alias-*` tokens, native controls)
- [x] Sidebar tab `MCP` (dsh-ghl pattern: `sidebarRightTabs.register` with guide entry + `slots.inject('sidebar.right.pane.tab')`): server list with toggles (global), same checkbox styling as settings
- [x] Client bundle build (tsdown + dsh-css-inline, `window.__ModuleLoader__` wrapper) + client unit tests (form field switching, toggle calls RPC carrier). Connectors compatibility needs no extra client work on 0.3.x — our manager-typed rows surface in the built-in Connectors tab automatically; optional feature-detection note in the pane (no duplicate UI enforcement)

**Criterion:** `pnpm typecheck` + client unit tests green; bundle builds (`lib/client.js` present).
**Commit:** `feat(mcp-settings): settings page, sidebar MCP tab, client face tests`

## Stage 4 — Acceptance e2e (playwright)
- [x] Acceptance spec on the matrix: boot isolated DSH_HOME, dismiss first-run dialog, open settings → MCP Servers → add a stdio server, verify it appears; open sidebar MCP tab → toggle off → verify row `disabled` in patch; matrix both versions

**Criterion:** playwright acceptance lane passes on 0.2.1-rc.5 and 0.3.0-rc.4.
**Commit:** `test(mcp-settings): acceptance e2e lane with stale-toggle overlay fix`

## Stage 5 — Docs
- [x] `packages/dsh-mcp-settings/AGENTS.md` (structure, build, tests) + entry in root `AGENTS.md` Projects list

**Criterion:** docs present, root list updated.
**Commit:** `docs(mcp-settings): package AGENTS.md and root Projects entry`

## Follow-up — portability fix (user remark, separate instance)
- [x] Drop the unused `@apkawa/utils` workspace dependency from `packages/dsh-mcp-settings/package.json` (declared but never imported; breaks installs in workspaces lacking `@apkawa/utils`); reinstall, typecheck/build/test green

**Criterion:** package installs in a workspace without `@apkawa/utils`; all lanes green.
**Commit:** `fix(mcp-settings): drop unused workspace dep for portability`