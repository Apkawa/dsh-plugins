# dsh-mcp-settings

Cordis plugin for MCP server management (host + client halves): the Host
serves the servers store over the `/mcp-settings` RPC channel, the Client shows
it as the "MCP Servers" settings section (add/edit/remove/toggle) and the "MCP"
right-sidebar tab (read-only list + global enabled toggles).

Repo-wide rules (style, commits, TDD, sandbox): [../../AGENTS.md](../../AGENTS.md).

## Build

One command: `pnpm build` = `tsc -p tsconfig.json` → host into `lib/`, then
`tsdown` → client bundle (`lib/client.js`; CSS Modules compile via lightningcss
into injected `<style>` tags). Host changes need a full `dsh web` restart;
client-only changes need a page reload. `pnpm typecheck` runs both tsconfigs;
`pnpm test` (unit), `pnpm test:e2e` (vitest e2e lane + playwright acceptance
lane) are separate runs. `lib/` is tracked in git — commit it together with any
`src/` change.

## Project structure

**Host half** (`src/*.ts`; pure logic + composition root, unit-tested):

* `index.ts` — composition root: feature-detects the configEditor row ops
  (0.3.x) against the patch-file path (both versions), builds the servers store
  over the chosen path, and mounts the `/mcp-settings` prefix route on the host
  `webServer` via a nested inject (host-RPC workaround — the host-channel bug
  persists on both matrix versions). Row ids are `mcp-<serverName>`; the row's
  module name is version-dependent — `@deepseek-ai/dsh-mcp-manager/server` on
  0.3.x row ops, `@deepseek-ai/dsh-mcp-client` on the 0.2.x patch write.
* `servers-store.ts` — the store over two interchangeable paths: 0.3.x configEditor
  row ops (`configuration`/`insert`/`editRow`/`remove`) plus a file-path overlay
  for the `disabled` flags (the host watcher reconciles the patch file with a
  lag, so the list overlays the file's flags onto the configuration rows); 0.2.x
  file-level atomic writes through a small targeted YAML dialect
  parser/serializer (no YAML library — frozen deps; round-trips the host's
  nested `insert:` row shape). Names are validated (`/^[A-Za-z0-9_-]{1,32}$/`)
  and kept unique.
* `rpc.ts` — the `/mcp-settings` prefix route: `list`/`add`/`update`/`remove`/`toggle`
  over the dsh carrier wire shape (client-request envelope → server-response with
  an `ok`/`error` result; codes `INVALID_SERVER_NAME` / `DUPLICATE_SERVER_NAME` /
  `NOT_FOUND` / `INTERNAL`).
* `atomic-write.ts` — atomic file replacement mirroring dsh's atomic write:
  random-suffix temp file (exclusive `wx` create) + rename, mode `0o600`, bounded
  retries on transient Windows rename interference (EACCES/EBUSY/EPERM);
  crash durability (fsync) out of scope.

**Client half** (`src/client/*`; React, no jsdom — pure logic lives in the
`.ts` files that are unit-tested):

* `index.ts` — registers the "MCP Servers" settings section (`settings.section`,
  order 16, after the model-settings section) and the "MCP" right-sidebar tab
  type + body (`ctx.sidebarRightTabs` / keyed `sidebar.right.pane.tab` seat,
  with a Start-page guide entry); both surfaces reuse one face over the shared
  snapshot store.
* `face.ts` — the RPC face over the connection carrier: one unary call per
  endpoint, a re-list after every mutation, the error phase on a failed list.
* `form.ts` — pure form logic: transport → visible-field mapping, args
  parse/serialize, the name rule, the carrier unwrap (typed `McpSettingsError`
  code + message).
* `McpSection.tsx` — the settings section: server cards (name, transport badge,
  enabled checkbox, edit/remove) + one add/edit form whose transport select
  switches the fields.
* `McpPane.tsx` — the tab body: read-only list + enabled toggles (the mutation
  forms stay in the settings section).

**Tests**: `tests/unit/{server|client}/<module>.test.ts` — host modules
(`rpc`, `atomic-write`, `servers-store`) under `server/`, client logic (`face`,
`form`) under `client/` (vitest node env, in-process doubles, no jsdom, no
network). `pnpm test` — 62 tests.

**E2E**: `tests/e2e/server/mcp-settings.test.ts` — live `dsh web` per matrix
version (`describe.each(E2E_DSH_VERSIONS)`: `0.2.1-rc.5` + `0.3.0-rc.4`): boot
smoke + the `/mcp-settings` RPC round-trip (list → add → toggle off/on → remove)
with the patch file read back through a bounded settle window (the 0.3.x
`disabled` flip is watcher-reconciled); 180 s timeouts (`vitest.e2e.config.ts`).
`tests/e2e/acceptance.spec.ts` + `playwright.config.ts` — the playwright
acceptance lane iterating the same matrix (a loop of describe blocks —
playwright has no `describe.each`): settings-section add + MCP-tab toggle with
the patch read back, a `zenity` shim for the workspace picker, artifacts under
`.tmp/playwright/dsh-mcp-settings`. `pnpm test:e2e` runs both lanes;
`pnpm e2e:live` boots a throwaway instance manually. Test files import the
helpers via the `@root/tests-helpers/…` alias.

## Key constraints

- No config-level `enabled` — the row's `disabled` flag maps it (the store lists
  `enabled: !disabled`); `editRow` replaces only the row config, so the toggle
  goes through the patch-file write instead.
- An empty or comment-only patch file fails boot — an emptied list is written
  as `[]`.
- The host RPC channel is broken on both matrix versions → the plugin mounts its
  own `/mcp-settings` prefix route on the host `webServer` (nested inject).

## Hard constraints

- frozen pnpm installs only — no `pnpm add`, no `--no-frozen-lockfile`
- isolated test `DSH_HOME` only — never the real `~/.dsh`
- temp state in `.tmp/` (e2e homes, provisioned versions, artifacts)
- `pnpm typecheck` from the package dir, never bare `tsc`