/**
 * The ghl plugin, host face. The GitHub issue provider, its TTL/budget cache,
 * and the /ghl RPC route are composed in `apply`.
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type WebServerRegistry } from './rpc.ts';
export declare const name = "ghl";
/** The host services this plugin's apply reads; declared so `ctx.<name>` resolves in `apply`. */
export declare const inject: string[];
/** The plugin config (empty in this stage). */
export interface Config {
}
export declare const Config: z<Config>;
/** The workspace registry seam (`ctx.workspaceRegistry`), as this plugin consumes it. */
interface WorkspaceRegistrySeam {
    list(): readonly {
        path: string;
    }[];
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The host web server's route registry. */
        webServer: WebServerRegistry;
        /** The registered workspaces (this plugin reads `workspaceRegistry.list()`). */
        workspaceRegistry: WorkspaceRegistrySeam;
    }
}
export declare function apply(ctx: Context): void;
export {};
