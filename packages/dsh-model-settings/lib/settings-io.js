/**
 * Reading and writing the `llm-pi-ai` settings section. This module is the only
 * place that knows the on-disk shape of a route's models; it depends on the
 * injected {@link SettingsStore} (SOLID) so orchestration never touches the dsh
 * settings seam directly. The store is constructed in the composition root.
 */
/** Wire protocols that can serve llama.cpp `/props`; a route naming one is a candidate. */
const CANDIDATE_APIS = new Set(['openai-completions', 'llama.cpp']);
/**
 * Structural candidate rule (§3.1): the route names an openai-compatible or
 * llama.cpp protocol and has a non-empty baseURL. Confirmation (that the endpoint
 * really serves `/props`) is decided later by the probe, not here.
 * @param route - the profile to judge; absent means it is not a candidate.
 */
export function isCandidateRoute(route) {
    if (route === undefined)
        return false;
    const api = route.api;
    const baseURL = route.baseURL;
    return typeof api === 'string' && CANDIDATE_APIS.has(api) && typeof baseURL === 'string' && baseURL.length > 0;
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
export function planContextWindowWrite(models, modelId, rounded) {
    const index = models.findIndex(m => m.id === modelId);
    if (index === -1)
        return { models: [...models, { id: modelId, contextWindow: rounded }], changed: true };
    const existing = models[index];
    if (existing !== undefined && typeof existing.contextWindow === 'number' && existing.contextWindow > 0) {
        return { models: [...models], changed: false };
    }
    const next = models.map((m, i) => (i === index ? { ...m, contextWindow: rounded } : m));
    return { models: next, changed: true };
}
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
export function planContextWindowOverwrite(models, modelId, value) {
    const index = models.findIndex(m => m.id === modelId);
    if (index === -1)
        return { models: [...models, { id: modelId, contextWindow: value }], changed: true };
    const existing = models[index];
    if (existing !== undefined && existing.contextWindow === value)
        return { models: [...models], changed: false };
    const next = models.map((m, i) => (i === index ? { ...m, contextWindow: value } : m));
    return { models: next, changed: true };
}
/** True for two modality lists that hold the same entries, order-insensitive. */
function sameModalitySet(a, b) {
    const sortedA = [...a].sort();
    const sortedB = [...b].sort();
    return sortedA.length === sortedB.length && sortedA.every((m, i) => m === sortedB[i]);
}
/**
 * Plan how one model's `input` list changes when the caller explicitly asks to
 * replace it (the vision checkbox's save path). Unlike {@link planContextWindowWrite},
 * a stored list is NOT a user override here — it is overwritten; a stored list
 * that already holds the same set needs no write. An absent entry is created as
 * `{ id, input }`. @param models - the route's current models list.
 * @param modelId - the model to replace the list for.
 * @param input - the modality list to store.
 */
export function planInputOverwrite(models, modelId, input) {
    const index = models.findIndex(m => m.id === modelId);
    if (index === -1)
        return { models: [...models, { id: modelId, input: [...input] }], changed: true };
    const existing = models[index];
    if (existing !== undefined && Array.isArray(existing.input) && sameModalitySet(existing.input, input)) {
        return { models: [...models], changed: false };
    }
    const next = models.map((m, i) => (i === index ? { ...m, input: [...input] } : m));
    return { models: next, changed: true };
}
/** True when a thrown error is a settings revision conflict. */
function isConflict(err) {
    return err instanceof Error && err.code === 'SETTINGS_CONFLICT';
}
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
export async function persistModels(store, routeId, modelId, rounded) {
    let retried = false;
    for (;;) {
        const { value, revision } = store.read();
        const route = value.providers?.[routeId];
        if (route === undefined)
            return; // the route is not in the section; skip quietly
        const models = Array.isArray(route.models) ? [...route.models] : [];
        const plan = planContextWindowWrite(models, modelId, rounded);
        if (!plan.changed)
            return; // a user override stands, or the value is already correct
        try {
            await store.setRouteModels(routeId, plan.models, revision);
            return;
        }
        catch (err) {
            if (isConflict(err) && !retried) {
                retried = true;
                continue; // re-read and retry once
            }
            throw err;
        }
    }
}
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
export async function persistContextWindow(store, routeId, modelId, value) {
    let retried = false;
    for (;;) {
        const { value: section, revision } = store.read();
        const route = section.providers?.[routeId];
        if (route === undefined)
            return; // the route is not in the section; skip quietly
        const models = Array.isArray(route.models) ? [...route.models] : [];
        const plan = planContextWindowOverwrite(models, modelId, value);
        if (!plan.changed)
            return; // the value is already stored
        try {
            await store.setRouteModels(routeId, plan.models, revision);
            return;
        }
        catch (err) {
            if (isConflict(err) && !retried) {
                retried = true;
                continue; // re-read and retry once
            }
            throw err;
        }
    }
}
//# sourceMappingURL=settings-io.js.map