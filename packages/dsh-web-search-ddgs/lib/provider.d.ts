import type { WebSearchProvider, WebSearchRequest, WebSearchResult } from '@deepseek-ai/dsh-web';
import type { DdgsRunner } from './runner.ts';
export declare const PROVIDER_ID = "ddgs";
export declare const DEFAULT_BACKEND = "duckduckgo";
export declare const DEFAULT_MAX_RESULTS = 8;
export declare const DEFAULT_TIMEOUT_MS = 30000;
export interface DdgsSearchProviderOptions {
    runner: DdgsRunner;
    venvDir: string;
    backend: string;
    maxResults: number;
}
/**
 * A ddgs-backed `WebSearchProvider`. Searches are serialized through an
 * internal queue: the tool fires up to four queries concurrently, and rapid
 * bursts trip the active backend's rate limits (see research notes).
 */
export declare class DdgsSearchProvider implements WebSearchProvider {
    private readonly options;
    readonly id = "ddgs";
    private queue;
    constructor(options: DdgsSearchProviderOptions);
    /** Cheap local check, no network: the venv exists, or uv can provision it. */
    available(): boolean;
    search(request: WebSearchRequest, signal?: AbortSignal): Promise<WebSearchResult>;
}
