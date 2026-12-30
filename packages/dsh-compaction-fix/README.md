# @apkawa/dsh-compaction-fix

Host-side Cordis plugin that fixes dsh's automatic compaction threshold: it
ships a boot patch (`dsh.bundle.patch` → `patches/preset-standard.patch.yml`)
that restates the standard preset's `preset-standard` row with lower compaction
thresholds (`compaction-basic` headroom/max tokens and the tool-result
pruner's char thresholds). The patch is applied at profile load, before the
preset mounts, so the mounted compaction service carries the fixed config from
the start; a boot observable reports the mounted config on stderr.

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
headroomTokens 8192 / maxTokens 32768 and the tool-result pruner's thresholdChars
8192 / headChars 4096 / tailChars 1024 — via a bundle patch applied at profile
load, before the preset mounts. Restore that file to its shipped state (or
reinstall `@deepseek-ai/dsh-web-app`) and let the plugin own the override:

- The hand edit lives inside `node_modules`, so it is fragile: package updates
  and reinstalls silently drop it.
- The plugin owns its override inside its own package and re-applies it at
  every boot, so dsh reinstalls do not drop it.

## Tests

- `pnpm test` — unit tests (`tests/unit/server/**`; plugin identity, threshold
  arithmetic, and the observable line format).
- `pnpm typecheck` — strict tsc over `src/`.
- `pnpm test:e2e` — live boot lane over the dsh version matrix; asserts the
  mounted-config observable line (`tests/e2e/server/boot.test.ts`).

## Development

See [AGENTS.md](./AGENTS.md) for project structure and
[../../AGENTS.md](../../AGENTS.md) for repo-wide principles.