/**
 * The /ghl host RPC channel: one prefix route on the host web server serving
 * the issue integration's detectRepo/listIssues/getIssue endpoints over the
 * dsh client-request wire shape. Each request answers one server-response
 * envelope whose `result` is the dsh carrier's `{ ok, value }` /
 * `{ ok, error }` shape; payload-validation failures and the provider's
 * throws become `ok: false` results.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { type BaseIssue, type RepoRef } from './issues.ts';
import type { DetectionResult } from './repo.ts';
/** The one RPC result shape the client unwraps (the dsh carrier's contract). */
export type RpcResult = {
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
export interface WebRoute {
    kind: 'prefix';
    path: string;
    handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>;
}
/** The host web server's route registry, as this plugin consumes it. */
export interface WebServerRegistry {
    register(route: WebRoute): () => void;
}
/** The channel's dependencies: the issue provider (with its cache's `clear`) and the repo detector. */
export interface RpcDeps {
    issue: BaseIssue & {
        clear(repo: RepoRef): void;
    };
    getRepo: (payload: unknown) => Promise<DetectionResult>;
}
/**
 * Mount the /ghl prefix route; returns the route's unregister.
 */
export declare function mountChannel(deps: RpcDeps, webServer: WebServerRegistry): () => void;
/** The endpoint after the channel prefix; undefined for non-endpoint pathnames. */
export declare function endpointFromPath(pathname: string): string | undefined;
/** One request into the channel: validate the envelope, then dispatch to the deps. */
export declare function handleRequest(deps: RpcDeps, req: IncomingMessage, res: ServerResponse): Promise<void>;
/** The pure, unit-testable endpoint dispatch. */
export declare function makeRpcHandler(deps: RpcDeps): (endpoint: string, payload: unknown) => Promise<RpcResult>;
