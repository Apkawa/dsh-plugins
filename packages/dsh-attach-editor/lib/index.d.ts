/**
 * The attach-editor plugin, host face. The row exists so the browser half can
 * register the "Annotate image" right-sidebar tab; the host keeps only the
 * scratch directory that later stages write staged edit artifacts into.
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
export declare const name = "attach-editor";
export interface Config {
    scratchDir: string;
}
export declare const Config: z<Config>;
/**
 * Activate the row. Nothing is mounted yet — the attachment-replacement host
 * half arrives with the rail stage.
 * @param _ctx - the host plugin context (unused this stage).
 * @param config - the validated row config.
 */
export declare function apply(_ctx: Context, config: Config): Promise<() => void>;
