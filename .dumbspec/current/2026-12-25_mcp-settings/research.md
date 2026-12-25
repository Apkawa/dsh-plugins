# Research — 2026-12-25_mcp-settings

## Item 1 — dsh-mcp-client schema, cordis.patch.yml mechanics, workspace scoping

Report from research subagent (source checkout = 0.3.0-rc.4, installed = 0.2.1-rc.5; findings split by version).

### Q1: @deepseek-ai/dsh-mcp-client config schema

- Source: `packages/mcp/mcp-client/src/config.ts` + `src/index.ts` (0.3.0-rc.4). `Config = z.union([StdioSchema, StreamableHttpSchema])`.
- transport: literal `'stdio' | 'streamable-http'` only.
- serverName: required, pattern `/^[A-Za-z0-9_-]{1,32}$/`.
- stdio: `command` (required), `args` (default []), `env` (dict), `cwd` (default '').
- streamable-http: `url` (required), `headers` (dict), `oauth` (0.3.x only; cannot coexist with Authorization header).
- Shared: toolCallTimeoutMs (60000), startupTimeoutMs, closeTimeoutMs, expandTemplates, failOnStartupError, maxInstructionBytes, reconnect {...}, toolLoading 'eager'|'on-demand', catalogDescriptionMaxLength.
- **NO `enabled` flag on mcp-client config.** On/off = row presence / row-level `disabled` / (0.3.x only) dsh-mcp-manager entry `enabled`.
- Installed 0.2.1-rc.5 (`dsh-mcp-client/lib/types/index.d.ts`): same core fields, without oauth/startupTimeoutMs/closeTimeoutMs/expandTemplates/toolLoading/catalogDescriptionMaxLength; serverName unique across all live instances (0.3.x: per registration scope).
- `packages/mcp/mcp-manager` exists ONLY in 0.3.0-rc.4 source, absent from installed checkout — cannot be a dependency across the E2E matrix (0.2.1-rc.5 + 0.3.0-rc.4).

### Q2: cordis.patch.yml mechanics

- Layers: profile `$DSH_HOME/profiles/<name>/cordis.patch.yml`, then `$DSH_HOME/cordis.patch.yml` (home outranks profile). DSH_HOME precedence: configured path → env → `~/.dsh`.
- Dialect: `- id: <existing>` replaces COMPLETE config (no deep-merge); `- insert:` adds rows; `!!js` interpolated at boot; patch naming a missing entry → warning; empty/comment-only file FAILS boot; `[]` disables a layer. Row fields: id, name, config, disabled (bool/null/!!js), inject, intercept, isolate.
- Application: `dsh-hmr` watches profile manifest + patch files + overlays → live recomposition when HMR enabled (base bundle enables HMR with root: [] when launcher supplies profileContext); otherwise restart needed; Config Editor save applies current contents immediately.
- Model settings VERIFIED in patch: Models page writes providers/models (contextWindow, input, reasoningEfforts) into profile patch; dsh-model-settings writes through the `ctx.settings` seam (`src/settings-io.ts` SettingsStore.read/setRouteModels) — settings → patch persistence, not direct file writes. Its own cordis.patch.yml only inserts its row.
- Live confirmation: `~/.dsh/profiles/web/cordis.patch.yml` holds llm-pi-ai providers/models; `~/.dsh/cordis.patch.yml` = `[]` with commented mcp example. Skill template `dsh-agent-preset/skills/cordis-plugin-development/templates/mcp/cordis.patch.yml` inserts dsh-mcp-client (streamable-http + failOnStartupError: true).
- stdio child env scrubbed (names matching /KEY|PASSWORD|SECRET|TOKEN/i and DSH_* dropped); configured env merges on top.

### Q3: per-workspace/per-session enable-disable

- **No workspace-scoped plugin enable/disable exists.** Plugins are host/profile-level. dsh-workspace = registry of project dirs + sessions only.
- Nearest scoping: row-level `disabled` (composition); agent scopes for serverName uniqueness; toolLoading 'on-demand'; mcp-manager registrations (0.3.x only).
- Client side: no workspace-scoped plugin state found.
- → Draft's fallback applies: the sidebar toggle will be a GLOBAL switch (row `disabled` / patch edit), per-workspace is not supported by dsh today.

### Q4: web docs (deepseekdsh.com/deepseek-harness-mcp)

Consistent with files: one row per server in profile patch; restart recommended after edits; toolLoading on-demand; OAuth via dsh-mcp-account (0.2.3-alpha.1+); ${credential:REF} needs inject: [credentials] + expandTemplates.

### Constraints fixed by existing code

1. One mcp-client instance = one MCP server; multiple servers = multiple rows.
2. serverName `[A-Za-z0-9_-]{1,32}`; unique within registration scope (0.3.x) / across live instances (0.2.1-rc.5).
3. Tool names pinned to `mcp__<serverName>__<rawName>`; renaming breaks history/permissions.
4. No `enabled` on mcp-client config; on/off = row presence / row `disabled` / manager `enabled` (0.3.x only).
5. Patch config replacement is whole-config, not deep-merge.
6. Live patch reload requires HMR; otherwise restart; Config Editor save applies immediately.
7. Empty/comment-only patch file fails boot; use `[]` to disable a layer.
8. Version split: installed 0.2.1-rc.5 lacks mcp-manager/oauth/toolLoading/expandTemplates/startupTimeoutMs/closeTimeoutMs; source 0.3.0-rc.4 has them. New plugin must work on both matrix versions.
9. Model provider config lives in profile patch under llm-pi-ai via Settings/ConfigEditor; dsh-model-settings goes through ctx.settings.
10. stdio child env scrubbed; configured env merges on top.
11. OAuth cannot coexist with Authorization header; server rows refuse `enabled`.

## Item 2 — repo plugin patterns (model-settings, sidebar tabs, widgets, scaffolding)

Report from research subagent (read-only).

### Q1. dsh-model-settings structure

- Host (`src/index.ts`): `ctx.inject(['settings'], ...)` adapts dsh settings to a `SettingsStore` seam; watches `settings/document-updated`; mounts own RPC prefix route on webServer via nested `ctx.inject(['webServer'], ...)` (workaround for broken host rpc on both matrix versions).
- Settings seam: `describe()`, `mutate(ns, ops: SettingsPathOp[], expectedRevision?)`; persistence via `settings.mutate('llm-pi-ai', [{op:'set', path:[...] }])` → dsh SettingsForms → `configEditor.edit(entry, change)` → atomic profile patch write under file lock + hmr exclusivity; stale revision → `SettingsConflictError`, retried once. Path ops only touch volatile fields.
- Client (`src/client/index.ts`): `inject = ['slots','connection','remote']`; settings page via `ctx.slots.inject('settings.section', () => slots.register({name:'settings.section', id:'model-settings', order:15, label, inject}, ReasoningSection))`; slot contract in `dsh/packages/client/ui-settings/src/client/contract/slots.ts` (kind list, scope root, owner gets `close`); refresh via `remote.$on('settings/document-updated', ns)`; RPC via `connection.rpc.call('/model-settings', endpoint, payload)` carrier `{ok:true,value}|{ok:false,error:{code,message,details}}`; `createSnapshotStore` from `@deepseek-ai/dsh-client-store`.
- package.json `dsh` field: `bundle.patch: ./cordis.patch.yml`, `client.inject: [dsh-client-connection, dsh-client-modules, dsh-client-ui-slots]`, platform web; export `./client` → `lib/client.js` CJS bundle `window.__ModuleLoader__.load(...)`, tsdown + `dsh-css-inline`.
- Forms: plain React + CSS modules, native inputs/checkbox/buttons/details; NO dsh form components; checkbox `accent-color: var(--dsw-alias-brand-primary)`; tokens `--dsw-alias-*`; capsules h36 r18 / h28 r14, field h32, card `border-l2` r12, section max-width 720px.

### Q2. dsh-ghl sidebar tab (+ global-queue, attach-editor)

- `inject = ['connection','slots','sidebarRight','sidebarRightTabs','workspaces']`; package `dsh.client.inject` adds `@deepseek-ai/dsh-client-ui-sidebar-right` + `@deepseek-ai/dsh-client-ui-workspace`.
- Two registrations in `ctx.effect(...)`: (1) `sidebarRightTabs.register({id:'@apkawa/dsh-ghl', kind:'ghl', title, guide:[{id,order,title}]})` — guide entry required for Start-page capsule; (2) `slots.inject('sidebar.right.pane.tab', () => slots.register({name:'sidebar.right.pane.tab', key:'@apkawa/dsh-ghl', inject}, IssuePane))`.
- global-queue: same pattern + `conversation.input.right` registration + auto-open via `sidebarRight.mounted.subscribe` → `openTab(kind)`. attach-editor: identical tab pattern.
- Faces are structural mirrors (local interfaces); ghl imports `StateDot`, global-queue imports icons from `@deepseek-ai/dsh-client-ui-primitives` (platform external).

### Q3. Seam for composition rows

- `ctx.settings` (SettingsForms): describe/update/replace/mutate — EXISTING entries only, volatile fields only, revision-fenced. Works on both matrix versions.
- `ctx.configEditor` (ConfigEditor): `edit`, `entries`, `configuration`, `documentPath` on BOTH versions; `insert({id,name,config})`, `remove(entry)`, `editRow` ONLY on 0.3.0-rc.4 — 0.2.1-rc.5 has NO insert/remove.
- Config Editor UI persistence: remote `settings` namespace (describe/update/replace/mutate + openSettingsDocument).
- dsh-model-settings persists via `ctx.settings.mutate`, never file writes. E2E helpers bypass the seam: `tests-helpers/e2e/dsh-fixture.ts writeSettings()` string-edits `<root>/.dsh/profiles/web/cordis.patch.yml` directly; host config watcher reconciles live (verified on both matrix versions).
- Version split confirmed: 0.2.1-rc.5 ships dsh-mcp-client + dsh-mcp-resources only (no mcp-manager); 0.3.0-rc.4 ships mcp-manager (web-app bundle row, volatile `servers` dict with per-entry `enabled` default true, editable via `ctx.settings.mutate('mcp-manager', ...)`) + per-server row plugin refusing `enabled`.
- → For a version-independent plugin, inserting/removing mcp-client rows cannot use configEditor on 0.2.1-rc.5; the proven version-independent path is direct atomic edit of the profile patch (e2e-helper pattern) with watcher reconciliation.

### Q4. Widget/style canon

- Repo plugins use NO shared form components: CSS modules + native controls; `InjectFace` from ui-slots; `createSnapshotStore` from dsh-client-store.
- Bundle externals (PLATFORM_MODULES, identical across clients): react, react/jsx-runtime, react-dom, react-dom/client, @deepseek-ai/cordis, dsh-client-store, dsh-client-ui-slots, dsh-client-ui-primitives. Value-imports of other `@deepseek-ai/*` forbidden (docs/ai/ui-guideline.md §2).
- Styling canon (docs/ai/ui-guideline.md): CSS Modules + local `cx()`, colors only `--dsw-alias-*`, focus ring, reduced-motion; numbers from ui-settings-models.
- Available in ui-primitives (unused by repo plugins): Switch (role=switch), Checkbox, Input, Button, SegmentedControl, ConfigField, Tag, Pill, DisclosureRow, settings-form/SettingsForm. Authoritative doc: `dsh/docs/web-styling.md`.

### Q5. Scaffolding

- Per plugin: package.json, cordis.patch.yml, tsconfig.json (host), tsconfig.client.json, tsdown.config.ts, vitest.config.ts, vitest.e2e.config.ts, playwright.config.ts, src/ (host + src/client), tests/unit/{server,client}, tests/e2e/server/*.test.ts (matrix), tests/e2e/acceptance.spec.ts, lib/ TRACKED in git.
- peerDependencies concrete ranges: cordis ^4.0.1, dsh-client-* / dsh-settings `>=0.2.0-rc.2 <0.4.0-0`, schemastery ^3.18.1, react ^18.2.0; `catalog:` invalid for peers (compat gate).
- tsconfig host: es2024/esnext/bundler, strict, noUncheckedIndexedAccess, exactOptionalPropertyTypes, declaration+sourceMap, outDir lib, exclude src/client+tests, paths @root/tests-helpers/*. tsconfig.client.json: extends, noEmit, jsx react-jsx, DOM lib, types [], paths map dsh-client-store → dsh/packages/client/store (typecheck only).
- Bundle patch: single insert row (`id: model-settings, name: '@apkawa/dsh-model-settings'`).
- Tests: vitest node, no jsdom, fake doubles; e2e matrix `describe.each(E2E_DSH_VERSIONS)`; playwright workers 1, outputDir `.tmp/playwright/<package>`; `launchDsh({packageName, version?})` temp DSH_HOME.

### Constraints (item 2)

- Host rpc broken on both versions → own prefix route on webServer.
- configEditor.insert/remove only 0.3.x; settings.mutate both versions (volatile only).
- mcp-manager only 0.3.x → do not depend on it.
- Client bundle may value-import only PLATFORM_MODULES; CSS Modules via dsh-css-inline; no new runtime deps.
- Peers concrete ranges; frozen pnpm installs; lib/ committed with src changes.
- RPC carrier format `{ok,value}|{ok:false,error:{code,message,details}}`.
- Host changes need `dsh web` restart; client changes page reload.

## Item 3 — connectors UI compatibility, "insert not seen", Windows EPERM

Report from research subagent (read-only).

### Q1. @deepseek-ai/dsh-client-ui-connectors (0.3.0-rc.4 only)

- Lives at `packages/experimental/client-ui-connectors/` (NOT packages/client); `kind: package-bundle`, listed in `packages/util/official-bundles/src/bundles.ts OPTIONAL_BUNDLES` — optional, disabled by default, listed under "Experimental plugins". ABSENT from installed 0.2.1-rc.5 (grep over 306 packages: no match).
- UI: Connectors tab beside Installed on the Plugins page — official connectors list/install/enable + custom MCP servers section (list, add, edit, test, remove, import from Codex/Claude Code, OAuth display). Server pages replace the Plugins view via owner `openPage`/`closePage`.
- Slots: registers `plugins.tab` (id `connectors`); declares child slots `connectors.actions` (list) + `connectors.custom` (single), fills them itself. Locale ns `connectors`. Client inject: dsh-api-remotes, dsh-client-locale, dsh-client-ui-connector-account, dsh-client-ui-plugin-manager.
- Data plane: host `Connectors extends TypertRemoteService` → RPC ns `remote.connectors`: watchServers (stream), saveServer, removeServer, setServerEnabled, scanImports, importServers. Reads `ctx.configEditor.configuration()` filtered by `row.entry.options.name === SERVER_ROW` where `SERVER_ROW = '@deepseek-ai/dsh-mcp-manager/server'` (src/index.ts:41). Writes: insert `{id: 'mcp-server-<name>', name: SERVER_ROW, config}` (line 477), editRow, remove (only inserted rows), setPluginEnabled (writes `disabled` to profile patch), secrets via credentials, OAuth via ctx.mcpAccounts. `{available:false}` when configEditor/pluginManager/credentials/mcpManager absent.
- Client gates custom section on `ctx.inject(['remote.connectors','remote.mcpManager'])`; status via remote.mcpManager (watch/restart/probe). Row states from Loader entry: `entry.disabled` → off; fiber ACTIVE → on; else failed+reason. Editable rows need serverName string, transport stdio|streamable-http, no `!!js`.
- **Key caveat: the custom section lists ONLY `@deepseek-ai/dsh-mcp-manager/server` rows; `@deepseek-ai/dsh-mcp-client` rows are NOT listed** (this explains the user's "insert not seen" on 0.3.x — plain client rows still function as tools but are invisible to the Connectors UI and unmanaged by mcp-manager).
- Integration seams for a third-party plugin: same `plugins.tab` slot; same `connectors.actions`/`connectors.custom` child slots (render only while bundle enabled); same Remote namespaces; feature detection via host `ctx.get('configEditor'|'pluginManager'|'credentials'|'mcpManager')` and client `{available:false}` / `ctx.inject(['remote.connectors','remote.mcpManager'])`.

### Q2. Why an inserted mcp-client row "didn't take effect"

1. Version/module split: 0.2.1 rows = `@deepseek-ai/dsh-mcp-client` (only option); 0.3.x web-app bundle mounts `mcp-manager` row (bundle/web-app/cordis.patch.yml:171-172), dep graph includes mcp-client; managed rows use `@deepseek-ai/dsh-mcp-manager/server` (id `mcp-server-<name>`), which the Connectors tab lists. Plain client rows on 0.3.x remain functional but invisible to that UI.
2. Module resolvability: CLI ships `@deepseek-ai/dsh-mcp-client` as a dependency for patch layers (resolves in standard install); a profile lacking it → import failure → optional entry: warn + continue (row inactive).
3. inject: mcp-client `inject = ['tools']` (bundle-provided); `inject: [credentials]` only for templates/OAuth. Editor constraint: insert()/editRow() cannot store config for a row waiting on a service (written row must become active).
4. Restart vs HMR: web/sdk-preset enable live reload (dsh-hmr); headless/sdk/acp disable it → hand-written insert needs restart there; bundle membership changes always need restart.
5. Precedence: home patch outranks profile patch; full-config replacement (no deep merge); editor saves apply immediately even without HMR; `remove()` refuses non-inserted rows ("switch it off instead").
6. Missing-entry patch → stderr warning; empty/comments-only file fails boot.
7. configEditor.insert/editRow/remove/configuration().inserted exist ONLY on 0.3.x; 0.2.1 has edit/entries/configuration/documentPath.

### Q3. Windows EPERM on atomic rename

- Write code: `packages/util/atomic-write/src/index.ts` — `writeFileAtomic(filename, content, {mode, dirMode?})`: mkdir parents, write `${filename}.<hex>.tmp` with flag `wx`, `renameAtomicTemp(temp, filename)`; on failure rm(temp, force) + rethrow. Config-editor: locks profile package.json + home patch path (`withFileLock`), `writeFileAtomic(path, text, {mode: 0o600})` (src/index.ts:346), restores prior content on failed reconciliation.
- Windows handling EXISTS: `WINDOWS_TRANSIENT_RENAME_ERRORS = {EACCES, EBUSY, EPERM}`, win32-only, retry up to 8 with exponential backoff 20ms→200ms, then rethrow (temp removed). Commit `3e56eaaa0f fix(atomic-write): retry transient Windows replacement` is contained in installed 0.2.1-rc.5 (verified in installed lib lines 18-29). So a surfaced EPERM = retry window exhausted (persistent interference: AV/Defender, OneDrive-style sync, another process holding the file) OR runtime predates the fix. `withFileLock` has win32 EPERM handling for lock acquisition + takeover for exited holders. No direct-write fallback anywhere; rename+retry is the only strategy (TODO(settings-atomic-durability): fsync + Windows owner-only perms out of scope). Other consumers: credentials-local, fs-local, liveshare, llm upload-index. app-boot sanitizeProfile renames patch to `.bak-<timestamp>` sibling on recovery.

### Constraints (item 3)

1. Row module name differs by version: 0.2.1 = `@deepseek-ai/dsh-mcp-client`; 0.3.x managed rows = `@deepseek-ai/dsh-mcp-manager/server` (Connectors-visible); plain client rows work on 0.3.x but invisible to Connectors UI.
2. On/off = row presence + entry-level `disabled`; manager rows reject config `enabled`.
3. configEditor row ops only 0.3.x; 0.2.1 → file-level writes + reload semantics.
4. Editor writes require the written row to become active (no waiting-on-service rows).
5. Home patch outranks profile; full-config replacement; editor saves immediate; hand edits need HMR (web) or restart.
6. Windows: reuse rename+retry strategy (EACCES/EBUSY/EPERM, bounded retries, backoff); mode 0o600 for patch files; bare single rename is what fails under transient interference.
7. Connectors bundle: optional, disabled by default on 0.3.x, absent on 0.2.1; feature-detect via remote namespaces / `{available:false}`.

## Item 4 — implementation-era facts (Stage 2, host RPC)

- Host `ConfigEditor.editRow(entry, change)` replaces ONLY the row `config:` — there is NO API for the row-level `disabled` flag (verified 0.3.0-rc.4 source: `replaceConfig` touches only config). dsh's own Connectors UI toggles via `pluginManager.setPluginEnabled` (writes `disabled` to the profile patch).
- Consequence for our store adapter: `{disabled}` changes route through a second file-path store instance over the same `documentPath` (atomic tmp+rename write, e2e `writeSettings()` precedent), reconciled live by the host config watcher; `{config}` edits go through host `editRow` (locked, immediate reconcile); `insert` passes through; `remove` looks up the live entry by id.
- e2e implication: on 0.3.x the toggle is a file write reconciled by the watcher — allow a short settle before asserting the `disabled` flip; add/edit/remove are immediate editor writes.
- Carrier safety verified on both matrix versions: installed `dsh-client-connection` `rpcErrorSchema` code is a plain string (closed-union wall was 0.2.0-rc.2 era); plugin-local union `{INVALID_SERVER_NAME, DUPLICATE_SERVER_NAME, NOT_FOUND, INTERNAL}` validates; `details` always present.