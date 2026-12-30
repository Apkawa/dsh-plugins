/**
 * The compaction-fix plugin, host face. The compaction overrides ship as a
 * boot patch (`patches/preset-standard.patch.yml`, declared via
 * `dsh.bundle.patch`) that restates the standard preset's roster with the
 * compaction config overrides before any entity mounts, so the preset comes
 * up with the fixed config from the start. The runtime half is a read-only
 * observable: it scans the cordis store for the mounted `compaction` engine
 * and reports its effective config on stderr once — the line the e2e boot
 * lane asserts.
 *
 * The fix constants live in the plugin's own config (inserted by
 * `cordis.patch.yml`): `apply` resolves them with the defaults below and, once
 * the mounted engine is found, reports a drift line when the mounted values
 * differ — the preset restatement is a static mirror of this config (bundle
 * patches do not interpolate each other), so editing one file without the
 * other shows up here instead of silently.
 */
import { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
export declare const name = "compaction-fix";
/** The observable reads `ctx.reflect` (mixed onto every context), so no inject is declared (sanity.test.ts pins `inject` to `[]`). */
export declare const inject: string[];
export interface Config {
    /** Headroom budget restated into `compaction-basic` (default 8192). */
    headroomTokens?: number;
    /** Summarization output cap restated into `compaction-basic` (default 32768). */
    maxTokens?: number;
}
export declare const Config: z<Config>;
/** Default headroom budget when the plugin config omits `headroomTokens`. */
export declare const DEFAULT_HEADROOM_TOKENS = 8192;
/** Default summarization cap when the plugin config omits `maxTokens`. */
export declare const DEFAULT_MAX_TOKENS = 32768;
/** The fix constants resolved from the plugin config (defaults applied). */
export interface ResolvedFixConfig {
    headroomTokens: number;
    maxTokens: number;
}
/**
 * Resolve the plugin's fix constants from its config, filling omitted fields
 * with the shipped defaults (the values `cordis.patch.yml` inserts).
 *
 * @param config - the plugin config as delivered by the loader (may be empty).
 * @returns the effective headroom/maxTokens pair.
 */
export declare function resolveFixConfig(config?: Config): ResolvedFixConfig;
/**
 * The drift line when the mounted engine reads back different fix constants
 * than the plugin config resolved — the preset restatement was edited without
 * the plugin config (or vice versa). Absent when both agree.
 *
 * @param expected - the fix constants resolved from the plugin config.
 * @param mounted - the mounted engine's effective config.
 * @returns the stderr line, or `undefined` when there is no drift.
 */
export declare function configDriftLine(expected: ResolvedFixConfig, mounted: MountedCompactionConfig): string | undefined;
/** The mounted compaction engine's effective config as far as the observable reads it (`ResolvedConfig` subset). */
export interface MountedCompactionConfig {
    thresholdRatio: number;
    headroomTokens: number;
    maxTokens: number;
}
/**
 * The pressure threshold the mounted config yields for the reference window:
 * floor(min(W × thresholdRatio, W − headroomTokens)) — the binding term of
 * the compaction-basic budget math at W = 100000 (reserved completion tokens
 * are not part of the reference figure).
 *
 * @param thresholdRatio - the mounted request-pressure fraction (default 0.8).
 * @param headroomTokens - the mounted verbatim headroom budget.
 * @returns the reference threshold in tokens.
 */
export declare function referenceThresholdTokens(thresholdRatio: number, headroomTokens: number): number;
/**
 * The boot-output observable line. Echoes the MOUNTED values rather than fix
 * constants: a patch that failed to land reads back as a different line and
 * fails the e2e assertion — that deviation is the evidence.
 *
 * @param config - the mounted engine's effective config.
 * @returns the stderr line.
 */
export declare function mountedCompactionConfigLine(config: MountedCompactionConfig): string;
/**
 * Starts the store-scan observable; the returned disposer clears the scan
 * when the plugin row is disposed first. Once the mounted engine is found it
 * writes the mounted-config line, plus a drift line when the mounted fix
 * constants differ from the ones resolved from this plugin's config.
 */
export declare function apply(ctx: Context, config?: Config): () => void;
