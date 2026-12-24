/** ddgs result item as emitted by `ddgs-search.py`. */
export interface DdgsItem {
    href: string;
    title?: string;
    body?: string;
}
export interface RunnerResult {
    items: DdgsItem[];
}
export interface SearchParams {
    query: string;
    backend: string;
    maxResults: number;
    /** Host-side cancellation (forwarded from the WebSearchProvider signal). */
    signal?: AbortSignal | undefined;
}
export interface RunnerOptions {
    venvDir: string;
    ddgsVersion: string;
    scriptPath: string;
    /** Per-search subprocess timeout, ms. */
    timeoutMs: number;
}
/** Injected process launcher; the default wraps child_process.spawn. */
export type Spawner = (cmd: string, args: string[], options: {
    signal?: AbortSignal;
}) => Promise<{
    code: number;
    stdout: string;
    stderr: string;
}>;
export interface DdgsRunner {
    search(params: SearchParams): Promise<RunnerResult>;
}
/** The ddgs-search.py shipped at the package root (one level above lib/ or src/). */
export declare const DEFAULT_SCRIPT_PATH: string;
export declare function createRunner(options: RunnerOptions, spawner?: Spawner): DdgsRunner;
