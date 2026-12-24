/**
 * The /global-queue host RPC channel: one prefix route on the host web server
 * serving the queue's list/add/reorder/editText/remove endpoints over the dsh
 * client-request wire shape. Each request answers one server-response envelope
 * whose `result` is the dsh carrier's `{ ok, value }` / `{ ok, error }` shape;
 * payload-validation failures and the store's throws become `ok: false` results.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { QueueStore } from './queue/store.ts';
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
/**
 * Mount the /global-queue prefix route; returns the route's unregister.
 * `onAdd` wakes the watcher after a successful `add` so a freshly queued item
 * starts even when no live agent would fire an `agent/status` event.
 */
export declare function mountChannel(store: QueueStore, webServer: WebServerRegistry, onAdd: () => void): () => void;
