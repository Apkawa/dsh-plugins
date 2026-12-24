/**
 * The compaction-fix plugin, host face. The compaction overrides ship as a
 * boot patch (`patches/preset-standard.patch.yml`, declared via
 * `dsh.bundle.patch`) that restates the standard preset's roster with the
 * compaction config overrides before any entity mounts, so the preset comes
 * up with the fixed config from the start. The runtime half is a read-only
 * observable: it scans the cordis store for the mounted `compaction` engine
 * and reports its effective config on stderr once — the line the e2e boot
 * lane asserts.
 */
import { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
export declare const name = "compaction-fix";
/** The observable reads `ctx.reflect` (mixed onto every context), so no inject is declared (sanity.test.ts pins `inject` to `[]`). */
export declare const inject: string[];
export interface Config {
}
export declare const Config: z<Config>;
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
/** Starts the store-scan observable; the returned disposer clears the scan when the plugin row is disposed first. */
export declare function apply(ctx: Context): () => void;
