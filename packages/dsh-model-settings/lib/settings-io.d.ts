/**
 * Reading and writing the `llm-pi-ai` settings section. This module is the only
 * place that knows the on-disk shape of a route's models; it depends on the
 * injected {@link SettingsStore} (SOLID) so orchestration never touches the dsh
 * settings seam directly. The store is constructed in the composition root.
 */
/** One entry of a route's `models` list. `id`, `contextWindow`, and `input` are ours; the rest are preserved opaquely. */
export interface LlmModelEntry {
    id: string;
    /** Context capacity; a positive integer once set by the user or by us. */
    contextWindow?: number;
    /** Input modalities (`text`, `image`); set by the UI checkbox or autofill. An empty list means absent. */
    input?: string[];
    /** Fields we do not model (name, maxTokens, …) are carried through unchanged. */
    [key: string]: unknown;
}
/** A route profile under `providers`; we only read `api`/`baseURL` and write `models`. */
export interface LlmRouteProfile {
    /** Wire protocol; a candidate is one of the openai-compatible or llama.cpp spellings. */
    api?: string;
    /** Endpoint base; required for a route to be probed at all. */
    baseURL?: string;
    /** Credential reference (env var name); never written back, so it is not modeled here. */
    apiKeyEnv?: string;
    models?: LlmModelEntry[];
    [key: string]: unknown;
}
/** The `llm-pi-ai` settings section we read and patch. */
export interface LlmSection {
    providers?: Record<string, LlmRouteProfile>;
}
/**
 * The settings seam this module writes through. The composition root adapts the
 * dsh `ctx.settings` service to it; tests supply an in-memory double.
 */
export interface SettingsStore {
    /** Read the current section and its monotonic revision. */
    read(): Readonly<{
        value: LlmSection;
        revision: number;
    }>;
    /**
     * Replace one route's models list, refusing a stale revision. A concurrent
     * write rejects with an error whose `code` is `SETTINGS_CONFLICT`.
     */
    setRouteModels(routeId: string, models: readonly LlmModelEntry[], expectedRevision: number): Promise<void>;
}
/**
 * Structural candidate rule (§3.1): the route names an openai-compatible or
 * llama.cpp protocol and has a non-empty baseURL. Confirmation (that the endpoint
 * really serves `/props`) is decided later by the probe, not here.
 * @param route - the profile to judge; absent means it is not a candidate.
 */
export declare function isCandidateRoute(route: LlmRouteProfile | undefined): boolean;
/** The outcome of planning one model's contextWindow write. */
export interface PlanResult {
    /** The next models list (a copy; input is never mutated). */
    models: LlmModelEntry[];
    /** Whether a write is needed at all; false means a user override stands or the value is already correct. */
    changed: boolean;
}
/**
 * Plan how one model's `contextWindow` changes, without touching the store. A
 * model absent from the list is created as `{ id, contextWindow }`; an existing
 * entry with no usable (nonzero) contextWindow is filled; an entry that already
 * carries a positive contextWindow is left untouched — that is the user's override.
 * @param models - the route's current models list.
 * @param modelId - the model to size.
 * @param rounded - the floored n_ctx to write.
 */
export declare function planContextWindowWrite(models: readonly LlmModelEntry[], modelId: string, rounded: number): PlanResult;
/**
 * Plan how one model's `contextWindow` changes when the caller explicitly asks
 * to replace the stored value (the settings UI's refresh/save path). Unlike
 * {@link planContextWindowWrite}, an existing positive contextWindow is NOT a
 * user override here — it is overwritten. A missing entry is created; a value
 * that already matches needs no write.
 * @param models - the route's current models list.
 * @param modelId - the model to replace the value for.
 * @param value - the contextWindow to store.
 */
export declare function planContextWindowOverwrite(models: readonly LlmModelEntry[], modelId: string, value: number): PlanResult;
/**
 * Plan how one model's `input` list changes when the caller explicitly asks to
 * replace it (the vision checkbox's save path). Unlike {@link planContextWindowWrite},
 * a stored list is NOT a user override here — it is overwritten; a stored list
 * that already holds the same set needs no write. An absent entry is created as
 * `{ id, input }`. @param models - the route's current models list.
 * @param modelId - the model to replace the list for.
 * @param input - the modality list to store.
 */
export declare function planInputOverwrite(models: readonly LlmModelEntry[], modelId: string, input: readonly string[]): PlanResult;
/**
 * Write one model's contextWindow through the store with revision fencing. Reads
 * the section, plans the write, and persists it; on a single `SettingsConflictError`
 * it re-reads and retries once, then gives up. A route that is absent from the
 * section, or a value already held as a user override, is skipped quietly. Any
 * other error — including a second conflict or a schema rejection — propagates.
 * @param store - the injected settings seam.
 * @param routeId - the provider route key to write under.
 * @param modelId - the model to size.
 * @param rounded - the floored n_ctx to write.
 */
export declare function persistModels(store: SettingsStore, routeId: string, modelId: string, rounded: number): Promise<void>;
/**
 * Explicitly replace one model's `contextWindow` through the store with
 * revision fencing. Unlike {@link persistModels}, an existing positive value is
 * overwritten — this is a deliberate user act (the settings UI's refresh/save),
 * not the autofill path. On a single `SettingsConflictError` it re-reads and
 * retries once, then gives up. A route that is absent from the section, or a
 * value already stored, is skipped quietly; any other error propagates.
 * @param store - the injected settings seam.
 * @param routeId - the provider route key to write under.
 * @param modelId - the model to replace the value for.
 * @param value - the contextWindow to store.
 */
export declare function persistContextWindow(store: SettingsStore, routeId: string, modelId: string, value: number): Promise<void>;
