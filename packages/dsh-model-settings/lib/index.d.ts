/**
 * The model-settings plugin, node half. It is the composition root: it wires the
 * tested modules (probe, settings-io, autofill) to the dsh seams — observing the
 * `llm-pi-ai` section to autofill new models' contextWindow and serving the
 * `/model-settings` RPC channel the browser card calls (the settings card itself is
 * registered client-side). It computes nothing itself; every rule lives in a
 * module that is unit-tested on its own.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Context } from '@deepseek-ai/cordis';
import { type Fetcher } from './probe.ts';
import { type SettingsStore } from './settings-io.ts';
export declare const name = "model-settings";
/**
 * The one RPC result shape the client unwraps. Errors follow the dsh carrier's
 * closed-code contract (code + message + required details): a non-conformant
 * result fails the carrier's validation and reaches the client as raw zod issues.
 */
type RpcResult = {
    ok: true;
    value: unknown;
} | {
    ok: false;
    error: {
        code: string;
        message: string;
        details: Record<string, unknown>;
    };
};
/** One prefix route the host web server dispatches; the handler owns the full response lifecycle. */
interface WebRoute {
    kind: 'prefix';
    path: string;
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}
/** The host web server's route registry, as this plugin consumes it. */
interface WebServerRegistry {
    register(route: WebRoute): () => void;
}
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The host web server's route registry. */
        webServer: WebServerRegistry;
    }
}
/** The hmr service's transaction handle, as this plugin consumes it. */
type HmrFacade = {
    executing?: {
        exit(fn: () => void): void;
    };
};
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** The host hmr service's transaction handle. */
        hmr?: HmrFacade;
    }
}
/** The RPC handler for the `/model-settings` channel; every failure becomes an `ok:false` result. Exported so its endpoints are unit-testable. */
export declare function makeRpcHandler(store: SettingsStore, fetcher?: Fetcher): (endpoint: string, payload: unknown) => Promise<RpcResult>;
export declare function apply(ctx: Context): void;
export {};
