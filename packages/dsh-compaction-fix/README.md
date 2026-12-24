# @apkawa/dsh-compaction-fix

Host-side Cordis plugin that fixes dsh's automatic compaction threshold: on
boot it restates the profile's `preset-standard` row with lower compaction
thresholds (`compaction-basic` headroom/max tokens and the tool-result
pruner's char thresholds), applied through dsh's no-save reconcile seam.

## Setup

1. `pnpm build` — compiles `src/` → `lib/` (tsc, no bundler).
2. Link into a profile:

   ```sh
   dsh plugin --profile web add /path/to/packages/dsh-compaction-fix
   ```

3. Restart `dsh web` (host-side plugin: a full restart is required, not a
   page reload).

## Migration / removing the manual preset edit

If you previously hand-edited the installed preset file
`node_modules/@deepseek-ai/dsh-web-app/presets/standard.patch.yml` (raising the
`compaction-basic` headroom/max tokens) as a stopgap, this plugin supersedes
that edit: on boot (validated on dsh 0.2.x and 0.3.x) it restates the standard
preset's compaction config with lower thresholds — `compaction-basic`
headroomTokens 8192 / maxTokens 16384 and the tool-result pruner's thresholdChars
8192 / headChars 4096 / tailChars 1024 — through dsh's no-save reconcile seam.
Restore that file to its shipped state (or reinstall `@deepseek-ai/dsh-web-app`)
and let the plugin own the override:

- The hand edit lives inside `node_modules`, so it is fragile: package updates
  and reinstalls silently drop it.
- The plugin re-applies its override live at every boot (no-save path) and
  survives preset updates.

## Tests

- `pnpm test` — unit tests (`tests/unit/server/**`; plugin identity plus the
  patch-list builder contract).
- `pnpm typecheck` — strict tsc over `src/`.

## Development

See [AGENTS.md](./AGENTS.md) for project structure and
[../../AGENTS.md](../../AGENTS.md) for repo-wide principles.