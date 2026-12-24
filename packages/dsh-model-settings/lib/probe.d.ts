import type { ModelEntry } from './props.ts';
/** A minimal fetch seam so the listing fetch is testable without touching the network. */
export interface Fetcher {
    fetch(input: string, init?: RequestInit): Promise<Response>;
}
/** Options for a single listing fetch. */
export interface FetchModelsOptions {
    /** Bearer key from the route's `apiKeyEnv`; absent means unauthenticated. */
    apiKey?: string;
    /** Abort after this many milliseconds; defaults to the module timeout. */
    timeoutMs?: number;
}
/**
 * Fetch the `/v1/models` listing for one route. A single GET returns every model
 * with its `status.preset`; v1 parses those presets for context sizes. Every
 * failure — network error, timeout, non-2xx, oversized or malformed reply — throws
 * a descriptive Error so the caller can see exactly what went wrong (the watcher's
 * .catch logs it); no silent nulls.
 * @param fetcher - the injected fetch seam (production: global fetch).
 * @param baseURL - the route's endpoint base.
 * @param options - optional Bearer key and timeout.
 * @returns the listing entries; throws on any failure.
 */
export declare function fetchModels(fetcher: Fetcher, baseURL: string, options?: FetchModelsOptions): Promise<ModelEntry[]>;
