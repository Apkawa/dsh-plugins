# Research: dsh 0.3.0-rc.4 support

Consolidated 2026-12-23. Full evidence (commands, snippets, diffs): `.tmp/dsh-0.3.0-research.md`.

## 1. Versions

- `0.3.0-rc.4` exists and is the npm dist-tag `latest` (published 2026-12-17). Sequence: 0.3.0-rc.1..rc.3 (Dec 12–16), **rc.4** (Dec 17), rc.5 (Dec 23, tag `next`), 0.4.0-alpha.1 (Dec 23, tag `alpha`). Churn is fast.
- Matrix versions `0.2.0-rc.2` (2026-09-29) and `0.2.1-rc.5` (2026-10-29) remain published; both already provisioned locally under `.tmp/dsh-versions/`.
- All five `@deepseek-ai/dsh-*` peer subpackages (`dsh-home-paths`, `dsh-client-connection`, `dsh-client-modules`, `dsh-client-ui-slots`, `dsh-settings`) have 0.3.0-rc.* published.
- **New engine requirement**: 0.3.0-* declares `engines.node: ^24.22.3 || >=26.13.1`; 0.2.1-rc.5 has no `engines` field. Local node is **v24.19.0** (the only version installed under nvm). Global dsh install is 0.2.1-rc.5.

## 2. Changes 0.2.1-rc.5 → 0.3.0-rc.4

- The `dsh/` checkout IS 0.3.0-rc.4 (tag `dsh-v0.3.0-rc.4`); 9,380 commits in range, bulk = Computer-Use / app-cast. No CHANGELOG file; release notes live in `docs/upgrade-guide/<version>/<topic>/guide.md`.
- Upgrade guides (v0.3.0-alpha.1, v0.3.0-rc.1/rc.2): rewind bundle removed; CUA moved from optional bundle to built-in `ui-cua.enabled`, **on-by-default from rc.3** (adds a one-time in-composer first-use notice); Chat preset limited to web_search+web_fetch. **None mention plugin RPC channel, webServer, or peer-gate changes.**
- **Plugin peer gate byte-identical** between the tags (`packages/boot/app-boot/src/plugin-compatibility.ts`): `engines.dsh` decides alone if present, else every `@deepseek-ai/dsh*` peer must satisfy `semver.satisfies(runtime, range, { includePrerelease: true })`; `catalog:` is not a valid range.
- **Verified with semver 7.8.5**: `^0.2.0-rc.2` does NOT satisfy `0.3.0-rc.4` (caret on 0.x stops at <0.3.0); `>=0.2.0 <0.4.0` does. So the gate code didn't change — our ranges simply don't cover 0.3.0.
- **rpc-host/webServer host bug: NO fix found.** `packages/client/connection/src/index.ts` still nests `inject(['webServer'])` internally; `docs/capability-seams.md` still says web-transport plugins register their own routes; no commit in the range addresses it. Our prefix-route workaround still matches the architecture; runtime confirmation needs a live boot.
- Client-visible RPC envelope unchanged (`{ok, value|error{code,message,details}}`); host admission gained a 503 status (401|403|409 → 401|403|503); webserver `register()` widened additively (`WebRoute | WebResourceRoute`).
- 0.3.0 subpackages peer-pin `dsh-scope`/`dsh-brand`/`dsh-session` to exact `0.3.0-rc.4` and expect cordis `~4.2.1` / schemastery `~3.20.1` (catalog has `^4.0.1` / `^3.18.1`). Not gate-checked; possible resolution/unmet-peer warnings.
- UI for the playwright lane:
  - Onboarding English copy unchanged rc.5→rc.4 (keys identical; only export renamed) — "Get started"/"Close" shape persists; re-verify, don't trust.
  - AccountMenu settings item intact (cosmetic icon refactor); role-based selectors should survive.
  - **Attachment rail churned**: +303/−100 across 12 files in `packages/client/ui-attachment` — moderate risk for dsh-attach-editor (which shadows the shipped rail); its tests key off own testids, no obvious break.
  - CUA on-by-default adds a first-use in-composer notice — possible new UI surface / console noise on keyless boots.

## 3. Plugin manifests (current state)

| package | dsh-related peers | other |
|---|---|---|
| dsh-global-queue | — | dep `@deepseek-ai/dsh-home-paths ^0.2.0-rc.2` |
| dsh-model-settings | 4 peers `^0.2.0-rc.2` (client-connection, client-modules, client-ui-slots, settings) | cordis ^4.0.1, schemastery ^3.18.1, react |
| dsh-web-search-ddgs | — | cordis, schemastery |
| dsh-attach-editor | — | dep `@deepseek-ai/dsh-home-paths ^0.2.0-rc.2` |
| dsh-ghl | 4 peers `^0.2.0-rc.2` | cordis, schemastery, react |

Gate exposure on 0.3.0:
- **dsh-model-settings, dsh-ghl**: 4 gate-checked peers each at `^0.2.0-rc.2` → all unmet → plugin rejected/disabled on a 0.3.0 runtime until ranges widen.
- **dsh-global-queue, dsh-attach-editor**: no gate-checked peers (gate passes), but the regular dep `dsh-home-paths ^0.2.0-rc.2` resolves to a 0.2.x copy next to a 0.3.0 runtime.
- **dsh-web-search-ddgs**: least affected (boot lane only).

Version-specific workarounds in source: prefix-route mounts with 0.2.0-era comments — `packages/dsh-ghl/src/index.ts:28-59`, `packages/dsh-global-queue/src/index.ts:116-266`, and the `/model-settings` pattern in dsh-model-settings.

## 4. E2E matrix infra

- `tests-helpers/e2e/dsh.ts`: `E2E_DSH_VERSIONS = ['0.2.0-rc.2', '0.2.1-rc.5'] as const`; `launchDsh` default version `0.2.1-rc.5`; `resolveDshBinary` → `ensureDshVersion(version ?? '0.2.1-rc.5')`; provisioning = throwaway `package.json` (`@deepseek-ai/dsh: <version>`) + local `pnpm-workspace.yaml`, `pnpm install` into `.tmp/dsh-versions/<version>` (CI=1, store `.cache/pnpm/v11`, 180 s timeout), per-version mkdir lock.
- `scripts/e2e-live.ts`: `--version` default `0.2.1-rc.5`, `--port` 3081.
- **13 test files iterate the matrix**: 5 boot suites (all packages), 2 RPC suites (ghl, global-queue), model-settings server lane, global-queue preset suite, 4 playwright acceptance lanes (model-settings, ghl, global-queue, attach-editor). `backends.test.ts` is a grep false positive (backend names).
- pnpm catalog: four `@deepseek-ai/dsh-*` entries (client-connection, client-modules, client-ui-slots, settings), all `^0.2.0-rc.2`; cordis `^4.0.1`, schemastery `^3.18.1`. `dsh-home-paths` is NOT in the catalog (direct dep of global-queue/attach-editor). Catalog pins dev-time types to 0.2.x.

## 5. Old-matrix maintainability (stop-condition assessment)

- **No hard breakage for keeping the 0.2.x lanes**: versions still on the registry, provisioning is version-parameterized, gate code unchanged, 0.2.x lanes can keep running as-is.
- The friction is the reverse direction: covering 0.3.0 forces range widening in manifests + catalog, plus the node engine precondition.
- Runtime unknowns that require live verification (not statically decidable):
  1. Does dsh 0.3.0-rc.4 install/boot on node v24.19.0 (engines `^24.22.3`)?
  2. rpc-host workaround behavior on 0.3.0 (and whether host `/api` now mounts, changing the "unknown endpoint → plugin-local internal" assumption).
  3. CUA first-use notice effect on keyless boot / console-clean assumptions (`live.ts` `trackConsoleErrors`).
  4. Attachment-rail drift for dsh-attach-editor (needs live playwright re-run).

## 6. Open questions carried to the spec

1. Node runtime: try v24.19.0 first or upgrade to ≥24.22.3?
2. Matrix policy: keep 0.2.x lanes alongside 0.3.0-rc.4, or narrow?
3. Target: 0.3.0-rc.4 (`latest`, user-stated) vs 0.3.0-rc.5 (`next`, published today).
4. `dsh-home-paths` regular dep: widen alongside the peers, or keep 0.2.x?
5. Live-verification items above (resolved during execution, not research).