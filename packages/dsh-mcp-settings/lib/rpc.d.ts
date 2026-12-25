/**
 * The /mcp-settings host RPC channel: one prefix route on the host web server
 * serving the MCP servers store's list/add/update/remove/toggle endpoints over
 * the dsh client-request wire shape. The pure handler factory is unit-tested on
 * its own (tests/unit/server/rpc.test.ts); the route plumbing mirrors the
 * proven ghl/model-settings channel shape.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { type ServersStore } from './servers-store.ts';
/**
 * The handler's closed error-code union: the two store validation codes plus
 * the generic pair (route dispatch and unexpected failures). Both matrix
 * versions validate the carrier's `code` as a plain string, so this union is
 * plugin-local; `details` stays a required record in every result.
 */
export type McpSettingsErrorCode = 'INVALID_SERVER_NAME' | 'DUPLICATE_SERVER_NAME' | 'NOT_FOUND' | 'INTERNAL';
/** The one RPC result shape the client unwraps (the dsh carrier's contract). */
export type RpcResult = {
    ok: true;
    value: unknown;
} | {
    ok: false;
    error: {
        code: McpSettingsErrorCode;
        message: string;
        details: Record<string, unknown>;
    };
};
/**
 * The pure endpoint dispatch: list/add/update/remove/toggle to the store, every
 * failure wrapped in the carrier. Mutations answer `null` (the client re-reads
 * the list); the store validates names and uniqueness and throws `ServersStoreError`.
 */
export declare function createMcpSettingsHandler(store: ServersStore): (endpoint: string, payload: unknown) => Promise<RpcResult>;
/** One prefix route the host web server dispatches; the handler owns the full response lifecycle. */
export interface WebRoute {
    kind: 'prefix';
    path: string;
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}
/** The host web server's route registry, as this plugin consumes it. */
export interface WebServerRegistry {
    register(route: WebRoute): () => void;
}
/** Mount the /mcp-settings prefix route; returns the route's unregister. */
export declare function mountChannel(store: ServersStore, webServer: WebServerRegistry): () => void;
