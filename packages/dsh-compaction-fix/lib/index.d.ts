/**
 * The compaction-fix plugin, host face. Fixes dsh's automatic compaction
 * threshold by restating the active profile's `preset-standard` row with the
 * nested compaction config overrides (full restatement in place, applied
 * through the dsh-app-boot reconcile seam — the same no-save path the web
 * config editor uses).
 */
import { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
export declare const name = "compaction-fix";
/** The fix reads the live patch list through the loader service without declaring an inject (sanity.test.ts pins `inject` to `[]`). */
export declare const inject: string[];
export interface Config {
}
export declare const Config: z<Config>;
/** Top-level profile patch row; `config` stays opaque and other row keys (group, isolate, ...) pass through untouched at runtime. */
export interface PatchRow {
    id: string;
    name: string;
    config?: unknown;
}
/**
 * Builds the complete top-level patch list with the compaction overrides
 * restated in place. Profile patches are key-level wholesale replacements and
 * id-targeted patches cannot see rows nested inside the preset config, so the
 * `preset-standard` row is restated with its FULL config; every other row is
 * carried through untouched and in order. Returns the input unchanged when the
 * preset row is missing or its name is not the agent-preset plugin.
 */
export declare function buildCompactionPatchList(rows: PatchRow[]): PatchRow[];
export declare function apply(ctx: Context, config: Config): void;
