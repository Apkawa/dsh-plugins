# research — compaction threshold

## dsh 0.2.1: compaction threshold & config plumbing

Research target: installed tree `0.2.1-rc.5` at
`/home/apkawa/.nvm/versions/node/v24.19.0/lib/node_modules/@deepseek-ai/dsh/`
(hereafter **NM** = `<that>/node_modules/@deepseek-ai`).
Pristine source cross-checked in `/home/apkawa/source/deepseek-harness` at git tag
`dsh-v0.2.1-rc.5` (repo checkout itself is `dsh-v0.3.0-rc.4`).

### Q1. Where the compaction threshold is computed

Package: `@deepseek-ai/dsh-compaction-basic` — `NM/dsh-compaction-basic/lib/index.js`.

Defaults (L15-17, L63-67):

```js
const DEFAULT_THRESHOLD_RATIO = .8;
const DEFAULT_RETAIN_RATIO = .16;
// resolveConfig:
const headroomTokens = config.headroomTokens ?? 65536;
const maxTokens = config.maxTokens ?? headroomTokens;
const thresholdRatio = config.thresholdRatio ?? DEFAULT_THRESHOLD_RATIO;
```

Config keys (`POLICY_CONFIG_KEYS`, L20+): `thresholdRatio`, `headroomTokens`,
`retainRatio`, `retainTokens`, `summarizationProvider`, `summarizationModel`,
`maxTokens`, `compactionRetries`, `maxOverflowRetries`; plus top-level
`modelPolicies` (per-target overrides matched by exact provider/model) and `auto`.

The threshold formula (`resolveCompactSpec`, L124-132):

```js
const messageBudgetTokens = contextWindow - reservedCompletionTokens;      // L128
const pressureBudgetTokens = messageBudgetTokens - policy.headroomTokens;  // L130
const thresholdTokens = Math.floor(
  Math.min(contextWindow * policy.thresholdRatio, pressureBudgetTokens));  // L132
```

- `contextWindow` comes from `ctx.llm.resolveModelInfo(provider, model)` →
  `info.context.contextWindow`; if `info.context === undefined` it throws
  `TargetPressureConfigError` ("…no context capacity…configure contextWindow").
- `reservedCompletionTokens` (L757-758):
  `agent.session.requestHeader()?.config.maxTokens ?? defaultMaxTokens ?? 0`
  (`defaultMaxTokens` from the adapter's resolved model info; call site L940).
- Budget exhaustion errors: `TargetPressureConfigError` when message budget ≤ 0
  (L129: "configure the adapter model's contextWindow above the effective request
  maxTokens") or pressure budget ≤ 0 (L131: "reduce the effective request
  maxTokens or compaction headroomTokens, or configure a larger adapter model
  contextWindow").

Sibling `@deepseek-ai/dsh-compaction-tool-result-pruner`
(`NM/dsh-compaction-tool-result-pruner/lib/index.js`) is purely char-based
(`DEFAULTS {thresholdChars: 8192, headChars: 4096, tailChars: 1024}`) — no token
or context-window logic; not part of the threshold path.

Types: `NM/dsh-compaction-basic/lib/types/config.d.ts` exports `resolveConfig`,
`resolveTargetPolicy`, `resolveCompactSpec(policy, contextWindow, reservedCompletionTokens)`.

### Q2. Where the model context window comes from at runtime

Seam: `NM/dsh-llm/lib/index.js` (~L2111-2137) — `resolveModelInfo` calls
`adapter.resolveModel(...)`; `normalizeModelInfo` validates
`context.contextWindow` as a positive integer. Each LLM adapter owns its catalog
and defaults:

**`dsh-llm-pi-ai`** (openai-completions; the user's llama.cpp adapters):
`NM/dsh-llm-pi-ai/lib/index.js`

```js
const contextWindow = entry.contextWindow ?? base?.contextWindow
  ?? request.defaultContextWindow;                 // L693
const maxTokens = entry.maxTokens ?? base?.maxTokens ?? request.defaultMaxTokens; // L695
// provider build (L1151-1152):
defaultContextWindow: source.defaultContextWindow ?? 262144,
defaultMaxTokens: source.defaultMaxTokens ?? 32768
```

So the per-model `contextWindow` in the provider's `models[]` config wins; the
provider-level `defaultContextWindow` (default 262144) is the fallback. The
user's profile patch already sets `contextWindow: 100000` on every model entry —
this seam is populated and resolves correctly for their models.

**`dsh-llm-deepseek`** (Messages API): `NM/dsh-llm-deepseek/lib/index.js`

```js
const DEFAULT_CONTEXT_WINDOW = 1e6;            // L38  — the "1M assumption"
const OFFICIAL_CONTEXT_WINDOW = 1048576;
// provider schema (L330):
defaultContextWindow: z.number()...default(DEFAULT_CONTEXT_WINDOW).volatile()
// modelInfo() (~L525):
const contextWindow = configured?.contextWindow ?? connection.defaultContextWindow;
```

Per-model catalog entry wins; otherwise the provider default silently becomes
**1M**. This is the "threshold computed assuming ~1M context" seam: any model
not explicitly cataloged with a `contextWindow` on the deepseek adapter is
treated as 1M.

### Q3. How preset config works; override precedence in 0.2.1

**Patch layer composition** (`NM/dsh-app-boot/lib/index.js`):
- `applyEntryPatches(data, patches, warn)` (L61-108) and `composeEntries(layers, warn)`
  (L1084, exported — used for the empirical checks below).
- Layer order: bundle patch layers → profile patch
  (`$DSH_HOME/profiles/<name>/cordis.patch.yml`; `PROFILE_PATCH_FILENAME` L509)
  → home patch (`$DSH_HOME/cordis.patch.yml`; `loadProfile` L1131) → CLI
  `--patch` overlays. Last write wins per row.
- Patch semantics: entries are indexed by `entry.id`; a patch replaces the
  targeted row's **whole `config`** (`target[key] = value` — no merge); an
  unmatched id logs `patch: entry %C not found` and is **skipped silently**
  (warning only). Nested rows are recursed into ONLY when
  `entry.group && Array.isArray(entry.config)` (same rule as
  `NM/dsh-plugin-manager/lib/index.js` `flatten`, L1014-1021).

**Where compaction config actually lives on the web profile (0.2.1-rc.5):**
- `NM/dsh-base/cordis.patch.yml` inserts top-level host-plane rows
  `compaction-basic` (L351), `command-compact` (L356), `tool-result-pruner`
  (L426) — and also `llm-pi-ai` (L135), `agent-loop` (L511),
  `agent-default-model` (L90), `web` (L467).
- `NM/dsh-web-app/cordis.patch.yml` **disables** the host-plane compaction rows
  (L544-550: `compaction-basic`, `command-compact`, `tool-result-pruner` →
  `disabled: true`) — on web, compaction moves to the per-session preset plane.
- `NM/dsh-web-app/presets/standard.patch.yml` (listed in the package's
  `dsh.bundle.patch`) inserts the `preset-standard` row
  (`@deepseek-ai/dsh-agent-preset`, id `standard`, order 1) whose
  `config.plugins` contains the `compaction` group:

```yaml
- id: compaction
  name: cordis:group
  group: true
  isolate:
    compaction: true
    toolResultPruner: true
  config:
    - id: compaction-basic
      name: '@deepseek-ai/dsh-compaction-basic'
      config:
        headroomTokens: 8192      # user's manual edit (pristine: no config block)
        maxTokens: 16384          # user's manual edit (pristine default: = headroomTokens)
    - id: command-compact
      name: '@deepseek-ai/dsh-command-compact'
    - id: tool-result-pruner
      name: '@deepseek-ai/dsh-compaction-tool-result-pruner'
      config:
        thresholdChars: 8192
        headChars: 4096
        tailChars: 1024
```

  Verified against pristine `dsh-v0.2.1-rc.5`
  (`packages/bundle/web-app/presets/standard.patch.yml` L73-74): upstream ships
  `compaction-basic` with **no config block at all** — i.e. code defaults
  `headroomTokens: 65536`, `maxTokens: 65536`, `thresholdRatio: 0.8`. The
  user's edit to `8192/16384` is a workaround attempt.
- `NM/dsh-agent-preset/lib/index.js` registers the preset definition;
  `NM/dsh-agent-preset-registry/lib/types/mount.js` (L183-189) `mountPreset`
  mounts `config.plugins` **verbatim** into an in-memory `PresetTree`
  (`prepareProfileEntries` in dsh-app-boot L2305 is only a plugin-compatibility
  preflight — **no patch composition happens inside the preset tree**).

**Key verdict — why profile edits "don't get picked up" on 0.2.1:**
The user's `~/.dsh/profiles/web/cordis.patch.yml` contains
`- id: compaction-basic / config: {headroomTokens: 8192, maxTokens: 8192}`.
That id is **nested inside `preset-standard.config.plugins`**, which is not
patch-addressable (the preset row is an inserted row with an object config, not
a `group: true` row with an array config). Empirically verified with the
exported `composeEntries`:

- Patch `{id: "compaction-basic", …}` against a tree containing the preset row →
  warning `patch: entry "compaction-basic" not found`, config unchanged (**no-op**).
  (Even if the id had resolved to the *disabled* host-plane row, patching its
  config would have no runtime effect — the row is `disabled: true`.)
- Patch `{id: "preset-standard", …}` restating the **full** `config` including
  the whole `plugins` array → applies cleanly; nested `headroomTokens` override
  observed (8192) in the composed output.

So on 0.2.1 the working profile-level override is to patch `id: preset-standard`
with a complete config restatement — exactly what the Web agent-preset editor
does; `standard.patch.yml`'s own header comment says "Edits saved from the Web
editor override this row's `config.plugins` by id from the profile patch."
The user's current approach (hand-editing the bundle's `presets/standard.patch.yml`)
also works but is fragile: it is overwritten by any package update.

Note the asymmetry that matches the user's report: every OTHER row in their
profile patch (`llm-pi-ai` with model settings, `web`, `ui-settings-general`,
`ui-conversation`, `ui-theme`, `agent-loop`, `agent-default-model`) IS a
top-level row and applies fine — model settings DO get picked up; only the
compaction row is unreachable.

**Settings UI path** (`NM/dsh-settings/lib/index.js`, `NM/dsh-config-editor/lib/index.js`):
`SettingsForms.write/update` routes through `ConfigEditor.edit`, which only
accepts **top-level loader entries** (`entries()` = rows under the root Include;
otherwise throws `No configurable plugin entry "<ns>"`). The legacy
`settings.yaml` import (`importLegacyDocument`) writes one patch row per section
keyed by entry id — the `compaction-basic:` section in the user's
`~/.dsh/settings.yaml.imported` (maxTokens 16384, summarizationProvider
`urabe_summary`, …) cannot import into a nested preset row on 0.2.1 for the
same reason.

### Q4. Key file paths (installed tree, NM = `.../dsh/node_modules/@deepseek-ai`)

| Concern | Path |
| --- | --- |
| Threshold formula + defaults | `NM/dsh-compaction-basic/lib/index.js` (L15-17, L63-67, L124-132, L757-758, L940) |
| Compaction config types | `NM/dsh-compaction-basic/lib/types/config.d.ts` |
| Char-based pruner (unrelated to threshold) | `NM/dsh-compaction-tool-result-pruner/lib/index.js` |
| Model-info resolution seam | `NM/dsh-llm/lib/index.js` (~L2111-2137) |
| pi-ai adapter context window / max tokens | `NM/dsh-llm-pi-ai/lib/index.js` (L693-695, L1058, L1151-1152) |
| deepseek adapter 1M default | `NM/dsh-llm-deepseek/lib/index.js` (L38, L330, ~L525) |
| Patch composition + warning on unmatched id | `NM/dsh-app-boot/lib/index.js` (L61-108, L509, L1084, L1131, L2305) |
| Host-plane compaction rows (insert) | `NM/dsh-base/cordis.patch.yml` (L351, L356, L426) |
| Host-plane compaction rows (disabled on web) | `NM/dsh-web-app/cordis.patch.yml` (L537-550) |
| Preset plane compaction config (user-edited) | `NM/dsh-web-app/presets/standard.patch.yml` (L66-85) |
| Preset definition plugin | `NM/dsh-agent-preset/lib/index.js` |
| Preset mounting (verbatim, no patches) | `NM/dsh-agent-preset-registry/lib/types/mount.js` (L183-189) |
| Settings/config edit (top-level only) | `NM/dsh-settings/lib/index.js`, `NM/dsh-config-editor/lib/index.js` |
| User runtime state | `~/.dsh/profiles/web/cordis.patch.yml`, `~/.dsh/cordis.patch.yml` (`[]`), `~/.dsh/settings.yaml.imported` |

Verification scripts (scratch): `.tmp/patch-verify.mjs` (composeEntries checks).

### Observation: the reported "~30K / 30% fill" symptom vs. the formula

With the user's pi-ai catalog (`contextWindow: 100000`) and pristine 0.2.1-rc.5
defaults (`headroomTokens: 65536`, `thresholdRatio: 0.8`, reserved =
`defaultMaxTokens` = 32768 since no per-model/provider `maxTokens` is set):

- messageBudget = 100000 − 32768 = 67232
- pressureBudget = 67232 − 65536 = **1696**
- threshold = min(0.8 × 100000, 1696) = **1696 tokens** (~1.7% fill)

The structural point: the `min()` formula is window-relative ONLY via
`contextWindow * thresholdRatio`; the absolute `headroomTokens` default (65536,
sized for a 1M window where it is 6.5%) becomes the binding constraint for any
window below ≈ (reserved + headroom) / 0.2 ≈ 328K tokens. On a 100K window it
consumes 65% of the capacity and collapses the pressure budget. With a smaller
effective reserved value (~4-8K, e.g. a session-level `requestHeader` maxTokens
override) the same formula yields ≈ 26-30K tokens ≈ the reported "~30K / 30%
fill". The exact observed number depends on the reserved completion tokens at
observation time; it is recorded here as an observation, not a forced match.
Related upstream symptom class: deepseek-harness discussion #8088 "[BUG]
Compaction happens every few steps for no reason, context is only around 50% of
maximum" (and #8079 referenced in the draft).

After the user's manual edit (`headroomTokens: 8192`, `maxTokens: 16384`) the
same arithmetic gives threshold = min(80000, 100000 − 32768 − 8192) = 59040
(~59% fill) — better, but still an absolute-token knob calibrated by hand
against a 100K window; the equivalent profile-patch edit
(`headroomTokens: 8192, maxTokens: 8192`) is a silent no-op (Q3).

## dsh 0.3.0-rc.4: compaction & config override comparison

Sources: provisioned trees `.tmp/dsh-versions/0.3.0-rc.4/` and
`.tmp/dsh-versions/0.2.1-rc.5/` (pnpm store; packages live under
`node_modules/.pnpm/@deepseek-ai+dsh-<pkg>@<ver>*/node_modules/@deepseek-ai/dsh-<pkg>`).
Scratch diffs: `.tmp/compaction-basic-diff.txt` (304 lines),
`.tmp/pi-ai-diff.txt` (1193 lines), `.tmp/app-boot-diff.txt` (3757 lines).
Empirical patch-composition probes: `.tmp/patch-verify-030.mjs`,
`.tmp/patch-verify-030b.mjs`. Nothing was downloaded; both versions were already
provisioned.

### Q1. Threshold computation in 0.3.0-rc.4 — formula, defaults, and fields unchanged

`@deepseek-ai/dsh-compaction-basic@0.3.0-rc.4` (`lib/index.js`, 1083 lines vs
1027 in 0.2.1-rc.5):

- `resolveCompactSpec` (L155-180) is the **same formula** as 0.2.1 (L124-132):
  `messageBudget = contextWindow − reservedCompletionTokens` (L159),
  `pressureBudget = messageBudget − headroomTokens` (L161),
  `threshold = floor(min(contextWindow × thresholdRatio, pressureBudget))` (L163).
- Defaults unchanged: `thresholdRatio ?? 0.8` (L46, L97),
  `headroomTokens ?? 65536` (L94), `maxTokens ?? headroomTokens`,
  `retainRatio ?? 0.16` (L48).
- **Config fields unchanged**: `lib/types/config.d.ts` is byte-identical to
  0.2.1; `types.d.ts` differs only by a `LlmRequestPurposeMap { compaction: true }`
  augmentation. The field set is still `thresholdRatio`, `headroomTokens`,
  `retainRatio`, `retainTokens`, `summarizationProvider`, `summarizationModel`,
  `maxTokens`, `compactionRetries`, `maxOverflowRetries`, `modelPolicies[]`, `auto`.
- **Context-window source unchanged**: `ctx.llm.resolveModelInfo(provider, model)`
  → `info.context.contextWindow` (call site L997-998); missing context throws
  `TargetPressureConfigError` ("no context capacity … configure contextWindow").
  `reservedCompletionTokens(header, defaultMaxTokens)` (L788) keeps the 0.2.1
  logic `header.config.maxTokens ?? defaultMaxTokens ?? 0`.

**The ~1M assumption is NOT fixed in compaction-basic.** The package README
(L64, L80, L90) restates the same formula and explicitly leaves small windows to
configuration: "Small-window deployments must configure headroom that fits their
capacity; lower `thresholdRatio` to compact earlier" and "The default 65,536-token
headroom does not fit a window of that size or smaller; set
`modelPolicies[].headroomTokens` for that route." The upgrade guide
(`docs/upgrade-guide/v0.2.1-alpha.4/model-switch-compaction/guide.md`, shipped in
the 0.3.0-rc.4 `dsh` package) gives the same guidance plus: "Ensure every
selectable route has a registered adapter whose `resolveModelInfo()` declares
`context.contextWindow`. For middleware-owned routes without this metadata,
expose the capacity through an adapter or use `auto: false`." — upstream's
position is that per-route policy configuration, not a formula change, is the fix.

What **did** change in 0.3.0-rc.4 compaction-basic (behavioral, not the formula):

- New answered-route session projection (`compactionAnsweredRoute`, stateVersion 1)
  decides the summarization target: answered route ?? latest header route ??
  agent options.
- New model-switch pressure check at `agent/pre-step` (with `modelSelection`,
  `requireBelowThreshold: true`, error class `MODEL_SWITCH_COMPACTION_FAILED`):
  the destination route needs a registered adapter, a declared contextWindow, and
  a valid pressure budget even for short history.
- `compactPressure` now measures with `meter.measure(agent.session, header)`
  (0.2.1: `meter.measure(agent.session)`); `dsh-token-meter` has the same
  `measure(session, requestHeader)` signature in both versions (0.2.1 L722,
  0.3.0-rc.4 L851).
- Simplified "CONTEXT CHECKPOINT COMPACTION" summarization prompt; `compactRegion`
  guard refuses ranges containing the protected initial system message;
  context-overflow recovery now also prunes tool results.

**Where the 1M direction actually moved — the pi-ai adapter**
(`@deepseek-ai/dsh-llm-pi-ai@0.3.0-rc.4/lib/index.js`):

| Constant | 0.2.1-rc.5 | 0.3.0-rc.4 |
| --- | --- | --- |
| `DEFAULT_CONTEXT_WINDOW` | `262144` (L959) | `1e6` (L997) |
| `DEFAULT_MAX_TOKENS` | `32768` (L961) | `128e3` (L999) |
| provider build fallback | `?? 262144` / `?? 32768` (L1150) | `?? 1e6` / `?? 128e3` (L1215) |

The per-model resolution chain is unchanged:
`entry.contextWindow ?? base?.contextWindow ?? request.defaultContextWindow`
(L736; 0.2.1 L693). The generated config catalog (0.3.0-rc.4 `dsh` package,
`docs/config-catalog.md`, pi-ai provider section ~L3000-3020) documents the new
defaults and calls them out as guesses: `defaultContextWindow` "(default
1,000,000). A guess by construction, so a deployment whose gateway serves smaller
models corrects it here."; `defaultMaxTokens` "(default 128,000)".
`dsh-llm-deepseek` is unchanged (`OFFICIAL_CONTEXT_WINDOW = 1048576`,
`DEFAULT_CONTEXT_WINDOW = 1e6`).

Consequence for the reported symptom class on 0.3.0-rc.4: `dsh-llm`'s
`resolveCallWithInfo` materializes `maxTokens: info.defaultMaxTokens` into the
resolved request config and flags it `adapterDefaults.maxTokens = true`
(`dsh-llm@0.3.0-rc.4/lib/index.js` L2241-2303); compaction's README (L88) states
the output reservation is the header's caller-set `maxTokens` and an
adapter-defaulted cap is dropped on route switches. For a catalog entry with
`contextWindow: 100000` and **no** `maxTokens`, the reserved completion tokens
resolve to 128000 > window → `TargetPressureConfigError` at the first pressure
check ("reserves 128000 completion tokens of its 100000-token context window,
leaving no message budget…", L160) — a loud failure, not a silent ~30K trigger.
The silent-misfire path now requires a contextWindow large enough that the
absolute 65536 headroom binds (the 0.2.1 analysis above applies unchanged).

### Q2. Preset config override in 0.3.0-rc.4 — same no-op trap, more machinery

- **Patch composition** (`@deepseek-ai/dsh-app-boot@0.3.0-rc.4/lib/index.js`):
  `applyEntryPatches` is replaced by `applyPatches` (L534, returns
  `{data, index: PatchIndex}`); `mount()` still recurses into nested rows
  **only** when `options.group && Array.isArray(options.config)`; `findEntry`
  (L819) likewise. New: journal machinery (`place()`, `applyJournal()`,
  `routeJournal()`, `reconcile()`), `insert` items that can target groups, and
  name-mismatch guards.
- **The preset row is still opaque to nested patches.** `dsh-web-app`'s
  `presets/standard.patch.yml` is structurally unchanged in 0.3.0-rc.4: the
  `preset-standard` row (`@deepseek-ai/dsh-agent-preset`, id `standard`, order 1)
  carries an **object** `config` whose `plugins` array contains the `compaction`
  group; `compaction-basic` inside it still ships with **no config block** (only
  `tool-result-pruner` has config: `thresholdChars: 8192` etc.). Empirical probes
  with the exported `composeEntries` on 0.3.0-rc.4:
  - `{id: "compaction-basic", config: {headroomTokens: 8192, maxTokens: 8192}}`
    → warning `patch: entry "compaction-basic" not found`, **no-op** (same as
    0.2.1).
  - `{id: "compaction", …}` (the nested group) → not found, no-op.
  - `{id: "preset-standard", config: <full restatement incl. plugins>}` →
    applies; the nested `headroomTokens: 8192` lands in the composed output.
  - Control: a patch targeting a nested id under a **real** `group: true` row
    with array config **does** apply in 0.3.0-rc.4 (`.tmp/patch-verify-030b.mjs`)
    — group recursion works; the preset row simply is not one.
- **Preset mounting unchanged**: `dsh-agent-preset-registry` mounts
  `config.plugins` verbatim; the new composition inventory is inspection-only.
- **Settings/config editor** (`dsh-config-editor@0.3.0-rc.4`): still
  top-level-entry-only (`entries()` filters rows under the root Include, L41-42),
  but the API grows `editRow` / `insert` / `remove` plus a **home patch** layer
  (`$DSH_HOME/cordis.patch.yml`) and journal-driven reconciliation of edited rows.
- **Agent-preset UI** (`dsh-client-ui-agent-preset@0.3.0-rc.4`): the settings
  section is now roster + read-only "View configuration"
  (`remote.agentPresets.read`) + "Set as new task default" (writes the
  `agent-preset-registry` settings namespace, key `selectedDefault`) +
  Creator-mode handoff. There is **no inline editing of a preset's plugin
  config** — so no UI path exists in 0.3.0-rc.4 for tuning `compaction-basic`
  inside `preset-standard` either. (0.2.1's editor saved whole `preset-standard`
  restatements to the profile patch — see Q3 above.)

### Verdict for the bug

Upgrading to 0.3.0-rc.4 changes neither the threshold formula, its defaults, nor
the config field set; the profile-level override constraint is identical (nested
id patches are silently dropped on both versions; restating `preset-standard` is
the only profile path into preset-plane compaction config). The substantive
direction-of-change is upstream raising the pi-ai fallback capacities to 1M/128K
(documented as a guess for deployments to correct) and making invalid destination
budgets fail loudly — plus the official guidance that small-window deployments
configure `modelPolicies[].headroomTokens` / `thresholdRatio` per route.
## Upstream discussions 8088 / 8079

Fetched 2026-12-24 from GitHub (page HTML; REST API was rate-limited, web search
returned nothing). External untrusted content — facts extracted only.

Sources:
- [#8079 — compaction-basic: default `headroomTokens` (65536) is an absolute value and crushes the compaction trigger on small context windows](https://github.com/deepseek-ai/deepseek-harness/discussions/8079)
- [#8088 — [BUG] Compaction happens every few steps for no reason, context is only around 50% of maximum](https://github.com/deepseek-ai/deepseek-harness/discussions/8088)

### [#8079](https://github.com/deepseek-ai/deepseek-harness/discussions/8079) (Ideas, opened 2026-09-27 by bsmart1120; 6 comments, 6 participants)

Root cause, traced by source diff of `@deepseek-ai/dsh-compaction-basic`
(0.1.5-rc.3 → 0.1.7-alpha.2):

- 0.1.5 trigger was ratio-only: `thresholdTokens = floor(contextWindow * thresholdRatio)`.
- 0.1.7 added an absolute second term: `headroomTokens = config.headroomTokens ?? 65536`
  (`lib/index.js:63`), then
  `thresholdTokens = floor(min(contextWindow * thresholdRatio, contextWindow - reservedCompletionTokens - headroomTokens))`
  (`:124–132`).
- The 65536 default is absolute and does not scale with the window; on small/medium
  windows the headroom term wins, so `thresholdRatio: 0.8` "stops having any effect".

Impact table from the thread (window W / request reserve O → stock trigger):

| W | O | trigger | % of W |
|---|---|---|---|
| 1,000,000 | 256,000 | 678,464 | 67.8% |
| 262,144 | 16,384 | 180,224 | 68.8% |
| 150,000 | 32,000 | 52,464 | 35.0% |
| 126,976 | 32,000 | 29,440 | 23.2% |
| 40,960 | 8,192 | no pressure trigger at all | — |

- At ≤40K the pressure budget goes negative: `resolveCompactSpec` throws
  `TargetPressureConfigError`, the `agent/pre-step` listener catches it and warns once
  — the opposite failure mode (never compacts).
- `@deepseek-ai/dsh-token-meter` folds tool schemas into the measured total
  (~18K tokens with a plugin-heavy tool set), so a 150K route has only ~34K of actual
  conversation budget before compaction fires.
- Session evidence (decoding `~/.dsh/sessions/**/session.v4.jsonl.zstd`): 150K route —
  32 compactions / 8 prunes / 49 steps (~1 compaction per 1.5 steps); 128K route —
  17/19/643; mixed — 5/12/223. Every `compaction/prune` has
  `shadowedRange.start == end` (2,246–10,145 tokens, whole-file reads), and
  `compactIfNeeded` prunes **before** re-measuring → self-sustaining
  "read file → pruned → re-read same file" loop (same file read 20+ times in one session).

Suggested fixes (author; any one would address it):

1. Scale headroom with the window — e.g. `Math.min(65536, Math.floor(contextWindow * 0.1))`,
   or make the second term `messageBudgetTokens * (1 - thresholdRatio)` so the ratio keeps meaning.
2. Default `headroomTokens` to 0 and let `thresholdRatio` be the only knob.
3. Derive headroom from the summary model's own `maxTokens`.

Later community reports in the same thread:

- jhugard (2026-09-30, on 0.2.0-rc.2): "Not usable as-is with a 180K, 128K, or smaller
  W max context and 1/3 O output max." Proposes the trigger reserve what the compaction
  request actually needs (size it from the auxiliary summary call), and the summary call
  should not replay tool-schema baggage — would make behavior ~`W - O` on small windows.
- KAN-H (2026-11-20, on 0.2.2-rc.3, llama-router → llama.cpp route): local fix adds a
  `headroomRatio` next to `headroomTokens`, resolved at spec time in `resolveCompactSpec()`
  against the per-call window: `headroomTokens = explicit ?? max(4096, min(65536, floor(contextWindow * headroomRatio)))`;
  explicit values still win. Documents two failure shapes when the declared
  `models[].contextWindow` is a static guess (declared 131,072 over a real 262,144 window →
  compacts at 50% of the real window; declared 131,072 over a real 65,536 window → trigger
  ≈ 100% of the real window, never fires before the hard limit); declared window ≤
  reserved + headroom → `TargetPressureConfigError` on every evaluation.
- ddonofrio (2026-11-26, reproduced on 0.2.3-alpha.2 `4b399c39a6`, local Qwen3.8-27B GGUF,
  90,000-token window correctly recorded, no output reservation): default 65,536 headroom
  fired compaction at 24,464 tokens (~27%). Local patch: default headroom
  `min(65_536, floor((contextWindow - reservedCompletionTokens) / 5))`; summary output cap
  sized from the summarizer's window `max(1, min(65_536, floor(summaryContextWindow / 5)))`;
  explicit `headroomTokens`/`maxTokens` still take precedence. Replayed 14 recorded
  compaction attempts (measured 25,182–36,498 tokens) → zero summary calls; all 188
  compaction-basic tests pass. Asked maintainers to consider scaling the implicit defaults
  this way — **no reply**.
- apellaman (2026-09-29): [discussion #7650 (comment)](https://github.com/deepseek-ai/deepseek-harness/discussions/7650) sounds related.

Official response in this thread: only `dsh-community-assistant[bot]` (2026-09-30):
"Thanks for the report." No maintainer commitment, no fix, no version.

### [#8088](https://github.com/deepseek-ai/deepseek-harness/discussions/8088) (Q&A, opened 2026-09-28 by TheGoodMorty; 5 comments, 5 participants, status **Unanswered**)

- Symptom: after updating to the "Next release", compaction kicks in early and repeats
  every few steps; context only ~50% of maximum.
- bsmart1120 (2026-09-28) traced it to the same 0.1.7 formula (full write-up in #8079)
  and cross-referenced it; the "~50% of maximum" observation lines up with the
  token-meter tool-schema overhead eating the budget on a 150K route.
- konstantinoskalyfommatos (2026-11-06): 90K-context local model "doom-compact-looped at
  ~30K" — same symptom shape as the user's 100K model compacting at ~30K. Workaround:
  `cordis.patch.yml` row `id: compaction-basic` with `headroomTokens: 4096`,
  `thresholdRatio: 0.95`.
- victorwads (2026-11-20): still reproduced on DSH Web `0.2.2-rc.3` — auto-compaction
  fires early then immediately again, several times; bursts exhausted the provider quota
  (unusable for over an hour). On `0.2.2-rc.5` the quota impact was not reproduced, but
  "the current release still uses the same threshold calculation". Workaround used:
  `auto: false` on the `compaction-basic` entry inside the active agent preset (keeps
  manual `/compact`, loses automatic overflow recovery) — "a workaround, not a fix".
  Also: with `dsh-plugin-subscriptions` 0.9.13 on a Codex route the adapter advertises
  `defaultMaxTokens = 128_000` without sending it as `max_output_tokens`, and DSH falls
  back to that adapter default as the output reservation in the pressure calc (272K route
  → trigger 78,464 ≈ 29%). Suggests adapters report a proactive-compaction reservation
  separately from the generation cap, or a route-specific override.
- RenZekta (2026-12-06): still on `0.2.2-rc.5` — compaction after every tool call; logs
  show `65536` as message limit despite >150K configured on a 262K window.

No maintainer reply in either thread as of fetch.

### Workarounds confirmed in the discussions

1. **Preset-file config** (this is exactly the user's hand-edit of the installed
   `standard.patch.yml`): set on the `compaction-basic` row inside the preset that
   defines the live composition (`dsh-web-app/presets/standard.patch.yml`,
   `ptc.patch.yml`, `cordis.patch.yml`):

   ```yaml
   - id: compaction-basic
     name: '@deepseek-ai/dsh-compaction-basic'
     config:
       headroomTokens: 8192
       maxTokens: 8192   # must be explicit — its default is taken from headroomTokens
   ```

   Small-window variant (90K model): `headroomTokens: 4096`, `thresholdRatio: 0.95`.
2. **Profile overrides do not work**: a profile/`$DSH_HOME` `cordis.patch.yml` override
   targeting `- id: compaction-basic` has no effect — the dsh-base top-level row is
   `disabled: true` under a preset, so the override lands on the disabled row while the
   preset's own copy keeps the default.
3. **Disable auto-compaction entirely**: `auto: false` on the `compaction-basic` entry in
   the active agent preset (manual `/compact` survives; automatic overflow recovery lost).

No dedicated fix plugin/version/flag is mentioned anywhere in either thread.

## Stage 1: preset-override seam on 0.2.1

Question: how can a host-side Cordis plugin running inside installed dsh 0.2.1-rc.5
restate the config of the `preset-standard` entry so the nested rows
`compaction-basic` (`@deepseek-ai/dsh-compaction-basic`) and `tool-result-pruner`
(`@deepseek-ai/dsh-compaction-tool-result-pruner`) receive custom config?

All paths below are relative to the installed tree
`NM = ~/.nvm/versions/node/v24.19.0/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai`.

### The seam (exact API + call site)

Write/apply a profile patch that **fully restates** the `preset-standard` row:

```yaml
- id: preset-standard
  name: "@deepseek-ai/dsh-agent-preset"
  config:            # FULL restatement — key-level replacement, see below
    id: standard
    order: 1
    plugins:
      - id: compaction
        name: cordis:group
        group: true
        isolate: { compaction: true, toolResultPruner: true }
        config:
          - id: compaction-basic
            name: "@deepseek-ai/dsh-compaction-basic"
            config: { headroomTokens: 8192, maxTokens: 16384 }   # custom
          - id: command-compact
            name: "@deepseek-ai/dsh-command-compact"
          - id: tool-result-pruner
            name: "@deepseek-ai/dsh-compaction-tool-result-pruner"
            config: { thresholdChars: 8192, headChars: 4096, tailChars: 1024 }  # custom
```

The override lands because `applyEntryPatches` (`NM/dsh-app-boot/lib/index.js:61-107`)
indexes top-level entry ids and applies id-targeted patches as **key-level
replacement**: `for (const [key, value] of Object.entries(overrides)) target[key] = value`
(not a deep merge). A patch `{id: "preset-standard", config: {...}}` therefore swaps
the whole `config` object — including the entire nested `config.plugins` array.

Two exported APIs apply such a patch to the live tree (both from
`@deepseek-ai/dsh-app-boot`):

- **(A) persisted / web-editor path** — `ConfigEditor.edit(entry, change)`
  (`NM/dsh-config-editor/lib/index.js:69-135`). The web config editor's actual
  code path: clones `entry.options.config`, lets the UI change it, validates
  (`internal/config` waterfall + `resolveConfig`), edits the profile's
  `cordis.patch.yml` YAML document, then calls
  `reconcileProfilePatches(root, patches, "dsh", [entry.options.id])`.
  `preset-standard` is addressable here because `ConfigEditor.entries()`
  (`:30-37`) filters `ctx.loader.entries()` to rows whose parent tree's fiber
  entry id is `"include"` with unique ids — preset rows are top-level in the
  include tree.
- **(B) live / non-persisted path (the host-plugin seam)** —
  `reconcileProfilePatches(ctx, patches, binName, requiredIds?)`
  (`NM/dsh-app-boot/lib/index.js:3794`, delegating to `recompose` `:3797-3885`).
  A host plugin calls it with the **complete** patch list; it re-applies via
  `entry.update({config: {...includeConfig, patches: prepared}})` with
  `noSave=true` → the base config file is never touched. Emits
  `app-boot/config-reload` on success; returns `{warnings}`.

### Why nested-id patches are structurally impossible

`buildMap` inside `applyEntryPatches` (`:63-70`) indexes `entry.id` only for
top-level data rows and recurses **only** into `entry.group && Array.isArray(entry.config)`.
Rows nested inside a non-group entry's `config.plugins` (which is exactly what
`preset-standard` is — an `AgentPreset` declaration, not a group row) are never
indexed. An id-targeted patch for `compaction-basic` (or even for the nested
`compaction` group row) hits the missing-target branch:
`warn("patch: entry %C not found", id)` and is skipped — this is the silent
no-op observed in profile patches. Verified at composition level in the PoC
(cases A2/A4) and at runtime (case B4).

### Runtime path: restatement → live mounted rows

1. `recompose` (`:3797`): `entry = bootstrapIncludes.get(ctx)` — throws
   `${binName}: profile reload requires the root Include entry` if the root
   Include is missing/wrong ctx. Strips `patches` from the include entry's
   config; derives `parentURL` from `includeConfig.path`.
2. `prepareProfilePatches(ctx, patches, parentURL, binName)` (`:2398`) —
   composes the full patch list over an empty root (`composeEntries` `:1084` =
   one `applyEntryPatches([], layers.flat(), warn)` call) and runs preflight.
   Preflight (`prepareProfileEntries` `:2305`) is **skipped entirely** when
   `ctx.get("profileContext") === undefined` (headless/host contexts); in a web
   profile it denies incompatible rows via `manifestOf` (`:2261`).
3. `entry.update({config: {...includeConfig, patches: prepared}})` — the Include
   row's fiber restarts with `noSave=true`; its `internal/update` handler
   (`NM/dsh-app-boot/lib/index.js:112-249`, Include class) applies
   `this.root.update(this.applyPatches(this.data, config.patches))`.
4. `EntryGroup.update` (`NM/cordis-plugin-loader/lib/index.js:78-96`) diffs old
   vs new rows by id: rows present in both go through `create` →
   `entry.update(options, create=true, force=true)` (`:367-390`) — options are
   **replaced wholesale**, the `config` key differs → `_patchContext(["config"])`
   (`:355-359`) → `fiber.update(config, noSave=true)`.
5. cordis `Fiber.update` validates (`internal/config` waterfall +
   `resolveConfig`) and **restarts** the fiber: dispose old → re-run plugin
   callback. For `preset-standard` (`NM/dsh-agent-preset/lib/index.js`, 29 lines:
   `static inject = ["agentPresets"]`, `static [EntryGroup.key] = true`,
   `Service.init` yields `ctx.agentPresets.register(this.config)`) this means
   unregister → register with the fresh restated config — dispose-before-init
   ordering avoids the registry's `Duplicate agent preset: standard` throw
   (`NM/dsh-agent-preset-registry/lib/index.js:470-473`).
6. `register` → `activate` → `mountPreset` (`:218-243`): builds a fresh
   `PresetTree`, mounts the restated nested rows (`tree.root.update(...)`),
   audits (`auditRows` `:154`): **only FAILED rows reject the mount**; rows
   waiting for host services (e.g. `compaction-basic` needing `llm`/`tokenMeter`/
   `sessions`, pruner needing `tokenMeter`) stay mounted PENDING and activate
   by themselves once the providers exist.
7. The registry record (`definitions.get(id)` = `{config, context, ready,
   generation}`) exposes the live state: `record.config.plugins` is the restated
   declaration; `record.generation.mount.tree.resolve("compaction-basic").options.config`
   is the mounted nested row's effective config.

### Apply-order constraints

- The root Include entry must exist and be reachable from the calling ctx
  (`bootstrapIncludes` WeakMap set in `mountRootInclude` `:4125`).
- The host plugin must import `@deepseek-ai/dsh-app-boot` resolving to the
  **same module instance** (WeakMap identity). In real profiles this holds via
  the `~/.dsh/profiles/node_modules/@deepseek-ai` symlink farm into the global
  install; bare `@deepseek-ai/dsh-*` names resolve from any profile dir through
  that farm. `boot`'s 5th parameter `bareModuleBaseUrl` (`:4507`, documented
  "use it when the host, rather than the configuration project, owns the
  complete plugin set") is the alternative for host-owned sets.
- `reconcileProfilePatches` needs the **complete** patch list: `EntryGroup.update`
  removes rows absent from the new list (a partial list silently drops rows).
- Patch layering order (when composing by hand, `readProfilePatches` `:1127`):
  bundle patches (in `dsh.profile.bundles` order) → profile `cordis.patch.yml` →
  home `$DSH_HOME/cordis.patch.yml` → launcher `--patch` overlays → telemetry.
- `prepare(ctx)` (boot 4th param) runs after Loader install, before config-tree
  entries mount.
- Pending rows are tolerated everywhere: `requiredStartupEntryIds` (`:4270`)
  excludes preset/compaction rows, so `auditStartupEntries` (`:4464`) only throws
  for the include entry + the required startup ids; service-pending fibers carry
  no `inertia`, so `loader.await()` settles with them present; `recompose`'s
  failure judgment excludes `pending` outcomes.

### Persistence asymmetry (trap)

`Include.write()` (`:245-248`) persists the composed `root.data` to the **base**
config file, and `EntryTree.create/update/remove` call `tree.write()`. So a
direct `ctx.loader.update(id, {config})` from a host plugin would bake composed
values into the base `cordis.yml` — a side effect, not a seam. The recompose
path avoids this: fiber updates run with `noSave=true`, and the Loader's global
`internal/update` persistence handler skips writes when `noSave` — tree-driven
restarts never persist; only plugin-initiated `ctx.loader.update` does. The
web-editor path persists deliberately by rewriting the profile's
`cordis.patch.yml` YAML document, then reconciles with `noSave`.

### PoC + evidence (proof level: RUNTIME)

`.tmp/preset-override-poc.mjs` (run with `DSH_HOME=.tmp/poc-home`) — both levels
pass against the installed 0.2.1-rc.5 tree; base `cordis.yml` stayed `[]` after
two reconciles (non-persistence confirmed).

- **Level A (composition, `composeEntries`)**: A1 full restatement lands custom
  nested configs for both rows; A2 nested-id patch `compaction-basic` → warn
  `patch: entry "compaction-basic" not found`, nested values unchanged; A3
  partial restatement (config without `id`/`order` keys) drops those keys →
  proves key-level replacement, full restatement mandatory; A4 even the nested
  group row (`compaction`) is invisible to id-targeted patches.
- **Level B (runtime, real `boot` + `reconcileProfilePatches`)**: synthetic
  profile under `.tmp/poc-profile` (`cordis.yml` = `[]`, `node_modules/@deepseek-ai`
  symlink into the global tree, mirroring the real profiles farm) boots the real
  chain Include → session-projection → agent-preset-registry → preset-standard →
  PresetTree. B1 registry record carries the restated config; B2 preset-tree
  nested rows mounted with custom configs (`tree.resolve("compaction-basic")` /
  `("tool-result-pruner")`); B3 `reconcileProfilePatches` with a second full
  restatement → live fiber restart, replaced registry record + remounted tree
  with new values; B4 nested-id patch appended to the full list stays a no-op.

### Caveats

- The installed `preset-standard` (`NM/dsh-web-app/presets/standard.patch.yml:66-87`)
  already ships exactly `{headroomTokens: 8192, maxTokens: 16384}` and
  `{thresholdChars: 8192, headChars: 4096, tailChars: 1024}`; the PoC therefore
  restates with **different** distinguishable values to prove the override lands.
- The pruner's shipped `DEFAULTS` equal the target pruner values
  (`NM/dsh-compaction-tool-result-pruner/lib/index.js`), so a restatement matching
  them proves nothing on its own.
- Version split: installed 0.2.1-rc.5 `ConfigEditor` has only `edit()`;
  `editRow` exists in the 0.3.x checkout only.
- `compaction-basic` (`NM/dsh-compaction-basic/lib/index.js:801`) injects
  `llm`/`tokenMeter`/`sessions`; the pruner (`:62`) injects `tokenMeter` — both
  PENDING in a minimal PoC, which is exactly the tolerated case above.

## Stage 1: preset-override seam verified on 0.3.0-rc.4

**Verdict: the seam HOLDS on 0.3.0-rc.4** — full `preset-standard` restatement via
`reconcileProfilePatches` lands custom nested configs live and non-persisting,
exactly as on 0.2.1-rc.5. Verified against the throwaway provisioned tree
`.tmp/dsh-versions/0.3.0-rc.4` (pnpm layout; the package farm is
`node_modules/.pnpm/node_modules/@deepseek-ai`, NOT a per-install
`node_modules/@deepseek-ai` like the global 0.2.1 install). Runtime PoC:
`.tmp/preset-override-poc-030.mjs` (adaptation of the 0.2.1 PoC), synthetic
profile `.tmp/poc-profile-030`, isolated home `.tmp/poc-home-030`, run with
nvm node **v24.24.0** (dsh 0.3.x `engines.node: ^24.22.3 || >=26.13.1`; the
shell default node 24.19.0 is below the floor — use 24.24.0). Result: **ALL
PASS** (A1–A5 composition, B1–B5 runtime).

### Seam facts re-verified on 0.3.0-rc.4 sources

Paths below: `H = .tmp/dsh-versions/0.3.0-rc.4/node_modules/.pnpm/node_modules/@deepseek-ai`.

- **`applyPatches` (renamed from `applyEntryPatches`)** — `H/dsh-app-boot/lib/index.js:535-601`.
  Indexing rule unchanged: `entries.set(options.id, ...)` for every entry, recursion
  only `if (options.group && Array.isArray(options.config))` (`mount`, :540-549).
  `preset-standard` is not a group row → nested `compaction-basic` /
  `tool-result-pruner` / nested `compaction` group remain invisible to id-targeted
  patches; the missing-target branch warns `patch: entry %C not found` (:579) and
  skips. Key-level replacement unchanged: `target[key] = value` (:588-591). The
  name-mismatch gate (`patch: name mismatch for %C ... skipping`, :577) exists on
  both versions (also present in 0.2.1) — a restatement must carry the exact
  `name: "@deepseek-ai/dsh-agent-preset"`.
  Internals changed but are consumer-invisible for the seam: the function now
  returns `{data, index: PatchIndex}` (journal routing for the web editor), a patch
  that replaces a **group** row's config gets `ensureIds` (random ids for id-less
  nested rows, :595) — irrelevant here since `preset-standard` is not a group.
- **`composeEntries(layers, warn)`** — exported, same signature; now
  `structuredClone(layers.flat())` + returns `.data` (array of rows, same as 0.2.1).
- **`reconcileProfilePatches(ctx, patches, binName, requiredIds = [])`** — exported
  (`H/dsh-app-boot/lib/index.js:5032`), same positional signature; delegates to
  `recompose(..., withResolution=false)`; returns the **warnings array** (not
  `{warnings}` — `recompose` returns `{warnings}`, :5104; the 0.2.1 wording in the
  section above referred to `recompose`). Emits `app-boot/config-reload` on success
  (:5103). Root-Include requirement unchanged: `bootstrapIncludes.get(ctx)` WeakMap
  (:5001, set during boot's `mountRootInclude`, :5391) → throws
  `${binName}: profile reload requires the root Include entry` otherwise; same
  dsh-app-boot module instance required (realpath identity — the pnpm farm resolves
  to the same real files, so plugin imports and the boot import share one instance).
  Live application is still `entry.update({config: {...includeConfig, patches: prepared}})`
  (:5093-5096); empirically non-persisting (base `cordis.yml` stayed `[]`).
- **Preflight gate unchanged**: `prepareProfilePatches` (:3638) passes patches
  through untouched when `ctx.get("profileContext") === void 0`; in a real launcher
  context the compatibility preflight applies as on 0.2.1 (new in 0.3.x: version
  exemptions via `readProfileVersionExemptions`/`setProfileVersionExemption`, not
  needed for this seam).
- **New in 0.3.x `recompose`** (not exercised by `reconcileProfilePatches`): runtime
  resolution publication (`pluginPackages`/`ProfileRuntimeResolution`,
  `ResolutionRestartRequired` → `restartReason: "package-moved"`) runs only with
  `withResolution=true` (`recomposeProfile`, :5021); dropped-row stop/restore logic
  and `requiredIds` failure judging were added. For the live seam
  (`withResolution=false`) the effective path matches 0.2.1.
- **`boot(binName, absoluteConfigPath, patches, prepare, bareModuleBaseUrl)`** —
  signature unchanged (:5870).
- **Preset row shape** — `H/dsh-web-app/presets/standard.patch.yml:5-6` still
  inserts `{id: preset-standard, name: '@deepseek-ai/dsh-agent-preset', config:
  {id: standard, order: 1, plugins: [...]}}` via the bundle patch (declared in
  `dsh-web-app/package.json` `dsh.bundle.patch`). **The preset grew on 0.3.x**:
  the plugins list now also carries `persona`, `agent-instructions`, `time-context`,
  the `tool-*` rows, a `planning` group and a `delegation` group, and
  `skill-filesystem` whose `customSkillDirs` uses a `!!js` expression referencing
  `baseUrl`. The `compaction` group (:69-84) keeps the same shape
  (`isolate: {compaction, toolResultPruner}`, rows `compaction-basic`,
  `command-compact`, `tool-result-pruner`); shipped `compaction-basic` carries NO
  config (defaults `headroomTokens: 65536`/`maxTokens: 65536` — the 8192/16384
  values seen on 0.2.1 were the user's local edit), and the pruner ships exactly
  `{thresholdChars: 8192, headChars: 4096, tailChars: 1024}` (= target values).
  **Implementation consequence**: a hand-written full restatement must restate ALL
  plugin rows (including `!!js` tags) or the preset loses rows — prefer restating
  programmatically from the live `entry.options.config` (mutate the two nested rows,
  re-emit the complete patch list), which is also what `ConfigEditor` does.
- **Config-editor path** — `H/dsh-config-editor/lib/index.js`: `entries()` filter
  unchanged (:41-42, parent fiber entry id `include`), `edit()` still present
  (:115), plus NEW `editRow()` (:129), `insert()` and `remove()`; it persists via
  the profile patch YAML and reconciles with
  `reconcileProfilePatches(root, patches, "dsh", requiredIds)` (:251). `preset-standard`
  remains addressable through `entries()` exactly as on 0.2.1.
- **`dsh-agent-preset`** (`H/dsh-agent-preset/lib/index.js`, 29 lines) — unchanged:
  `inject: ["agentPresets"]`, `EntryGroup.key`, `Service.init → register(config)`;
  Config schema `{id, name, description, order, plugins}`.
  **`dsh-agent-preset-registry`** — record shape unchanged (`definitions` Map,
  `record.generation.mount.tree`, `record.broken`, duplicate-id throw), but it now
  injects `["loader", "sessionProjections", "agents"]` (:481-485) — `agents`
  (from `dsh-agent`) is NEW vs 0.2.1; `agents` is only used for session locking
  (:838), not during register/mount.

### PoC evidence (0.3.0-rc.4)

`.tmp/preset-override-poc-030.mjs`, run
`DSH_HOME=$PWD/.tmp/poc-home-030 ~/.nvm/versions/node/v24.24.0/bin/node .tmp/preset-override-poc-030.mjs`
→ ALL PASS:

- A1 full restatement lands `{headroomTokens: 8192, maxTokens: 16384}` + pruner
  target config into the nested rows (composeEntries, 0 warnings).
- A2 nested-id patch (`compaction-basic`) → `patch: entry "compaction-basic" not
  found` warning, values unchanged (silent no-op).
- A3 partial restatement drops `id`/`order` → full restatement mandatory.
- A4 nested group row (`compaction`) also invisible to id-targeted patches.
- A5 (new check) wrong `name` on the patch → `name mismatch ... skipping`, baseline
  kept — the name gate must be satisfied by the restatement.
- B1 boot mounts `preset-standard`; registry record carries restated config.
- B2 preset tree nested rows mounted with custom configs (the goal).
- B3 `reconcileProfilePatches` full-list restatement with VARIANT values → registry
  record replaced (fiber restart), remounted tree carries VARIANT + pruner variant.
- B4 nested-id patch appended to the complete list stays a no-op at runtime.
- B5 base `cordis.yml` stayed `[]` after two reconciles (non-persisting seam).

PoC fixture differences vs the 0.2.1 PoC (support chain, not seam): the 0.3.x
registry needs `agents`, so the synthetic profile inserts
`dsh-session-data-persisted` (the mountable provider — `dsh-session-data` itself is
a namespace package with NO default export and "failed to import" as a plugin row),
`dsh-session-projection`, `dsh-agent`, then `agent-preset-registry`, `preset-standard`.

### Differences the plugin implementation must handle on 0.3.x

1. Node floor `^24.22.3 || >=26.13.1` — repo toolchain nvm 24.24.0 is fine; the
   global default 24.19.0 is not.
2. The shipped `standard` preset is larger (persona/planning/delegation groups,
   `!!js` expressions) — never hand-maintain a YAML restatement; derive it from the
   live entry config.
3. `reconcileProfilePatches` returns the warnings **array** (same on both versions;
   `recompose` returns `{warnings}`) — do not destructure `{warnings}` from it.
4. `recompose` gained runtime-resolution machinery, but `reconcileProfilePatches`
   (`withResolution=false`) does not use it; no new required args.
5. The web editor gained `editRow`/`insert`/`remove` alongside `edit` — if the
   plugin mirrors editor behavior, `editRow` is the 0.3.x counterpart for
   switched-off/failed rows.
6. Registry service chain grew (`agents` injection) — irrelevant for the patch seam
   itself, but relevant for any minimal-host test harness (see PoC fixture note).
