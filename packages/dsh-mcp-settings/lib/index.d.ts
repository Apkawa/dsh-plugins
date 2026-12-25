/**
 * The mcp-settings plugin, host face: the composition root. It feature-detects
 * the configEditor row ops (0.3.x) against the profile patch file fallback
 * (both versions), builds the tested servers store over the chosen path, and
 * serves the /mcp-settings RPC channel the browser halves call. It computes
 * nothing itself; every rule lives in a module that is unit-tested on its own.
 */
import type { Context } from '@deepseek-ai/cordis';
import { type WebServerRegistry } from './rpc.ts';
export declare const name = "mcp-settings";
/** No static services: `apply` reads both seams through dynamic `ctx.inject`. */
export declare const inject: string[];
/** The Loader row entry as the host row ops consume it; the adapter reads id/name/config/disabled. */
type EditorEntry = {
    options: {
        id: string;
        name: string;
        config?: Record<string, unknown> | undefined;
        disabled?: boolean | null | undefined;
    };
};
/** The configEditor seam as this plugin consumes it: documentPath on both matrix versions, row ops on 0.3.x only. */
interface ConfigEditorSeam {
    documentPath: string;
    entries(): EditorEntry[];
    configuration(): Array<{
        entry: EditorEntry;
    }>;
    insert?(row: {
        id: string;
        name: string;
        config: Record<string, unknown>;
    }): Promise<void>;
    editRow?(entry: EditorEntry, change: (current: Record<string, unknown>, inherited: Record<string, unknown>) => Record<string, unknown>): Promise<void>;
    remove?(entry: EditorEntry): Promise<void>;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The host web server's route registry. */
        webServer: WebServerRegistry;
        /** The host config editor seam. */
        configEditor: ConfigEditorSeam;
    }
}
export declare function apply(ctx: Context): void;
export {};
