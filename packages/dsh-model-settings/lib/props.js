/** True for a plain object (not null, not an array). */
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/**
 * Parse and validate a llama.cpp `/props` body. The only field the deferred
 * per-model probe requires is `default_generation_settings.n_ctx` (a positive
 * integer); `params` and `modalities` are read for later stages but optional.
 * @param body - the raw response text.
 * @returns the parsed values, or `null` when the body is unusable.
 */
export function parseProps(body) {
    if (body.length === 0)
        return null;
    let json;
    try {
        json = JSON.parse(body);
    }
    catch {
        return null;
    }
    const root = isPlainObject(json) ? json : null;
    if (root === null)
        return null;
    const settings = root.default_generation_settings;
    if (!isPlainObject(settings))
        return null;
    const nCtx = settings.n_ctx;
    if (typeof nCtx !== 'number' || !Number.isInteger(nCtx) || nCtx <= 0)
        return null;
    const result = { nCtx };
    if (isPlainObject(settings.params))
        result.params = settings.params;
    if (isPlainObject(root.modalities))
        result.modalities = root.modalities;
    return result;
}
/**
 * Parse the context keys out of a llama-server INI preset (the `status.preset`
 * field of a `/v1/models` entry). Lines look like `ctx-size = 120000`; only the
 * two integer keys v1 cares about are extracted, everything else is ignored.
 * @param preset - the INI text, or undefined when the entry has no preset.
 * @returns the found keys; `{}` when none apply.
 */
export function parsePreset(preset) {
    if (typeof preset !== 'string' || preset.length === 0)
        return {};
    const result = {};
    for (const line of preset.split('\n')) {
        const match = line.match(/^\s*(ctx-size|fit-ctx)\s*=\s*(\d+)\s*$/);
        if (match === null)
            continue;
        const value = Number(match[2]);
        if (match[1] === 'ctx-size')
            result.ctxSize = value;
        else
            result.fitCtx = value;
    }
    return result;
}
/**
 * Extract the context window from one `/v1/models` entry: prefer an explicit
 * `ctx-size`, fall back to `fit-ctx`. @returns the size, or `null` when neither
 * key is present or positive (the model's context is unknown from the listing).
 */
export function contextWindowFromEntry(entry) {
    const parsed = parsePreset(entry.status?.preset);
    if (parsed.ctxSize !== undefined && parsed.ctxSize > 0)
        return parsed.ctxSize;
    if (parsed.fitCtx !== undefined && parsed.fitCtx > 0)
        return parsed.fitCtx;
    return null;
}
/**
 * True when a listing entry declares image input via `architecture.input_modalities`.
 * Only a list naming `image` counts; anything else (absent, empty, malformed)
 * means the endpoint says nothing about vision.
 */
export function entrySupportsVision(entry) {
    const list = entry.architecture?.input_modalities;
    if (!Array.isArray(list))
        return false;
    return list.some(modality => modality === 'image');
}
//# sourceMappingURL=props.js.map